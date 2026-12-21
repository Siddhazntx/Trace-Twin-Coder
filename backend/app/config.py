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
        ".next",
        ".vite",
        "coverage",
        "target",
        "vendor",
        "third_party",
        "bin",
        "obj",
        "out",
        ".gradle",
        ".mvn",
        "fixtures",
        "__fixtures__",
        "testdata",
        "compiler-conformance",
        "conformance",
        "benchmarks",
        "examples",
        "docs",
        "generated",
        "assets",
        "static",
    }
)

SUPPORTED_EXTENSIONS: dict[str, str] = {
    ".py": "python",
    ".js": "javascript",
    ".mjs": "javascript",
    ".cjs": "javascript",
    ".jsx": "tsx",
    ".ts": "typescript",
    ".tsx": "tsx",
    ".java": "java",
    ".go": "go",
    ".cpp": "cpp",
    ".cc": "cpp",
    ".cxx": "cpp",
    ".hpp": "cpp",
    ".h": "cpp",
    ".c": "c",
    ".cs": "c_sharp",
    ".rs": "rust",
    ".php": "php",
    ".rb": "ruby",
}

IGNORED_PATTERNS: tuple[str, ...] = (
    "*.egg-info",
    ".tox",
    ".mypy_cache",
    ".pytest_cache",
    ".ruff_cache",
    "*.min.*",
    "*.bundle.*",
    "*.generated.*",
    "*.pb.*",
    "*_pb2.py",
    "*_pb2_grpc.py",
)

# Skip hidden dot-directories (.claude, .cursor, .github, etc.) and dot-files (.eslintrc.js, etc.)
SKIP_HIDDEN_DOT_PATHS: bool = True
ALLOWED_DOT_DIRS: set[str] = set()
ALLOWED_DOT_FILES: set[str] = set()

MAX_FILE_SIZE_BYTES: int = 150_000
MAX_INDEXED_FILES: int = 400
MAX_CODE_LINES: int = 200
MAX_AVG_LINE_LEN: int = 300
MAX_SINGLE_LINE_LEN: int = 2000
LARGE_REPO_FILE_THRESHOLD: int = 150
LARGE_REPO_CODE_LINES: int = 8
LARGE_REPO_CODE_CHARS: int = 220
LARGE_REPO_MAX_UNRESOLVED: int = 1500


def is_minified_or_generated_text(source: str) -> bool:
    """Fast check on first 4 KB to reject minified/bundled/generated source files."""
    if not source:
        return False
    sample = source[:4096]
    lines = sample.splitlines()
    if not lines:
        return False
    total_chars = 0
    for ln in lines:
        ln_len = len(ln)
        if ln_len > MAX_SINGLE_LINE_LEN:
            return True
        total_chars += ln_len
    return (total_chars / len(lines)) > MAX_AVG_LINE_LEN

TEST_DIR_NAMES: frozenset[str] = frozenset({"tests", "test", "__tests__"})

# Similarity / clone detection defaults
EXACT_CLONE_THRESHOLD: float = 0.95
NEAR_CLONE_THRESHOLD: float = 0.70
NEAR_CLONE_EMIT_THRESHOLD: float = 0.50
MIN_CLONE_LOC: int = 5
MIN_CLONE_BODY_LINES: int = 4
MIN_CLONE_TOKENS: int = 12
CLONE_SHINGLE_SIZE: int = 5
HOSTED_MAX_CLONE_FUNCTIONS: int = 5000
MAX_SHINGLE_FREQ: int = 25
MAX_CLONE_CANDIDATES_PER_FN: int = 20
CLONE_TIME_BUDGET_SECONDS: float = 3.0

GENERATED_OR_VENDOR_PATTERNS: tuple[str, ...] = (
    "*_pb2.py",
    "*_pb2_grpc.py",
    "*.generated.py",
    "*.min.js",
    "*.bundle.js",
    "vendor/*",
    "third_party/*",
)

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
    return (
        fnmatch.fnmatch(filename, "test_*.py")
        or fnmatch.fnmatch(filename, "*_test.py")
        or fnmatch.fnmatch(filename, "*.test.js")
        or fnmatch.fnmatch(filename, "*.test.jsx")
        or fnmatch.fnmatch(filename, "*.test.ts")
        or fnmatch.fnmatch(filename, "*.test.tsx")
        or fnmatch.fnmatch(filename, "*.spec.js")
        or fnmatch.fnmatch(filename, "*.spec.jsx")
        or fnmatch.fnmatch(filename, "*.spec.ts")
        or fnmatch.fnmatch(filename, "*.spec.tsx")
        or fnmatch.fnmatch(filename, "*_test.go")
        or fnmatch.fnmatch(filename, "*Test.java")
        or fnmatch.fnmatch(filename, "*Tests.cs")
        or fnmatch.fnmatch(filename, "*_spec.rb")
        or fnmatch.fnmatch(filename, "*_test.rb")
    )
