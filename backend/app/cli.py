"""Command-line interface for indexing a local Python repository."""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

from app.graph_builder import index_repository


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="python -m app.cli",
        description="Trace-Twin-Coder repository indexer CLI.",
    )
    sub = parser.add_subparsers(dest="command", required=True)

    idx = sub.add_parser("index", help="Index a local Python repository into a graph JSON file.")
    idx.add_argument("path", help="Path to the local repository directory.")
    idx.add_argument("--out", required=True, help="Output JSON file path.")
    idx.add_argument("--name", default=None, help="Optional repository display name.")
    idx.add_argument("--pretty", action="store_true", help="Pretty-print JSON output.")
    return parser


def main(argv: list[str] | None = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)

    if args.command == "index":
        target = Path(args.path).resolve()
        if not target.is_dir():
            print(f"Error: '{args.path}' is not a directory.", file=sys.stderr)
            return 1

        graph = index_repository(target, repo_name=args.name, source="local")
        out_path = Path(args.out)
        out_path.parent.mkdir(parents=True, exist_ok=True)
        indent = 2 if args.pretty else None
        out_path.write_text(graph.model_dump_json(indent=indent), encoding="utf-8")
        s = graph.repo.stats
        print(
            f"Indexed {graph.repo.name}: {s.files} files, {s.functions} functions, "
            f"{s.call_edges} call_edges, {s.unresolved} unresolved, "
            f"{s.similar_pairs} similar_pairs ({s.index_seconds}s) -> {out_path}"
        )
        return 0

    return 1


if __name__ == "__main__":
    raise SystemExit(main())
