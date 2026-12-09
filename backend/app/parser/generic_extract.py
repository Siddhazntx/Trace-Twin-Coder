"""Declarative Tree-sitter extractor for Java, Go, C++, C, C#, Rust, PHP, and Ruby."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Optional

from tree_sitter import Node

from app.config import MAX_CODE_LINES
from app.parser.discovery import DiscoveredFile
from app.parser.extract import CallSite, ExtractedFile, ExtractedSymbol, ImportSpec
from app.parser.js_ts_extract import get_ts_parser


@dataclass(frozen=True)
class LanguageSpec:
    """Declarative AST node-type mapping for a Tree-sitter language."""

    container_types: frozenset[str]
    callable_types: frozenset[str]
    import_types: frozenset[str]
    call_types: frozenset[str]


LANGUAGE_SPECS: dict[str, LanguageSpec] = {
    "java": LanguageSpec(
        container_types=frozenset({"class_declaration", "interface_declaration"}),
        callable_types=frozenset({"method_declaration", "constructor_declaration"}),
        import_types=frozenset({"import_declaration"}),
        call_types=frozenset({"method_invocation"}),
    ),
    "go": LanguageSpec(
        container_types=frozenset({"type_spec"}),
        callable_types=frozenset({"function_declaration", "method_declaration"}),
        import_types=frozenset({"import_declaration"}),
        call_types=frozenset({"call_expression"}),
    ),
    "cpp": LanguageSpec(
        container_types=frozenset({"class_specifier", "struct_specifier"}),
        callable_types=frozenset({"function_definition"}),
        import_types=frozenset({"preproc_include"}),
        call_types=frozenset({"call_expression"}),
    ),
    "c": LanguageSpec(
        container_types=frozenset({"struct_specifier"}),
        callable_types=frozenset({"function_definition"}),
        import_types=frozenset({"preproc_include"}),
        call_types=frozenset({"call_expression"}),
    ),
    "c_sharp": LanguageSpec(
        container_types=frozenset({"class_declaration", "interface_declaration", "struct_declaration"}),
        callable_types=frozenset({"method_declaration", "constructor_declaration"}),
        import_types=frozenset({"using_directive"}),
        call_types=frozenset({"invocation_expression"}),
    ),
    "rust": LanguageSpec(
        container_types=frozenset({"struct_item", "trait_item", "impl_item"}),
        callable_types=frozenset({"function_item"}),
        import_types=frozenset({"use_declaration"}),
        call_types=frozenset({"call_expression"}),
    ),
    "php": LanguageSpec(
        container_types=frozenset({"class_declaration", "interface_declaration"}),
        callable_types=frozenset({"function_definition", "method_declaration"}),
        import_types=frozenset({"namespace_use_declaration"}),
        call_types=frozenset(
            {"function_call_expression", "member_call_expression", "scoped_call_expression"}
        ),
    ),
    "ruby": LanguageSpec(
        container_types=frozenset({"class", "module"}),
        callable_types=frozenset({"method", "singleton_method"}),
        import_types=frozenset(),
        call_types=frozenset({"call"}),
    ),
}


def _text(node: Optional[Node], src_bytes: bytes) -> str:
    if node is None:
        return ""
    return src_bytes[node.start_byte : node.end_byte].decode("utf-8", errors="replace")


def _strip_quotes(raw: str) -> str:
    raw = raw.strip()
    if len(raw) >= 2 and (
        (raw[0] == '"' and raw[-1] == '"')
        or (raw[0] == "'" and raw[-1] == "'")
        or (raw[0] == "<" and raw[-1] == ">")
    ):
        return raw[1:-1]
    return raw


def _slice_code(lines: list[str], start_line: int, end_line: int) -> str:
    snippet = lines[start_line - 1 : end_line]
    if len(snippet) > MAX_CODE_LINES:
        snippet = snippet[:MAX_CODE_LINES]
    return "\n".join(snippet)


def _extract_signature(code: str) -> str:
    first = code.splitlines()[0].strip() if code else ""
    if "{" in first:
        first = first.split("{", 1)[0].strip()
    return first[:160]


def _extract_c_cpp_fn_name(node: Node, src_bytes: bytes) -> str:
    """Unwrap C/C++ declarator chains to find the function/method name."""
    decl = node.child_by_field_name("declarator")
    while decl is not None:
        if decl.type in ("identifier", "field_identifier", "type_identifier"):
            return _text(decl, src_bytes)
        if decl.type == "qualified_identifier":
            name_node = decl.child_by_field_name("name")
            scope_node = decl.child_by_field_name("scope")
            if name_node is not None:
                if scope_node is not None:
                    return f"{_text(scope_node, src_bytes)}.{_text(name_node, src_bytes)}"
                return _text(name_node, src_bytes)
        inner = decl.child_by_field_name("declarator")
        if inner is not None:
            decl = inner
            continue
        break
    return ""


def _extract_container_name(node: Node, language: str, src_bytes: bytes) -> str:
    if language == "rust" and node.type == "impl_item":
        type_node = node.child_by_field_name("type")
        if type_node is not None:
            return _text(type_node, src_bytes).split("<", 1)[0].strip()
    name_node = node.child_by_field_name("name")
    if name_node is not None:
        return _text(name_node, src_bytes)
    for child in node.children:
        if child.type in ("identifier", "type_identifier", "constant"):
            return _text(child, src_bytes)
    return ""


def _extract_callable_name(node: Node, language: str, src_bytes: bytes) -> str:
    if language in ("c", "cpp"):
        return _extract_c_cpp_fn_name(node, src_bytes)
    name_node = node.child_by_field_name("name")
    if name_node is not None:
        return _text(name_node, src_bytes)
    for child in node.children:
        if child.type in ("identifier", "field_identifier"):
            return _text(child, src_bytes)
    return ""


def _extract_call_chain(node: Node, language: str, src_bytes: bytes) -> Optional[list[str]]:
    if language == "java" and node.type == "method_invocation":
        obj = node.child_by_field_name("object")
        name = node.child_by_field_name("name")
        if name is None:
            return None
        name_txt = _text(name, src_bytes)
        if obj is not None:
            obj_txt = _text(obj, src_bytes)
            if obj_txt and all(p.isidentifier() for p in obj_txt.split(".")):
                return [*obj_txt.split("."), name_txt]
            return None
        return [name_txt]

    if language == "ruby" and node.type == "call":
        recv = node.child_by_field_name("receiver")
        meth = node.child_by_field_name("method")
        if meth is None:
            return None
        meth_txt = _text(meth, src_bytes)
        if recv is not None:
            recv_txt = _text(recv, src_bytes)
            if recv_txt and all(p.isidentifier() for p in recv_txt.split(".")):
                return [*recv_txt.split("."), meth_txt]
            return None
        return [meth_txt]

    if language == "php":
        if node.type == "function_call_expression":
            fn = node.child_by_field_name("function")
            txt = _text(fn, src_bytes).lstrip("\\")
            return [txt] if txt else None
        if node.type in ("member_call_expression", "scoped_call_expression"):
            obj = node.child_by_field_name("object") or node.child_by_field_name("scope")
            name = node.child_by_field_name("name")
            if name is None:
                return None
            name_txt = _text(name, src_bytes)
            if obj is not None:
                obj_txt = _text(obj, src_bytes).lstrip("$")
                if obj_txt:
                    return [obj_txt, name_txt]
            return [name_txt]

    # Go / C / C++ / Rust (`call_expression`) and C# (`invocation_expression`)
    fn_node = node.child_by_field_name("function")
    if fn_node is None:
        return None
    raw = _text(fn_node, src_bytes).strip()
    if not raw:
        return None
    normalized = raw.replace("::", ".").replace("->", ".")
    parts = [p.strip() for p in normalized.split(".") if p.strip()]
    if parts and all(p.isidentifier() for p in parts):
        return parts
    return None


class _GenericExtractor:
    def __init__(self, discovered: DiscoveredFile, spec: LanguageSpec) -> None:
        self.file = discovered
        self.language = discovered.language
        self.spec = spec
        self.src_bytes = discovered.source.encode("utf-8")
        self.lines = discovered.source.splitlines()
        self.imports: list[ImportSpec] = []
        self.symbols: list[ExtractedSymbol] = []
        self._seen_qnames: dict[str, int] = {}
        self._scope_stack: list[ExtractedSymbol] = []

    def _allocate_id(self, qualified_name: str) -> str:
        count = self._seen_qnames.get(qualified_name, 0) + 1
        self._seen_qnames[qualified_name] = count
        if count == 1:
            return f"{self.file.rel_path}::{qualified_name}"
        return f"{self.file.rel_path}::{qualified_name}#{count}"

    def _current_parent_id(self) -> str:
        return self._scope_stack[-1].id if self._scope_stack else self.file.rel_path

    def _current_qname(self, name: str) -> str:
        if self._scope_stack:
            return f"{self._scope_stack[-1].qualified_name}.{name}"
        return name

    def extract(self) -> ExtractedFile:
        parser = get_ts_parser(self.language)
        tree = parser.parse(self.src_bytes)  # type: ignore[attr-defined]
        self._walk(tree.root_node)
        return ExtractedFile(
            file=self.file,
            imports=self.imports,
            symbols=self.symbols,
        )

    def _walk(self, node: Node) -> None:
        ntype = node.type

        if ntype in self.spec.import_types:
            self._handle_import(node)
            return

        if ntype in self.spec.container_types:
            # For Go `type_spec`, only treat struct/interface types as containers
            if self.language == "go" and ntype == "type_spec":
                type_node = node.child_by_field_name("type")
                if type_node is None or type_node.type not in ("struct_type", "interface_type"):
                    for child in node.children:
                        self._walk(child)
                    return
            self._handle_container(node)
            return

        if ntype in self.spec.callable_types:
            self._handle_callable(node)
            return

        if self.language == "ruby" and ntype == "call":
            meth = _text(node.child_by_field_name("method"), self.src_bytes)
            if meth in ("require", "require_relative"):
                self._handle_ruby_require(node, meth)
                return

        if ntype in self.spec.call_types:
            self._handle_call(node)
            for child in node.children:
                if child != node.child_by_field_name("function"):
                    self._walk(child)
            return

        for child in node.children:
            self._walk(child)

    def _handle_import(self, node: Node) -> None:
        line = node.start_point[0] + 1
        if self.language == "go":
            for str_node in self._find_descendants(node, "interpreted_string_literal"):
                mod = _strip_quotes(_text(str_node, self.src_bytes))
                if mod:
                    self.imports.append(
                        ImportSpec(kind="import", module=mod, name=None, alias=None, line=line)
                    )
            return

        if self.language in ("c", "cpp"):
            path_node = node.child_by_field_name("path")
            raw_path = _text(path_node, self.src_bytes)
            if raw_path:
                is_local = raw_path.startswith('"')
                cleaned = _strip_quotes(raw_path)
                self.imports.append(
                    ImportSpec(
                        kind="from" if is_local else "import",
                        module=cleaned,
                        name=None,
                        alias=None,
                        line=line,
                    )
                )
            return

        if self.language == "php":
            for clause in self._find_descendants(node, "namespace_use_clause"):
                mod = _text(clause, self.src_bytes).strip().lstrip("\\")
                if mod:
                    self.imports.append(
                        ImportSpec(kind="import", module=mod, name=None, alias=None, line=line)
                    )
            return

        raw = _text(node, self.src_bytes).strip()
        for prefix in ("import ", "using ", "use "):
            if raw.startswith(prefix):
                raw = raw[len(prefix) :].strip()
                break
        raw = raw.rstrip(";").strip()
        if raw:
            self.imports.append(
                ImportSpec(kind="import", module=raw, name=None, alias=None, line=line)
            )

    def _handle_ruby_require(self, node: Node, kind_name: str) -> None:
        line = node.start_point[0] + 1
        for str_node in self._find_descendants(node, "string"):
            mod = _strip_quotes(_text(str_node, self.src_bytes))
            if mod:
                self.imports.append(
                    ImportSpec(
                        kind="from" if kind_name == "require_relative" else "import",
                        module=mod,
                        name=None,
                        alias=None,
                        line=line,
                    )
                )
                return

    def _find_descendants(self, node: Node, target_type: str) -> list[Node]:
        found: list[Node] = []
        if node.type == target_type:
            found.append(node)
        for child in node.children:
            found.extend(self._find_descendants(child, target_type))
        return found

    def _handle_container(self, node: Node) -> None:
        name = _extract_container_name(node, self.language, self.src_bytes)
        if not name:
            for child in node.children:
                self._walk(child)
            return

        qname = self._current_qname(name)
        sym_id = self._allocate_id(qname)
        start_line = node.start_point[0] + 1
        end_line = node.end_point[0] + 1
        code = _slice_code(self.lines, start_line, end_line)

        sym = ExtractedSymbol(
            id=sym_id,
            type="class",
            name=name,
            qualified_name=qname,
            parent=self._current_parent_id(),
            file_path=self.file.rel_path,
            start_line=start_line,
            end_line=end_line,
            loc=max(0, end_line - start_line + 1),
            signature=_extract_signature(code),
            docstring=None,
            code=code,
        )
        self.symbols.append(sym)
        self._scope_stack.append(sym)
        for child in node.children:
            self._walk(child)
        self._scope_stack.pop()

    def _handle_callable(self, node: Node) -> None:
        name = _extract_callable_name(node, self.language, self.src_bytes)
        if not name:
            for child in node.children:
                self._walk(child)
            return

        qname = self._current_qname(name)
        sym_id = self._allocate_id(qname)
        start_line = node.start_point[0] + 1
        end_line = node.end_point[0] + 1
        code = _slice_code(self.lines, start_line, end_line)
        is_method = bool(self._scope_stack and self._scope_stack[-1].type == "class")

        sym = ExtractedSymbol(
            id=sym_id,
            type="method" if is_method else "function",
            name=name,
            qualified_name=qname,
            parent=self._current_parent_id(),
            file_path=self.file.rel_path,
            start_line=start_line,
            end_line=end_line,
            loc=max(0, end_line - start_line + 1),
            signature=_extract_signature(code),
            docstring=None,
            code=code,
        )
        self.symbols.append(sym)
        self._scope_stack.append(sym)
        body = node.child_by_field_name("body")
        if body is not None:
            self._walk(body)
        else:
            for child in node.children:
                self._walk(child)
        self._scope_stack.pop()

    def _handle_call(self, node: Node) -> None:
        if not self._scope_stack or self._scope_stack[-1].type not in ("function", "method"):
            return

        chain = _extract_call_chain(node, self.language, self.src_bytes)
        expr_text = _text(node, self.src_bytes).strip()
        if len(expr_text) > 120:
            expr_text = expr_text[:117] + "..."

        self._scope_stack[-1].calls.append(
            CallSite(
                expr=expr_text or "<call>",
                line=node.start_point[0] + 1,
                attr_chain=chain,
                is_dynamic=chain is None,
                is_getattr_call=False,
            )
        )


def extract_generic_file(discovered: DiscoveredFile) -> ExtractedFile:
    """Extract symbols, imports, and call sites for non-Python, non-JS/TS languages."""
    spec = LANGUAGE_SPECS.get(discovered.language)
    if spec is None:
        return ExtractedFile(file=discovered)
    return _GenericExtractor(discovered, spec).extract()
