"""Tests for clone detection, graph assembly, and CLI indexing."""

from __future__ import annotations

import json
import subprocess
import sys
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.clones import build_refactor_hint, detect_clones
from app.graph_builder import index_repository
from app.models import GraphPayload
from app.parser.discovery import discover_python_files
from app.parser.extract import extract_file

FIXTURES_DIR = Path(__file__).resolve().parent / "fixtures"
SAMPLE_SHOP = FIXTURES_DIR / "sample_shop"


def test_sample_shop_clones_match_ground_truth() -> None:
    gt = json.loads((FIXTURES_DIR / "clone_pairs.json").read_text(encoding="utf-8"))
    extracted = [extract_file(f) for f in discover_python_files(SAMPLE_SHOP).files]
    result = detect_clones(extracted)

    pair_map: dict[tuple[str, str], tuple[str, float]] = {}
    for edge in result.edges:
        pair = tuple(sorted((edge.src, edge.dst)))
        pair_map[pair] = (edge.clone_type, edge.similarity)

    for exp in gt["similar_pairs"]:
        pair = tuple(sorted((exp["src"], exp["dst"])))
        assert pair in pair_map, f"Missing expected clone pair: {pair}"
        clone_type, sim = pair_map[pair]
        assert clone_type == exp["clone_type"]
        assert sim >= exp["min_similarity"]

    for non in gt["non_clones"]:
        pair = tuple(sorted((non["src"], non["dst"])))
        assert pair not in pair_map, f"Unexpected clone pair: {pair}"


def test_exact_near_trivial_and_test_filtering(tmp_path: Path) -> None:
    (tmp_path / "a.py").write_text(
        "class Box:\n"
        "    def __init__(self, value):\n"
        "        self._value = value\n"
        "    def get_value(self):\n"
        "        return self._value\n"
        "    def set_value(self, value):\n"
        "        self._value = value\n\n"
        "def sum_positive(nums):\n"
        '    """Docstring ignored."""\n'
        "    total = 0\n"
        "    for n in nums:\n"
        "        if n > 0:\n"
        "            total += n\n"
        "    return total\n",
        encoding="utf-8",
    )
    (tmp_path / "b.py").write_text(
        "class OtherBox:\n"
        "    def get_value(self):\n"
        "        return self._value\n"
        "    def set_value(self, value):\n"
        "        self._value = value\n\n"
        "def add_positives(values):\n"
        "    # comment ignored\n"
        "    acc = 0\n"
        "    for v in values:\n"
        "        if v > 0:\n"
        "            acc += v\n"
        "    return acc\n",
        encoding="utf-8",
    )
    (tmp_path / "test_a.py").write_text(
        "def test_sum_positive():\n"
        "    total = 0\n"
        "    for n in [1, 2]:\n"
        "        if n > 0:\n"
        "            total += n\n"
        "    return total\n",
        encoding="utf-8",
    )

    extracted = [extract_file(f) for f in discover_python_files(tmp_path).files]
    result = detect_clones(extracted)

    pairs = {tuple(sorted((e.src, e.dst))): e for e in result.edges}
    assert ("a.py::sum_positive", "b.py::add_positives") in pairs
    assert pairs[("a.py::sum_positive", "b.py::add_positives")].clone_type == "exact"
    assert pairs[("a.py::sum_positive", "b.py::add_positives")].similarity == 1.0

    # Trivial getters/setters and test functions must not appear
    all_ids = {e.src for e in result.edges} | {e.dst for e in result.edges}
    assert not any("get_value" in i or "set_value" in i or "test_" in i for i in all_ids)


def test_truncation_and_refactor_hint(tmp_path: Path) -> None:
    fn_template = (
        "def fn_{i}(items):\n"
        "    total = 0\n"
        "    for x in items:\n"
        "        if x > 0:\n"
        "            total += x\n"
        "    return total\n\n"
    )
    (tmp_path / "many.py").write_text("".join(fn_template.format(i=i) for i in range(4)), encoding="utf-8")
    extracted = [extract_file(f) for f in discover_python_files(tmp_path).files]
    result = detect_clones(extracted, max_functions=2)

    assert result.truncated is True
    assert result.eligible_count == 2
    assert len(result.warnings) == 1

    hint = build_refactor_hint(
        ["pkg/sub/a.py::f1", "pkg/sub/b.py::f2"],
        0.92,
    )
    assert "92%" in hint
    assert "pkg/sub" in hint


def test_graph_builder_and_cli_on_sample_shop(tmp_path: Path) -> None:
    out_file = tmp_path / "sample_shop_graph.json"
    proc = subprocess.run(
        [
            sys.executable,
            "-m",
            "app.cli",
            "index",
            str(SAMPLE_SHOP),
            "--out",
            str(out_file),
            "--pretty",
        ],
        cwd=str(BACKEND_DIR),
        capture_output=True,
        text=True,
        check=False,
    )
    assert proc.returncode == 0, proc.stderr
    assert out_file.is_file()

    payload = GraphPayload.model_validate_json(out_file.read_text(encoding="utf-8"))
    assert payload.repo.name == "sample_shop"
    assert payload.repo.stats.files == 8
    assert payload.repo.stats.similar_pairs >= 2
    assert payload.repo.stats.unresolved == 1

    node_ids = {n.id for n in payload.nodes}
    assert {"dir:.", "dir:models", "dir:services", "dir:utils"}.issubset(node_ids)

    # No self-loops in file or folder aggregates
    assert all(e.src != e.dst for e in payload.aggregates.file_edges)
    assert all(e.src != e.dst for e in payload.aggregates.folder_edges)

    # Direct graph_builder call agrees with CLI output
    direct = index_repository(SAMPLE_SHOP)
    assert direct.repo.stats.files == payload.repo.stats.files
    assert direct.repo.stats.functions == payload.repo.stats.functions


def test_clones_time_budget_returns_gracefully(tmp_path: Path) -> None:
    fn = (
        "def fn_{i}(items):\n"
        "    total = 0\n"
        "    for x in items:\n"
        "        if x > {i}:\n"
        "            total += x\n"
        "    return total\n\n"
    )
    (tmp_path / "m.py").write_text("".join(fn.format(i=i) for i in range(6)), encoding="utf-8")
    extracted = [extract_file(f) for f in discover_python_files(tmp_path).files]
    res = detect_clones(extracted, time_budget_seconds=0.0)
    assert res.eligible_count == 6
    assert any("time budget" in w.lower() for w in res.warnings)
