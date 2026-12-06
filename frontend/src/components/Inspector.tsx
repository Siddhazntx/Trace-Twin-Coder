import { useEffect, useMemo, useState } from "react";
import { codeToHtml } from "shiki";
import type { ConfidenceFilter } from "../store";
import type {
  CallConfidence,
  CallsEdge,
  CloneType,
  GraphNode,
  GraphPayload,
  UnresolvedReason,
} from "../types";

export interface InspectorProps {
  graph: GraphPayload;
  selectedNodeId: string;
  confidenceFilter: ConfidenceFilter;
  similarityThreshold: number;
  onSelectNode: (nodeId: string) => void;
  onStartBlastRadius: (nodeId: string) => void;
  onClose: () => void;
}

const KIND_STYLES: Record<string, { bg: string; fg: string }> = {
  folder: { bg: "#1e3a5f", fg: "#93c5fd" },
  file: { bg: "#1e293b", fg: "#7dd3fc" },
  class: { bg: "#3b1f5e", fg: "#d8b4fe" },
  function: { bg: "#14452f", fg: "#86efac" },
  method: { bg: "#164e63", fg: "#67e8f9" },
  external: { bg: "#3f2e18", fg: "#fcd34d" },
};

const CONFIDENCE_STYLES: Record<CallConfidence, { bg: string; fg: string }> = {
  certain: { bg: "#14532d", fg: "#86efac" },
  likely: { bg: "#713f12", fg: "#fde047" },
  possible: { bg: "#7c2d12", fg: "#fdba74" },
};

const REASON_STYLES: Record<UnresolvedReason, { bg: string; fg: string }> = {
  dynamic_call: { bg: "#7c2d12", fg: "#fdba74" },
  ambiguous_attribute: { bg: "#713f12", fg: "#fde047" },
  unknown_receiver: { bg: "#334155", fg: "#cbd5e1" },
};

const CLONE_STYLES: Record<CloneType, { bg: string; fg: string }> = {
  exact: { bg: "#581c87", fg: "#e9d5ff" },
  near: { bg: "#3b0764", fg: "#d8b4fe" },
};

export function Inspector({
  graph,
  selectedNodeId,
  confidenceFilter,
  similarityThreshold,
  onSelectNode,
  onStartBlastRadius,
  onClose,
}: InspectorProps) {
  const nodeById = useMemo(
    () => new Map<string, GraphNode>(graph.nodes.map((n) => [n.id, n])),
    [graph.nodes]
  );

  const node = nodeById.get(selectedNodeId);

  const [highlightedHtml, setHighlightedHtml] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setHighlightedHtml(null);

    if (!node?.code) {
      return () => {
        cancelled = true;
      };
    }

    codeToHtml(node.code, { lang: "python", theme: "github-dark" })
      .then((html) => {
        if (!cancelled) {
          setHighlightedHtml(html);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setHighlightedHtml(null);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [node?.id, node?.code]);

  const { callers, callees, unresolvedCalls, similarFunctions } = useMemo(() => {
    if (!node) {
      return {
        callers: [] as Array<{ edge: CallsEdge; peer?: GraphNode }>,
        callees: [] as Array<{ edge: CallsEdge; peer?: GraphNode }>,
        unresolvedCalls: [],
        similarFunctions: [] as Array<{
          peerId: string;
          peer?: GraphNode;
          similarity: number;
          cloneType: CloneType;
        }>,
      };
    }

    const incoming: Array<{ edge: CallsEdge; peer?: GraphNode }> = [];
    const outgoing: Array<{ edge: CallsEdge; peer?: GraphNode }> = [];
    const similar: Array<{
      peerId: string;
      peer?: GraphNode;
      similarity: number;
      cloneType: CloneType;
    }> = [];

    for (const edge of graph.edges) {
      if (edge.type === "calls") {
        if (!confidenceFilter[edge.confidence]) continue;
        if (edge.dst === node.id) {
          incoming.push({ edge, peer: nodeById.get(edge.src) });
        }
        if (edge.src === node.id) {
          outgoing.push({ edge, peer: nodeById.get(edge.dst) });
        }
      } else if (edge.type === "similar") {
        if (edge.similarity < similarityThreshold) continue;
        if (edge.src === node.id || edge.dst === node.id) {
          const peerId = edge.src === node.id ? edge.dst : edge.src;
          similar.push({
            peerId,
            peer: nodeById.get(peerId),
            similarity: edge.similarity,
            cloneType: edge.clone_type,
          });
        }
      }
    }

    const unresolved = graph.unresolved.filter((u) => u.function_id === node.id);

    return {
      callers: incoming,
      callees: outgoing,
      unresolvedCalls: unresolved,
      similarFunctions: similar.sort((a, b) => b.similarity - a.similarity),
    };
  }, [graph.edges, graph.unresolved, node, nodeById, confidenceFilter, similarityThreshold]);

  if (!node) {
    return null;
  }

  const kindStyle = KIND_STYLES[node.type] ?? KIND_STYLES.function;
  const locationText = node.path
    ? node.start_line != null && node.end_line != null
      ? `${node.path}:${node.start_line}-${node.end_line}`
      : node.path
    : null;

  return (
    <aside
      aria-label="Node Inspector"
      style={{
        width: 420,
        maxWidth: "45vw",
        height: "100%",
        background: "#0f172a",
        borderLeft: "1px solid #1e293b",
        display: "flex",
        flexDirection: "column",
        flexShrink: 0,
        overflow: "hidden",
      }}
    >
      {/* Header */}
      <div
        style={{
          padding: "12px 14px",
          borderBottom: "1px solid #1e293b",
          display: "flex",
          alignItems: "flex-start",
          justifyContent: "space-between",
          gap: 10,
        }}
      >
        <div style={{ minWidth: 0 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <span
              style={{
                fontSize: 10,
                fontWeight: 700,
                textTransform: "uppercase",
                padding: "2px 6px",
                borderRadius: 4,
                background: kindStyle.bg,
                color: kindStyle.fg,
              }}
            >
              {node.type}
            </span>
            <h2
              style={{
                margin: 0,
                fontSize: 15,
                fontWeight: 700,
                color: "#f8fafc",
                wordBreak: "break-word",
              }}
            >
              {node.name}
            </h2>
          </div>
          {locationText && (
            <div
              style={{
                marginTop: 4,
                fontSize: 11,
                color: "#94a3b8",
                fontFamily: "monospace",
                wordBreak: "break-all",
              }}
            >
              {locationText}
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close inspector"
          style={{
            background: "transparent",
            border: "1px solid #334155",
            borderRadius: 6,
            color: "#94a3b8",
            width: 26,
            height: 26,
            cursor: "pointer",
            fontSize: 15,
            lineHeight: "22px",
            flexShrink: 0,
          }}
        >
          ×
        </button>
      </div>

      {/* Scrollable Body */}
      <div
        style={{
          flex: 1,
          overflowY: "auto",
          padding: "12px 14px",
          display: "flex",
          flexDirection: "column",
          gap: 16,
        }}
      >
        {(node.type === "function" || node.type === "method") && (
          <button
            type="button"
            onClick={() => onStartBlastRadius(node.id)}
            style={{
              padding: "7px 12px",
              borderRadius: 7,
              border: "1px solid #ef4444",
              background: "rgba(239, 68, 68, 0.14)",
              color: "#fca5a5",
              fontSize: 12,
              fontWeight: 600,
              cursor: "pointer",
              textAlign: "center",
            }}
          >
            Show blast radius
          </button>
        )}

        {node.signature && (
          <div
            style={{
              padding: "6px 8px",
              borderRadius: 6,
              background: "#1e293b",
              border: "1px solid #334155",
              fontFamily: "monospace",
              fontSize: 11,
              color: "#e2e8f0",
              overflowX: "auto",
              whiteSpace: "pre",
            }}
          >
            {node.signature}
          </div>
        )}

        {node.docstring && (
          <div style={{ fontSize: 12, color: "#cbd5e1", lineHeight: 1.5 }}>
            {node.docstring}
          </div>
        )}

        {/* Code Preview */}
        <section>
          <SectionTitle title="Source Preview" />
          {node.code ? (
            highlightedHtml ? (
              <div
                className="shiki-preview"
                style={{
                  borderRadius: 8,
                  border: "1px solid #1e293b",
                  overflow: "auto",
                  maxHeight: 280,
                  fontSize: 12,
                }}
                dangerouslySetInnerHTML={{ __html: highlightedHtml }}
              />
            ) : (
              <pre
                style={{
                  margin: 0,
                  padding: 10,
                  borderRadius: 8,
                  border: "1px solid #1e293b",
                  background: "#020617",
                  color: "#e2e8f0",
                  fontSize: 12,
                  overflow: "auto",
                  maxHeight: 280,
                }}
              >
                {node.code}
              </pre>
            )
          ) : (
            <EmptyHint text="No source code snippet for this node." />
          )}
        </section>

        {/* Callers */}
        <section>
          <SectionTitle title={`Callers (${callers.length})`} />
          {callers.length === 0 ? (
            <EmptyHint text="No incoming calls." />
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              {callers.map(({ edge, peer }, idx) => {
                const badge = CONFIDENCE_STYLES[edge.confidence];
                return (
                  <button
                    key={`${edge.src}-${edge.line}-${idx}`}
                    type="button"
                    onClick={() => onSelectNode(edge.src)}
                    style={rowButtonStyle}
                  >
                    <span style={rowTitleStyle}>{peer?.name ?? edge.src}</span>
                    <span style={{ display: "flex", alignItems: "center", gap: 6, flexShrink: 0 }}>
                      <span style={{ ...pillStyle, background: badge.bg, color: badge.fg }}>
                        {edge.confidence}
                      </span>
                      <span style={lineStyle}>L{edge.line}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* Callees */}
        <section>
          <SectionTitle title={`Callees (${callees.length})`} />
          {callees.length === 0 ? (
            <EmptyHint text="No outgoing calls." />
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              {callees.map(({ edge, peer }, idx) => {
                const badge = CONFIDENCE_STYLES[edge.confidence];
                return (
                  <button
                    key={`${edge.dst}-${edge.line}-${idx}`}
                    type="button"
                    onClick={() => onSelectNode(edge.dst)}
                    style={rowButtonStyle}
                  >
                    <span style={rowTitleStyle}>{peer?.name ?? edge.dst}</span>
                    <span style={{ display: "flex", alignItems: "center", gap: 6, flexShrink: 0 }}>
                      <span style={{ ...pillStyle, background: badge.bg, color: badge.fg }}>
                        {edge.confidence}
                      </span>
                      <span style={lineStyle}>L{edge.line}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* Unresolved calls */}
        <section>
          <SectionTitle title={`Unresolved Calls (${unresolvedCalls.length})`} />
          {unresolvedCalls.length === 0 ? (
            <EmptyHint text="No unresolved calls." />
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              {unresolvedCalls.map((u, idx) => {
                const badge = REASON_STYLES[u.reason];
                return (
                  <div
                    key={`${u.expr}-${u.line}-${idx}`}
                    style={{
                      ...rowButtonStyle,
                      cursor: "default",
                    }}
                  >
                    <span style={{ ...rowTitleStyle, fontFamily: "monospace" }}>{u.expr}</span>
                    <span style={{ display: "flex", alignItems: "center", gap: 6, flexShrink: 0 }}>
                      <span style={{ ...pillStyle, background: badge.bg, color: badge.fg }}>
                        {u.reason}
                      </span>
                      <span style={lineStyle}>L{u.line}</span>
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Similar functions */}
        <section>
          <SectionTitle title={`Similar Functions (${similarFunctions.length})`} />
          {similarFunctions.length === 0 ? (
            <EmptyHint text="No similar functions detected." />
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              {similarFunctions.map((sim) => {
                const badge = CLONE_STYLES[sim.cloneType];
                const pct = Math.round(sim.similarity * 100);
                return (
                  <div key={sim.peerId} style={{ ...rowButtonStyle, cursor: "default" }}>
                    <button
                      type="button"
                      onClick={() => onSelectNode(sim.peerId)}
                      style={{
                        background: "transparent",
                        border: "none",
                        padding: 0,
                        color: "#7dd3fc",
                        fontSize: 12,
                        fontWeight: 500,
                        textAlign: "left",
                        cursor: "pointer",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                      }}
                      title={sim.peerId}
                    >
                      {sim.peer?.name ?? sim.peerId}
                    </button>
                    <span style={{ display: "flex", alignItems: "center", gap: 6, flexShrink: 0 }}>
                      <span style={{ fontSize: 11, color: "#cbd5e1", fontWeight: 600 }}>
                        {pct}%
                      </span>
                      <span style={{ ...pillStyle, background: badge.bg, color: badge.fg }}>
                        {sim.cloneType}
                      </span>
                      <button
                        type="button"
                        disabled
                        title="Compare modal coming in Step 5d"
                        style={{
                          padding: "2px 7px",
                          fontSize: 10,
                          borderRadius: 4,
                          border: "1px solid #334155",
                          background: "#1e293b",
                          color: "#64748b",
                          cursor: "not-allowed",
                        }}
                      >
                        Compare
                      </button>
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </aside>
  );
}

function SectionTitle({ title }: { title: string }) {
  return (
    <h3
      style={{
        margin: "0 0 8px 0",
        fontSize: 11,
        fontWeight: 700,
        textTransform: "uppercase",
        letterSpacing: "0.05em",
        color: "#94a3b8",
      }}
    >
      {title}
    </h3>
  );
}

function EmptyHint({ text }: { text: string }) {
  return <div style={{ fontSize: 12, color: "#64748b" }}>{text}</div>;
}

const rowButtonStyle: React.CSSProperties = {
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  gap: 8,
  width: "100%",
  padding: "7px 9px",
  borderRadius: 6,
  border: "1px solid #1e293b",
  background: "#162033",
  color: "#e2e8f0",
  cursor: "pointer",
  textAlign: "left",
};

const rowTitleStyle: React.CSSProperties = {
  fontSize: 12,
  fontWeight: 500,
  overflow: "hidden",
  textOverflow: "ellipsis",
  whiteSpace: "nowrap",
};

const pillStyle: React.CSSProperties = {
  fontSize: 10,
  fontWeight: 600,
  padding: "1px 6px",
  borderRadius: 4,
};

const lineStyle: React.CSSProperties = {
  fontSize: 10,
  color: "#64748b",
  fontFamily: "monospace",
};
