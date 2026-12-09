"""Tree-sitter based symbol, import, and call-site extraction for JS/JSX/TS/TSX."""

from __future__ import annotations

from typing import Optional

from tree_sitter import Node, Parser
from tree_sitter_language_pack import get_language

from app.config import MAX_CODE_LINES
from app.parser.discovery import DiscoveredFile
from app.parser.extract import CallSite, ExtractedFile, ExtractedSymbol, ImportSpec

_PARSERS: dict[str, Parser] = {}


def get_ts_parser(language: str) -> Parser:
    """Return a cached Tree-sitter parser for the given language ID."""
    if language not in _PARSERS:
        ts_name = "csharp" if language == "c_sharp" else language
        _PARSERS[language] = Parser(get_language(ts_name))  # type: ignore[arg-type]
    return _PARSERS[language]


def _node_text(node: Optional[Node], src_bytes: bytes) -> str:
    if node is None:
        return ""
    return src_bytes[node.start_byte : node.end_byte].decode("utf-8", errors="replace")


def _strip_quotes(raw: str) -> str:
    if len(raw) >= 2 and raw[0] in ("'", '"', "`") and raw[-1] == raw[0]:
        return raw[1:-1]
    return raw


def _slice_code(lines: list[str], start_line: int, end_line: int) -> str:
    snippet = lines[start_line - 1 : end_line]
    if len(snippet) > MAX_CODE_LINES:
        snippet = snippet[:MAX_CODE_LINES]
    return "\n".join(snippet)


def _extract_signature(code: str) -> str:
    first_line = code.splitlines()[0].strip() if code else ""
    if "{" in first_line:
        first_line = first_line.split("{", 1)[0].strip()
    return first_line[:160]


def _extract_member_chain(node: Optional[Node], src_bytes: bytes) -> Optional[list[str]]:
    if node is None:
        return None
    if node.type in ("identifier", "property_identifier", "this", "super"):
        return [_node_text(node, src_bytes)]
    if node.type == "member_expression":
        obj_chain = _extract_member_chain(node.child_by_field_name("object"), src_bytes)
        prop = node.child_by_field_name("property")
        if obj_chain is None or prop is None:
            return None
        return [*obj_chain, _node_text(prop, src_bytes)]
    return None


class _JsTsExtractor:
    def __init__(self, discovered: DiscoveredFile) -> None:
        self.file = discovered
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
        parser = get_ts_parser(self.file.language)
        tree = parser.parse(self.src_bytes)  # type: ignore[attr-defined]
        self._walk(tree.root_node)
        return ExtractedFile(
            file=self.file,
            imports=self.imports,
            symbols=self.symbols,
        )

    def _walk(self, node: Node) -> None:
        ntype = node.type

        if ntype == "import_statement":
            self._handle_es_import(node)
            return

        if ntype in ("function_declaration", "generator_function_declaration"):
            self._handle_function_node(
                node,
                name=_node_text(node.child_by_field_name("name"), self.src_bytes),
                kind="function",
            )
            return

        if ntype == "class_declaration":
            self._handle_class_node(node)
            return

        if ntype == "method_definition":
            name = _node_text(node.child_by_field_name("name"), self.src_bytes)
            self._handle_function_node(node, name=name, kind="method")
            return

        if ntype in ("lexical_declaration", "variable_declaration"):
            if self._handle_variable_declaration(node):
                return

        if ntype == "call_expression":
            self._handle_call(node)
            # Still walk arguments in case a callback/nested call exists
            for child in node.children:
                if child != node.child_by_field_name("function"):
                    self._walk(child)
            return

        for child in node.children:
            self._walk(child)

    def _handle_es_import(self, node: Node) -> None:
        source_node = node.child_by_field_name("source")
        module = _strip_quotes(_node_text(source_node, self.src_bytes))
        if not module:
            return
        line = node.start_point[0] + 1

        import_clause = None
        for child in node.children:
            if child.type == "import_clause":
                import_clause = child
                break

        if import_clause is None:
            self.imports.append(
                ImportSpec(kind="import", module=module, name=None, alias=None, line=line)
            )
            return

        emitted = False
        for child in import_clause.children:
            if child.type == "identifier":
                alias = _node_text(child, self.src_bytes)
                self.imports.append(
                    ImportSpec(
                        kind="from", module=module, name="default", alias=alias, line=line
                    )
                )
                emitted = True
            elif child.type == "namespace_import":
                ident = next((c for c in child.children if c.type == "identifier"), None)
                alias = _node_text(ident, self.src_bytes) if ident else None
                self.imports.append(
                    ImportSpec(kind="import", module=module, name=None, alias=alias, line=line)
                )
                emitted = True
            elif child.type == "named_imports":
                for spec in child.children:
                    if spec.type != "import_specifier":
                        continue
                    name_node = spec.child_by_field_name("name")
                    alias_node = spec.child_by_field_name("alias")
                    imp_name = _node_text(name_node, self.src_bytes)
                    imp_alias = _node_text(alias_node, self.src_bytes) if alias_node else None
                    if imp_name:
                        self.imports.append(
                            ImportSpec(
                                kind="from",
                                module=module,
                                name=imp_name,
                                alias=imp_alias,
                                line=line,
                            )
                        )
                        emitted = True

        if not emitted:
            self.imports.append(
                ImportSpec(kind="import", module=module, name=None, alias=None, line=line)
            )

    def _handle_variable_declaration(self, node: Node) -> bool:
        """Handle `const foo = () => ...` and `const x = require('...')`. Returns True if handled."""
        handled_any = False
        for child in node.children:
            if child.type != "variable_declarator":
                continue
            name_node = child.child_by_field_name("name")
            value_node = child.child_by_field_name("value")
            if value_node is None:
                continue

            # CommonJS require(...)
            if value_node.type == "call_expression":
                fn_node = value_node.child_by_field_name("function")
                if _node_text(fn_node, self.src_bytes) == "require":
                    mod_arg = self._first_string_arg(value_node)
                    if mod_arg:
                        line = node.start_point[0] + 1
                        if name_node and name_node.type == "identifier":
                            self.imports.append(
                                ImportSpec(
                                    kind="import",
                                    module=mod_arg,
                                    name=None,
                                    alias=_node_text(name_node, self.src_bytes),
                                    line=line,
                                )
                            )
                            handled_any = True
                        elif name_node and name_node.type == "object_pattern":
                            for prop in name_node.children:
                                if prop.type == "shorthand_property_identifier_pattern":
                                    n = _node_text(prop, self.src_bytes)
                                    self.imports.append(
                                        ImportSpec(
                                            kind="from",
                                            module=mod_arg,
                                            name=n,
                                            alias=None,
                                            line=line,
                                        )
                                    )
                                elif prop.type == "pair_pattern":
                                    k = _node_text(prop.child_by_field_name("key"), self.src_bytes)
                                    v = _node_text(prop.child_by_field_name("value"), self.src_bytes)
                                    if k:
                                        self.imports.append(
                                            ImportSpec(
                                                kind="from",
                                                module=mod_arg,
                                                name=k,
                                                alias=v or None,
                                                line=line,
                                            )
                                        )
                            handled_any = True
                    continue

            # Arrow function or function expression assigned to a variable
            if value_node.type in ("arrow_function", "function_expression", "function"):
                if name_node and name_node.type == "identifier":
                    fn_name = _node_text(name_node, self.src_bytes)
                    self._handle_function_node(
                        value_node,
                        name=fn_name,
                        kind="function",
                        span_node=node,
                    )
                    handled_any = True

        return handled_any

    def _first_string_arg(self, call_node: Node) -> Optional[str]:
        args = call_node.child_by_field_name("arguments")
        if args is None:
            return None
        for child in args.children:
            if child.type == "string":
                return _strip_quotes(_node_text(child, self.src_bytes))
        return None

    def _handle_class_node(self, node: Node) -> None:
        name = _node_text(node.child_by_field_name("name"), self.src_bytes)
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
        body = node.child_by_field_name("body")
        if body is not None:
            for child in body.children:
                self._walk(child)
        self._scope_stack.pop()

    def _handle_function_node(
        self,
        node: Node,
        *,
        name: str,
        kind: str,
        span_node: Optional[Node] = None,
    ) -> None:
        if not name:
            for child in node.children:
                self._walk(child)
            return

        qname = self._current_qname(name)
        sym_id = self._allocate_id(qname)
        outer = span_node or node
        start_line = outer.start_point[0] + 1
        end_line = outer.end_point[0] + 1
        code = _slice_code(self.lines, start_line, end_line)
        is_async = _node_text(node, self.src_bytes).lstrip().startswith("async ")

        sym = ExtractedSymbol(
            id=sym_id,
            type="method" if kind == "method" else "function",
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
            is_async=is_async,
        )
        self.symbols.append(sym)
        self._scope_stack.append(sym)
        body = node.child_by_field_name("body")
        if body is not None:
            self._walk(body)
        self._scope_stack.pop()

    def _handle_call(self, node: Node) -> None:
        if not self._scope_stack or self._scope_stack[-1].type not in ("function", "method"):
            return

        fn_node = node.child_by_field_name("function")
        chain = _extract_member_chain(fn_node, self.src_bytes)
        if chain == ["require"]:
            return

        expr_text = _node_text(node, self.src_bytes).strip()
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


def extract_js_ts_file(discovered: DiscoveredFile) -> ExtractedFile:
    """Extract symbols, imports, and call sites from a JS/JSX/TS/TSX file."""
    return _JsTsExtractor(discovered).extract()
