"""Exact and near-miss code clone detection using normalized token shingles."""

from __future__ import annotations

import ast
import fnmatch
import hashlib
import io
import keyword
import textwrap
import time
import tokenize
from collections import Counter, defaultdict
from dataclasses import dataclass, field
from pathlib import PurePosixPath
from typing import Optional

from app.config import (
    CLONE_SHINGLE_SIZE,
    CLONE_TIME_BUDGET_SECONDS,
    GENERATED_OR_VENDOR_PATTERNS,
    HOSTED_MAX_CLONE_FUNCTIONS,
    MAX_CLONE_CANDIDATES_PER_FN,
    MAX_SHINGLE_FREQ,
    MIN_CLONE_BODY_LINES,
    MIN_CLONE_TOKENS,
    NEAR_CLONE_EMIT_THRESHOLD,
)
from app.models import SimilarEdge
from app.parser.extract import ExtractedFile, ExtractedSymbol


@dataclass
class CloneDetectionResult:
    """Output of clone detection across eligible repository functions."""

    edges: list[SimilarEdge] = field(default_factory=list)
    eligible_count: int = 0
    truncated: bool = False
    warnings: list[str] = field(default_factory=list)


def _is_generated_or_vendor(rel_path: str) -> bool:
    name = PurePosixPath(rel_path).name
    for pat in GENERATED_OR_VENDOR_PATTERNS:
        if fnmatch.fnmatch(rel_path, pat) or fnmatch.fnmatch(name, pat):
            return True
    return False


def _is_dunder(name: str) -> bool:
    return len(name) > 4 and name.startswith("__") and name.endswith("__")


def _extract_fn_ast_and_body(
    code: str,
) -> tuple[Optional[ast.FunctionDef | ast.AsyncFunctionDef], list[ast.stmt], Optional[tuple[int, int, int, int]]]:
    """Parse a function snippet and return its AST node, non-docstring body, and docstring span."""
    dedented = textwrap.dedent(code)
    try:
        mod = ast.parse(dedented)
    except SyntaxError:
        return None, [], None
    if not mod.body or not isinstance(mod.body[0], (ast.FunctionDef, ast.AsyncFunctionDef)):
        return None, [], None

    fn_node = mod.body[0]
    body = list(fn_node.body)
    doc_span: Optional[tuple[int, int, int, int]] = None
    if (
        body
        and isinstance(body[0], ast.Expr)
        and isinstance(body[0].value, ast.Constant)
        and isinstance(body[0].value.value, str)
    ):
        doc_node = body[0].value
        doc_span = (
            doc_node.lineno,
            doc_node.col_offset,
            doc_node.end_lineno or doc_node.lineno,
            doc_node.end_col_offset or doc_node.col_offset,
        )
        body = body[1:]
    return fn_node, body, doc_span


def _is_trivial_getter_or_setter(body: list[ast.stmt]) -> bool:
    """Return True if the function body is just `return self.x` or `self.x = y`."""
    if len(body) != 1:
        return False
    stmt = body[0]
    if isinstance(stmt, ast.Return) and isinstance(stmt.value, ast.Attribute):
        if isinstance(stmt.value.value, ast.Name) and stmt.value.value.id == "self":
            return True
    if isinstance(stmt, ast.Assign) and len(stmt.targets) == 1:
        target = stmt.targets[0]
        if (
            isinstance(target, ast.Attribute)
            and isinstance(target.value, ast.Name)
            and target.value.id == "self"
            and isinstance(stmt.value, ast.Name)
        ):
            return True
    return False


def _body_line_count(body: list[ast.stmt]) -> int:
    if not body:
        return 0
    start = body[0].lineno
    end = max((s.end_lineno or s.lineno) for s in body)
    return max(0, end - start + 1)


def _in_span(pos: tuple[int, int], span: Optional[tuple[int, int, int, int]]) -> bool:
    if span is None:
        return False
    line, col = pos
    s_line, s_col, e_line, e_col = span
    return (s_line, s_col) <= (line, col) <= (e_line, e_col)


def normalize_function_tokens(code: str) -> Optional[list[str]]:
    """Normalize a function's source into Type-2 tokens, returning None if ineligible."""
    fn_node, body, doc_span = _extract_fn_ast_and_body(code)
    if fn_node is None:
        return None
    if _is_trivial_getter_or_setter(body):
        return None
    if _body_line_count(body) < MIN_CLONE_BODY_LINES:
        return None

    dedented = textwrap.dedent(code)
    tokens: list[str] = []
    skip_types = {
        tokenize.COMMENT,
        tokenize.NL,
        tokenize.NEWLINE,
        tokenize.INDENT,
        tokenize.DEDENT,
        tokenize.ENCODING,
        tokenize.ENDMARKER,
    }
    if hasattr(tokenize, "TYPE_COMMENT"):
        skip_types.add(tokenize.TYPE_COMMENT)

    try:
        gen = tokenize.generate_tokens(io.StringIO(dedented).readline)
        for tok in gen:
            if tok.type in skip_types:
                continue
            if tok.type == tokenize.STRING and _in_span(tok.start, doc_span):
                continue
            if tok.type == tokenize.NAME:
                tokens.append(tok.string if keyword.iskeyword(tok.string) else "ID")
            elif tok.type == tokenize.STRING:
                tokens.append("STR")
            elif tok.type == tokenize.NUMBER:
                tokens.append("NUM")
            else:
                tokens.append(tok.string)
    except tokenize.TokenError:
        return None

    if len(tokens) < MIN_CLONE_TOKENS:
        return None
    return tokens


def normalize_js_ts_tokens(code: str, language: str) -> Optional[list[str]]:
    """Normalize a JS/JSX/TS/TSX function snippet using Tree-sitter leaf nodes."""
    from app.parser.js_ts_extract import get_ts_parser

    dedented = textwrap.dedent(code)
    non_empty_lines = [
        ln for ln in dedented.splitlines()[1:] if ln.strip() and not ln.strip().startswith("//")
    ]
    if len(non_empty_lines) < MIN_CLONE_BODY_LINES:
        return None

    src_bytes = dedented.encode("utf-8")
    parser = get_ts_parser(language)
    tree = parser.parse(src_bytes)  # type: ignore[attr-defined]
    tokens: list[str] = []

    def walk_leaves(node) -> None:
        ntype = node.type
        if ntype in ("comment", "line_comment", "block_comment", "type_annotation"):
            return
        if ntype in (
            "string",
            "template_string",
            "string_literal",
            "interpreted_string_literal",
            "raw_string_literal",
            "char_literal",
        ):
            tokens.append("STR")
            return
        if ntype in (
            "number",
            "number_literal",
            "integer_literal",
            "float_literal",
            "decimal_integer_literal",
            "real_literal",
        ):
            tokens.append("NUM")
            return
        if ntype in (
            "identifier",
            "property_identifier",
            "shorthand_property_identifier",
            "type_identifier",
            "field_identifier",
        ):
            tokens.append("ID")
            return
        if node.child_count == 0:
            text = src_bytes[node.start_byte : node.end_byte].decode("utf-8", errors="replace").strip()
            if text:
                tokens.append(text)
            return
        for child in node.children:
            walk_leaves(child)

    walk_leaves(tree.root_node)
    while tokens and tokens[0] in ("export", "default"):
        tokens.pop(0)
    if len(tokens) < MIN_CLONE_TOKENS:
        return None
    return tokens


def _make_shingles(tokens: list[str], k: int) -> set[tuple[str, ...]]:
    if len(tokens) < k:
        return {tuple(tokens)}
    return {tuple(tokens[i : i + k]) for i in range(len(tokens) - k + 1)}


def detect_clones(
    extracted_files: list[ExtractedFile],
    *,
    min_similarity: float = NEAR_CLONE_EMIT_THRESHOLD,
    shingle_size: int = CLONE_SHINGLE_SIZE,
    max_functions: int = HOSTED_MAX_CLONE_FUNCTIONS,
    max_shingle_freq: int = MAX_SHINGLE_FREQ,
    max_candidates_per_fn: int = MAX_CLONE_CANDIDATES_PER_FN,
    time_budget_seconds: float = CLONE_TIME_BUDGET_SECONDS,
) -> CloneDetectionResult:
    """Detect exact and near-miss clones across eligible functions in `extracted_files`."""
    t_start = time.monotonic()
    candidates: list[tuple[ExtractedSymbol, list[str]]] = []

    for ef in extracted_files:
        if ef.file.is_test or _is_generated_or_vendor(ef.file.rel_path):
            continue
        for sym in ef.symbols:
            if sym.type not in ("function", "method"):
                continue
            if _is_dunder(sym.name):
                continue
            if ef.file.language == "python":
                norm_tokens = normalize_function_tokens(sym.code)
            else:
                norm_tokens = normalize_js_ts_tokens(sym.code, ef.file.language)
            if norm_tokens is not None:
                candidates.append((sym, norm_tokens))

    truncated = False
    warnings: list[str] = []
    if len(candidates) > max_functions:
        truncated = True
        warnings.append(
            f"Clone detection truncated from {len(candidates)} to {max_functions} eligible functions."
        )
        candidates = candidates[:max_functions]

    # Exact clone detection via SHA-256 of normalized token sequence
    hash_groups: dict[str, list[str]] = defaultdict(list)
    shingles_by_id: dict[str, set[tuple[str, ...]]] = {}
    for sym, tokens in candidates:
        digest = hashlib.sha256("\x00".join(tokens).encode("utf-8")).hexdigest()
        hash_groups[digest].append(sym.id)
        shingles_by_id[sym.id] = _make_shingles(tokens, shingle_size)

    edges: list[SimilarEdge] = []
    exact_pairs: set[tuple[str, str]] = set()

    for ids in hash_groups.values():
        if len(ids) < 2:
            continue
        sorted_ids = sorted(ids)
        for i in range(len(sorted_ids)):
            for j in range(i + 1, len(sorted_ids)):
                pair = (sorted_ids[i], sorted_ids[j])
                exact_pairs.add(pair)
                edges.append(
                    SimilarEdge(
                        src=pair[0],
                        dst=pair[1],
                        similarity=1.0,
                        clone_type="exact",
                    )
                )

    # Near-miss clone detection via bounded inverted shingle index
    shingle_index: dict[tuple[str, ...], list[str]] = defaultdict(list)
    for fn_id, shingles in shingles_by_id.items():
        for sh in shingles:
            shingle_index[sh].append(fn_id)

    candidate_pairs: set[tuple[str, str]] = set()
    budget_exceeded = False

    for fn_id, shingles in shingles_by_id.items():
        if time.monotonic() - t_start >= time_budget_seconds:
            budget_exceeded = True
            break
        peer_hits: Counter[str] = Counter()
        for sh in shingles:
            bucket = shingle_index[sh]
            # Skip ultra-common shingles whose posting list exceeds MAX_SHINGLE_FREQ
            if len(bucket) > max_shingle_freq:
                continue
            for other_id in bucket:
                if other_id != fn_id:
                    peer_hits[other_id] += 1
        for other_id, _hits in peer_hits.most_common(max_candidates_per_fn):
            pair = (fn_id, other_id) if fn_id < other_id else (other_id, fn_id)
            if pair not in exact_pairs:
                candidate_pairs.add(pair)

    if not budget_exceeded:
        for src_id, dst_id in sorted(candidate_pairs):
            if time.monotonic() - t_start >= time_budget_seconds:
                budget_exceeded = True
                break
            sh_a = shingles_by_id[src_id]
            sh_b = shingles_by_id[dst_id]
            union_len = len(sh_a | sh_b)
            if union_len == 0:
                continue
            jaccard = len(sh_a & sh_b) / union_len
            if jaccard >= min_similarity:
                edges.append(
                    SimilarEdge(
                        src=src_id,
                        dst=dst_id,
                        similarity=round(jaccard, 4),
                        clone_type="near",
                    )
                )

    if budget_exceeded:
        warnings.append(
            f"Near-clone scanning hit {time_budget_seconds:.1f}s time budget; partial near-clones returned."
        )

    return CloneDetectionResult(
        edges=edges,
        eligible_count=len(candidates),
        truncated=truncated,
        warnings=warnings,
    )


def build_refactor_hint(function_ids: list[str], similarity: float) -> str:
    """Return a human-readable refactor suggestion pointing to the nearest common folder."""
    if not function_ids:
        return ""
    folder_parts_list = [
        PurePosixPath(fid.split("::", 1)[0]).parts[:-1] for fid in function_ids
    ]
    common: list[str] = []
    for group in zip(*folder_parts_list):
        if len(set(group)) == 1:
            common.append(group[0])
        else:
            break
    target_folder = "/".join(common) if common else "the repository root"
    pct = round(similarity * 100)
    return (
        f"These {len(function_ids)} functions are {pct}% similar. "
        f"Consider extracting a shared helper into {target_folder}."
    )
