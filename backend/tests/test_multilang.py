"""Tests for 11-language support and .mjs/.cjs/@/ alias resolution."""

from __future__ import annotations

import sys
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.graph_builder import index_repository
from app.parser.discovery import discover_source_files


def test_js_ts_mjs_cjs_and_at_alias_resolution(tmp_path: Path) -> None:
    (tmp_path / "src" / "lib").mkdir(parents=True)
    (tmp_path / "src" / "lib" / "math.mjs").write_text(
        "export function add(a, b) {\n"
        "  return a + b;\n"
        "}\n",
        encoding="utf-8",
    )
    (tmp_path / "src" / "app.ts").write_text(
        "import { add } from '@/lib/math';\n\n"
        "export function compute() {\n"
        "  return add(1, 2);\n"
        "}\n",
        encoding="utf-8",
    )

    graph = index_repository(tmp_path)
    imports = {(e.src, e.dst) for e in graph.edges if e.type == "imports"}
    assert ("src/app.ts", "src/lib/math.mjs") in imports

    calls = {(e.src, e.dst, e.confidence) for e in graph.edges if e.type == "calls"}
    assert ("src/app.ts::compute", "src/lib/math.mjs::add", "certain") in calls


def test_go_repo_indexing_and_clones(tmp_path: Path) -> None:
    (tmp_path / "target").mkdir()
    (tmp_path / "target" / "ignored.go").write_text("package main\n", encoding="utf-8")

    (tmp_path / "pricing").mkdir()
    (tmp_path / "pricing" / "calc.go").write_text(
        'package pricing\n\n'
        'func SumPositive(items []int) int {\n'
        '    total := 0\n'
        '    for _, n := range items {\n'
        '        if n > 0 {\n'
        '            total += n\n'
        '        }\n'
        '    }\n'
        '    return total\n'
        '}\n',
        encoding="utf-8",
    )
    (tmp_path / "main.go").write_text(
        'package main\n\n'
        'import (\n'
        '    "fmt"\n'
        '    "myrepo/pricing"\n'
        ')\n\n'
        'func AddPositives(values []int) int {\n'
        '    acc := 0\n'
        '    for _, v := range values {\n'
        '        if v > 0 {\n'
        '            acc += v\n'
        '        }\n'
        '    }\n'
        '    return acc\n'
        '}\n\n'
        'func main() {\n'
        '    res := pricing.SumPositive([]int{1, -2, 3})\n'
        '    fmt.Println(res)\n'
        '}\n',
        encoding="utf-8",
    )

    graph = index_repository(tmp_path)
    assert graph.repo.stats.files == 2

    imports = {(e.src, e.dst) for e in graph.edges if e.type == "imports"}
    assert ("main.go", "pricing/calc.go") in imports
    assert ("main.go", "ext::fmt") in imports

    calls = {(e.src, e.dst) for e in graph.edges if e.type == "calls"}
    assert ("main.go::main", "pricing/calc.go::SumPositive") in calls

    similar = {tuple(sorted((e.src, e.dst))) for e in graph.edges if e.type == "similar"}
    assert tuple(sorted(("main.go::AddPositives", "pricing/calc.go::SumPositive"))) in similar


def test_java_and_remaining_languages_smoke(tmp_path: Path) -> None:
    (tmp_path / "com" / "shop").mkdir(parents=True)
    (tmp_path / "com" / "shop" / "Pricing.java").write_text(
        "package com.shop;\n\n"
        "public class Pricing {\n"
        "    public int total(int a, int b) {\n"
        "        return a + b;\n"
        "    }\n"
        "}\n",
        encoding="utf-8",
    )
    (tmp_path / "App.java").write_text(
        "import com.shop.Pricing;\n"
        "import java.util.List;\n\n"
        "public class App {\n"
        "    public int run(Pricing p) {\n"
        "        return p.total(1, 2);\n"
        "    }\n"
        "}\n",
        encoding="utf-8",
    )

    (tmp_path / "helper.hpp").write_text("int add_one(int x) { return x + 1; }\n", encoding="utf-8")
    (tmp_path / "main.cpp").write_text(
        '#include "helper.hpp"\n#include <iostream>\nint main() { return add_one(5); }\n',
        encoding="utf-8",
    )
    (tmp_path / "util.c").write_text("int square(int x) { return x * x; }\n", encoding="utf-8")
    (tmp_path / "Program.cs").write_text(
        "using System;\nclass Program { static void Main() { Console.WriteLine(1); } }\n",
        encoding="utf-8",
    )
    (tmp_path / "src").mkdir()
    (tmp_path / "src" / "lib.rs").write_text("pub fn helper() -> i32 { 42 }\n", encoding="utf-8")
    (tmp_path / "index.php").write_text("<?php\nfunction greet() { return 'hi'; }\n", encoding="utf-8")
    (tmp_path / "app.rb").write_text(
        "require_relative './helper'\ndef run\n  puts 'ok'\nend\n",
        encoding="utf-8",
    )
    (tmp_path / "helper.rb").write_text("def rb_help\n  1\nend\n", encoding="utf-8")

    disc = discover_source_files(tmp_path)
    langs = {f.language for f in disc.files}
    assert {"java", "cpp", "c", "c_sharp", "rust", "php", "ruby"}.issubset(langs)

    graph = index_repository(tmp_path)
    imports = {(e.src, e.dst) for e in graph.edges if e.type == "imports"}
    assert ("App.java", "com/shop/Pricing.java") in imports
    assert ("App.java", "ext::java.util.List") in imports
    assert ("main.cpp", "helper.hpp") in imports
    assert ("app.rb", "helper.rb") in imports

    calls = {(e.src, e.dst) for e in graph.edges if e.type == "calls"}
    assert ("App.java::App.run", "com/shop/Pricing.java::Pricing.total") in calls
    assert ("main.cpp::main", "helper.hpp::add_one") in calls
