"""Tests for JS/JSX/TS/TSX discovery, Tree-sitter extraction, resolution, and clones."""

from __future__ import annotations

import sys
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.graph_builder import index_repository
from app.parser.discovery import discover_source_files


def test_js_ts_discovery_ignores_and_test_flags(tmp_path: Path) -> None:
    for d in ("node_modules", "dist", ".next", ".vite", "coverage"):
        (tmp_path / d).mkdir()
        (tmp_path / d / "ignored.ts").write_text("export const x = 1;\n", encoding="utf-8")

    (tmp_path / "src").mkdir()
    (tmp_path / "src" / "app.tsx").write_text("export function App() { return null; }\n", encoding="utf-8")
    (tmp_path / "src" / "app.test.tsx").write_text("test('ok', () => {});\n", encoding="utf-8")
    (tmp_path / "src" / "util.spec.js").write_text("it('ok', () => {});\n", encoding="utf-8")
    (tmp_path / "__tests__").mkdir()
    (tmp_path / "__tests__" / "helper.ts").write_text("export const a = 1;\n", encoding="utf-8")

    res = discover_source_files(tmp_path)
    by_path = {f.rel_path: f for f in res.files}

    assert set(by_path.keys()) == {
        "src/app.tsx",
        "src/app.test.tsx",
        "src/util.spec.js",
        "__tests__/helper.ts",
    }
    assert by_path["src/app.tsx"].language == "tsx"
    assert by_path["src/app.tsx"].is_test is False
    assert by_path["src/app.test.tsx"].is_test is True
    assert by_path["src/util.spec.js"].is_test is True
    assert by_path["__tests__/helper.ts"].is_test is True


def test_js_ts_full_indexing_imports_calls_and_clones(tmp_path: Path) -> None:
    (tmp_path / "src" / "utils").mkdir(parents=True)
    (tmp_path / "src" / "utils" / "index.ts").write_text(
        "export function sumPositive(items: number[]): number {\n"
        "  // sum positive numbers\n"
        "  let total = 0;\n"
        "  for (const n of items) {\n"
        "    if (n > 0) {\n"
        "      total += n;\n"
        "    }\n"
        "  }\n"
        "  return total;\n"
        "}\n",
        encoding="utf-8",
    )

    (tmp_path / "src" / "billing.js").write_text(
        "const { sumPositive } = require('./utils');\n\n"
        "function addPositives(values) {\n"
        "  let acc = 0;\n"
        "  for (const v of values) {\n"
        "    if (v > 0) {\n"
        "      acc += v;\n"
        "    }\n"
        "  }\n"
        "  return acc;\n"
        "}\n\n"
        "class InvoiceService {\n"
        "  compute(items) {\n"
        "    return this.finalize(sumPositive(items));\n"
        "  }\n"
        "  finalize(amount) {\n"
        "    return Math.round(amount * 100) / 100;\n"
        "  }\n"
        "}\n",
        encoding="utf-8",
    )

    (tmp_path / "src" / "App.tsx").write_text(
        "import React from 'react';\n"
        "import { sumPositive } from './utils';\n\n"
        "export const Dashboard = (nums: number[]) => {\n"
        "  const total = sumPositive(nums);\n"
        "  console.log(total);\n"
        "  return total;\n"
        "};\n",
        encoding="utf-8",
    )

    graph = index_repository(tmp_path)
    assert graph.repo.stats.files == 3

    node_ids = {n.id for n in graph.nodes}
    assert "ext::react" in node_ids
    assert "src/App.tsx::Dashboard" in node_ids
    assert "src/billing.js::InvoiceService.compute" in node_ids
    assert "src/utils/index.ts::sumPositive" in node_ids

    imports = {(e.src, e.dst) for e in graph.edges if e.type == "imports"}
    assert ("src/App.tsx", "ext::react") in imports
    assert ("src/App.tsx", "src/utils/index.ts") in imports
    assert ("src/billing.js", "src/utils/index.ts") in imports

    calls = {(e.src, e.dst, e.confidence) for e in graph.edges if e.type == "calls"}
    assert ("src/App.tsx::Dashboard", "src/utils/index.ts::sumPositive", "certain") in calls
    assert ("src/billing.js::InvoiceService.compute", "src/utils/index.ts::sumPositive", "certain") in calls
    assert ("src/billing.js::InvoiceService.compute", "src/billing.js::InvoiceService.finalize", "certain") in calls

    similar = {
        (tuple(sorted((e.src, e.dst))), e.clone_type, e.similarity)
        for e in graph.edges
        if e.type == "similar"
    }
    expected_pair = tuple(sorted(("src/billing.js::addPositives", "src/utils/index.ts::sumPositive")))
    assert any(pair == expected_pair and ctype == "exact" and sim == 1.0 for pair, ctype, sim in similar)
