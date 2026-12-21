"""Repository file discovery with ignore rules, size/minification caps, and syntax validation."""

from __future__ import annotations

import ast
import fnmatch
import os
from dataclasses import dataclass, field
from pathlib import Path, PurePosixPath
from typing import Optional

from app.cloner import _win_long_path
from app.config import (
    ALLOWED_DOT_DIRS,
    ALLOWED_DOT_FILES,
    IGNORED_DIRS,
    IGNORED_PATTERNS,
    MAX_FILE_SIZE_BYTES,
    MAX_INDEXED_FILES,
    SKIP_HIDDEN_DOT_PATHS,
    SUPPORTED_EXTENSIONS,
    is_minified_or_generated_text,
    is_test_path,
)
from app.models import SkippedFile


@dataclass(frozen=True)
class DiscoveredFile:
    """A validated source file ready for AST or Tree-sitter extraction."""

    rel_path: str
    abs_path: Path
    source: str
    tree: Optional[ast.Module]
    loc: int
    is_test: bool
    language: str = "python"


@dataclass
class DiscoveryResult:
    """Result of walking a repository for supported source files."""

    files: list[DiscoveredFile] = field(default_factory=list)
    skipped: list[SkippedFile] = field(default_factory=list)
    skipped_hidden: int = 0
    truncated: bool = False


def _load_gitignore_patterns(repo_root: Path) -> list[str]:
    """Read simple glob/path patterns from a root .gitignore if present."""
    gitignore_path = _win_long_path(repo_root / ".gitignore")
    if not os.path.isfile(gitignore_path):
        return []
    patterns: list[str] = []
    try:
        with open(gitignore_path, encoding="utf-8", errors="ignore") as fh:
            raw = fh.read()
    except OSError:
        return []
    for line in raw.splitlines():
        stripped = line.strip()
        if not stripped or stripped.startswith("#") or stripped.startswith("!"):
            continue
        patterns.append(stripped)
    return patterns


def _matches_gitignore(rel_posix: str, is_dir: bool, patterns: list[str]) -> bool:
    """Best-effort .gitignore matching for simple directory and file globs."""
    if not patterns:
        return False
    name = PurePosixPath(rel_posix).name
    for pat in patterns:
        dir_only = pat.endswith("/")
        clean = pat.strip("/")
        if not clean:
            continue
        if dir_only and not is_dir:
            if any(fnmatch.fnmatch(part, clean) for part in PurePosixPath(rel_posix).parts[:-1]):
                return True
            continue
        if "/" in clean:
            if fnmatch.fnmatch(rel_posix, clean):
                return True
        else:
            if fnmatch.fnmatch(name, clean):
                return True
    return False


def _is_hidden_dot_dir(dir_name: str) -> bool:
    return (
        SKIP_HIDDEN_DOT_PATHS
        and dir_name.startswith(".")
        and dir_name not in ALLOWED_DOT_DIRS
    )


def _is_hidden_dot_file(file_name: str) -> bool:
    return (
        SKIP_HIDDEN_DOT_PATHS
        and file_name.startswith(".")
        and file_name not in ALLOWED_DOT_FILES
    )


def _is_ignored_dir(dir_name: str, rel_posix: str, gitignore_patterns: list[str]) -> bool:
    if _is_hidden_dot_dir(dir_name):
        return True
    if dir_name in IGNORED_DIRS:
        return True
    if any(fnmatch.fnmatch(dir_name, pat) for pat in IGNORED_PATTERNS):
        return True
    return _matches_gitignore(rel_posix, is_dir=True, patterns=gitignore_patterns)


def discover_from_preloaded(
    repo_root: str | Path,
    preloaded_files: tuple[tuple[str, str, str, bool], ...] | list[tuple[str, str, str, bool]],
    *,
    truncated: bool = False,
) -> DiscoveryResult:
    """Build a `DiscoveryResult` directly from in-memory filtered tarball sources."""
    root = Path(repo_root).resolve()
    gitignore_patterns = _load_gitignore_patterns(root)
    result = DiscoveryResult(truncated=truncated)

    for rel_posix, source, language, is_test in sorted(preloaded_files, key=lambda x: x[0]):
        if gitignore_patterns and _matches_gitignore(rel_posix, is_dir=False, patterns=gitignore_patterns):
            continue
        tree: Optional[ast.Module] = None
        if language == "python":
            try:
                tree = ast.parse(source, filename=rel_posix)
            except SyntaxError:
                result.skipped.append(SkippedFile(path=rel_posix, reason="syntax_error"))
                continue
        result.files.append(
            DiscoveredFile(
                rel_path=rel_posix,
                abs_path=root / rel_posix,
                source=source,
                tree=tree,
                loc=len(source.splitlines()),
                is_test=is_test,
                language=language,
            )
        )
    return result


def discover_source_files(
    repo_root: str | Path,
    *,
    max_file_size_bytes: int = MAX_FILE_SIZE_BYTES,
    max_indexed_files: Optional[int] = MAX_INDEXED_FILES,
) -> DiscoveryResult:
    """Walk `repo_root`, collect supported source files, and record skipped files."""
    root = Path(repo_root).resolve()
    walk_root = _win_long_path(root)
    gitignore_patterns = _load_gitignore_patterns(root)
    result = DiscoveryResult()

    non_test_candidates: list[tuple[str, str, str, int]] = []
    test_candidates: list[tuple[str, str, str, int]] = []

    for dirpath, dirnames, filenames in os.walk(walk_root):
        rel_dir_raw = os.path.relpath(dirpath, walk_root)
        rel_dir_posix = "" if rel_dir_raw == "." else rel_dir_raw.replace(os.sep, "/")

        # Prune ignored & hidden dot-directories in-place so we never descend into them
        kept_dirs: list[str] = []
        for d in sorted(dirnames):
            if _is_hidden_dot_dir(d):
                result.skipped_hidden += 1
                continue
            d_rel = f"{rel_dir_posix}/{d}" if rel_dir_posix else d
            if not _is_ignored_dir(d, d_rel, gitignore_patterns):
                kept_dirs.append(d)
        dirnames[:] = kept_dirs

        for fname in sorted(filenames):
            if _is_hidden_dot_file(fname):
                result.skipped_hidden += 1
                continue

            ext = Path(fname).suffix.lower()
            language = SUPPORTED_EXTENSIONS.get(ext)
            if language is None:
                continue
            rel_posix = f"{rel_dir_posix}/{fname}" if rel_dir_posix else fname
            if any(fnmatch.fnmatch(fname, pat) for pat in IGNORED_PATTERNS):
                continue
            if _matches_gitignore(rel_posix, is_dir=False, patterns=gitignore_patterns):
                continue

            io_path = os.path.join(dirpath, fname)
            try:
                size = os.path.getsize(io_path)
            except OSError:
                result.skipped.append(SkippedFile(path=rel_posix, reason="read_error"))
                continue

            if size > max_file_size_bytes:
                result.skipped.append(SkippedFile(path=rel_posix, reason="too_large"))
                continue

            item = (rel_posix, io_path, language, size)
            if is_test_path(rel_posix):
                test_candidates.append(item)
            else:
                non_test_candidates.append(item)

        if (
            max_indexed_files is not None
            and len(non_test_candidates) >= max_indexed_files
        ):
            result.truncated = True
            break

    if max_indexed_files is not None:
        total_found = len(non_test_candidates) + len(test_candidates)
        if total_found > max_indexed_files:
            result.truncated = True
        selected = non_test_candidates[:max_indexed_files]
        remaining = max_indexed_files - len(selected)
        if remaining > 0:
            selected.extend(test_candidates[:remaining])
    else:
        selected = non_test_candidates + test_candidates

    for rel_posix, io_path, language, _size in selected:
        try:
            with open(io_path, encoding="utf-8") as fh:
                source = fh.read()
        except UnicodeDecodeError:
            result.skipped.append(SkippedFile(path=rel_posix, reason="encoding_error"))
            continue
        except OSError:
            result.skipped.append(SkippedFile(path=rel_posix, reason="read_error"))
            continue

        if is_minified_or_generated_text(source):
            result.skipped.append(SkippedFile(path=rel_posix, reason="minified"))
            continue

        tree: Optional[ast.Module] = None
        if language == "python":
            try:
                tree = ast.parse(source, filename=rel_posix)
            except SyntaxError:
                result.skipped.append(SkippedFile(path=rel_posix, reason="syntax_error"))
                continue

        loc = len(source.splitlines())
        result.files.append(
            DiscoveredFile(
                rel_path=rel_posix,
                abs_path=root / rel_posix,
                source=source,
                tree=tree,
                loc=loc,
                is_test=is_test_path(rel_posix),
                language=language,
            )
        )

    return result


discover_python_files = discover_source_files
