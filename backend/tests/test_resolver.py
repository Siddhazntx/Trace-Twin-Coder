"""Tests for module map construction and import/call resolution."""

from __future__ import annotations

import json
import sys
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.parser.discovery import discover_python_files
from app.parser.extract import extract_file
from app.parser.resolver import build_module_map, resolve_repository

FIXTURES_DIR = Path(__file__).resolve().parent / "fixtures"
SAMPLE_SHOP = FIXTURES_DIR / "sample_shop"


def test_sample_shop_matches_expected_edges() -> None:
    expected = json.loads((FIXTURES_DIR / "expected_edges.json").read_text(encoding="utf-8"))

    discovery = discover_python_files(SAMPLE_SHOP)
    extracted = [extract_file(f) for f in discovery.files]
    resolved = resolve_repository(extracted)

    actual_imports = {(e.src, e.dst, e.line) for e in resolved.import_edges}
    for exp in expected["imports"]:
        assert (exp["src"], exp["dst"], exp["line"]) in actual_imports

    actual_calls = {(e.src, e.dst, e.confidence, e.line) for e in resolved.call_edges}
    for exp in expected["calls"]:
        assert (exp["src"], exp["dst"], exp["confidence"], exp["line"]) in actual_calls

    actual_unresolved = {(u.function_id, u.expr, u.line, u.reason) for u in resolved.unresolved}
    expected_unresolved = {
        (u["function_id"], u["expr"], u["line"], u["reason"]) for u in expected["unresolved"]
    }
    assert actual_unresolved == expected_unresolved


def test_module_map_supports_src_prefix_and_init(tmp_path: Path) -> None:
    (tmp_path / "src" / "pkg").mkdir(parents=True)
    (tmp_path / "src" / "pkg" / "__init__.py").write_text("", encoding="utf-8")
    (tmp_path / "src" / "pkg" / "core.py").write_text("def run():\n    pass\n", encoding="utf-8")

    extracted = [extract_file(f) for f in discover_python_files(tmp_path).files]
    mod_map = build_module_map(extracted)

    assert mod_map["pkg"] == "src/pkg/__init__.py"
    assert mod_map["pkg.core"] == "src/pkg/core.py"


def test_duplicates_cycles_wildcard_and_external_nodes(tmp_path: Path) -> None:
    (tmp_path / "a.py").write_text(
        "import requests\n"
        "from b import ping\n\n"
        "def helper():\n"
        "    return 1\n\n"
        "def caller(obj):\n"
        "    requests.get('https://example.com')\n"
        "    ping()\n"
        "    obj.unique_method()\n"
        "    obj.shared_method()\n"
        "    return len([1, 2])\n",
        encoding="utf-8",
    )
    (tmp_path / "b.py").write_text(
        "from a import *\n\n"
        "def ping():\n"
        "    return helper()\n\n"
        "class Alpha:\n"
        "    def unique_method(self):\n"
        "        pass\n"
        "    def shared_method(self):\n"
        "        pass\n\n"
        "class Beta:\n"
        "    def shared_method(self):\n"
        "        pass\n",
        encoding="utf-8",
    )

    extracted = [extract_file(f) for f in discover_python_files(tmp_path).files]
    resolved = resolve_repository(extracted)

    assert "ext::requests" in resolved.external_nodes
    assert "ext::requests.get" in resolved.external_nodes

    calls = {(e.src, e.dst, e.confidence) for e in resolved.call_edges}
    assert ("a.py::caller", "ext::requests.get", "certain") in calls
    assert ("a.py::caller", "b.py::ping", "certain") in calls
    assert ("a.py::caller", "b.py::Alpha.unique_method", "possible") in calls

    # Builtin len(...) is ignored, not logged as unresolved
    unresolved = {(u.function_id, u.expr, u.reason) for u in resolved.unresolved}
    assert ("a.py::caller", "obj.shared_method()", "ambiguous_attribute") in unresolved
    # Wildcard import `from a import *` leaves `helper()` unresolved rather than guessing
    assert ("b.py::ping", "helper()", "unknown_receiver") in unresolved
    assert not any("len(" in u.expr for u in resolved.unresolved)
