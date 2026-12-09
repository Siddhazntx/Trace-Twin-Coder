"""Single-pass AST extraction of symbols, imports, and call sites."""

from __future__ import annotations

import ast
from dataclasses import dataclass, field
from typing import Literal, Optional

from app.config import MAX_CODE_LINES
from app.parser.discovery import DiscoveredFile


@dataclass(frozen=True)
class ImportSpec:
    """An import statement extracted from a Python module."""

    kind: Literal["import", "from"]
    module: Optional[str]
    name: Optional[str]
    alias: Optional[str]
    line: int
    level: int = 0


@dataclass(frozen=True)
class CallSite:
    """A call expression found inside a function or method body."""

    expr: str
    line: int
    attr_chain: Optional[list[str]]
    is_dynamic: bool = False
    is_getattr_call: bool = False


@dataclass
class ExtractedSymbol:
    """A class, function, or method extracted from a Python file."""

    id: str
    type: Literal["class", "function", "method"]
    name: str
    qualified_name: str
    parent: str
    file_path: str
    start_line: int
    end_line: int
    loc: int
    signature: str
    docstring: Optional[str]
    code: str
    is_async: bool = False
    bases: list[str] = field(default_factory=list)
    param_types: dict[str, str] = field(default_factory=dict)
    var_types: dict[str, str] = field(default_factory=dict)
    calls: list[CallSite] = field(default_factory=list)


@dataclass
class ExtractedFile:
    """All symbols and imports extracted from a single Python file."""

    file: DiscoveredFile
    imports: list[ImportSpec] = field(default_factory=list)
    symbols: list[ExtractedSymbol] = field(default_factory=list)


def _slice_code(lines: list[str], start_line: int, end_line: int) -> str:
    snippet = lines[start_line - 1 : end_line]
    if len(snippet) > MAX_CODE_LINES:
        snippet = snippet[:MAX_CODE_LINES]
    return "\n".join(snippet)


def _format_function_signature(node: ast.FunctionDef | ast.AsyncFunctionDef) -> str:
    prefix = "async def " if isinstance(node, ast.AsyncFunctionDef) else "def "
    args_str = ast.unparse(node.args)
    ret = f" -> {ast.unparse(node.returns)}" if node.returns is not None else ""
    return f"{prefix}{node.name}({args_str}){ret}:"


def _format_class_signature(node: ast.ClassDef) -> str:
    if node.bases:
        bases = ", ".join(ast.unparse(b) for b in node.bases)
        return f"class {node.name}({bases}):"
    return f"class {node.name}:"


def _extract_attr_chain(expr: ast.expr) -> Optional[list[str]]:
    """Return dotted name parts for Name/Attribute chains, or None if dynamic."""
    parts: list[str] = []
    cur: ast.expr = expr
    while isinstance(cur, ast.Attribute):
        parts.append(cur.attr)
        cur = cur.value
    if isinstance(cur, ast.Name):
        parts.append(cur.id)
        parts.reverse()
        return parts
    return None


def _extract_param_types(node: ast.FunctionDef | ast.AsyncFunctionDef) -> dict[str, str]:
    """Extract simple type annotations from function parameters."""
    param_types: dict[str, str] = {}
    all_args = list(node.args.posonlyargs) + list(node.args.args) + list(node.args.kwonlyargs)
    for arg in all_args:
        if arg.annotation is not None:
            chain = _extract_attr_chain(arg.annotation)
            if chain:
                param_types[arg.arg] = ".".join(chain)
    return param_types


class _FileExtractor(ast.NodeVisitor):
    """Single-pass AST visitor collecting classes, functions, imports, and calls."""

    def __init__(self, discovered: DiscoveredFile) -> None:
        self.file = discovered
        self.lines = discovered.source.splitlines()
        self.imports: list[ImportSpec] = []
        self.symbols: list[ExtractedSymbol] = []
        self._seen_qnames: dict[str, int] = {}
        self._scope_stack: list[ExtractedSymbol] = []
        self._dynamic_vars_stack: list[set[str]] = []

    def _allocate_id(self, qualified_name: str) -> str:
        count = self._seen_qnames.get(qualified_name, 0) + 1
        self._seen_qnames[qualified_name] = count
        if count == 1:
            return f"{self.file.rel_path}::{qualified_name}"
        return f"{self.file.rel_path}::{qualified_name}#{count}"

    def _current_parent_id(self) -> str:
        if self._scope_stack:
            return self._scope_stack[-1].id
        return self.file.rel_path

    def _current_qname(self, name: str) -> str:
        if self._scope_stack:
            return f"{self._scope_stack[-1].qualified_name}.{name}"
        return name

    def visit_Import(self, node: ast.Import) -> None:
        for alias in node.names:
            self.imports.append(
                ImportSpec(
                    kind="import",
                    module=alias.name,
                    name=None,
                    alias=alias.asname,
                    line=node.lineno,
                    level=0,
                )
            )

    def visit_ImportFrom(self, node: ast.ImportFrom) -> None:
        for alias in node.names:
            self.imports.append(
                ImportSpec(
                    kind="from",
                    module=node.module,
                    name=alias.name,
                    alias=alias.asname,
                    line=node.lineno,
                    level=node.level,
                )
            )

    def visit_ClassDef(self, node: ast.ClassDef) -> None:
        qname = self._current_qname(node.name)
        sym_id = self._allocate_id(qname)
        start_line = node.lineno
        end_line = node.end_lineno or node.lineno
        bases = []
        for base in node.bases:
            chain = _extract_attr_chain(base)
            if chain:
                bases.append(".".join(chain))

        sym = ExtractedSymbol(
            id=sym_id,
            type="class",
            name=node.name,
            qualified_name=qname,
            parent=self._current_parent_id(),
            file_path=self.file.rel_path,
            start_line=start_line,
            end_line=end_line,
            loc=max(0, end_line - start_line + 1),
            signature=_format_class_signature(node),
            docstring=ast.get_docstring(node),
            code=_slice_code(self.lines, start_line, end_line),
            bases=bases,
        )
        self.symbols.append(sym)
        self._scope_stack.append(sym)
        self.generic_visit(node)
        self._scope_stack.pop()

    def _visit_function(self, node: ast.FunctionDef | ast.AsyncFunctionDef) -> None:
        qname = self._current_qname(node.name)
        sym_id = self._allocate_id(qname)
        start_line = node.lineno
        end_line = node.end_lineno or node.lineno
        is_method = bool(self._scope_stack and self._scope_stack[-1].type == "class")

        sym = ExtractedSymbol(
            id=sym_id,
            type="method" if is_method else "function",
            name=node.name,
            qualified_name=qname,
            parent=self._current_parent_id(),
            file_path=self.file.rel_path,
            start_line=start_line,
            end_line=end_line,
            loc=max(0, end_line - start_line + 1),
            signature=_format_function_signature(node),
            docstring=ast.get_docstring(node),
            code=_slice_code(self.lines, start_line, end_line),
            is_async=isinstance(node, ast.AsyncFunctionDef),
            param_types=_extract_param_types(node),
        )
        self.symbols.append(sym)
        self._scope_stack.append(sym)
        self._dynamic_vars_stack.append(set())
        for stmt in node.body:
            self.visit(stmt)
        self._dynamic_vars_stack.pop()
        self._scope_stack.pop()

    def visit_FunctionDef(self, node: ast.FunctionDef) -> None:
        self._visit_function(node)

    def visit_AsyncFunctionDef(self, node: ast.AsyncFunctionDef) -> None:
        self._visit_function(node)

    def visit_Assign(self, node: ast.Assign) -> None:
        if self._scope_stack and self._scope_stack[-1].type in ("function", "method"):
            self._record_assignment(node.targets, node.value)
        self.generic_visit(node)

    def visit_AnnAssign(self, node: ast.AnnAssign) -> None:
        if self._scope_stack and self._scope_stack[-1].type in ("function", "method"):
            sym = self._scope_stack[-1]
            if isinstance(node.target, ast.Name):
                chain = _extract_attr_chain(node.annotation)
                if chain:
                    sym.var_types[node.target.id] = ".".join(chain)
            if node.value is not None:
                self._record_assignment([node.target], node.value)
        self.generic_visit(node)

    def _record_assignment(self, targets: list[ast.expr], value: ast.expr) -> None:
        sym = self._scope_stack[-1]
        dyn_vars = self._dynamic_vars_stack[-1]
        if isinstance(value, ast.Call):
            callee_chain = _extract_attr_chain(value.func)
            if callee_chain and callee_chain == ["getattr"]:
                for target in targets:
                    if isinstance(target, ast.Name):
                        dyn_vars.add(target.id)
                return
            if callee_chain and len(callee_chain) == 1:
                for target in targets:
                    if isinstance(target, ast.Name):
                        sym.var_types[target.id] = callee_chain[0]

    def visit_Call(self, node: ast.Call) -> None:
        if self._scope_stack and self._scope_stack[-1].type in ("function", "method"):
            sym = self._scope_stack[-1]
            dyn_vars = self._dynamic_vars_stack[-1]
            chain = _extract_attr_chain(node.func)
            is_getattr = chain == ["getattr"]
            is_dynamic = chain is None or (len(chain) == 1 and chain[0] in dyn_vars)
            try:
                expr_text = ast.unparse(node)
            except Exception:
                expr_text = "<call>"
            sym.calls.append(
                CallSite(
                    expr=expr_text,
                    line=node.lineno,
                    attr_chain=chain,
                    is_dynamic=is_dynamic,
                    is_getattr_call=is_getattr,
                )
            )
        self.generic_visit(node)


def extract_file(discovered: DiscoveredFile) -> ExtractedFile:
    """Extract imports, classes, functions, methods, and call sites from a file."""
    if discovered.language in ("javascript", "typescript", "tsx"):
        from app.parser.js_ts_extract import extract_js_ts_file

        return extract_js_ts_file(discovered)
    if discovered.language != "python":
        from app.parser.generic_extract import extract_generic_file

        return extract_generic_file(discovered)

    assert discovered.tree is not None
    visitor = _FileExtractor(discovered)
    visitor.visit(discovered.tree)
    return ExtractedFile(
        file=discovered,
        imports=visitor.imports,
        symbols=visitor.symbols,
    )
