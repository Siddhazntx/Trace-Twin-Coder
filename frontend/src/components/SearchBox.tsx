import { useEffect, useMemo, useRef, useState } from "react";
import type { GraphNode } from "../types";

export interface SearchBoxProps {
  nodes: GraphNode[];
  showTests: boolean;
  showExternal: boolean;
  onSelectNode: (nodeId: string) => void;
}

const KIND_BADGE: Record<string, { bg: string; fg: string }> = {
  folder: { bg: "#1e3a5f", fg: "#93c5fd" },
  file: { bg: "#1e293b", fg: "#7dd3fc" },
  class: { bg: "#3b1f5e", fg: "#d8b4fe" },
  function: { bg: "#14452f", fg: "#86efac" },
  method: { bg: "#164e63", fg: "#67e8f9" },
  external: { bg: "#3f2e18", fg: "#fcd34d" },
};

export function SearchBox({
  nodes,
  showTests,
  showExternal,
  onSelectNode,
}: SearchBoxProps) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    const results: GraphNode[] = [];
    for (const node of nodes) {
      if (node.id === "dir:.") continue;
      if (!showTests && node.is_test) continue;
      if (!showExternal && node.type === "external") continue;

      const haystack = `${node.name} ${node.path ?? ""} ${node.id}`.toLowerCase();
      if (haystack.includes(q)) {
        results.push(node);
        if (results.length >= 25) break;
      }
    }
    return results;
  }, [nodes, query, showTests, showExternal]);

  const handleSelect = (nodeId: string) => {
    onSelectNode(nodeId);
    setOpen(false);
    setQuery("");
  };

  return (
    <div ref={containerRef} style={{ position: "relative", width: 205, flexShrink: 1, minWidth: 150 }}>
      <input
        type="search"
        value={query}
        placeholder="Search symbols or files..."
        aria-label="Search symbols or files"
        onFocus={() => setOpen(true)}
        onChange={(e) => {
          setQuery(e.target.value);
          setOpen(true);
        }}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            setOpen(false);
          } else if (e.key === "Enter" && matches.length > 0) {
            handleSelect(matches[0].id);
          }
        }}
        style={{
          width: "100%",
          padding: "5px 10px",
          fontSize: 12,
          borderRadius: 6,
          border: "1px solid #334155",
          background: "#1e293b",
          color: "#e2e8f0",
          outline: "none",
        }}
      />

      {open && query.trim().length > 0 && (
        <div
          role="listbox"
          style={{
            position: "absolute",
            top: "calc(100% + 4px)",
            left: 0,
            right: 0,
            maxHeight: 300,
            overflowY: "auto",
            background: "#0f172a",
            border: "1px solid #334155",
            borderRadius: 8,
            boxShadow: "0 12px 24px rgba(2, 6, 23, 0.7)",
            zIndex: 60,
          }}
        >
          {matches.length === 0 ? (
            <div style={{ padding: "10px 12px", fontSize: 12, color: "#64748b" }}>
              No matching symbols or files.
            </div>
          ) : (
            matches.map((node) => {
              const badge = KIND_BADGE[node.type] ?? KIND_BADGE.function;
              return (
                <button
                  key={node.id}
                  type="button"
                  role="option"
                  onClick={() => handleSelect(node.id)}
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "flex-start",
                    gap: 2,
                    width: "100%",
                    padding: "7px 10px",
                    border: "none",
                    borderBottom: "1px solid #1e293b",
                    background: "transparent",
                    color: "#e2e8f0",
                    cursor: "pointer",
                    textAlign: "left",
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 6,
                      width: "100%",
                    }}
                  >
                    <span
                      style={{
                        fontSize: 9,
                        fontWeight: 700,
                        textTransform: "uppercase",
                        padding: "1px 5px",
                        borderRadius: 4,
                        background: badge.bg,
                        color: badge.fg,
                        flexShrink: 0,
                      }}
                    >
                      {node.type}
                    </span>
                    <span
                      style={{
                        fontSize: 12,
                        fontWeight: 600,
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                      }}
                    >
                      {node.name}
                    </span>
                  </div>
                  <span
                    style={{
                      fontSize: 10,
                      color: "#64748b",
                      fontFamily: "monospace",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                      width: "100%",
                    }}
                  >
                    {node.path ?? node.id}
                  </span>
                </button>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
