import { createContext, useContext, useEffect, useMemo, useState } from "react";
import {
  Background,
  Controls,
  Handle,
  MiniMap,
  Position,
  ReactFlow,
  useReactFlow,
  type NodeMouseHandler,
  type NodeProps,
} from "@xyflow/react";
import { buildFlowLayout, type CodeFlowNode } from "../graph/layout";
import type { BlastResult } from "../graph/blast";
import { computeLodGraph, type LodFilters } from "../graph/lod";
import type { FocusRequest } from "../store";
import type { GraphPayload } from "../types";

const TYPE_BADGE: Record<string, { bg: string; fg: string; label: string }> = {
  folder: { bg: "#1e3a5f", fg: "#93c5fd", label: "DIR" },
  file: { bg: "#1e293b", fg: "#7dd3fc", label: "FILE" },
  class: { bg: "#3b1f5e", fg: "#d8b4fe", label: "CLS" },
  function: { bg: "#14452f", fg: "#86efac", label: "FN" },
  method: { bg: "#164e63", fg: "#67e8f9", label: "MTH" },
  external: { bg: "#3f2e18", fg: "#fcd34d", label: "EXT" },
};

function getBlastStyling(
  blastActive: boolean | undefined,
  blastDepth: number | undefined,
  affectedCount: number | undefined,
  isContainer: boolean
): { border?: string; background?: string; opacity: number } {
  if (!blastActive) {
    return { opacity: 1 };
  }
  if (blastDepth === 0) {
    return { border: "2px solid #ef4444", background: "rgba(239, 68, 68, 0.22)", opacity: 1 };
  }
  if (blastDepth === 1) {
    return { border: "2px solid #f97316", background: "rgba(249, 115, 22, 0.20)", opacity: 1 };
  }
  if (blastDepth === 2) {
    return { border: "2px solid #eab308", background: "rgba(234, 179, 8, 0.16)", opacity: 1 };
  }
  if (blastDepth != null && blastDepth >= 3) {
    return { border: "2px solid #a855f7", background: "rgba(168, 85, 247, 0.18)", opacity: 1 };
  }
  if (affectedCount && affectedCount > 0) {
    return {
      border: "1.5px solid #f97316",
      background: isContainer ? "rgba(249, 115, 22, 0.08)" : "rgba(249, 115, 22, 0.14)",
      opacity: 1,
    };
  }
  return { opacity: 0.32 };
}

const ExpandContext = createContext<(nodeId: string) => void>(() => {});

function CodeNode({ id, data, selected }: NodeProps<CodeFlowNode>) {
  const toggleExpand = useContext(ExpandContext);
  const badge = TYPE_BADGE[data.nodeType] ?? TYPE_BADGE.function;
  const isExpandable =
    (data.nodeType === "folder" ||
      data.nodeType === "file" ||
      data.nodeType === "class") &&
    data.childCount > 0;
  const isContainer = data.isExpanded && data.childCount > 0;
  const blastStyle = getBlastStyling(
    data.blastActive,
    data.blastDepth,
    data.affectedCount,
    isContainer
  );

  return (
    <div
      onDoubleClick={(e) => {
        if (isExpandable) {
          e.stopPropagation();
          toggleExpand(id);
        }
      }}
      style={{
        width: "100%",
        height: "100%",
        borderRadius: 10,
        border: selected
          ? "2px solid #38bdf8"
          : blastStyle.border ?? "1.5px solid #334155",
        background:
          blastStyle.background ??
          (isContainer ? "rgba(15, 23, 42, 0.58)" : "#0f172a"),
        opacity: data.blastActive
          ? blastStyle.opacity
          : data.selectionDimmed
          ? 0.45
          : 1,
        color: "#e2e8f0",
        padding: "8px 10px",
        display: "flex",
        flexDirection: "column",
        justifyContent: isContainer ? "flex-start" : "center",
        userSelect: "none",
        boxShadow: selected
          ? "0 0 0 3px rgba(56, 189, 248, 0.25)"
          : "0 4px 12px rgba(2, 6, 23, 0.45)",
      }}
    >
      <Handle
        type="target"
        position={Position.Left}
        style={{ background: "#475569", border: "none", width: 7, height: 7 }}
      />
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 6,
          minWidth: 0,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 6, minWidth: 0 }}>
          <span
            style={{
              fontSize: 10,
              fontWeight: 700,
              padding: "1px 5px",
              borderRadius: 4,
              background: badge.bg,
              color: badge.fg,
              flexShrink: 0,
            }}
          >
            {badge.label}
          </span>
          <span
            title={data.label}
            style={{
              fontSize: 12,
              fontWeight: 600,
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
            }}
          >
            {data.label}
          </span>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 6, flexShrink: 0 }}>
          {data.blastActive && data.affectedCount != null && data.affectedCount > 0 && (
            <span
              style={{
                fontSize: 9,
                fontWeight: 700,
                padding: "1px 5px",
                borderRadius: 4,
                background: "rgba(249, 115, 22, 0.24)",
                color: "#fdba74",
              }}
            >
              {data.affectedCount} affected
            </span>
          )}
          {isExpandable && (
            <button
              type="button"
              className="nodrag nopan relative z-10 pointer-events-auto"
              onPointerDown={(e) => e.stopPropagation()}
              onMouseDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                toggleExpand(id);
              }}
              title={data.isExpanded ? "Collapse" : "Expand"}
              style={{
                position: "relative",
                zIndex: 10,
                pointerEvents: "auto",
                fontSize: 10,
                color: "#94a3b8",
                fontFamily: "monospace",
                background: "rgba(30, 41, 59, 0.8)",
                border: "1px solid #334155",
                borderRadius: 4,
                padding: "0px 5px",
                lineHeight: "16px",
                cursor: "pointer",
              }}
            >
              {data.isExpanded ? "−" : `+${data.childCount}`}
            </button>
          )}
        </div>
      </div>
      {!isContainer && (data.nodeType === "function" || data.nodeType === "method") ? (
        <div style={{ fontSize: 10, color: "#64748b", marginTop: 2, display: "flex", gap: 4 }}>
          {data.loc != null && <span>{data.loc} LOC</span>}
          {data.loc != null && <span>·</span>}
          <span style={{ color: (data.callerCount ?? 0) > 0 ? "#86efac" : "#64748b" }}>
            {data.callerCount ?? 0} {(data.callerCount ?? 0) === 1 ? "caller" : "callers"}
          </span>
          <span>·</span>
          <span>
            {data.calleeCount ?? 0} {(data.calleeCount ?? 0) === 1 ? "call" : "calls"}
          </span>
        </div>
      ) : (
        !isContainer &&
        data.loc != null &&
        data.loc > 0 && (
          <div style={{ fontSize: 10, color: "#64748b", marginTop: 2 }}>
            {data.loc} LOC
          </div>
        )
      )}
      <Handle
        type="source"
        position={Position.Right}
        style={{ background: "#475569", border: "none", width: 7, height: 7 }}
      />
    </div>
  );
}

const nodeTypes = { codeNode: CodeNode };

export interface MapCanvasProps {
  graph: GraphPayload;
  expanded: Set<string>;
  selectedNodeId: string | null;
  filters: LodFilters;
  focusRequest: FocusRequest | null;
  blastResult: BlastResult | null;
  onToggleExpand: (nodeId: string) => void;
  onSelectNode: (nodeId: string | null) => void;
}

function FocusController({ focusRequest }: { focusRequest: FocusRequest | null }) {
  const { fitView } = useReactFlow();

  useEffect(() => {
    if (!focusRequest) return;
    const timer = window.setTimeout(() => {
      fitView({
        nodes: [{ id: focusRequest.nodeId }],
        duration: 350,
        padding: 0.45,
        maxZoom: 1.4,
      });
    }, 50);
    return () => window.clearTimeout(timer);
  }, [focusRequest, fitView]);

  return null;
}

export function MapCanvas({
  graph,
  expanded,
  selectedNodeId,
  filters,
  focusRequest,
  blastResult,
  onToggleExpand,
  onSelectNode,
}: MapCanvasProps) {
  const [showMiniMap, setShowMiniMap] = useState(false);

  const lod = useMemo(
    () => computeLodGraph(graph, expanded, filters),
    [graph, expanded, filters]
  );

  const symbolCallCounts = useMemo(() => {
    const counts = new Map<string, { callers: number; callees: number }>();
    for (const edge of graph.edges) {
      if (edge.type !== "calls") continue;
      if (!filters.confidenceFilter[edge.confidence]) continue;
      const srcEntry = counts.get(edge.src) ?? { callers: 0, callees: 0 };
      srcEntry.callees += 1;
      counts.set(edge.src, srcEntry);

      const dstEntry = counts.get(edge.dst) ?? { callers: 0, callees: 0 };
      dstEntry.callers += 1;
      counts.set(edge.dst, dstEntry);
    }
    return counts;
  }, [graph.edges, filters.confidenceFilter]);

  const { flowNodes, flowEdges } = useMemo(() => {
    const layout = buildFlowLayout(
      lod.nodes,
      lod.edges,
      expanded,
      lod.childrenCountById,
      blastResult,
      selectedNodeId,
      symbolCallCounts
    );
    return {
      flowNodes: layout.flowNodes.map((n) => ({
        ...n,
        selected: n.id === selectedNodeId,
      })),
      flowEdges: layout.flowEdges,
    };
  }, [lod, expanded, selectedNodeId, blastResult, symbolCallCounts]);

  const handleNodeDoubleClick: NodeMouseHandler<CodeFlowNode> = (_event, node) => {
    const type = node.data.nodeType;
    if (
      (type === "folder" || type === "file" || type === "class") &&
      node.data.childCount > 0
    ) {
      onToggleExpand(node.id);
    }
  };

  const handleNodeClick: NodeMouseHandler<CodeFlowNode> = (_event, node) => {
    onSelectNode(node.id);
  };

  if (lod.nodes.length === 0) {
    return (
      <div
        style={{
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          color: "#94a3b8",
        }}
      >
        No supported source files found in this repository graph.
      </div>
    );
  }

  return (
    <div style={{ position: "relative", width: "100%", height: "100%" }}>
      {lod.warning && (
        <div
          style={{
            position: "absolute",
            top: 12,
            left: "50%",
            transform: "translateX(-50%)",
            zIndex: 10,
            background: "#7c2d12",
            color: "#fed7aa",
            border: "1px solid #ea580c",
            borderRadius: 8,
            padding: "6px 12px",
            fontSize: 12,
          }}
        >
          {lod.warning}
        </div>
      )}
      {selectedNodeId && !blastResult && !lod.warning && (
        <div
          style={{
            position: "absolute",
            top: 12,
            left: "50%",
            transform: "translateX(-50%)",
            zIndex: 10,
            background: "rgba(15, 23, 42, 0.9)",
            color: "#cbd5e1",
            border: "1px solid #334155",
            borderRadius: 999,
            padding: "4px 12px",
            fontSize: 11,
            display: "flex",
            alignItems: "center",
            gap: 10,
            pointerEvents: "none",
          }}
        >
          <span>
            <strong style={{ color: "#22c55e" }}>Green</strong>/
            <strong style={{ color: "#eab308" }}>Amber</strong> = Calls
          </span>
          <span>·</span>
          <span>
            <strong style={{ color: "#38bdf8" }}>Blue</strong> = Imports
          </span>
          <span>·</span>
          <span>
            <strong style={{ color: "#c084fc" }}>Purple</strong> = Similar
          </span>
        </div>
      )}
      <ExpandContext.Provider value={onToggleExpand}>
        <ReactFlow
          style={{ width: "100%", height: "100%" }}
          nodes={flowNodes}
          edges={flowEdges}
          nodeTypes={nodeTypes}
          panOnDrag
          zoomOnScroll
          panOnScroll={false}
          zoomOnDoubleClick={false}
          nodesDraggable={false}
          onNodeClick={handleNodeClick}
          onNodeDoubleClick={handleNodeDoubleClick}
          onPaneClick={() => onSelectNode(null)}
          fitView
          fitViewOptions={{ padding: 0.2 }}
          minZoom={0.15}
          maxZoom={2}
        >
          <Background color="#1e293b" gap={20} />
          <Controls showInteractive={false} />
          <button
            type="button"
            onClick={() => setShowMiniMap((v) => !v)}
            aria-pressed={showMiniMap}
            title={showMiniMap ? "Hide minimap" : "Show minimap"}
            style={{
              position: "absolute",
              left: 52,
              bottom: 16,
              zIndex: 10,
              padding: "4px 8px",
              fontSize: 11,
              fontWeight: 600,
              borderRadius: 6,
              border: `1px solid ${showMiniMap ? "#38bdf8" : "#334155"}`,
              background: showMiniMap ? "rgba(56, 189, 248, 0.16)" : "#1e293b",
              color: showMiniMap ? "#7dd3fc" : "#cbd5e1",
              cursor: "pointer",
            }}
          >
            Map
          </button>
          {showMiniMap && (
            <MiniMap
              nodeColor="#334155"
              maskColor="rgba(2, 6, 23, 0.7)"
              style={{ background: "#0f172a", border: "1px solid #334155" }}
            />
          )}
          <FocusController focusRequest={focusRequest} />
        </ReactFlow>
      </ExpandContext.Provider>
    </div>
  );
}
