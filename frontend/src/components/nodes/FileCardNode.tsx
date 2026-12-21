import { useEffect, useState } from "react";
import { Handle, Position, type NodeProps } from "@xyflow/react";
import { Box, ChevronRight, Code2, FileCode2, Folder, FunctionSquare } from "lucide-react";
import { codeToHtml } from "shiki";
import { PRIMARY_WIDTH, type FileCardFlowNode } from "../../graph/layout";
import { useCanvasActions } from "../canvasContext";

function detectShikiLang(path?: string | null): "python" | "javascript" | "jsx" | "typescript" | "tsx" | "java" | "go" | "cpp" | "c" | "csharp" | "rust" | "php" | "ruby" {
  const lower = (path ?? "").toLowerCase();
  if (lower.endsWith(".tsx")) return "tsx";
  if (lower.endsWith(".ts")) return "typescript";
  if (lower.endsWith(".jsx")) return "jsx";
  if (lower.endsWith(".js") || lower.endsWith(".mjs") || lower.endsWith(".cjs")) return "javascript";
  if (lower.endsWith(".java")) return "java";
  if (lower.endsWith(".go")) return "go";
  if (lower.endsWith(".cpp") || lower.endsWith(".cc") || lower.endsWith(".hpp") || lower.endsWith(".h")) return "cpp";
  if (lower.endsWith(".c")) return "c";
  if (lower.endsWith(".cs")) return "csharp";
  if (lower.endsWith(".rs")) return "rust";
  if (lower.endsWith(".php")) return "php";
  if (lower.endsWith(".rb")) return "ruby";
  return "python";
}

function NodeIcon({ type }: { type: string }) {
  const style = { width: 14, height: 14, flexShrink: 0 };
  if (type === "folder") return <Folder style={{ ...style, color: "#60a5fa" }} />;
  if (type === "file") return <FileCode2 style={{ ...style, color: "#818cf8" }} />;
  if (type === "class") return <Box style={{ ...style, color: "#c084fc" }} />;
  return <FunctionSquare style={{ ...style, color: "#34d399" }} />;
}

function getBlastBorderAndBg(
  blastActive: boolean,
  blastDepth?: number,
  affectedCount?: number
): { border?: string; bg?: string; glow?: string } {
  if (!blastActive) return {};
  if (blastDepth === 0) {
    return {
      border: "1.5px solid #f87171",
      bg: "#261822",
      glow: "0 0 0 3px rgba(248, 113, 113, 0.25)",
    };
  }
  if (blastDepth === 1) {
    return {
      border: "1.5px solid #fb923c",
      bg: "#251c19",
      glow: "0 0 0 2px rgba(251, 146, 60, 0.2)",
    };
  }
  if (blastDepth === 2) {
    return {
      border: "1.5px solid #fbbf24",
      bg: "#242018",
      glow: "0 0 0 2px rgba(251, 191, 36, 0.16)",
    };
  }
  if (blastDepth != null && blastDepth >= 3) {
    return {
      border: "1.5px solid #c084fc",
      bg: "#221a2d",
      glow: "0 0 0 2px rgba(192, 132, 252, 0.16)",
    };
  }
  if (affectedCount && affectedCount > 0) {
    return {
      border: "1.5px solid #fb923c",
      bg: "#231d1b",
    };
  }
  return {};
}

export function FileCardNode({ id, data, selected }: NodeProps<FileCardFlowNode>) {
  const { onDrillInto, onToggleInlineCode } = useCanvasActions();
  const [snippetHtml, setSnippetHtml] = useState<string | null>(null);

  const canDrill =
    (data.nodeType === "folder" || data.nodeType === "file") && data.childCount > 0;
  const hasCode = Boolean(data.node.code);
  const previewText = hasCode
    ? (data.node.code ?? "").split("\n").slice(0, 7).join("\n")
    : "";

  useEffect(() => {
    let cancelled = false;
    if (!data.inlineExpanded || !previewText) {
      setSnippetHtml(null);
      return;
    }
    codeToHtml(previewText, {
      lang: detectShikiLang(data.node.path ?? data.label),
      theme: "github-dark",
    })
      .then((html) => {
        if (!cancelled) setSnippetHtml(html);
      })
      .catch(() => {
        if (!cancelled) setSnippetHtml(null);
      });
    return () => {
      cancelled = true;
    };
  }, [data.inlineExpanded, previewText, data.node.path, data.label]);

  const blastVisual = getBlastBorderAndBg(
    data.blastActive,
    data.blastDepth,
    data.affectedCount
  );

  const border = selected
    ? "1.5px solid #60a5fa"
    : blastVisual.border ?? "1px solid #323b4f";
  const boxShadow = selected
    ? "0 0 0 3px rgba(96, 165, 250, 0.24), 0 12px 28px rgba(0, 0, 0, 0.45)"
    : blastVisual.glow ?? "0 8px 20px rgba(0, 0, 0, 0.38)";

  return (
    <div
      onDoubleClick={(e) => {
        if (canDrill) {
          e.stopPropagation();
          onDrillInto(id);
        }
      }}
      style={{
        width: PRIMARY_WIDTH,
        borderRadius: 10,
        border,
        background: blastVisual.bg ?? "#1e2330",
        opacity: data.dimmed ? (data.blastActive ? 0.32 : 0.14) : 1,
        color: "#e2e8f0",
        boxShadow,
        transition: "opacity 150ms ease, border-color 150ms ease, box-shadow 150ms ease",
        userSelect: "none",
        position: "relative",
      }}
    >
      {/* Left border multi-port handles */}
      <Handle
        id="in-imports"
        type="target"
        position={Position.Left}
        style={{
          top: "30%",
          width: 9,
          height: 9,
          background: "#818cf8",
          border: "2px solid #12151c",
        }}
      />
      <Handle
        id="in-calls"
        type="target"
        position={Position.Left}
        style={{
          top: "66%",
          width: 9,
          height: 9,
          background: "#34d399",
          border: "2px solid #12151c",
        }}
      />

      {/* Right border multi-port handles */}
      <Handle
        id="out-imports"
        type="source"
        position={Position.Right}
        style={{
          top: "26%",
          width: 9,
          height: 9,
          background: "#818cf8",
          border: "2px solid #12151c",
        }}
      />
      <Handle
        id="out-calls"
        type="source"
        position={Position.Right}
        style={{
          top: "54%",
          width: 9,
          height: 9,
          background: "#60a5fa",
          border: "2px solid #12151c",
        }}
      />
      <Handle
        id="out-clones"
        type="source"
        position={Position.Right}
        style={{
          top: "80%",
          width: 9,
          height: 9,
          background: "#c084fc",
          border: "2px solid #12151c",
        }}
      />

      {/* Bottom border satellite handle */}
      <Handle
        id="satellites"
        type="source"
        position={Position.Bottom}
        style={{
          left: "50%",
          width: 9,
          height: 9,
          background: "#fbbf24",
          border: "2px solid #12151c",
          opacity: data.hasSatellites ? 1 : 0.35,
        }}
      />

      {/* Card Header */}
      <div
        style={{
          padding: "9px 11px",
          borderBottom: "1px solid #262d3d",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 6,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 7, minWidth: 0 }}>
          <NodeIcon type={data.nodeType} />
          <span
            title={data.node.path ?? data.label}
            style={{
              fontSize: 12.5,
              fontWeight: 600,
              color: "#f1f5f9",
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
            }}
          >
            {data.label}
          </span>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 4, flexShrink: 0 }}>
          {data.blastActive && data.affectedCount != null && data.affectedCount > 0 && (
            <span
              style={{
                fontSize: 9,
                fontWeight: 700,
                padding: "1px 5px",
                borderRadius: 4,
                background: "rgba(251, 146, 60, 0.22)",
                color: "#fdba74",
              }}
            >
              {data.affectedCount}
            </span>
          )}

          {hasCode && (
            <button
              type="button"
              className="nodrag nopan"
              onPointerDown={(e) => e.stopPropagation()}
              onMouseDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                onToggleInlineCode(id);
              }}
              title={data.inlineExpanded ? "Hide code snippet" : "Preview code snippet"}
              style={{
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                padding: "2px 5px",
                borderRadius: 4,
                border: `1px solid ${data.inlineExpanded ? "#60a5fa" : "#323b4f"}`,
                background: data.inlineExpanded ? "rgba(96, 165, 250, 0.16)" : "#171b24",
                color: data.inlineExpanded ? "#93c5fd" : "#94a3b8",
                cursor: "pointer",
              }}
            >
              <Code2 size={11} />
            </button>
          )}

          {canDrill && (
            <button
              type="button"
              className="nodrag nopan"
              onPointerDown={(e) => e.stopPropagation()}
              onMouseDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                onDrillInto(id);
              }}
              title={`Open ${data.label} (${data.childCount} items)`}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 2,
                padding: "1px 5px",
                borderRadius: 4,
                border: "1px solid #323b4f",
                background: "#171b24",
                color: "#cbd5e1",
                fontSize: 10,
                fontWeight: 600,
                fontFamily: "monospace",
                cursor: "pointer",
              }}
            >
              <span>{data.childCount}</span>
              <ChevronRight size={11} />
            </button>
          )}
        </div>
      </div>

      {/* 2x2 Metadata Grid */}
      <div
        style={{
          padding: "8px 11px",
          display: "grid",
          gridTemplateColumns: "1fr 1fr",
          gap: "7px 10px",
        }}
      >
        <MetaCell label="LOC" value={data.loc > 0 ? String(data.loc) : "—"} />
        <MetaCell label="KIND" value={data.languageLabel} />
        <MetaCell
          label="CALLERS"
          value={String(data.callerCount)}
          accent={data.callerCount > 0 ? "#34d399" : undefined}
        />
        <MetaCell
          label="CALLEES"
          value={String(data.calleeCount)}
          accent={data.calleeCount > 0 ? "#60a5fa" : undefined}
        />
      </div>

      {/* Collapsible Inline Shiki Snippet */}
      {data.inlineExpanded && previewText && (
        <div
          style={{
            borderTop: "1px solid #262d3d",
            padding: "7px 10px 9px",
            background: "#141822",
            borderBottomLeftRadius: 9,
            borderBottomRightRadius: 9,
          }}
        >
          <div
            style={{
              fontSize: 9,
              fontWeight: 700,
              letterSpacing: "0.06em",
              color: "#64748b",
              marginBottom: 4,
            }}
          >
            SOURCE PREVIEW
          </div>
          {snippetHtml ? (
            <div
              className="shiki-inline-card"
              style={{
                maxHeight: 112,
                overflow: "hidden",
                borderRadius: 6,
                border: "1px solid #262d3d",
                fontSize: 10.5,
              }}
              dangerouslySetInnerHTML={{ __html: snippetHtml }}
            />
          ) : (
            <pre
              style={{
                margin: 0,
                padding: 6,
                maxHeight: 112,
                overflow: "hidden",
                borderRadius: 6,
                border: "1px solid #262d3d",
                background: "#0d1117",
                color: "#cbd5e1",
                fontSize: 10.5,
                lineHeight: 1.4,
              }}
            >
              {previewText}
            </pre>
          )}
        </div>
      )}
    </div>
  );
}

function MetaCell({
  label,
  value,
  accent,
}: {
  label: string;
  value: string;
  accent?: string;
}) {
  return (
    <div style={{ minWidth: 0 }}>
      <div
        style={{
          fontSize: 9,
          fontWeight: 700,
          letterSpacing: "0.06em",
          color: "#64748b",
          marginBottom: 1,
        }}
      >
        {label}
      </div>
      <div
        style={{
          fontSize: 11.5,
          fontWeight: 600,
          color: accent ?? "#cbd5e1",
          fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
          overflow: "hidden",
          textOverflow: "ellipsis",
          whiteSpace: "nowrap",
        }}
      >
        {value}
      </div>
    </div>
  );
}
