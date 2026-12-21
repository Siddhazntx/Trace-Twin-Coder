import { useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  FileCode2,
  Folder,
  FolderOpen,
  Search,
  X,
} from "lucide-react";
import type { GraphNode, GraphPayload } from "../types";

export interface FileTreeProps {
  graph: GraphPayload | null;
  selectedNodeId: string | null;
  showTests: boolean;
  onFocusNode: (nodeId: string) => void;
  onDrillInto: (scopeId: string | null) => void;
  onOpenControls?: () => void;
}

interface FlatTreeRow {
  node: GraphNode;
  depth: number;
  hasChildren: boolean;
  isExpanded: boolean;
}

function getFileAccentColor(pathOrName: string): { color: string; tag: string } {
  const lower = pathOrName.toLowerCase();
  if (lower.endsWith(".py")) return { color: "#60a5fa", tag: "PY" };
  if (lower.endsWith(".tsx")) return { color: "#38bdf8", tag: "TSX" };
  if (lower.endsWith(".ts")) return { color: "#38bdf8", tag: "TS" };
  if (lower.endsWith(".jsx")) return { color: "#facc15", tag: "JSX" };
  if (lower.endsWith(".js") || lower.endsWith(".mjs") || lower.endsWith(".cjs")) {
    return { color: "#facc15", tag: "JS" };
  }
  if (lower.endsWith(".java")) return { color: "#fb923c", tag: "JV" };
  if (lower.endsWith(".go")) return { color: "#22d3ee", tag: "GO" };
  if (lower.endsWith(".rs")) return { color: "#f97316", tag: "RS" };
  if (lower.endsWith(".cs")) return { color: "#a78bfa", tag: "C#" };
  if (
    lower.endsWith(".cpp") ||
    lower.endsWith(".cc") ||
    lower.endsWith(".cxx") ||
    lower.endsWith(".hpp") ||
    lower.endsWith(".h")
  ) {
    return { color: "#818cf8", tag: "C+" };
  }
  if (lower.endsWith(".c")) return { color: "#818cf8", tag: "C" };
  if (lower.endsWith(".php")) return { color: "#c084fc", tag: "PHP" };
  if (lower.endsWith(".rb")) return { color: "#f43f5e", tag: "RB" };
  return { color: "#94a3b8", tag: "" };
}

export function FileTree({
  graph,
  selectedNodeId,
  showTests,
  onFocusNode,
  onDrillInto,
  onOpenControls,
}: FileTreeProps) {
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set());
  const [showFilter, setShowFilter] = useState(false);
  const [filterText, setFilterText] = useState("");
  const rowRefs = useRef<Map<string, HTMLDivElement>>(new Map());

  const { nodeById, childrenByParent, allFolderIds } = useMemo(() => {
    const byId = new Map<string, GraphNode>();
    const byParent = new Map<string, GraphNode[]>();
    const folderIds: string[] = [];

    if (!graph) {
      return { nodeById: byId, childrenByParent: byParent, allFolderIds: folderIds };
    }

    for (const n of graph.nodes) {
      byId.set(n.id, n);
    }

    for (const n of graph.nodes) {
      if (n.type !== "folder" && n.type !== "file") continue;
      if (n.id === "dir:.") continue;
      if (!showTests && n.is_test) continue;

      if (n.type === "folder") {
        folderIds.push(n.id);
      }

      const rawParent = n.parent && byId.has(n.parent) ? n.parent : "dir:.";
      const parentKey = rawParent === n.id ? "dir:." : rawParent;
      const list = byParent.get(parentKey) ?? [];
      list.push(n);
      byParent.set(parentKey, list);
    }

    // Sort each sibling list: folders first, then files, alphabetically
    for (const list of byParent.values()) {
      list.sort((a, b) => {
        if (a.type !== b.type) {
          return a.type === "folder" ? -1 : 1;
        }
        return a.name.localeCompare(b.name, undefined, { sensitivity: "base" });
      });
    }

    return { nodeById: byId, childrenByParent: byParent, allFolderIds: folderIds };
  }, [graph, showTests]);

  // Reset tree expansion cleanly when repo changes (expand top-level folders for small trees)
  useEffect(() => {
    if (!graph) {
      setExpandedIds(new Set());
      return;
    }
    const topFolders = (childrenByParent.get("dir:.") ?? [])
      .filter((n) => n.type === "folder")
      .map((n) => n.id);
    if (allFolderIds.length <= 15) {
      setExpandedIds(new Set(allFolderIds));
    } else {
      setExpandedIds(new Set(topFolders));
    }
    setFilterText("");
  }, [graph?.repo.name, graph?.repo.indexed_at]); // eslint-disable-line react-hooks/exhaustive-deps

  // Resolve selected graph node to its file or folder row ID
  const activeRowId = useMemo(() => {
    if (!selectedNodeId) return null;
    let cur: string | null | undefined = selectedNodeId;
    const seen = new Set<string>();
    while (cur && !seen.has(cur)) {
      seen.add(cur);
      const n = nodeById.get(cur);
      if (!n) return null;
      if (n.type === "file" || (n.type === "folder" && n.id !== "dir:.")) {
        return n.id;
      }
      cur = n.parent;
    }
    return null;
  }, [selectedNodeId, nodeById]);

  // Auto-expand ancestor folders and scroll active item into view when selected on graph
  useEffect(() => {
    if (!activeRowId) return;
    const ancestors: string[] = [];
    let cur = nodeById.get(activeRowId)?.parent;
    const seen = new Set<string>();
    while (cur && cur !== "dir:." && !seen.has(cur)) {
      seen.add(cur);
      ancestors.push(cur);
      cur = nodeById.get(cur)?.parent;
    }
    if (ancestors.length > 0) {
      setExpandedIds((prev) => {
        let changed = false;
        const next = new Set(prev);
        for (const id of ancestors) {
          if (!next.has(id)) {
            next.add(id);
            changed = true;
          }
        }
        return changed ? next : prev;
      });
    }

    const raf = window.requestAnimationFrame(() => {
      const el = rowRefs.current.get(activeRowId);
      el?.scrollIntoView({ block: "nearest", inline: "nearest" });
    });
    return () => window.cancelAnimationFrame(raf);
  }, [activeRowId, nodeById]);

  // Filter visibility set when quick filter query is active
  const filterVisibleIds = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    if (!q) return null;
    const visible = new Set<string>();
    for (const n of nodeById.values()) {
      if (n.type !== "folder" && n.type !== "file") continue;
      if (n.id === "dir:.") continue;
      if (!showTests && n.is_test) continue;
      const target = `${n.name} ${n.path ?? ""}`.toLowerCase();
      if (target.includes(q)) {
        let cur: string | null | undefined = n.id;
        const seen = new Set<string>();
        while (cur && cur !== "dir:." && !seen.has(cur)) {
          seen.add(cur);
          visible.add(cur);
          cur = nodeById.get(cur)?.parent;
        }
      }
    }
    return visible;
  }, [filterText, nodeById, showTests]);

  // Flatten visible rows for rendering
  const flatRows = useMemo(() => {
    const rows: FlatTreeRow[] = [];
    const visit = (parentId: string, depth: number) => {
      const kids = childrenByParent.get(parentId) ?? [];
      for (const node of kids) {
        if (filterVisibleIds && !filterVisibleIds.has(node.id)) {
          continue;
        }
        const subKids = (childrenByParent.get(node.id) ?? []).filter(
          (k) => !filterVisibleIds || filterVisibleIds.has(k.id)
        );
        const hasChildren = node.type === "folder" && subKids.length > 0;
        const isExpanded =
          node.type === "folder" &&
          (filterVisibleIds ? true : expandedIds.has(node.id));
        rows.push({ node, depth, hasChildren, isExpanded });
        if (isExpanded && hasChildren) {
          visit(node.id, depth + 1);
        }
      }
    };
    visit("dir:.", 0);
    return rows;
  }, [childrenByParent, expandedIds, filterVisibleIds]);

  const toggleFolderOnly = (folderId: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(folderId)) next.delete(folderId);
      else next.add(folderId);
      return next;
    });
  };

  const expandFolderInTree = (folderId: string) => {
    setExpandedIds((prev) => {
      if (prev.has(folderId)) return prev;
      const next = new Set(prev);
      next.add(folderId);
      return next;
    });
  };

  return (
    <div
      aria-label="Project File Explorer"
      style={{
        display: "flex",
        flexDirection: "column",
        height: "100%",
        minHeight: 0,
        background: "#141821",
      }}
    >
      {/* Explorer Header */}
      <div
        style={{
          height: 30,
          padding: "0 8px 0 12px",
          borderBottom: "1px solid #262d3d",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 6,
          flexShrink: 0,
          background: "#171b24",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 6,
            minWidth: 0,
          }}
        >
          <span
            style={{
              fontSize: 10,
              fontWeight: 700,
              textTransform: "uppercase",
              letterSpacing: "0.08em",
              color: "#94a3b8",
              flexShrink: 0,
            }}
          >
            Explorer
          </span>
          {graph?.repo.name && (
            <button
              type="button"
              onClick={onOpenControls}
              title={`Active repo: ${graph.repo.name} (click to switch in Controls)`}
              style={{
                fontSize: 10,
                fontWeight: 600,
                color: "#60a5fa",
                background: "rgba(96, 165, 250, 0.12)",
                border: "1px solid rgba(96, 165, 250, 0.25)",
                padding: "1px 6px",
                borderRadius: 4,
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
                cursor: onOpenControls ? "pointer" : "default",
              }}
            >
              {graph.repo.name}
            </button>
          )}
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 2, flexShrink: 0 }}>
          <button
            type="button"
            onClick={() => {
              setShowFilter((v) => {
                if (v) setFilterText("");
                return !v;
              });
            }}
            title="Filter files"
            aria-label="Filter files"
            style={treeHeaderBtnStyle(showFilter)}
          >
            <Search size={12} />
          </button>
          <button
            type="button"
            onClick={() => setExpandedIds(new Set(allFolderIds))}
            title="Expand all folders"
            aria-label="Expand all folders"
            style={treeHeaderBtnStyle(false)}
          >
            <ChevronsUpDown size={12} />
          </button>
          <button
            type="button"
            onClick={() => setExpandedIds(new Set())}
            title="Collapse all folders"
            aria-label="Collapse all folders"
            style={treeHeaderBtnStyle(false)}
          >
            <ChevronsDownUp size={12} />
          </button>
        </div>
      </div>

      {/* Optional Inline Tree Filter */}
      {showFilter && (
        <div
          style={{
            padding: "5px 8px",
            borderBottom: "1px solid #262d3d",
            background: "#12151c",
            display: "flex",
            alignItems: "center",
            gap: 5,
            flexShrink: 0,
          }}
        >
          <input
            type="text"
            value={filterText}
            onChange={(e) => setFilterText(e.target.value)}
            placeholder="Filter file or folder..."
            autoFocus
            style={{
              flex: 1,
              minWidth: 0,
              background: "#171b24",
              border: "1px solid #262d3d",
              borderRadius: 4,
              padding: "3px 6px",
              color: "#e2e8f0",
              fontSize: 11,
              outline: "none",
            }}
          />
          {filterText && (
            <button
              type="button"
              onClick={() => setFilterText("")}
              aria-label="Clear filter"
              style={treeHeaderBtnStyle(false)}
            >
              <X size={11} />
            </button>
          )}
        </div>
      )}

      {/* Dual-axis Scrollable Tree Container */}
      <div
        className="dark-scroll"
        style={{
          flex: 1,
          minHeight: 0,
          overflow: "auto",
        }}
      >
        {!graph ? (
          <div style={{ padding: "12px", fontSize: 11, color: "#64748b" }}>
            Loading repository tree...
          </div>
        ) : flatRows.length === 0 ? (
          <div style={{ padding: "12px", fontSize: 11, color: "#64748b" }}>
            No matching files or folders.
          </div>
        ) : (
          <div
            role="tree"
            aria-label="Repository files"
            style={{
              minWidth: "100%",
              width: "max-content",
              padding: "4px 0 8px",
            }}
          >
            {flatRows.map(({ node, depth, hasChildren, isExpanded }) => {
              const isSelected = activeRowId === node.id;
              const isFolder = node.type === "folder";
              const accent = !isFolder ? getFileAccentColor(node.path ?? node.name) : null;

              return (
                <div
                  key={node.id}
                  ref={(el) => {
                    if (el) rowRefs.current.set(node.id, el);
                    else rowRefs.current.delete(node.id);
                  }}
                  role="treeitem"
                  aria-selected={isSelected}
                  aria-expanded={isFolder ? isExpanded : undefined}
                  onClick={() => {
                    if (isFolder) {
                      expandFolderInTree(node.id);
                      onFocusNode(node.id);
                    } else {
                      onFocusNode(node.id);
                    }
                  }}
                  onDoubleClick={(e) => {
                    if (isFolder) {
                      e.stopPropagation();
                      expandFolderInTree(node.id);
                      onDrillInto(node.id);
                    }
                  }}
                  title={node.path ?? node.name}
                  className="hover-row"
                  style={{
                    position: "relative",
                    display: "flex",
                    alignItems: "center",
                    gap: 5,
                    height: 24,
                    paddingLeft: 8 + depth * 14,
                    paddingRight: 14,
                    cursor: "pointer",
                    whiteSpace: "nowrap",
                    background: isSelected ? "rgba(59, 130, 246, 0.18)" : "transparent",
                    borderLeft: isSelected
                      ? "2px solid #60a5fa"
                      : "2px solid transparent",
                    color: isSelected
                      ? "#f8fafc"
                      : node.is_test
                      ? "#86efac"
                      : "#cbd5e1",
                    fontSize: 12,
                    userSelect: "none",
                  }}
                >
                  {/* Vertical VS Code indentation guides */}
                  {Array.from({ length: depth }).map((_, idx) => (
                    <span
                      key={idx}
                      aria-hidden="true"
                      style={{
                        position: "absolute",
                        top: 0,
                        bottom: 0,
                        left: 14 + idx * 14,
                        width: 1,
                        background: "#262d3d",
                      }}
                    />
                  ))}

                  {/* Chevron slot */}
                  {isFolder ? (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleFolderOnly(node.id);
                      }}
                      aria-label={isExpanded ? `Collapse ${node.name}` : `Expand ${node.name}`}
                      style={{
                        width: 15,
                        height: 15,
                        padding: 0,
                        border: "none",
                        background: "transparent",
                        color: "#94a3b8",
                        display: "inline-flex",
                        alignItems: "center",
                        justifyContent: "center",
                        cursor: "pointer",
                        flexShrink: 0,
                        visibility: hasChildren ? "visible" : "hidden",
                      }}
                    >
                      {isExpanded ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                    </button>
                  ) : (
                    <span style={{ width: 15, flexShrink: 0 }} />
                  )}

                  {/* File / Folder Icon */}
                  {isFolder ? (
                    isExpanded ? (
                      <FolderOpen size={14} style={{ color: "#93c5fd", flexShrink: 0 }} />
                    ) : (
                      <Folder size={14} style={{ color: "#60a5fa", flexShrink: 0 }} />
                    )
                  ) : (
                    <FileCode2
                      size={13}
                      style={{ color: accent?.color ?? "#94a3b8", flexShrink: 0 }}
                    />
                  )}

                  {/* Filename / Foldername (never wraps or truncates) */}
                  <span
                    style={{
                      fontFamily:
                        'ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
                      fontWeight: isSelected ? 600 : 400,
                      whiteSpace: "nowrap",
                    }}
                  >
                    {node.name}
                  </span>

                  {!isFolder && accent?.tag && (
                    <span
                      style={{
                        marginLeft: 4,
                        fontSize: 8.5,
                        fontWeight: 700,
                        color: accent.color,
                        opacity: 0.75,
                        fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
                      }}
                    >
                      {accent.tag}
                    </span>
                  )}

                  {node.is_test && (
                    <span
                      style={{
                        marginLeft: 4,
                        fontSize: 8.5,
                        fontWeight: 700,
                        color: "#34d399",
                        background: "rgba(52, 211, 153, 0.14)",
                        padding: "0 4px",
                        borderRadius: 3,
                      }}
                    >
                      TEST
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

function treeHeaderBtnStyle(active: boolean): React.CSSProperties {
  return {
    width: 20,
    height: 20,
    padding: 0,
    borderRadius: 4,
    border: "none",
    background: active ? "rgba(96, 165, 250, 0.18)" : "transparent",
    color: active ? "#93c5fd" : "#94a3b8",
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    cursor: "pointer",
  };
}
