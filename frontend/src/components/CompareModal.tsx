import { useEffect, useMemo } from "react";
import { diffLines } from "diff";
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

export function CompareModal({
  graph,
  leftId,
  rightId,
  similarity,
  cloneType,
  onClose,
}: CompareModalProps) {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const { leftNode, rightNode, rows, hint } = useMemo(() => {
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
    };
  }, [graph.nodes, leftId, rightId, similarity]);

  const pct = Math.round(similarity * 100);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Compare similar functions"
      onClick={onClose}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 50,
        background: "rgba(2, 6, 23, 0.78)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 20,
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: "min(1120px, 95vw)",
          maxHeight: "88vh",
          background: "#0f172a",
          border: "1px solid #334155",
          borderRadius: 12,
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
          boxShadow: "0 24px 48px rgba(2, 6, 23, 0.85)",
        }}
      >
        {/* Modal Header */}
        <div
          style={{
            padding: "12px 16px",
            borderBottom: "1px solid #1e293b",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 12,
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
                padding: "2px 7px",
                borderRadius: 5,
                background: cloneType === "exact" ? "#581c87" : "#3b0764",
                color: "#e9d5ff",
                textTransform: "uppercase",
              }}
            >
              {cloneType} · {pct}%
            </span>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close comparison modal"
            style={{
              background: "transparent",
              border: "1px solid #334155",
              borderRadius: 6,
              color: "#94a3b8",
              width: 28,
              height: 28,
              cursor: "pointer",
              fontSize: 16,
              lineHeight: "24px",
            }}
          >
            ×
          </button>
        </div>

        {/* Refactor Hint */}
        <div
          style={{
            padding: "8px 16px",
            background: "rgba(192, 132, 252, 0.1)",
            borderBottom: "1px solid #1e293b",
            fontSize: 12,
            color: "#e9d5ff",
          }}
        >
          {hint}
        </div>

        {/* Column Headers */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "1fr 1fr",
            borderBottom: "1px solid #1e293b",
            background: "#162033",
          }}
        >
          <div style={{ padding: "8px 14px", borderRight: "1px solid #1e293b", minWidth: 0 }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: "#f8fafc" }}>
              {leftNode?.name ?? leftId}
            </div>
            <div style={{ fontSize: 11, color: "#94a3b8", fontFamily: "monospace" }}>
              {formatLocation(leftNode)}
            </div>
          </div>
          <div style={{ padding: "8px 14px", minWidth: 0 }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: "#f8fafc" }}>
              {rightNode?.name ?? rightId}
            </div>
            <div style={{ fontSize: 11, color: "#94a3b8", fontFamily: "monospace" }}>
              {formatLocation(rightNode)}
            </div>
          </div>
        </div>

        {/* Side-by-Side Diff */}
        <div style={{ flex: 1, overflow: "auto", background: "#020617" }}>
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
                {/* Left cell */}
                <div
                  style={{
                    display: "flex",
                    borderRight: "1px solid #1e293b",
                    background:
                      row.leftKind === "removed"
                        ? "rgba(239, 68, 68, 0.18)"
                        : row.leftKind === "empty"
                        ? "rgba(15, 23, 42, 0.45)"
                        : "transparent",
                    color: row.leftKind === "removed" ? "#fecaca" : "#e2e8f0",
                    minWidth: 0,
                  }}
                >
                  <span style={gutterStyle}>{row.leftLine ?? ""}</span>
                  <span style={markerStyle}>{row.leftKind === "removed" ? "−" : " "}</span>
                  <span style={codeCellStyle}>{row.leftText ?? ""}</span>
                </div>

                {/* Right cell */}
                <div
                  style={{
                    display: "flex",
                    background:
                      row.rightKind === "added"
                        ? "rgba(34, 197, 94, 0.16)"
                        : row.rightKind === "empty"
                        ? "rgba(15, 23, 42, 0.45)"
                        : "transparent",
                    color: row.rightKind === "added" ? "#bbf7d0" : "#e2e8f0",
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
