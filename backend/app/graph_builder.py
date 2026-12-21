"""Assemble the full RepoGraph payload from parser and clone outputs."""

from __future__ import annotations

import time
from collections import Counter
from collections.abc import Callable
from pathlib import Path, PurePosixPath
from typing import Literal, Optional

from app.clones import CloneDetectionResult, detect_clones
from app.config import (
    LARGE_REPO_CODE_CHARS,
    LARGE_REPO_CODE_LINES,
    LARGE_REPO_FILE_THRESHOLD,
    LARGE_REPO_MAX_UNRESOLVED,
    MAX_INDEXED_FILES,
)
from app.models import (
    AggregateEdge,
    CallsEdge,
    GraphAggregates,
    GraphEdge,
    GraphNode,
    GraphPayload,
    RepoMetadata,
    RepoStats,
    _cap_code_lines,
)
from app.parser.discovery import (
    DiscoveryResult,
    discover_from_preloaded,
    discover_python_files,
)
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
    extra_truncated: bool = False,
) -> GraphPayload:
    """Assemble a complete `GraphPayload` (`RepoGraph`) from pipeline outputs."""
    file_paths = [ef.file.rel_path for ef in extracted_files]
    nodes: list[GraphNode] = _build_folder_nodes(file_paths)

    is_large_repo = len(extracted_files) > LARGE_REPO_FILE_THRESHOLD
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
            code_val = sym.code
            sig_val = sym.signature
            doc_val = sym.docstring
            if is_large_repo:
                if code_val:
                    code_val = _cap_code_lines(code_val, LARGE_REPO_CODE_LINES)
                    if code_val and len(code_val) > LARGE_REPO_CODE_CHARS:
                        code_val = code_val[:LARGE_REPO_CODE_CHARS] + "\n..."
                if sig_val and len(sig_val) > 200:
                    sig_val = sig_val[:200] + "..."
                if doc_val and len(doc_val) > 200:
                    doc_val = doc_val[:200] + "..."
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
                    signature=sig_val,
                    docstring=doc_val,
                    code=code_val,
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

    unresolved_items = resolution.unresolved
    if is_large_repo and unresolved_items:
        priority = {"dynamic_call": 0, "ambiguous_attribute": 1, "unknown_receiver": 2}
        seen_unres: set[tuple[str, str, str]] = set()
        deduped_unres = []
        for u in unresolved_items:
            if not u.expr.strip():
                continue
            key = (u.function_id, u.expr, u.reason)
            if key not in seen_unres:
                seen_unres.add(key)
                deduped_unres.append(u)
        if len(deduped_unres) > LARGE_REPO_MAX_UNRESOLVED:
            deduped_unres.sort(key=lambda u: (priority.get(u.reason, 9), u.function_id, u.line))
            deduped_unres = deduped_unres[:LARGE_REPO_MAX_UNRESOLVED]
        unresolved_items = deduped_unres

    skipped_reasons = dict(Counter(s.reason for s in discovery.skipped))
    warnings = list(clones.warnings)
    if discovery.truncated or extra_truncated:
        warnings.append(
            f"Indexed up to {MAX_INDEXED_FILES} priority source files; remaining repository files omitted for speed."
        )
    stats = RepoStats(
        files=len(extracted_files),
        functions=function_count,
        call_edges=len(resolution.call_edges),
        unresolved=len(unresolved_items),
        similar_pairs=len(clones.edges),
        index_seconds=round(index_seconds, 3),
        skipped_files=len(discovery.skipped),
        skipped_reasons=skipped_reasons,
        skipped_details=discovery.skipped,
        clone_truncated=clones.truncated,
        warnings=warnings,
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
        unresolved=unresolved_items,
        aggregates=aggregates,
    )


def index_repository(
    repo_root: str | Path,
    *,
    repo_name: Optional[str] = None,
    source: Literal["github", "local", "demo"] = "local",
    url: Optional[str] = None,
    commit_sha: Optional[str] = None,
    progress_callback: Optional[Callable[[str], None]] = None,
    timings_out: Optional[dict[str, float]] = None,
    extra_truncated: bool = False,
    preloaded_files: Optional[tuple[tuple[str, str, str, bool], ...]] = None,
) -> GraphPayload:
    """Run discovery, AST extraction, resolution, and clone detection on `repo_root`."""
    t0 = time.perf_counter()
    root = Path(repo_root).resolve()
    name = repo_name or root.name

    t_disc_start = time.perf_counter()
    if preloaded_files:
        discovery = discover_from_preloaded(
            root, preloaded_files, truncated=extra_truncated
        )
    else:
        discovery = discover_python_files(root)
    t_disc = time.perf_counter() - t_disc_start

    total_files = len(discovery.files)
    t_ext_start = time.perf_counter()
    extracted: list[ExtractedFile] = []
    if progress_callback is not None:
        progress_callback(f"Parsing files (0 / {total_files})...")
    for idx, f in enumerate(discovery.files, start=1):
        extracted.append(extract_file(f))
        if progress_callback is not None and (idx % 40 == 0 or idx == total_files):
            progress_callback(f"Parsing files ({idx} / {total_files})...")
    t_ext = time.perf_counter() - t_ext_start

    if progress_callback is not None:
        progress_callback("Resolving calls...")
    t_res_start = time.perf_counter()
    resolution = resolve_repository(extracted)
    t_res = time.perf_counter() - t_res_start

    if progress_callback is not None:
        progress_callback("Detecting clones...")
    t_clone_start = time.perf_counter()
    clones = detect_clones(extracted)
    t_clone = time.perf_counter() - t_clone_start

    if progress_callback is not None:
        progress_callback("Building graph...")
    t_build_start = time.perf_counter()
    elapsed_so_far = time.perf_counter() - t0
    payload = assemble_graph(
        repo_name=name,
        source=source,
        discovery=discovery,
        extracted_files=extracted,
        resolution=resolution,
        clones=clones,
        index_seconds=elapsed_so_far,
        url=url,
        commit_sha=commit_sha,
        extra_truncated=extra_truncated,
    )
    t_build = time.perf_counter() - t_build_start
    payload.repo.stats.index_seconds = round(time.perf_counter() - t0, 3)

    if timings_out is not None:
        timings_out["discover"] = t_disc
        timings_out["extract"] = t_ext
        timings_out["resolve"] = t_res
        timings_out["clones"] = t_clone
        timings_out["build"] = t_build
        timings_out["files"] = float(total_files)

    return payload
