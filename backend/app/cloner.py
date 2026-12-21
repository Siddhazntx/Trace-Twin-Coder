"""Strict GitHub URL validation and fast filtered archive fetching with git clone fallback."""

from __future__ import annotations

import fnmatch
import os
import re
import shutil
import stat
import subprocess
import sys
import tarfile
import tempfile
import urllib.error
import urllib.request
from collections.abc import Iterator
from contextlib import contextmanager
from dataclasses import dataclass, field
from pathlib import Path, PurePosixPath
from typing import Optional

from app.config import (
    ALLOWED_DOT_DIRS,
    ALLOWED_DOT_FILES,
    HOSTED_CLONE_TIMEOUT_SECONDS,
    HOSTED_MAX_FILES,
    HOSTED_MAX_REPO_MB,
    IGNORED_DIRS,
    IGNORED_PATTERNS,
    MAX_FILE_SIZE_BYTES,
    MAX_INDEXED_FILES,
    SKIP_HIDDEN_DOT_PATHS,
    SUPPORTED_EXTENSIONS,
    is_minified_or_generated_text,
    is_test_path,
)

_GITHUB_URL_RE = re.compile(
    r"^https://github\.com/([A-Za-z0-9_.-]+)/([A-Za-z0-9_.-]+?)(?:\.git)?/?$"
)


class InvalidRepoURLError(ValueError):
    """Raised when a repository URL fails strict GitHub validation."""


class CloneError(RuntimeError):
    """Raised when shallow cloning or hosted limit checks fail."""


@dataclass(frozen=True)
class CloneInfo:
    """Metadata and local temporary path for a fetched GitHub repository."""

    repo_dir: Path
    canonical_url: str
    owner: str
    repo: str
    commit_sha: str
    truncated: bool = False
    fetch_mode: str = "tarball"
    total_candidate_files: int = 0
    preloaded_files: tuple[tuple[str, str, str, bool], ...] = field(default=(), repr=False)


def validate_github_url(raw_url: str) -> tuple[str, str, str]:
    """Validate and normalize a GitHub HTTPS repository URL.

    Allows only ``https://github.com/<owner>/<repo>`` (optional ``.git`` or trailing ``/``).
    Returns ``(canonical_url, owner, repo)``.
    """
    cleaned = (raw_url or "").strip()
    match = _GITHUB_URL_RE.match(cleaned)
    if not match:
        raise InvalidRepoURLError(
            "Only https://github.com/<owner>/<repo> URLs are supported."
        )
    owner, repo = match.group(1), match.group(2)
    if owner in (".", "..") or repo in (".", "..") or ".." in owner or ".." in repo:
        raise InvalidRepoURLError("Invalid owner or repository name.")
    canonical = f"https://github.com/{owner}/{repo}"
    return canonical, owner, repo


def _win_long_path(path: str | Path) -> str:
    """Return a Windows `\\\\?\\` extended-length path to bypass 260-char MAX_PATH limits."""
    raw = os.fspath(path)
    if os.name != "nt":
        return raw
    abs_path = os.path.abspath(raw)
    if abs_path.startswith("\\\\?\\"):
        return abs_path
    if abs_path.startswith("\\\\"):
        return "\\\\?\\UNC\\" + abs_path.lstrip("\\")
    return "\\\\?\\" + abs_path


def _handle_remove_readonly(func, path: str, _exc: BaseException) -> None:
    """Clear read-only attributes on Windows (e.g. inside `.git/`) and retry."""
    lp = _win_long_path(path)
    try:
        os.chmod(lp, stat.S_IWRITE)
    except OSError:
        pass
    try:
        func(lp)
    except OSError:
        pass


def safe_rmtree(path: str | Path) -> None:
    """Remove a directory tree safely on Windows (>260-char paths and read-only `.git` files)."""
    long_path = _win_long_path(path)
    if not os.path.exists(long_path):
        return
    try:
        if sys.version_info >= (3, 12):
            shutil.rmtree(long_path, onexc=_handle_remove_readonly)
        else:
            shutil.rmtree(long_path, onerror=_handle_remove_readonly)
    except OSError:
        try:
            shutil.rmtree(long_path, ignore_errors=True)
        except OSError:
            pass


cleanup_temp_dir = safe_rmtree


def _enforce_hosted_limits(repo_dir: Path) -> None:
    """Ensure cloned repo stays within hosted Python file count and total size caps."""
    max_bytes = HOSTED_MAX_REPO_MB * 1024 * 1024
    total_bytes = 0
    py_files = 0
    walk_root = _win_long_path(repo_dir)

    for dirpath, dirnames, filenames in os.walk(walk_root):
        dirnames[:] = [
            d
            for d in dirnames
            if d not in IGNORED_DIRS
            and not (SKIP_HIDDEN_DOT_PATHS and d.startswith(".") and d not in ALLOWED_DOT_DIRS)
        ]
        for fname in filenames:
            if SKIP_HIDDEN_DOT_PATHS and fname.startswith(".") and fname not in ALLOWED_DOT_FILES:
                continue
            fpath = os.path.join(dirpath, fname)
            try:
                total_bytes += os.path.getsize(fpath)
            except OSError:
                continue
            if total_bytes > max_bytes:
                raise CloneError(
                    f"Repository exceeds hosted size limit ({HOSTED_MAX_REPO_MB} MB)."
                )
            if fname.endswith(".py"):
                py_files += 1
                if py_files > HOSTED_MAX_FILES:
                    raise CloneError(
                        f"Repository exceeds hosted Python file limit ({HOSTED_MAX_FILES})."
                    )


def _resolve_remote_head_sha(
    canonical_url: str,
    env: dict[str, str],
    timeout_seconds: int = 15,
) -> str:
    """Resolve remote HEAD commit SHA quickly without cloning using `git ls-remote`."""
    try:
        proc = subprocess.run(
            ["git", "ls-remote", canonical_url, "HEAD"],
            env=env,
            capture_output=True,
            text=True,
            timeout=timeout_seconds,
            check=False,
        )
    except subprocess.TimeoutExpired as exc:
        raise CloneError(f"git ls-remote timed out after {timeout_seconds}s.") from exc
    except OSError as exc:
        raise CloneError(f"Failed to execute git ls-remote: {exc}") from exc

    if proc.returncode != 0:
        detail = (proc.stderr or proc.stdout or "Failed to query remote repository.").strip()
        raise CloneError(f"Failed to access repository: {detail}")

    for line in proc.stdout.splitlines():
        parts = line.strip().split()
        if parts and len(parts[0]) >= 7:
            return parts[0]

    raise CloneError("Remote repository has no HEAD commit.")


def _strip_tar_root(member_name: str) -> Optional[str]:
    """Strip top-level `<repo>-<sha>/` segment and validate against path traversal."""
    cleaned = member_name.lstrip("./")
    if not cleaned:
        return None
    parts = PurePosixPath(cleaned).parts
    if len(parts) < 2:
        return None
    rel_parts = parts[1:]
    if any(p in ("", ".", "..") or "/" in p or "\\" in p for p in rel_parts):
        return None
    return "/".join(rel_parts)


def _is_eligible_tar_path(rel_posix: str, size: int, max_file_size: int) -> bool:
    """Return True if a tarball file entry should be written to disk for indexing."""
    if size <= 0 or size > max_file_size:
        return False
    parts = PurePosixPath(rel_posix).parts
    if not parts:
        return False

    for d in parts[:-1]:
        if SKIP_HIDDEN_DOT_PATHS and d.startswith(".") and d not in ALLOWED_DOT_DIRS:
            return False
        if d in IGNORED_DIRS:
            return False
        if any(fnmatch.fnmatch(d, pat) for pat in IGNORED_PATTERNS):
            return False

    fname = parts[-1]
    if SKIP_HIDDEN_DOT_PATHS and fname.startswith(".") and fname not in ALLOWED_DOT_FILES:
        return False
    if any(fnmatch.fnmatch(fname, pat) for pat in IGNORED_PATTERNS):
        return False

    ext = PurePosixPath(fname).suffix.lower()
    return ext in SUPPORTED_EXTENSIONS


def _write_bytes_safe(target_root: Path, rel_posix: str, content: bytes) -> bool:
    dest = _win_long_path(target_root / rel_posix)
    parent = os.path.dirname(dest)
    try:
        os.makedirs(parent, exist_ok=True)
        with open(dest, "wb") as fh:
            fh.write(content)
        return True
    except OSError:
        return False


def _download_and_extract_tarball(
    owner: str,
    repo: str,
    commit_sha: str,
    target_dir: Path,
    *,
    timeout_seconds: int = HOSTED_CLONE_TIMEOUT_SECONDS,
    max_indexed_files: int = MAX_INDEXED_FILES,
    max_file_size: int = MAX_FILE_SIZE_BYTES,
    preloaded_out: Optional[list[tuple[str, str, str, bool]]] = None,
) -> tuple[int, bool]:
    """Stream GitHub archive tarball and write only up to `max_indexed_files` filtered source files."""
    tar_url = f"https://codeload.github.com/{owner}/{repo}/tar.gz/{commit_sha}"
    req = urllib.request.Request(
        tar_url,
        headers={"User-Agent": "Trace-Twin-Coder/1.0"},
    )

    os.makedirs(_win_long_path(target_dir), exist_ok=True)

    non_test_written = 0
    total_eligible_seen = 0
    truncated = False
    test_buffers: list[tuple[str, bytes, str, str]] = []
    max_test_buffer_bytes = 8 * 1024 * 1024
    test_buffer_bytes = 0

    with urllib.request.urlopen(req, timeout=timeout_seconds) as resp:
        with tarfile.open(fileobj=resp, mode="r|gz") as tf:
            for member in tf:
                if not member.isfile():
                    continue
                rel_posix = _strip_tar_root(member.name)
                if rel_posix is None:
                    continue

                if rel_posix == ".gitignore" and member.size <= 64 * 1024:
                    fobj = tf.extractfile(member)
                    if fobj is not None:
                        _write_bytes_safe(target_dir, ".gitignore", fobj.read())
                    continue

                if not _is_eligible_tar_path(rel_posix, member.size, max_file_size):
                    continue

                ext = PurePosixPath(rel_posix).suffix.lower()
                language = SUPPORTED_EXTENSIONS.get(ext, "python")

                if not is_test_path(rel_posix):
                    if non_test_written >= max_indexed_files:
                        truncated = True
                        break
                    fobj = tf.extractfile(member)
                    if fobj is None:
                        continue
                    data = fobj.read(max_file_size + 1)
                    if len(data) > max_file_size:
                        continue
                    try:
                        text = data.decode("utf-8")
                    except UnicodeDecodeError:
                        continue
                    if is_minified_or_generated_text(text):
                        continue
                    total_eligible_seen += 1
                    if _write_bytes_safe(target_dir, rel_posix, data):
                        non_test_written += 1
                        if preloaded_out is not None:
                            preloaded_out.append((rel_posix, text, language, False))
                else:
                    remaining = max_indexed_files - non_test_written
                    if len(test_buffers) < remaining and test_buffer_bytes + member.size <= max_test_buffer_bytes:
                        fobj = tf.extractfile(member)
                        if fobj is not None:
                            data = fobj.read(max_file_size + 1)
                            if len(data) <= max_file_size:
                                try:
                                    text = data.decode("utf-8")
                                except UnicodeDecodeError:
                                    continue
                                if is_minified_or_generated_text(text):
                                    continue
                                total_eligible_seen += 1
                                test_buffers.append((rel_posix, data, text, language))
                                test_buffer_bytes += len(data)
                    else:
                        truncated = True

    remaining_budget = max(0, max_indexed_files - non_test_written)
    tests_written = 0
    for rel_posix, data, text, language in test_buffers[:remaining_budget]:
        if _write_bytes_safe(target_dir, rel_posix, data):
            tests_written += 1
            if preloaded_out is not None:
                preloaded_out.append((rel_posix, text, language, True))

    if total_eligible_seen > non_test_written + tests_written:
        truncated = True

    return non_test_written + tests_written, truncated


def _git_clone_fallback(
    canonical_url: str,
    target_dir: Path,
    env: dict[str, str],
    timeout_seconds: int,
) -> str:
    """Shallow git clone fallback when archive streaming is unavailable."""
    try:
        proc = subprocess.run(
            [
                "git",
                "clone",
                "-c",
                "core.longpaths=true",
                "--depth",
                "1",
                "--single-branch",
                "--quiet",
                canonical_url,
                str(target_dir),
            ],
            env=env,
            capture_output=True,
            text=True,
            timeout=timeout_seconds,
            check=False,
        )
    except subprocess.TimeoutExpired as exc:
        raise CloneError(
            f"Git clone timed out after {timeout_seconds} seconds."
        ) from exc
    except OSError as exc:
        raise CloneError(f"Failed to execute git: {exc}") from exc

    if proc.returncode != 0:
        detail = (proc.stderr or proc.stdout or "Unknown git clone error").strip()
        raise CloneError(f"Failed to clone repository: {detail}")

    try:
        sha_proc = subprocess.run(
            ["git", "-C", str(target_dir), "rev-parse", "HEAD"],
            env=env,
            capture_output=True,
            text=True,
            timeout=10,
            check=False,
        )
    except (subprocess.TimeoutExpired, OSError) as exc:
        raise CloneError(f"Failed to read commit SHA: {exc}") from exc

    if sha_proc.returncode != 0 or not sha_proc.stdout.strip():
        raise CloneError("Failed to determine cloned commit SHA.")

    _enforce_hosted_limits(target_dir)
    return sha_proc.stdout.strip()


@contextmanager
def cloned_github_repo(
    raw_url: str,
    *,
    timeout_seconds: int = HOSTED_CLONE_TIMEOUT_SECONDS,
) -> Iterator[CloneInfo]:
    """Fetch a public GitHub repo via filtered tarball stream (with git clone fallback)."""
    canonical_url, owner, repo = validate_github_url(raw_url)
    temp_root = Path(tempfile.mkdtemp(prefix="ttc_"))
    target_dir = temp_root / "r"
    env = {**os.environ, "GIT_TERMINAL_PROMPT": "0"}

    try:
        fetch_mode = "tarball"
        truncated = False
        extracted_count = 0
        preloaded_list: list[tuple[str, str, str, bool]] = []

        try:
            commit_sha = _resolve_remote_head_sha(
                canonical_url, env, timeout_seconds=min(20, timeout_seconds)
            )
            extracted_count, truncated = _download_and_extract_tarball(
                owner,
                repo,
                commit_sha,
                target_dir,
                timeout_seconds=timeout_seconds,
                preloaded_out=preloaded_list,
            )
            if extracted_count == 0 and not truncated:
                raise CloneError("Archive contained zero eligible source files.")
        except (urllib.error.URLError, tarfile.TarError, TimeoutError, OSError, CloneError) as exc:
            msg = str(exc)
            if "Failed to access repository" in msg or "no HEAD commit" in msg:
                raise
            safe_rmtree(target_dir)
            preloaded_list.clear()
            fetch_mode = "git"
            commit_sha = _git_clone_fallback(canonical_url, target_dir, env, timeout_seconds)

        yield CloneInfo(
            repo_dir=target_dir,
            canonical_url=canonical_url,
            owner=owner,
            repo=repo,
            commit_sha=commit_sha,
            truncated=truncated,
            fetch_mode=fetch_mode,
            total_candidate_files=extracted_count,
            preloaded_files=tuple(preloaded_list),
        )
    finally:
        safe_rmtree(temp_root)
