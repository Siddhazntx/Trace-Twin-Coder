"""Repository file discovery with ignore rules, size caps, and syntax validation."""

from __future__ import annotations

import ast
import fnmatch
import os
from dataclasses import dataclass, field
from pathlib import Path, PurePosixPath
from typing import Optional

from app.config import (
    IGNORED_DIRS,
    IGNORED_PATTERNS,
    MAX_FILE_SIZE_BYTES,
    SUPPORTED_EXTENSIONS,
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
    """Result of walking a repository for Python source files."""

    files: list[DiscoveredFile] = field(default_factory=list)
    skipped: list[SkippedFile] = field(default_factory=list)


def _load_gitignore_patterns(repo_root: Path) -> list[str]:
    """Read simple glob/path patterns from a root .gitignore if present."""
    gitignore_path = repo_root / ".gitignore"
    if not gitignore_path.is_file():
        return []
    patterns: list[str] = []
    try:
        raw = gitignore_path.read_text(encoding="utf-8", errors="ignore")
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
            # Also match if any parent directory matches the pattern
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


def _is_ignored_dir(dir_name: str, rel_posix: str, gitignore_patterns: list[str]) -> bool:
    if dir_name in IGNORED_DIRS:
        return True
    if any(fnmatch.fnmatch(dir_name, pat) for pat in IGNORED_PATTERNS):
        return True
    return _matches_gitignore(rel_posix, is_dir=True, patterns=gitignore_patterns)


def discover_source_files(
    repo_root: str | Path,
    *,
    max_file_size_bytes: int = MAX_FILE_SIZE_BYTES,
) -> DiscoveryResult:
    """Walk `repo_root`, collect supported source files, and record skipped files."""
    root = Path(repo_root).resolve()
    gitignore_patterns = _load_gitignore_patterns(root)
    result = DiscoveryResult()

    for dirpath, dirnames, filenames in os.walk(root):
        current_dir = Path(dirpath)
        rel_dir = current_dir.relative_to(root)
        rel_dir_posix = "" if rel_dir == Path(".") else rel_dir.as_posix()

        # Prune ignored directories in-place
        kept_dirs: list[str] = []
        for d in sorted(dirnames):
            d_rel = f"{rel_dir_posix}/{d}" if rel_dir_posix else d
            if not _is_ignored_dir(d, d_rel, gitignore_patterns):
                kept_dirs.append(d)
        dirnames[:] = kept_dirs

        for fname in sorted(filenames):
            ext = Path(fname).suffix.lower()
            language = SUPPORTED_EXTENSIONS.get(ext)
            if language is None:
                continue
            rel_posix = f"{rel_dir_posix}/{fname}" if rel_dir_posix else fname
            if any(fnmatch.fnmatch(fname, pat) for pat in IGNORED_PATTERNS):
                continue
            if _matches_gitignore(rel_posix, is_dir=False, patterns=gitignore_patterns):
                continue

            abs_path = current_dir / fname
            try:
                size = abs_path.stat().st_size
            except OSError:
                result.skipped.append(SkippedFile(path=rel_posix, reason="read_error"))
                continue

            if size > max_file_size_bytes:
                result.skipped.append(SkippedFile(path=rel_posix, reason="too_large"))
                continue

            try:
                source = abs_path.read_text(encoding="utf-8")
            except UnicodeDecodeError:
                result.skipped.append(SkippedFile(path=rel_posix, reason="encoding_error"))
                continue
            except OSError:
                result.skipped.append(SkippedFile(path=rel_posix, reason="read_error"))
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
                    abs_path=abs_path,
                    source=source,
                    tree=tree,
                    loc=loc,
                    is_test=is_test_path(rel_posix),
                    language=language,
                )
            )

    return result


discover_python_files = discover_source_files
