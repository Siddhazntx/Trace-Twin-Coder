import { useEffect, useMemo, useRef, useState } from "react";
import { Search } from "lucide-react";
import type { GraphNode } from "../types";

export interface SearchBoxProps {
  nodes: GraphNode[];
  showTests: boolean;
  showExternal: boolean;
  onSelectNode: (nodeId: string) => void;
}

const KIND_BADGE: Record<string, { bg: string; fg: string }> = {
  folder: { bg: "#1e293b", fg: "#cbd5e1" },
  file: { bg: "#1e293b", fg: "#cbd5e1" },
  class: { bg: "#2e1f47", fg: "#d8b4fe" },
  function: { bg: "#14382c", fg: "#6ee7b7" },
  method: { bg: "#14382c", fg: "#6ee7b7" },
  external: { bg: "#3b2c16", fg: "#fcd34d" },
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
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    };
    const handleSlashKey = (event: KeyboardEvent) => {
      if (
        event.key === "/" &&
        document.activeElement?.tagName !== "INPUT" &&
        document.activeElement?.tagName !== "TEXTAREA"
      ) {
        event.preventDefault();
        inputRef.current?.focus();
        setOpen(true);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    window.addEventListener("keydown", handleSlashKey);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      window.removeEventListener("keydown", handleSlashKey);
    };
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
    inputRef.current?.blur();
  };

  return (
    <div
      ref={containerRef}
      style={{ position: "relative", width: 240, flexShrink: 1, minWidth: 160 }}
    >
      <Search
        size={13}
        style={{
          position: "absolute",
          left: 9,
          top: "50%",
          transform: "translateY(-50%)",
          color: "#64748b",
          pointerEvents: "none",
        }}
      />
      <input
        ref={inputRef}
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
            inputRef.current?.blur();
          } else if (e.key === "Enter" && matches.length > 0) {
            handleSelect(matches[0].id);
          }
        }}
        style={{
          width: "100%",
          padding: "5px 28px 5px 28px",
          fontSize: 12,
          borderRadius: 6,
          border: "1px solid #262d3d",
          background: "#12151c",
          color: "#e2e8f0",
          outline: "none",
        }}
      />
      {!query && (
        <span
          style={{
            position: "absolute",
            right: 7,
            top: "50%",
            transform: "translateY(-50%)",
            fontSize: 10,
            fontFamily: "monospace",
            color: "#64748b",
            border: "1px solid #262d3d",
            borderRadius: 3,
            padding: "0px 4px",
            lineHeight: "15px",
            pointerEvents: "none",
          }}
        >
          /
        </span>
      )}

      {open && query.trim().length > 0 && (
        <div
          role="listbox"
          className="dark-scroll"
          style={{
            position: "absolute",
            top: "calc(100% + 5px)",
            left: 0,
            right: 0,
            maxHeight: 310,
            overflowY: "auto",
            background: "#171b24",
            border: "1px solid #323b4f",
            borderRadius: 8,
            boxShadow: "0 16px 32px rgba(0, 0, 0, 0.7)",
            zIndex: 70,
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
                  className="hover-row"
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "flex-start",
                    gap: 2,
                    width: "100%",
                    padding: "7px 10px",
                    border: "none",
                    borderBottom: "1px solid #262d3d",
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
                        fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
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
