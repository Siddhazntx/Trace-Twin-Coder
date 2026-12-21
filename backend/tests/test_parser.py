"""Tests for repository file discovery and single-pass AST extraction."""

from __future__ import annotations

import sys
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.config import MAX_CODE_LINES
from app.parser.discovery import discover_python_files
from app.parser.extract import extract_file

SAMPLE_SHOP = Path(__file__).resolve().parent / "fixtures" / "sample_shop"


def test_discover_sample_shop() -> None:
    res = discover_python_files(SAMPLE_SHOP)
    rel_paths = sorted(f.rel_path for f in res.files)
    assert rel_paths == [
        "main.py",
        "models/__init__.py",
        "models/product.py",
        "services/__init__.py",
        "services/billing.py",
        "services/cart.py",
        "utils/__init__.py",
        "utils/pricing.py",
    ]
    assert res.skipped == []
    assert all(not f.is_test for f in res.files)


def test_discover_ignores_skips_and_test_flags(tmp_path: Path) -> None:
    (tmp_path / ".gitignore").write_text("ignored_dir/\n*.generated.py\n", encoding="utf-8")

    # Ignored directories
    for d in (".git", ".venv", "node_modules", "__pycache__", "migrations", "ignored_dir"):
        (tmp_path / d).mkdir()
        (tmp_path / d / "skip.py").write_text("x = 1\n", encoding="utf-8")

    # Ignored by .gitignore file glob
    (tmp_path / "auto.generated.py").write_text("x = 1\n", encoding="utf-8")

    # Too large (> 100 bytes custom cap for test)
    (tmp_path / "huge.py").write_text("x = 1\n" * 50, encoding="utf-8")

    # Syntax error
    (tmp_path / "broken.py").write_text("def bad(:\n    pass\n", encoding="utf-8")

    # Encoding error
    (tmp_path / "binary.py").write_bytes(b"\xff\xfe\x00\x00")

    # Valid regular and test files
    (tmp_path / "app.py").write_text("def ok():\n    return 1\n", encoding="utf-8")
    (tmp_path / "test_app.py").write_text("def test_ok():\n    assert True\n", encoding="utf-8")
    (tmp_path / "tests").mkdir()
    (tmp_path / "tests" / "helper_test.py").write_text("def helper():\n    pass\n", encoding="utf-8")

    res = discover_python_files(tmp_path, max_file_size_bytes=100)
    by_path = {f.rel_path: f for f in res.files}

    assert set(by_path.keys()) == {"app.py", "test_app.py", "tests/helper_test.py"}
    assert by_path["app.py"].is_test is False
    assert by_path["test_app.py"].is_test is True
    assert by_path["tests/helper_test.py"].is_test is True

    skipped_map = {s.path: s.reason for s in res.skipped}
    assert skipped_map == {
        "huge.py": "too_large",
        "broken.py": "syntax_error",
        "binary.py": "encoding_error",
    }


def test_extract_nested_async_collision_and_code_cap(tmp_path: Path) -> None:
    body_lines = "\n".join(f"    x_{i} = {i}" for i in range(220))
    source = (
        "import os\n"
        "import pkg.mod as pm\n"
        "from ..shared import util as u\n\n"
        "async def fetch_data(url: str) -> str:\n"
        '    """Fetch remote payload."""\n'
        "    def inner():\n"
        "        return url\n"
        "    return inner()\n\n"
        "def dup():\n"
        "    return 1\n\n"
        "def dup():\n"
        "    return 2\n\n"
        "def long_fn():\n"
        f"{body_lines}\n"
        "    return 0\n"
    )
    (tmp_path / "sample.py").write_text(source, encoding="utf-8")
    res = discover_python_files(tmp_path)
    assert len(res.files) == 1

    ef = extract_file(res.files[0])
    assert len(ef.imports) == 3
    assert ef.imports[1].alias == "pm"
    assert ef.imports[2].level == 2
    assert ef.imports[2].alias == "u"

    sym_by_id = {s.id: s for s in ef.symbols}
    assert "sample.py::fetch_data" in sym_by_id
    assert sym_by_id["sample.py::fetch_data"].is_async is True
    assert sym_by_id["sample.py::fetch_data"].docstring == "Fetch remote payload."
    assert sym_by_id["sample.py::fetch_data"].signature == "async def fetch_data(url: str) -> str:"

    assert "sample.py::fetch_data.inner" in sym_by_id
    assert sym_by_id["sample.py::fetch_data.inner"].parent == "sample.py::fetch_data"

    assert "sample.py::dup" in sym_by_id
    assert "sample.py::dup#2" in sym_by_id

    long_sym = sym_by_id["sample.py::long_fn"]
    assert len(long_sym.code.splitlines()) == MAX_CODE_LINES


def test_discover_skips_hidden_dot_dirs_and_dotfiles(tmp_path: Path) -> None:
    dot_dirs = (
        ".claude",
        ".claude-plugin",
        ".husky",
        ".github",
        ".cursor",
        ".gemini",
        ".agents",
        ".history",
        ".devcontainer",
        ".factory-plugin",
    )
    for d in dot_dirs:
        (tmp_path / d).mkdir()
        (tmp_path / d / "hook.py").write_text("def hidden_fn():\n    return 1\n", encoding="utf-8")

    (tmp_path / ".eslintrc.js").write_text("module.exports = {};\n", encoding="utf-8")
    (tmp_path / ".prettierrc.js").write_text("module.exports = {};\n", encoding="utf-8")

    (tmp_path / "src").mkdir()
    (tmp_path / "src" / "main.py").write_text("def run():\n    return 42\n", encoding="utf-8")
    (tmp_path / "src" / "index.ts").write_text("export function ok() { return 1; }\n", encoding="utf-8")

    res = discover_python_files(tmp_path)
    rel_paths = sorted(f.rel_path for f in res.files)
    assert rel_paths == ["src/index.ts", "src/main.py"]
    assert res.skipped == []
    assert res.skipped_hidden >= len(dot_dirs) + 2


def test_discover_skips_minified_and_bundle_files(tmp_path: Path) -> None:
    (tmp_path / "src").mkdir()
    (tmp_path / "src" / "app.min.js").write_text("function a(){return 1}\n", encoding="utf-8")
    (tmp_path / "src" / "vendor.bundle.js").write_text("var x=1;\n", encoding="utf-8")
    (tmp_path / "src" / "longline.js").write_text(
        "const data = '" + ("x" * 2500) + "';\n",
        encoding="utf-8",
    )
    (tmp_path / "src" / "clean.js").write_text(
        "export function greet() {\n  return 'hi';\n}\n",
        encoding="utf-8",
    )

    res = discover_python_files(tmp_path)
    assert [f.rel_path for f in res.files] == ["src/clean.js"]
    assert {s.path: s.reason for s in res.skipped} == {"src/longline.js": "minified"}
