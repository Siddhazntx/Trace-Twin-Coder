"""Strict GitHub URL validation and shallow temporary cloning."""

from __future__ import annotations

import os
import re
import shutil
import stat
import subprocess
import tempfile
from collections.abc import Iterator
from contextlib import contextmanager
from dataclasses import dataclass
from pathlib import Path

from app.config import (
    HOSTED_CLONE_TIMEOUT_SECONDS,
    HOSTED_MAX_FILES,
    HOSTED_MAX_REPO_MB,
    IGNORED_DIRS,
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
    """Metadata and local temporary path for a cloned GitHub repository."""

    repo_dir: Path
    canonical_url: str
    owner: str
    repo: str
    commit_sha: str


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


def _handle_remove_readonly(func, path: str, _exc: BaseException) -> None:
    """Clear read-only attributes on Windows (e.g. inside `.git/`) and retry."""
    os.chmod(path, stat.S_IWRITE)
    func(path)


def cleanup_temp_dir(path: Path) -> None:
    """Remove a temporary directory tree, handling Windows read-only files."""
    if path.exists():
        shutil.rmtree(path, onexc=_handle_remove_readonly)


def _enforce_hosted_limits(repo_dir: Path) -> None:
    """Ensure cloned repo stays within hosted Python file count and total size caps."""
    max_bytes = HOSTED_MAX_REPO_MB * 1024 * 1024
    total_bytes = 0
    py_files = 0

    for dirpath, dirnames, filenames in os.walk(repo_dir):
        dirnames[:] = [d for d in dirnames if d not in IGNORED_DIRS]
        for fname in filenames:
            fpath = Path(dirpath) / fname
            try:
                total_bytes += fpath.stat().st_size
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


@contextmanager
def cloned_github_repo(
    raw_url: str,
    *,
    timeout_seconds: int = HOSTED_CLONE_TIMEOUT_SECONDS,
) -> Iterator[CloneInfo]:
    """Shallow-clone a public GitHub repo into a temp directory and clean up on exit."""
    canonical_url, owner, repo = validate_github_url(raw_url)
    temp_root = Path(tempfile.mkdtemp(prefix="twintrace_"))
    target_dir = temp_root / repo
    env = {**os.environ, "GIT_TERMINAL_PROMPT": "0"}

    try:
        try:
            proc = subprocess.run(
                [
                    "git",
                    "clone",
                    "--depth",
                    "1",
                    "--single-branch",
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

        commit_sha = sha_proc.stdout.strip()
        _enforce_hosted_limits(target_dir)

        yield CloneInfo(
            repo_dir=target_dir,
            canonical_url=canonical_url,
            owner=owner,
            repo=repo,
            commit_sha=commit_sha,
        )
    finally:
        cleanup_temp_dir(temp_root)
