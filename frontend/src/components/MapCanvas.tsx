import { useEffect, useMemo } from "react";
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

function CodeNode({ data, selected }: NodeProps<CodeFlowNode>) {
  const badge = TYPE_BADGE[data.nodeType] ?? TYPE_BADGE.function;
  const isExpandable =
    (data.nodeType === "folder" || data.nodeType === "file") && data.childCount > 0;
  const isContainer = data.isExpanded && data.childCount > 0;

  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        borderRadius: 10,
        border: selected ? "2px solid #38bdf8" : "1.5px solid #334155",
        background: isContainer ? "rgba(15, 23, 42, 0.58)" : "#0f172a",
        color: "#e2e8f0",
        padding: "8px 10px",
        display: "flex",
        flexDirection: "column",
        justifyContent: isContainer ? "flex-start" : "center",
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
        {isExpandable && (
          <span
            style={{
              fontSize: 10,
              color: "#94a3b8",
              flexShrink: 0,
              fontFamily: "monospace",
            }}
          >
            {data.isExpanded ? "−" : `+${data.childCount}`}
          </span>
        )}
      </div>
      {!isContainer && data.loc != null && data.loc > 0 && (
        <div style={{ fontSize: 10, color: "#64748b", marginTop: 2 }}>
          {data.loc} LOC
        </div>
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
  onToggleExpand,
  onSelectNode,
}: MapCanvasProps) {
  const lod = useMemo(
    () => computeLodGraph(graph, expanded, filters),
    [graph, expanded, filters]
  );

  const { flowNodes, flowEdges } = useMemo(() => {
    const layout = buildFlowLayout(lod.nodes, lod.edges, expanded, lod.childrenCountById);
    return {
      flowNodes: layout.flowNodes.map((n) => ({
        ...n,
        selected: n.id === selectedNodeId,
      })),
      flowEdges: layout.flowEdges,
    };
  }, [lod, expanded, selectedNodeId]);

  const handleNodeDoubleClick: NodeMouseHandler<CodeFlowNode> = (_event, node) => {
    const type = node.data.nodeType;
    if (type === "folder" || type === "file") {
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
        No Python files or folders found in this repository graph.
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
      <ReactFlow
        nodes={flowNodes}
        edges={flowEdges}
        nodeTypes={nodeTypes}
        onNodeClick={handleNodeClick}
        onNodeDoubleClick={handleNodeDoubleClick}
        onPaneClick={() => onSelectNode(null)}
        fitView
        fitViewOptions={{ padding: 0.2 }}
        minZoom={0.15}
        maxZoom={2}
      >
        <Background color="#1e293b" gap={20} />
        <Controls />
        <MiniMap
          nodeColor="#334155"
          maskColor="rgba(2, 6, 23, 0.7)"
          style={{ background: "#0f172a", border: "1px solid #334155" }}
        />
        <FocusController focusRequest={focusRequest} />
      </ReactFlow>
    </div>
  );
}
