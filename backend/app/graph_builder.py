"""Assemble the full RepoGraph payload from parser and clone outputs."""

from __future__ import annotations

import time
from collections import Counter
from pathlib import Path, PurePosixPath
from typing import Literal, Optional

from app.clones import CloneDetectionResult, detect_clones
from app.models import (
    AggregateEdge,
    CallsEdge,
    GraphAggregates,
    GraphEdge,
    GraphNode,
    GraphPayload,
    RepoMetadata,
    RepoStats,
)
from app.parser.discovery import DiscoveryResult, discover_python_files
from app.parser.extract import ExtractedFile, extract_file
from app.parser.resolver import ResolutionResult, resolve_repository


def _folder_id_for_file(rel_path: str) -> str:
    parent = PurePosixPath(rel_path).parent
    return "dir:." if parent == PurePosixPath(".") else f"dir:{parent.as_posix()}"


def _build_folder_nodes(file_paths: list[str]) -> list[GraphNode]:
    """Create `dir:.` and all ancestor `dir:<path>` folder nodes."""
    seen: dict[str, GraphNode] = {
        "dir:.": GraphNode(
            id="dir:.",
            type="folder",
            name=".",
            parent=None,
            path=".",
        )
    }
    for rel_path in file_paths:
        parts = PurePosixPath(rel_path).parts[:-1]
        for idx in range(len(parts)):
            folder_path = "/".join(parts[: idx + 1])
            folder_id = f"dir:{folder_path}"
            if folder_id in seen:
                continue
            parent_id = "dir:." if idx == 0 else f"dir:{'/'.join(parts[:idx])}"
            seen[folder_id] = GraphNode(
                id=folder_id,
                type="folder",
                name=parts[idx],
                parent=parent_id,
                path=folder_path,
            )
    return [seen[k] for k in sorted(seen.keys())]


def _compute_aggregates(
    call_edges: list[CallsEdge],
    symbol_file_map: dict[str, str],
) -> GraphAggregates:
    """Roll up function-level call edges to file and folder edges, excluding self-loops."""
    file_counts: Counter[tuple[str, str]] = Counter()
    folder_counts: Counter[tuple[str, str]] = Counter()

    for edge in call_edges:
        src_file = symbol_file_map.get(edge.src)
        dst_file = symbol_file_map.get(edge.dst)
        if not src_file or not dst_file:
            continue
        if src_file != dst_file:
            file_counts[(src_file, dst_file)] += 1

        src_folder = _folder_id_for_file(src_file)
        dst_folder = _folder_id_for_file(dst_file)
        if src_folder != dst_folder:
            folder_counts[(src_folder, dst_folder)] += 1

    file_edges = [
        AggregateEdge(src=src, dst=dst, count=count)
        for (src, dst), count in sorted(file_counts.items())
    ]
    folder_edges = [
        AggregateEdge(src=src, dst=dst, count=count)
        for (src, dst), count in sorted(folder_counts.items())
    ]
    return GraphAggregates(folder_edges=folder_edges, file_edges=file_edges)


def assemble_graph(
    *,
    repo_name: str,
    source: Literal["github", "local", "demo"],
    discovery: DiscoveryResult,
    extracted_files: list[ExtractedFile],
    resolution: ResolutionResult,
    clones: CloneDetectionResult,
    index_seconds: float,
    url: Optional[str] = None,
    commit_sha: Optional[str] = None,
) -> GraphPayload:
    """Assemble a complete `GraphPayload` (`RepoGraph`) from pipeline outputs."""
    file_paths = [ef.file.rel_path for ef in extracted_files]
    nodes: list[GraphNode] = _build_folder_nodes(file_paths)

    symbol_file_map: dict[str, str] = {}
    function_count = 0

    for ef in extracted_files:
        rel_path = ef.file.rel_path
        nodes.append(
            GraphNode(
                id=rel_path,
                type="file",
                name=PurePosixPath(rel_path).name,
                parent=_folder_id_for_file(rel_path),
                path=rel_path,
                loc=ef.file.loc,
                is_test=ef.file.is_test,
            )
        )
        for sym in ef.symbols:
            symbol_file_map[sym.id] = sym.file_path
            if sym.type in ("function", "method"):
                function_count += 1
            nodes.append(
                GraphNode(
                    id=sym.id,
                    type=sym.type,
                    name=sym.name,
                    parent=sym.parent,
                    path=sym.file_path,
                    start_line=sym.start_line,
                    end_line=sym.end_line,
                    loc=sym.loc,
                    signature=sym.signature,
                    docstring=sym.docstring,
                    code=sym.code,
                    is_test=ef.file.is_test,
                )
            )

    for ext_id in sorted(resolution.external_nodes.keys()):
        nodes.append(resolution.external_nodes[ext_id])

    edges: list[GraphEdge] = [
        *resolution.import_edges,
        *resolution.call_edges,
        *clones.edges,
    ]

    aggregates = _compute_aggregates(resolution.call_edges, symbol_file_map)

    skipped_reasons = dict(Counter(s.reason for s in discovery.skipped))
    stats = RepoStats(
        files=len(extracted_files),
        functions=function_count,
        call_edges=len(resolution.call_edges),
        unresolved=len(resolution.unresolved),
        similar_pairs=len(clones.edges),
        index_seconds=round(index_seconds, 3),
        skipped_files=len(discovery.skipped),
        skipped_reasons=skipped_reasons,
        skipped_details=discovery.skipped,
        clone_truncated=clones.truncated,
        warnings=list(clones.warnings),
    )

    repo_meta = RepoMetadata(
        name=repo_name,
        source=source,
        url=url,
        commit_sha=commit_sha,
        stats=stats,
    )

    return GraphPayload(
        repo=repo_meta,
        nodes=nodes,
        edges=edges,
        unresolved=resolution.unresolved,
        aggregates=aggregates,
    )


def index_repository(
    repo_root: str | Path,
    *,
    repo_name: Optional[str] = None,
    source: Literal["github", "local", "demo"] = "local",
    url: Optional[str] = None,
    commit_sha: Optional[str] = None,
) -> GraphPayload:
    """Run discovery, AST extraction, resolution, and clone detection on `repo_root`."""
    t0 = time.perf_counter()
    root = Path(repo_root).resolve()
    name = repo_name or root.name

    discovery = discover_python_files(root)
    extracted = [extract_file(f) for f in discovery.files]
    resolution = resolve_repository(extracted)
    clones = detect_clones(extracted)
    elapsed = time.perf_counter() - t0

    return assemble_graph(
        repo_name=name,
        source=source,
        discovery=discovery,
        extracted_files=extracted,
        resolution=resolution,
        clones=clones,
        index_seconds=elapsed,
        url=url,
        commit_sha=commit_sha,
    )
