"""MVP configuration defaults for Trace-Twin-Coder."""

from __future__ import annotations

import fnmatch
from pathlib import PurePosixPath

IGNORED_DIRS: frozenset[str] = frozenset(
    {
        ".git",
        "venv",
        ".venv",
        "env",
        "node_modules",
        "site-packages",
        "build",
        "dist",
        "__pycache__",
        "migrations",
    }
)

IGNORED_PATTERNS: tuple[str, ...] = (
    "*.egg-info",
    ".tox",
    ".mypy_cache",
    ".pytest_cache",
    ".ruff_cache",
)

MAX_FILE_SIZE_BYTES: int = 300 * 1024  # 300 KB
MAX_CODE_LINES: int = 200

TEST_DIR_NAMES: frozenset[str] = frozenset({"tests", "test"})

# Similarity / clone detection defaults (used in later steps)
EXACT_CLONE_THRESHOLD: float = 0.95
NEAR_CLONE_THRESHOLD: float = 0.75
MIN_CLONE_LOC: int = 5

# Hosted / API safety limits
HOSTED_MAX_FILES: int = 2000
HOSTED_MAX_REPO_MB: int = 100
HOSTED_CLONE_TIMEOUT_SECONDS: int = 60
HOSTED_ANALYZE_TIMEOUT_SECONDS: int = 120


def is_test_path(rel_posix_path: str) -> bool:
    """Return True if a repo-relative POSIX path looks like a test file."""
    path = PurePosixPath(rel_posix_path)
    parts = path.parts
    if any(part in TEST_DIR_NAMES for part in parts[:-1]):
        return True
    filename = path.name
    return fnmatch.fnmatch(filename, "test_*.py") or fnmatch.fnmatch(filename, "*_test.py")
