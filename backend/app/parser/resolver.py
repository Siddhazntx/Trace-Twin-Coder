"""Module map construction and import/call resolution for extracted Python files."""

from __future__ import annotations

import builtins
import posixpath
import sys
from dataclasses import dataclass, field
from pathlib import PurePosixPath
from typing import Optional

from app.models import CallsEdge, GraphNode, ImportsEdge, UnresolvedCall
from app.parser.extract import CallSite, ExtractedFile, ExtractedSymbol, ImportSpec

BUILTIN_NAMES: frozenset[str] = frozenset(dir(builtins))

JS_TS_BUILTINS: frozenset[str] = frozenset(
    {
        "AbortController",
        "Array",
        "BigInt",
        "Boolean",
        "Buffer",
        "Date",
        "Error",
        "Headers",
        "Intl",
        "JSON",
        "Map",
        "Math",
        "Number",
        "Object",
        "Promise",
        "Proxy",
        "Reflect",
        "RegExp",
        "Request",
        "Response",
        "Set",
        "String",
        "Symbol",
        "TextDecoder",
        "TextEncoder",
        "URL",
        "URLSearchParams",
        "Uint8Array",
        "WeakMap",
        "WeakSet",
        "alert",
        "clearInterval",
        "clearTimeout",
        "confirm",
        "console",
        "crypto",
        "decodeURIComponent",
        "document",
        "encodeURIComponent",
        "fetch",
        "globalThis",
        "import",
        "isFinite",
        "isNaN",
        "localStorage",
        "navigator",
        "parseFloat",
        "parseInt",
        "performance",
        "process",
        "queueMicrotask",
        "sessionStorage",
        "setInterval",
        "setTimeout",
        "structuredClone",
        "window",
    }
)

JS_TS_BUILTIN_METHODS: frozenset[str] = frozenset(
    {
        "addEventListener",
        "assign",
        "blur",
        "catch",
        "concat",
        "debug",
        "endsWith",
        "entries",
        "error",
        "every",
        "filter",
        "finally",
        "find",
        "findIndex",
        "flat",
        "flatMap",
        "focus",
        "forEach",
        "hasOwnProperty",
        "includes",
        "indexOf",
        "info",
        "join",
        "keys",
        "log",
        "map",
        "match",
        "parse",
        "pop",
        "preventDefault",
        "push",
        "reduce",
        "reject",
        "removeEventListener",
        "replace",
        "resolve",
        "reverse",
        "shift",
        "slice",
        "some",
        "sort",
        "splice",
        "split",
        "startsWith",
        "stopPropagation",
        "stringify",
        "then",
        "toFixed",
        "toLowerCase",
        "toString",
        "toUpperCase",
        "trim",
        "unshift",
        "valueOf",
        "values",
        "warn",
    }
)

_JS_TS_RESOLVE_EXTS: tuple[str, ...] = (
    "",
    ".ts",
    ".tsx",
    ".js",
    ".jsx",
    ".mjs",
    ".cjs",
    "/index.ts",
    "/index.tsx",
    "/index.js",
    "/index.jsx",
    "/index.mjs",
    "/index.cjs",
)

GENERIC_RECEIVER_BUILTINS: frozenset[str] = frozenset({"Console", "System", "fmt"})

GENERIC_BUILTINS: frozenset[str] = frozenset(
    {
        "Console",
        "System",
        "fmt",
        "len",
        "make",
        "new",
        "append",
        "cap",
        "close",
        "copy",
        "delete",
        "panic",
        "recover",
        "print",
        "println",
        "printf",
        "sprintf",
        "fprintf",
        "malloc",
        "calloc",
        "realloc",
        "free",
        "sizeof",
        "puts",
        "p",
        "pp",
        "raise",
        "echo",
        "var_dump",
        "isset",
        "empty",
        "count",
        "strlen",
        "vec",
        "format",
        "assert",
    }
)

# Common builtin container/string methods ignored on untyped receivers
BUILTIN_METHOD_NAMES: frozenset[str] = frozenset(
    {
        "add",
        "append",
        "clear",
        "copy",
        "count",
        "decode",
        "encode",
        "endswith",
        "extend",
        "format",
        "get",
        "index",
        "insert",
        "items",
        "join",
        "keys",
        "lower",
        "pop",
        "remove",
        "replace",
        "reverse",
        "sort",
        "split",
        "splitlines",
        "startswith",
        "strip",
        "lstrip",
        "rstrip",
        "update",
        "upper",
        "values",
    }
)

# High-frequency common method/builtin names to skip in untyped fallback resolution
COMMON_NOISE_METHODS: frozenset[str] = frozenset(
    {
        "get",
        "set",
        "init",
        "run",
        "toString",
        "valueOf",
        "equals",
        "hashCode",
        "clone",
        "has",
        "add",
        "delete",
        "clear",
        "size",
        "length",
        "open",
        "close",
        "read",
        "write",
        "send",
        "emit",
        "on",
        "off",
        "once",
        "next",
        "done",
        "start",
        "stop",
        "handle",
        "render",
        "execute",
        "create",
        "save",
        "load",
        "apply",
        "bind",
        "call",
        "status",
        "json",
        "text",
        "test",
        "exec",
        "expect",
        "toBe",
        "toEqual",
        "toContain",
        "toThrow",
        "charAt",
        "substring",
        "padStart",
        "padEnd",
        "repeat",
        "matchAll",
        "toLocaleLowerCase",
        "toLocaleUpperCase",
    }
)

MAX_METHOD_CANDIDATE_LIST: int = 25

STDLIB_TOP_LEVEL: frozenset[str] = frozenset(sys.stdlib_module_names) | {"__future__"}


@dataclass
class ResolutionResult:
    """Resolved imports, calls, unresolved call sites, and external leaf nodes."""

    import_edges: list[ImportsEdge] = field(default_factory=list)
    call_edges: list[CallsEdge] = field(default_factory=list)
    unresolved: list[UnresolvedCall] = field(default_factory=list)
    external_nodes: dict[str, GraphNode] = field(default_factory=dict)


@dataclass
class _ResolvedBinding:
    kind: str  # "local_module", "local_symbol", "stdlib", "external"
    target: str  # file_path, symbol_id, or dotted external name


def build_module_map(files: list[ExtractedFile]) -> dict[str, str]:
    """Map dotted module names to repo-relative file paths.

    Supports plain paths, leading ``src/`` stripped, and ``__init__.py`` packages.
    """
    module_map: dict[str, str] = {}
    for ef in files:
        rel = ef.file.rel_path
        candidates = [rel]
        if rel.startswith("src/"):
            candidates.append(rel[len("src/") :])

        for path_str in candidates:
            p = PurePosixPath(path_str)
            if p.name == "__init__.py":
                parts = p.parts[:-1]
                if parts:
                    module_map.setdefault(".".join(parts), rel)
            else:
                parts = list(p.parts)
                parts[-1] = p.stem
                module_map.setdefault(".".join(parts), rel)
    return module_map


def _is_stdlib_module(dotted_name: str) -> bool:
    top = dotted_name.split(".", 1)[0]
    return top in STDLIB_TOP_LEVEL


def _resolve_relative_module(file_path: str, level: int, module: Optional[str]) -> str:
    """Resolve a relative import's base dotted module name."""
    parts = list(PurePosixPath(file_path).parts[:-1])  # package dir parts
    up = max(0, level - 1)
    if up > len(parts):
        base_parts: list[str] = []
    elif up > 0:
        base_parts = parts[: len(parts) - up]
    else:
        base_parts = parts

    if module:
        return ".".join(base_parts + module.split(".")) if base_parts else module
    return ".".join(base_parts)


def _resolve_js_ts_relative(
    from_file: str, specifier: str, known_files: set[str]
) -> Optional[str]:
    """Resolve a relative JS/TS import specifier to a repo-relative file path."""
    parent_dir = PurePosixPath(from_file).parent.as_posix()
    joined = specifier if parent_dir == "." else f"{parent_dir}/{specifier}"
    normalized = posixpath.normpath(joined)
    if normalized.startswith("../") or normalized == "..":
        return None
    for suffix in _JS_TS_RESOLVE_EXTS:
        candidate = f"{normalized}{suffix}"
        if candidate in known_files:
            return candidate
    return None


def _resolve_js_ts_alias(specifier: str, known_files: set[str]) -> Optional[str]:
    """Resolve `@/...` Next.js/Vite path aliases against `src/` or repo root."""
    sub = specifier[2:].lstrip("/")
    if not sub:
        return None
    for base in (f"src/{sub}", sub):
        normalized = posixpath.normpath(base)
        for suffix in _JS_TS_RESOLVE_EXTS:
            candidate = f"{normalized}{suffix}"
            if candidate in known_files:
                return candidate
    return None


class _RepoResolver:
    def __init__(self, extracted_files: list[ExtractedFile]) -> None:
        self.files = extracted_files
        self.module_map = build_module_map(extracted_files)
        self.file_by_path: dict[str, ExtractedFile] = {
            ef.file.rel_path: ef for ef in extracted_files
        }
        self.symbol_by_id: dict[str, ExtractedSymbol] = {}
        self.symbols_by_file_qname: dict[tuple[str, str], ExtractedSymbol] = {}
        self.classes_by_file_name: dict[tuple[str, str], ExtractedSymbol] = {}
        self.methods_by_file_and_name: dict[tuple[str, str], ExtractedSymbol] = {}
        self.methods_by_name: dict[str, list[ExtractedSymbol]] = {}
        self.functions_by_name: dict[str, list[ExtractedSymbol]] = {}
        self.files_by_basename: dict[str, list[str]] = {}
        self.files_by_suffix: dict[str, list[str]] = {}
        self.go_files_by_dir_suffix: dict[str, list[str]] = {}
        self.files_by_parent_lower_suffix: dict[str, list[str]] = {}
        self.php_files_by_lower_suffix: dict[str, list[str]] = {}
        self.file_has_wildcard: dict[str, bool] = {}
        self.file_bindings: dict[str, dict[str, _ResolvedBinding]] = {}

        self.result = ResolutionResult()
        self._index_symbols()

    def _index_symbols(self) -> None:
        for ef in self.files:
            rel = ef.file.rel_path
            parts = PurePosixPath(rel).parts
            fname = parts[-1]
            self.files_by_basename.setdefault(fname, []).append(rel)

            # Index trailing POSIX path suffixes for O(1) header/Java/PHP matching
            for idx in range(len(parts)):
                suffix = "/".join(parts[idx:])
                self.files_by_suffix.setdefault(suffix, []).append(rel)
                if ef.file.language == "php":
                    self.php_files_by_lower_suffix.setdefault(suffix.lower(), []).append(rel)

            parent_parts = parts[:-1]
            if parent_parts:
                for idx in range(len(parent_parts)):
                    psuf_lower = "/".join(parent_parts[idx:]).lower()
                    self.files_by_parent_lower_suffix.setdefault(psuf_lower, []).append(rel)
                    if ef.file.language == "go":
                        psuf = "/".join(parent_parts[idx:])
                        self.go_files_by_dir_suffix.setdefault(psuf, []).append(rel)

            for sym in ef.symbols:
                self.symbol_by_id[sym.id] = sym
                self.symbols_by_file_qname.setdefault((rel, sym.qualified_name), sym)
                if sym.type == "class":
                    self.classes_by_file_name.setdefault((rel, sym.name), sym)
                if sym.type == "method":
                    self.methods_by_file_and_name.setdefault((rel, sym.name), sym)
                    self.methods_by_name.setdefault(sym.name, []).append(sym)
                elif sym.type == "function":
                    self.functions_by_name.setdefault(sym.name, []).append(sym)

    def _ensure_external_node(self, dotted_name: str) -> str:
        ext_id = f"ext::{dotted_name}"
        if ext_id not in self.result.external_nodes:
            self.result.external_nodes[ext_id] = GraphNode(
                id=ext_id,
                type="external",
                name=dotted_name,
                parent=None,
            )
        return ext_id

    def _class_call_target(self, cls_sym: ExtractedSymbol) -> str:
        """Return `Class.__init__` if defined, else `Class`."""
        init_sym = self.symbols_by_file_qname.get(
            (cls_sym.file_path, f"{cls_sym.qualified_name}.__init__")
        )
        return init_sym.id if init_sym is not None else cls_sym.id

    def _resolve_imports(self) -> None:
        known_files = set(self.file_by_path.keys())
        for ef in self.files:
            if ef.file.language in ("javascript", "typescript", "tsx"):
                self._resolve_js_ts_imports(ef, known_files)
                continue
            if ef.file.language != "python":
                self._resolve_generic_imports(ef, known_files)
                continue

            file_path = ef.file.rel_path
            bindings: dict[str, _ResolvedBinding] = {}
            has_wildcard = False

            for imp in ef.imports:
                if imp.kind == "import":
                    mod_name = imp.module or ""
                    local_path = self.module_map.get(mod_name)
                    bind_name = imp.alias or mod_name.split(".", 1)[0]
                    if local_path is not None:
                        self.result.import_edges.append(
                            ImportsEdge(src=file_path, dst=local_path, line=imp.line)
                        )
                        bindings[bind_name] = _ResolvedBinding("local_module", local_path)
                    elif _is_stdlib_module(mod_name):
                        bindings[bind_name] = _ResolvedBinding("stdlib", mod_name)
                    else:
                        ext_id = self._ensure_external_node(mod_name)
                        self.result.import_edges.append(
                            ImportsEdge(src=file_path, dst=ext_id, line=imp.line)
                        )
                        bindings[bind_name] = _ResolvedBinding("external", mod_name)
                    continue

                # from ... import ...
                if imp.level > 0:
                    base_mod = _resolve_relative_module(file_path, imp.level, imp.module)
                else:
                    base_mod = imp.module or ""

                if imp.name == "*":
                    has_wildcard = True
                    local_path = self.module_map.get(base_mod)
                    if local_path is not None:
                        self.result.import_edges.append(
                            ImportsEdge(src=file_path, dst=local_path, line=imp.line)
                        )
                    elif base_mod and not _is_stdlib_module(base_mod):
                        ext_id = self._ensure_external_node(base_mod)
                        self.result.import_edges.append(
                            ImportsEdge(src=file_path, dst=ext_id, line=imp.line)
                        )
                    continue

                imported_name = imp.name or ""
                bind_name = imp.alias or imported_name
                sub_mod = f"{base_mod}.{imported_name}" if base_mod else imported_name

                # Check if `from pkg import submod` refers to a local module
                sub_local = self.module_map.get(sub_mod)
                if sub_local is not None:
                    self.result.import_edges.append(
                        ImportsEdge(src=file_path, dst=sub_local, line=imp.line)
                    )
                    bindings[bind_name] = _ResolvedBinding("local_module", sub_local)
                    continue

                local_path = self.module_map.get(base_mod)
                if local_path is not None:
                    self.result.import_edges.append(
                        ImportsEdge(src=file_path, dst=local_path, line=imp.line)
                    )
                    sym = self.symbols_by_file_qname.get((local_path, imported_name))
                    if sym is not None:
                        bindings[bind_name] = _ResolvedBinding("local_symbol", sym.id)
                    else:
                        bindings[bind_name] = _ResolvedBinding("local_module", local_path)
                elif base_mod and _is_stdlib_module(base_mod):
                    bindings[bind_name] = _ResolvedBinding("stdlib", f"{base_mod}.{imported_name}")
                else:
                    target_ext = f"{base_mod}.{imported_name}" if base_mod else imported_name
                    ext_id = self._ensure_external_node(target_ext)
                    self.result.import_edges.append(
                        ImportsEdge(src=file_path, dst=ext_id, line=imp.line)
                    )
                    bindings[bind_name] = _ResolvedBinding("external", target_ext)

            self.file_has_wildcard[file_path] = has_wildcard
            self.file_bindings[file_path] = bindings

    def _resolve_js_ts_imports(self, ef: ExtractedFile, known_files: set[str]) -> None:
        file_path = ef.file.rel_path
        bindings: dict[str, _ResolvedBinding] = {}
        emitted_edges: set[tuple[str, int]] = set()

        for imp in ef.imports:
            spec = imp.module or ""
            if not spec:
                continue

            if spec.startswith(".") or spec.startswith("@/"):
                target_file = (
                    _resolve_js_ts_alias(spec, known_files)
                    if spec.startswith("@/")
                    else _resolve_js_ts_relative(file_path, spec, known_files)
                )
                if target_file is not None:
                    if (target_file, imp.line) not in emitted_edges:
                        emitted_edges.add((target_file, imp.line))
                        self.result.import_edges.append(
                            ImportsEdge(src=file_path, dst=target_file, line=imp.line)
                        )
                    bind_name = imp.alias or imp.name
                    if bind_name:
                        sym = None
                        if imp.name and imp.name != "default":
                            sym = self.symbols_by_file_qname.get((target_file, imp.name))
                        elif imp.name == "default":
                            sym = self.symbols_by_file_qname.get((target_file, bind_name))
                        if sym is not None:
                            bindings[bind_name] = _ResolvedBinding("local_symbol", sym.id)
                        else:
                            bindings[bind_name] = _ResolvedBinding("local_module", target_file)
                continue

            # Node builtin `node:*` modules: treat like stdlib (no noisy ext nodes/calls)
            if spec.startswith("node:"):
                bind_name = imp.alias or imp.name
                if bind_name:
                    bindings[bind_name] = _ResolvedBinding("stdlib", spec)
                continue

            # Package / external import (e.g. "react", "express", "@scope/pkg")
            ext_id = self._ensure_external_node(spec)
            if (ext_id, imp.line) not in emitted_edges:
                emitted_edges.add((ext_id, imp.line))
                self.result.import_edges.append(
                    ImportsEdge(src=file_path, dst=ext_id, line=imp.line)
                )
            bind_name = imp.alias or imp.name
            if bind_name:
                target_ext = f"{spec}.{imp.name}" if imp.name and imp.name != "default" else spec
                bindings[bind_name] = _ResolvedBinding("external", target_ext)

        self.file_has_wildcard[file_path] = False
        self.file_bindings[file_path] = bindings

    def _match_generic_import_files(
        self, from_file: str, language: str, spec: str, kind: str, known_files: set[str]
    ) -> list[str]:
        if language in ("c", "cpp") and kind == "from":
            parent_dir = PurePosixPath(from_file).parent.as_posix()
            candidates = [
                posixpath.normpath(spec if parent_dir == "." else f"{parent_dir}/{spec}"),
                posixpath.normpath(spec),
                posixpath.normpath(f"include/{spec}"),
            ]
            for cand in candidates:
                if cand in known_files:
                    return [cand]
            clean_spec = posixpath.normpath(spec)
            return list(self.files_by_suffix.get(clean_spec, []))

        if language == "ruby" and kind == "from":
            parent_dir = PurePosixPath(from_file).parent.as_posix()
            base = posixpath.normpath(spec if parent_dir == "." else f"{parent_dir}/{spec}")
            for ext in ("", ".rb"):
                if f"{base}{ext}" in known_files:
                    return [f"{base}{ext}"]
            return []

        if language == "java":
            path_suffix = f"{spec.replace('.', '/')}.java"
            return list(self.files_by_suffix.get(path_suffix, []))

        if language == "go":
            clean = spec.lstrip("./")
            if not clean:
                return []
            # Exact directory suffix match via O(1) dictionary lookup
            parts = clean.split("/")
            for idx in range(len(parts)):
                sub = "/".join(parts[idx:])
                hits = self.go_files_by_dir_suffix.get(sub)
                if hits:
                    return list(hits)
            return []

        if language == "rust" and (spec.startswith("crate::") or spec.startswith("super::")):
            parts = spec.split("::")[1:]
            if not parts:
                return []
            rel = "/".join(parts)
            for cand in (f"src/{rel}.rs", f"src/{rel}/mod.rs", f"{rel}.rs", f"{rel}/mod.rs"):
                if cand in known_files:
                    return [cand]
            if len(parts) > 1:
                mod_rel = "/".join(parts[:-1])
                for cand in (f"src/{mod_rel}.rs", f"src/{mod_rel}/mod.rs", f"{mod_rel}.rs"):
                    if cand in known_files:
                        return [cand]
            return []

        if language in ("c_sharp", "php"):
            ns_path = spec.replace(".", "/").replace("\\", "/").lower()
            if language == "php":
                cand = f"{ns_path}.php"
                matches = self.php_files_by_lower_suffix.get(cand)
                if matches:
                    return list(matches)
            return list(self.files_by_parent_lower_suffix.get(ns_path, []))

        return []

    def _resolve_generic_imports(self, ef: ExtractedFile, known_files: set[str]) -> None:
        file_path = ef.file.rel_path
        bindings: dict[str, _ResolvedBinding] = {}
        emitted_edges: set[tuple[str, int]] = set()

        for imp in ef.imports:
            spec = imp.module or ""
            if not spec:
                continue

            matched = self._match_generic_import_files(
                file_path, ef.file.language, spec, imp.kind, known_files
            )
            if matched:
                for target_file in sorted(matched):
                    if target_file == file_path:
                        continue
                    if (target_file, imp.line) not in emitted_edges:
                        emitted_edges.add((target_file, imp.line))
                        self.result.import_edges.append(
                            ImportsEdge(src=file_path, dst=target_file, line=imp.line)
                        )
                    key = PurePosixPath(target_file).stem
                    bindings.setdefault(key, _ResolvedBinding("local_module", target_file))
                last_seg = spec.split("::")[-1].split(".")[-1].split("\\")[-1].split("/")[-1]
                if last_seg:
                    bindings.setdefault(last_seg, _ResolvedBinding("local_module", sorted(matched)[0]))
                continue

            ext_id = self._ensure_external_node(spec)
            if (ext_id, imp.line) not in emitted_edges:
                emitted_edges.add((ext_id, imp.line))
                self.result.import_edges.append(
                    ImportsEdge(src=file_path, dst=ext_id, line=imp.line)
                )
            last_seg = spec.split("::")[-1].split(".")[-1].split("\\")[-1].split("/")[-1]
            if last_seg:
                bindings.setdefault(last_seg, _ResolvedBinding("external", spec))

        self.file_has_wildcard[file_path] = False
        self.file_bindings[file_path] = bindings

    def _resolve_type_to_class(self, file_path: str, type_name: str) -> Optional[ExtractedSymbol]:
        """Resolve a class name (e.g. `Product` or `models.product.Product`) to a Class symbol."""
        short = type_name.split(".")[-1]
        cls_sym = self.classes_by_file_name.get((file_path, short))
        if cls_sym is not None:
            return cls_sym
        binding = self.file_bindings.get(file_path, {}).get(short)
        if binding and binding.kind == "local_symbol":
            sym = self.symbol_by_id.get(binding.target)
            if sym is not None and sym.type == "class":
                return sym
        return None

    def _resolve_calls(self) -> None:
        for ef in self.files:
            file_path = ef.file.rel_path
            bindings = self.file_bindings.get(file_path, {})

            for sym in ef.symbols:
                if sym.type not in ("function", "method"):
                    continue
                for call in sym.calls:
                    if ef.file.language in ("javascript", "typescript", "tsx"):
                        self._resolve_js_ts_call(sym, call, bindings)
                    elif ef.file.language != "python":
                        self._resolve_generic_call(sym, call, bindings)
                    else:
                        self._resolve_single_call(sym, call, bindings)

    def _resolve_generic_call(
        self,
        caller: ExtractedSymbol,
        call: CallSite,
        bindings: dict[str, _ResolvedBinding],
    ) -> None:
        file_path = caller.file_path
        if call.is_dynamic or not call.attr_chain:
            if not call.expr or call.expr.startswith("import("):
                return
            self.result.unresolved.append(
                UnresolvedCall(
                    function_id=caller.id,
                    expr=call.expr[:120],
                    line=call.line,
                    reason="dynamic_call",
                )
            )
            return

        chain = call.attr_chain
        if len(chain) == 1 and chain[0] in GENERIC_BUILTINS:
            return
        if len(chain) > 1 and chain[0] in GENERIC_RECEIVER_BUILTINS:
            return

        if len(chain) == 1:
            name = chain[0]
            local_sym = self.symbols_by_file_qname.get((file_path, name))
            if local_sym is not None:
                self.result.call_edges.append(
                    CallsEdge(src=caller.id, dst=local_sym.id, confidence="certain", line=call.line)
                )
                return

            # Check imported files for matching symbol
            imported_files = {
                b.target for b in bindings.values() if b.kind == "local_module"
            }
            for imp_file in sorted(imported_files):
                sym = self.symbols_by_file_qname.get((imp_file, name))
                if sym is not None:
                    self.result.call_edges.append(
                        CallsEdge(src=caller.id, dst=sym.id, confidence="certain", line=call.line)
                    )
                    return

            fn_matches = self.functions_by_name.get(name, [])
            if len(fn_matches) == 1:
                self.result.call_edges.append(
                    CallsEdge(src=caller.id, dst=fn_matches[0].id, confidence="possible", line=call.line)
                )
                return

            self.result.unresolved.append(
                UnresolvedCall(
                    function_id=caller.id,
                    expr=call.expr,
                    line=call.line,
                    reason="unknown_receiver",
                )
            )
            return

        receiver = chain[0]
        method_name = chain[-1]

        if receiver in ("this", "self") and len(chain) == 2 and caller.type == "method":
            enclosing_class = self.symbol_by_id.get(caller.parent)
            if enclosing_class is not None:
                target_method = self.symbols_by_file_qname.get(
                    (file_path, f"{enclosing_class.qualified_name}.{method_name}")
                )
                if target_method is not None:
                    self.result.call_edges.append(
                        CallsEdge(src=caller.id, dst=target_method.id, confidence="certain", line=call.line)
                    )
                    return

        binding = bindings.get(receiver)
        if binding is not None:
            if binding.kind == "local_module":
                sym = self.symbols_by_file_qname.get((binding.target, method_name))
                if sym is not None:
                    self.result.call_edges.append(
                        CallsEdge(src=caller.id, dst=sym.id, confidence="certain", line=call.line)
                    )
                    return
                m = self.methods_by_file_and_name.get((binding.target, method_name))
                if m is not None:
                    self.result.call_edges.append(
                        CallsEdge(src=caller.id, dst=m.id, confidence="likely", line=call.line)
                    )
                    return
            if binding.kind == "external":
                ext_id = self._ensure_external_node(f"{binding.target}.{method_name}")
                self.result.call_edges.append(
                    CallsEdge(src=caller.id, dst=ext_id, confidence="certain", line=call.line)
                )
                return

        if method_name in BUILTIN_METHOD_NAMES or method_name in JS_TS_BUILTIN_METHODS or method_name in COMMON_NOISE_METHODS:
            return

        candidates = self.methods_by_name.get(method_name, [])
        if len(candidates) == 1:
            self.result.call_edges.append(
                CallsEdge(src=caller.id, dst=candidates[0].id, confidence="possible", line=call.line)
            )
        elif len(candidates) > 1 and len(candidates) <= MAX_METHOD_CANDIDATE_LIST:
            self.result.unresolved.append(
                UnresolvedCall(
                    function_id=caller.id,
                    expr=call.expr,
                    line=call.line,
                    reason="ambiguous_attribute",
                )
            )
        elif len(candidates) == 0:
            self.result.unresolved.append(
                UnresolvedCall(
                    function_id=caller.id,
                    expr=call.expr,
                    line=call.line,
                    reason="unknown_receiver",
                )
            )

    def _resolve_js_ts_call(
        self,
        caller: ExtractedSymbol,
        call: CallSite,
        bindings: dict[str, _ResolvedBinding],
    ) -> None:
        file_path = caller.file_path

        if call.is_dynamic or not call.attr_chain:
            if not call.expr or call.expr.startswith("import("):
                return
            self.result.unresolved.append(
                UnresolvedCall(
                    function_id=caller.id,
                    expr=call.expr[:120],
                    line=call.line,
                    reason="dynamic_call",
                )
            )
            return

        chain = call.attr_chain

        # 1. Bare identifier call: `foo(...)`
        if len(chain) == 1:
            name = chain[0]
            if name in JS_TS_BUILTINS:
                return

            nested = self.symbols_by_file_qname.get((file_path, f"{caller.qualified_name}.{name}"))
            if nested is not None:
                self.result.call_edges.append(
                    CallsEdge(src=caller.id, dst=nested.id, confidence="certain", line=call.line)
                )
                return

            local_sym = self.symbols_by_file_qname.get((file_path, name))
            if local_sym is not None:
                self.result.call_edges.append(
                    CallsEdge(src=caller.id, dst=local_sym.id, confidence="certain", line=call.line)
                )
                return

            binding = bindings.get(name)
            if binding is not None:
                if binding.kind == "stdlib":
                    return
                if binding.kind == "local_symbol":
                    self.result.call_edges.append(
                        CallsEdge(src=caller.id, dst=binding.target, confidence="certain", line=call.line)
                    )
                    return
                if binding.kind == "local_module":
                    sym = self.symbols_by_file_qname.get((binding.target, name))
                    if sym is not None:
                        self.result.call_edges.append(
                            CallsEdge(src=caller.id, dst=sym.id, confidence="certain", line=call.line)
                        )
                        return
                if binding.kind == "external":
                    ext_id = self._ensure_external_node(binding.target)
                    self.result.call_edges.append(
                        CallsEdge(src=caller.id, dst=ext_id, confidence="certain", line=call.line)
                    )
                    return

            # Unique function name across repo -> `likely`
            fn_matches = self.functions_by_name.get(name, [])
            if len(fn_matches) == 1:
                self.result.call_edges.append(
                    CallsEdge(src=caller.id, dst=fn_matches[0].id, confidence="likely", line=call.line)
                )
                return

            self.result.unresolved.append(
                UnresolvedCall(
                    function_id=caller.id,
                    expr=call.expr,
                    line=call.line,
                    reason="unknown_receiver",
                )
            )
            return

        # 2. Member call: `obj.method(...)`
        receiver = chain[0]
        method_name = chain[-1]

        if receiver in JS_TS_BUILTINS:
            return

        if receiver == "this" and len(chain) == 2 and caller.type == "method":
            enclosing_class = self.symbol_by_id.get(caller.parent)
            if enclosing_class is not None:
                target_method = self.symbols_by_file_qname.get(
                    (file_path, f"{enclosing_class.qualified_name}.{method_name}")
                )
                if target_method is not None:
                    self.result.call_edges.append(
                        CallsEdge(src=caller.id, dst=target_method.id, confidence="certain", line=call.line)
                    )
                    return

        binding = bindings.get(receiver)
        if binding is not None:
            if binding.kind == "local_module" and len(chain) == 2:
                target_sym = self.symbols_by_file_qname.get((binding.target, method_name))
                if target_sym is not None:
                    self.result.call_edges.append(
                        CallsEdge(src=caller.id, dst=target_sym.id, confidence="certain", line=call.line)
                    )
                    return
            if binding.kind == "stdlib":
                return
            if binding.kind == "external":
                ext_id = self._ensure_external_node(f"{binding.target}.{'.'.join(chain[1:])}")
                self.result.call_edges.append(
                    CallsEdge(src=caller.id, dst=ext_id, confidence="certain", line=call.line)
                )
                return

        if method_name in JS_TS_BUILTIN_METHODS or method_name in COMMON_NOISE_METHODS:
            return

        candidates = self.methods_by_name.get(method_name, [])
        if len(candidates) == 1:
            self.result.call_edges.append(
                CallsEdge(src=caller.id, dst=candidates[0].id, confidence="possible", line=call.line)
            )
        elif len(candidates) > 1 and len(candidates) <= MAX_METHOD_CANDIDATE_LIST:
            self.result.unresolved.append(
                UnresolvedCall(
                    function_id=caller.id,
                    expr=call.expr,
                    line=call.line,
                    reason="ambiguous_attribute",
                )
            )
        elif len(candidates) == 0:
            self.result.unresolved.append(
                UnresolvedCall(
                    function_id=caller.id,
                    expr=call.expr,
                    line=call.line,
                    reason="unknown_receiver",
                )
            )

    def _resolve_single_call(
        self,
        caller: ExtractedSymbol,
        call: CallSite,
        bindings: dict[str, _ResolvedBinding],
    ) -> None:
        file_path = caller.file_path

        # Builtin `getattr(...)` itself is ignored; the dynamic invocation of its result is flagged.
        if call.is_getattr_call:
            return

        if call.is_dynamic or not call.attr_chain:
            if not call.expr or call.expr.startswith("import("):
                return
            self.result.unresolved.append(
                UnresolvedCall(
                    function_id=caller.id,
                    expr=call.expr[:120],
                    line=call.line,
                    reason="dynamic_call",
                )
            )
            return

        chain = call.attr_chain

        # 1. Bare name call: `foo(...)`
        if len(chain) == 1:
            name = chain[0]
            if name in BUILTIN_NAMES:
                return

            # Nested function inside caller
            nested = self.symbols_by_file_qname.get((file_path, f"{caller.qualified_name}.{name}"))
            if nested is not None:
                self.result.call_edges.append(
                    CallsEdge(src=caller.id, dst=nested.id, confidence="certain", line=call.line)
                )
                return

            # Same-file top-level symbol (including recursive self-call)
            local_sym = self.symbols_by_file_qname.get((file_path, name))
            if local_sym is not None:
                dst = (
                    self._class_call_target(local_sym)
                    if local_sym.type == "class"
                    else local_sym.id
                )
                self.result.call_edges.append(
                    CallsEdge(src=caller.id, dst=dst, confidence="certain", line=call.line)
                )
                return

            # Imported symbol
            binding = bindings.get(name)
            if binding is not None:
                if binding.kind == "stdlib":
                    return
                if binding.kind == "local_symbol":
                    target_sym = self.symbol_by_id[binding.target]
                    dst = (
                        self._class_call_target(target_sym)
                        if target_sym.type == "class"
                        else target_sym.id
                    )
                    self.result.call_edges.append(
                        CallsEdge(src=caller.id, dst=dst, confidence="certain", line=call.line)
                    )
                    return
                if binding.kind == "external":
                    ext_id = self._ensure_external_node(binding.target)
                    self.result.call_edges.append(
                        CallsEdge(src=caller.id, dst=ext_id, confidence="certain", line=call.line)
                    )
                    return

            # Unresolved bare name (e.g. wildcard import or unknown)
            self.result.unresolved.append(
                UnresolvedCall(
                    function_id=caller.id,
                    expr=call.expr,
                    line=call.line,
                    reason="unknown_receiver",
                )
            )
            return

        # 2. Attribute call: `receiver.attr(...)` or `a.b.c(...)`
        receiver = chain[0]
        method_name = chain[-1]

        # 2a. `self.method(...)` or `cls.method(...)` inside a class method
        if receiver in ("self", "cls") and len(chain) == 2 and caller.type == "method":
            enclosing_class = self.symbol_by_id.get(caller.parent)
            if enclosing_class is not None:
                target_method = self.symbols_by_file_qname.get(
                    (file_path, f"{enclosing_class.qualified_name}.{method_name}")
                )
                if target_method is not None:
                    self.result.call_edges.append(
                        CallsEdge(
                            src=caller.id,
                            dst=target_method.id,
                            confidence="certain",
                            line=call.line,
                        )
                    )
                    return
            self.result.unresolved.append(
                UnresolvedCall(
                    function_id=caller.id,
                    expr=call.expr,
                    line=call.line,
                    reason="unknown_receiver",
                )
            )
            return

        # 2b. Imported module or alias: `pr.format_currency(...)` or `os.path.join(...)`
        binding = bindings.get(receiver)
        if binding is not None and len(chain) == 2:
            if binding.kind == "stdlib":
                return
            if binding.kind == "local_module":
                target_sym = self.symbols_by_file_qname.get((binding.target, method_name))
                if target_sym is not None:
                    dst = (
                        self._class_call_target(target_sym)
                        if target_sym.type == "class"
                        else target_sym.id
                    )
                    self.result.call_edges.append(
                        CallsEdge(src=caller.id, dst=dst, confidence="certain", line=call.line)
                    )
                    return
            if binding.kind == "external":
                ext_id = self._ensure_external_node(f"{binding.target}.{method_name}")
                self.result.call_edges.append(
                    CallsEdge(src=caller.id, dst=ext_id, confidence="certain", line=call.line)
                )
                return

        if binding is not None and binding.kind == "stdlib":
            return
        if binding is not None and binding.kind == "external":
            ext_id = self._ensure_external_node(f"{binding.target}.{'.'.join(chain[1:])}")
            self.result.call_edges.append(
                CallsEdge(src=caller.id, dst=ext_id, confidence="certain", line=call.line)
            )
            return

        # 2c. Typed local variable (`cart = CartService(...)`) or annotated parameter (`product: Product`)
        if len(chain) == 2:
            if receiver in caller.var_types:
                cls_sym = self._resolve_type_to_class(file_path, caller.var_types[receiver])
                if cls_sym is not None:
                    target_method = self.symbols_by_file_qname.get(
                        (cls_sym.file_path, f"{cls_sym.qualified_name}.{method_name}")
                    )
                    if target_method is not None:
                        self.result.call_edges.append(
                            CallsEdge(
                                src=caller.id,
                                dst=target_method.id,
                                confidence="certain",
                                line=call.line,
                            )
                        )
                        return
            if receiver in caller.param_types:
                cls_sym = self._resolve_type_to_class(file_path, caller.param_types[receiver])
                if cls_sym is not None:
                    target_method = self.symbols_by_file_qname.get(
                        (cls_sym.file_path, f"{cls_sym.qualified_name}.{method_name}")
                    )
                    if target_method is not None:
                        self.result.call_edges.append(
                            CallsEdge(
                                src=caller.id,
                                dst=target_method.id,
                                confidence="likely",
                                line=call.line,
                            )
                        )
                        return

        # 2d. Untyped receiver fallback: ignore common builtin/noise methods
        if method_name in BUILTIN_METHOD_NAMES or method_name in COMMON_NOISE_METHODS:
            return

        candidates = self.methods_by_name.get(method_name, [])
        if len(candidates) == 1:
            self.result.call_edges.append(
                CallsEdge(
                    src=caller.id,
                    dst=candidates[0].id,
                    confidence="possible",
                    line=call.line,
                )
            )
        elif len(candidates) > 1 and len(candidates) <= MAX_METHOD_CANDIDATE_LIST:
            self.result.unresolved.append(
                UnresolvedCall(
                    function_id=caller.id,
                    expr=call.expr,
                    line=call.line,
                    reason="ambiguous_attribute",
                )
            )
        elif len(candidates) == 0:
            self.result.unresolved.append(
                UnresolvedCall(
                    function_id=caller.id,
                    expr=call.expr,
                    line=call.line,
                    reason="unknown_receiver",
                )
            )

    def resolve(self) -> ResolutionResult:
        self._resolve_imports()
        self._resolve_calls()
        return self.result


def resolve_repository(extracted_files: list[ExtractedFile]) -> ResolutionResult:
    """Resolve imports and call sites across all extracted files in a repository."""
    return _RepoResolver(extracted_files).resolve()
