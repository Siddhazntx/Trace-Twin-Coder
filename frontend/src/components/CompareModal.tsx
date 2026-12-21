import { useEffect, useMemo, useState } from "react";
import { diffLines } from "diff";
import { Check, Copy, ExternalLink, X } from "lucide-react";
import type { CloneType, GraphNode, GraphPayload } from "../types";

export interface CompareModalProps {
  graph: GraphPayload;
  leftId: string;
  rightId: string;
  similarity: number;
  cloneType: CloneType;
  onClose: () => void;
}

interface SideBySideRow {
  leftLine: number | null;
  leftText: string | null;
  leftKind: "common" | "removed" | "empty";
  rightLine: number | null;
  rightText: string | null;
  rightKind: "common" | "added" | "empty";
}

function splitLinesPreserve(value: string): string[] {
  const lines = value.split("\n");
  if (lines.length > 0 && lines[lines.length - 1] === "") {
    lines.pop();
  }
  return lines;
}

function buildSideBySideRows(
  leftCode: string,
  rightCode: string,
  leftStartLine: number,
  rightStartLine: number
): SideBySideRow[] {
  const parts = diffLines(leftCode, rightCode);
  const rows: SideBySideRow[] = [];

  let lNum = leftStartLine;
  let rNum = rightStartLine;
  let i = 0;

  while (i < parts.length) {
    const part = parts[i];

    if (part.removed && i + 1 < parts.length && parts[i + 1].added) {
      const removedLines = splitLinesPreserve(part.value);
      const addedLines = splitLinesPreserve(parts[i + 1].value);
      const maxLen = Math.max(removedLines.length, addedLines.length);

      for (let k = 0; k < maxLen; k++) {
        const hasLeft = k < removedLines.length;
        const hasRight = k < addedLines.length;
        rows.push({
          leftLine: hasLeft ? lNum++ : null,
          leftText: hasLeft ? removedLines[k] : null,
          leftKind: hasLeft ? "removed" : "empty",
          rightLine: hasRight ? rNum++ : null,
          rightText: hasRight ? addedLines[k] : null,
          rightKind: hasRight ? "added" : "empty",
        });
      }
      i += 2;
      continue;
    }

    if (part.removed) {
      for (const line of splitLinesPreserve(part.value)) {
        rows.push({
          leftLine: lNum++,
          leftText: line,
          leftKind: "removed",
          rightLine: null,
          rightText: null,
          rightKind: "empty",
        });
      }
      i += 1;
      continue;
    }

    if (part.added) {
      for (const line of splitLinesPreserve(part.value)) {
        rows.push({
          leftLine: null,
          leftText: null,
          leftKind: "empty",
          rightLine: rNum++,
          rightText: line,
          rightKind: "added",
        });
      }
      i += 1;
      continue;
    }

    for (const line of splitLinesPreserve(part.value)) {
      rows.push({
        leftLine: lNum++,
        leftText: line,
        leftKind: "common",
        rightLine: rNum++,
        rightText: line,
        rightKind: "common",
      });
    }
    i += 1;
  }

  return rows;
}

function nearestCommonFolder(leftPath?: string | null, rightPath?: string | null): string {
  if (!leftPath || !rightPath) return "the repository root";
  const leftParts = leftPath.split("/").slice(0, -1);
  const rightParts = rightPath.split("/").slice(0, -1);
  const common: string[] = [];
  for (let i = 0; i < Math.min(leftParts.length, rightParts.length); i++) {
    if (leftParts[i] === rightParts[i]) {
      common.push(leftParts[i]);
    } else {
      break;
    }
  }
  return common.length > 0 ? common.join("/") : "the repository root";
}

function formatLocation(node?: GraphNode): string {
  if (!node) return "";
  if (node.path && node.start_line != null && node.end_line != null) {
    return `${node.path}:${node.start_line}-${node.end_line}`;
  }
  return node.path ?? node.id;
}

function estimateTokens(code?: string | null): number {
  if (!code) return 0;
  return code
    .split(/[^A-Za-z0-9_]+/)
    .filter(Boolean).length;
}

function buildVsCodeUrl(localRoot: string, path: string, line?: number | null): string {
  const normRoot = localRoot.trim().replace(/\\/g, "/").replace(/\/+$/, "");
  const cleanPath = path.replace(/^\/+/, "");
  const prefix = normRoot.startsWith("/") ? normRoot : `/${normRoot}`;
  return `vscode://file${prefix}/${cleanPath}:${line ?? 1}:1`;
}

export function CompareModal({
  graph,
  leftId,
  rightId,
  similarity,
  cloneType,
  onClose,
}: CompareModalProps) {
  const [copiedSide, setCopiedSide] = useState<"left" | "right" | null>(null);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const { leftNode, rightNode, rows, hint, leftTokens, rightTokens } = useMemo(() => {
    const byId = new Map(graph.nodes.map((n) => [n.id, n]));
    const left = byId.get(leftId);
    const right = byId.get(rightId);
    const diffRows = buildSideBySideRows(
      left?.code ?? "",
      right?.code ?? "",
      left?.start_line ?? 1,
      right?.start_line ?? 1
    );
    const folder = nearestCommonFolder(left?.path, right?.path);
    const pct = Math.round(similarity * 100);
    return {
      leftNode: left,
      rightNode: right,
      rows: diffRows,
      hint: `These 2 functions are ${pct}% similar. Consider extracting a shared helper into ${folder}.`,
      leftTokens: estimateTokens(left?.code),
      rightTokens: estimateTokens(right?.code),
    };
  }, [graph.nodes, leftId, rightId, similarity]);

  const pct = Math.round(similarity * 100);
  const localRoot = (() => {
    try {
      return window.localStorage.getItem(`twintrace:localRoot:${graph.repo.name}`) ?? "";
    } catch {
      return "";
    }
  })();

  const handleCopy = (side: "left" | "right", node?: GraphNode) => {
    if (!node?.path) return;
    const text = node.start_line != null ? `${node.path}:${node.start_line}` : node.path;
    navigator.clipboard
      ?.writeText(text)
      .then(() => {
        setCopiedSide(side);
        window.setTimeout(() => setCopiedSide(null), 1400);
      })
      .catch(() => {});
  };

  const handleOpenVsCode = (node?: GraphNode) => {
    if (!node?.path) return;
    let root = localRoot.trim();
    if (!root) {
      const entered = window.prompt(
        `Enter the local folder path for "${graph.repo.name}":`
      );
      if (!entered || !entered.trim()) return;
      root = entered.trim();
      try {
        window.localStorage.setItem(`twintrace:localRoot:${graph.repo.name}`, root);
      } catch {
        // Ignore storage errors
      }
    }
    window.location.href = buildVsCodeUrl(root, node.path, node.start_line);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Compare similar functions"
      onClick={onClose}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 80,
        background: "rgba(10, 13, 18, 0.8)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 20,
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: "min(1140px, 95vw)",
          maxHeight: "88vh",
          background: "#171b24",
          border: "1px solid #323b4f",
          borderRadius: 12,
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
          boxShadow: "0 24px 48px rgba(0, 0, 0, 0.75)",
        }}
      >
        {/* Modal Header */}
        <div
          style={{
            padding: "12px 16px",
            borderBottom: "1px solid #262d3d",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 12,
            flexWrap: "wrap",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            <span style={{ fontSize: 15, fontWeight: 700, color: "#f8fafc" }}>
              Clone Comparison
            </span>
            <span
              style={{
                fontSize: 11,
                fontWeight: 700,
                padding: "2px 8px",
                borderRadius: 5,
                background: cloneType === "exact" ? "#581c87" : "#3b0764",
                color: "#e9d5ff",
                textTransform: "uppercase",
              }}
            >
              {cloneType} · {pct}% similar
            </span>
            <span
              style={{
                fontSize: 11,
                fontFamily: "monospace",
                color: "#94a3b8",
                padding: "2px 7px",
                borderRadius: 5,
                background: "#1e2330",
                border: "1px solid #262d3d",
              }}
            >
              {leftTokens} vs {rightTokens} tokens
            </span>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close comparison modal"
            style={{
              background: "#12151c",
              border: "1px solid #262d3d",
              borderRadius: 6,
              color: "#94a3b8",
              width: 28,
              height: 28,
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              cursor: "pointer",
            }}
          >
            <X size={15} />
          </button>
        </div>

        {/* Refactor Hint */}
        <div
          style={{
            padding: "8px 16px",
            background: "rgba(192, 132, 252, 0.1)",
            borderBottom: "1px solid #262d3d",
            fontSize: 12,
            color: "#e9d5ff",
          }}
        >
          {hint}
        </div>

        {/* Column Headers with VS Code & Copy Links */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "1fr 1fr",
            borderBottom: "1px solid #262d3d",
            background: "#1e2330",
          }}
        >
          {[
            { side: "left" as const, node: leftNode, fallbackId: leftId, tokens: leftTokens },
            { side: "right" as const, node: rightNode, fallbackId: rightId, tokens: rightTokens },
          ].map((col, idx) => (
            <div
              key={col.side}
              style={{
                padding: "8px 14px",
                borderRight: idx === 0 ? "1px solid #262d3d" : undefined,
                minWidth: 0,
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 8,
              }}
            >
              <div style={{ minWidth: 0 }}>
                <div
                  style={{
                    fontSize: 13,
                    fontWeight: 700,
                    color: "#f8fafc",
                    fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                  }}
                >
                  {col.node?.name ?? col.fallbackId}
                </div>
                <div style={{ fontSize: 11, color: "#94a3b8", fontFamily: "monospace" }}>
                  {formatLocation(col.node)} · {col.tokens} tokens
                </div>
              </div>

              {col.node?.path && (
                <div style={{ display: "flex", alignItems: "center", gap: 5, flexShrink: 0 }}>
                  {(graph.repo.source !== "github" || Boolean(localRoot)) && (
                    <button
                      type="button"
                      onClick={() => handleOpenVsCode(col.node)}
                      style={headerLinkBtn}
                      title="Open in VS Code"
                    >
                      <ExternalLink size={11} />
                      <span>VS Code</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleCopy(col.side, col.node)}
                    style={headerLinkBtn}
                    title="Copy file:line"
                  >
                    {copiedSide === col.side ? <Check size={11} /> : <Copy size={11} />}
                    <span>{copiedSide === col.side ? "Copied" : "Copy"}</span>
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>

        {/* Side-by-Side Diff */}
        <div className="dark-scroll" style={{ flex: 1, overflow: "auto", background: "#12151c" }}>
          <div style={{ minWidth: 720 }}>
            {rows.map((row, idx) => (
              <div
                key={idx}
                style={{
                  display: "grid",
                  gridTemplateColumns: "1fr 1fr",
                  fontFamily: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
                  fontSize: 12,
                  lineHeight: "20px",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    borderRight: "1px solid #262d3d",
                    background:
                      row.leftKind === "removed"
                        ? "rgba(248, 113, 113, 0.16)"
                        : row.leftKind === "empty"
                        ? "rgba(23, 27, 36, 0.6)"
                        : "transparent",
                    color: row.leftKind === "removed" ? "#fecaca" : "#e2e8f0",
                    minWidth: 0,
                  }}
                >
                  <span style={gutterStyle}>{row.leftLine ?? ""}</span>
                  <span style={markerStyle}>{row.leftKind === "removed" ? "−" : " "}</span>
                  <span style={codeCellStyle}>{row.leftText ?? ""}</span>
                </div>

                <div
                  style={{
                    display: "flex",
                    background:
                      row.rightKind === "added"
                        ? "rgba(52, 211, 153, 0.14)"
                        : row.rightKind === "empty"
                        ? "rgba(23, 27, 36, 0.6)"
                        : "transparent",
                    color: row.rightKind === "added" ? "#a7f3d0" : "#e2e8f0",
                    minWidth: 0,
                  }}
                >
                  <span style={gutterStyle}>{row.rightLine ?? ""}</span>
                  <span style={markerStyle}>{row.rightKind === "added" ? "+" : " "}</span>
                  <span style={codeCellStyle}>{row.rightText ?? ""}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

const headerLinkBtn: React.CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  gap: 4,
  padding: "3px 7px",
  fontSize: 10.5,
  fontWeight: 600,
  borderRadius: 5,
  border: "1px solid #323b4f",
  background: "#12151c",
  color: "#cbd5e1",
  cursor: "pointer",
};

const gutterStyle: React.CSSProperties = {
  width: 40,
  paddingRight: 8,
  textAlign: "right",
  color: "#475569",
  userSelect: "none",
  flexShrink: 0,
};

const markerStyle: React.CSSProperties = {
  width: 16,
  textAlign: "center",
  userSelect: "none",
  flexShrink: 0,
};

const codeCellStyle: React.CSSProperties = {
  flex: 1,
  whiteSpace: "pre",
  overflowX: "auto",
  paddingRight: 10,
};
