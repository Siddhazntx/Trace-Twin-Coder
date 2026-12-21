import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Background,
  BackgroundVariant,
  MiniMap,
  ReactFlow,
  useReactFlow,
  useViewport,
  type EdgeMouseHandler,
  type NodeChange,
  type NodeMouseHandler,
} from "@xyflow/react";
import {
  Download,
  Eraser,
  Map as MapIcon,
  Maximize2,
  RefreshCw,
  RotateCcw,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import type { BlastResult } from "../graph/blast";
import {
  applyHighlightState,
  computeElkPositions,
  type AppFlowEdge,
  type AppFlowNode,
} from "../graph/layout";
import { computeLodGraph, type LodFilters } from "../graph/lod";
import type { FocusRequest, GraphViewMode } from "../store";
import type { GraphPayload } from "../types";
import { CanvasActionsContext } from "./canvasContext";
import { SemanticEdge } from "./edges/SemanticEdge";
import { FileCardNode } from "./nodes/FileCardNode";
import { SatelliteNode } from "./nodes/SatelliteNode";

const nodeTypes = {
  fileCard: FileCardNode,
  satellite: SatelliteNode,
};

const edgeTypes = {
  semantic: SemanticEdge,
};

export interface MapCanvasProps {
  graph: GraphPayload;
  drillScopeId: string | null;
  viewMode: GraphViewMode;
  inlineCodeExpanded: Set<string>;
  selectedNodeId: string | null;
  selectedEdgeId: string | null;
  filters: LodFilters;
  focusRequest: FocusRequest | null;
  fitViewSeq: number;
  blastResult: BlastResult | null;
  onDrillInto: (scopeId: string | null) => void;
  onToggleInlineCode: (nodeId: string) => void;
  onSelectNode: (nodeId: string | null) => void;
  onSelectEdge: (edgeId: string | null) => void;
  onClearHighlight: () => void;
  onReindex: () => void;
}

function ViewportController({
  focusRequest,
  fitViewSeq,
  layoutVersion,
  currentLayoutKey,
  resolvedLayoutKey,
}: {
  focusRequest: FocusRequest | null;
  fitViewSeq: number;
  layoutVersion: number;
  currentLayoutKey: string;
  resolvedLayoutKey: string;
}) {
  const { fitView } = useReactFlow();
  const lastFitRef = useRef(0);
  const lastFocusRef = useRef(0);

  useEffect(() => {
    if (layoutVersion === 0) return;
    if (resolvedLayoutKey !== currentLayoutKey) return;
    if (fitViewSeq !== lastFitRef.current) {
      lastFitRef.current = fitViewSeq;
      let raf2 = 0;
      const raf1 = window.requestAnimationFrame(() => {
        raf2 = window.requestAnimationFrame(() => {
          fitView({ duration: 250, padding: 0.2, maxZoom: 1.35 });
        });
      });
      return () => {
        window.cancelAnimationFrame(raf1);
        if (raf2) window.cancelAnimationFrame(raf2);
      };
    }
  }, [fitViewSeq, layoutVersion, currentLayoutKey, resolvedLayoutKey, fitView]);

  useEffect(() => {
    if (!focusRequest || layoutVersion === 0) return;
    if (resolvedLayoutKey !== currentLayoutKey) return;
    if (focusRequest.seq !== lastFocusRef.current) {
      lastFocusRef.current = focusRequest.seq;
      let raf2 = 0;
      const raf1 = window.requestAnimationFrame(() => {
        raf2 = window.requestAnimationFrame(() => {
          fitView({
            nodes: [{ id: focusRequest.nodeId }],
            duration: 300,
            padding: 0.4,
            maxZoom: 1.35,
          });
        });
      });
      return () => {
        window.cancelAnimationFrame(raf1);
        if (raf2) window.cancelAnimationFrame(raf2);
      };
    }
  }, [focusRequest, layoutVersion, currentLayoutKey, resolvedLayoutKey, fitView]);

  return null;
}

function CanvasFooter({
  showMiniMap,
  hasHighlight,
  onToggleMiniMap,
  onResetLayout,
  onExportJson,
  onClearHighlight,
  onReindex,
}: {
  showMiniMap: boolean;
  hasHighlight: boolean;
  onToggleMiniMap: () => void;
  onResetLayout: () => void;
  onExportJson: () => void;
  onClearHighlight: () => void;
  onReindex: () => void;
}) {
  const { zoomIn, zoomOut, fitView } = useReactFlow();
  const { zoom } = useViewport();
  const zoomPct = Math.round(zoom * 100);

  return (
    <footer
      style={{
        height: 38,
        padding: "0 12px",
        background: "#171b24",
        borderTop: "1px solid #262d3d",
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 10,
        flexShrink: 0,
        zIndex: 25,
      }}
    >
      {/* Left: Zoom & Layout controls */}
      <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
        <button
          type="button"
          onClick={() => zoomOut({ duration: 200 })}
          title="Zoom out"
          aria-label="Zoom out"
          style={footerIconBtn}
        >
          <ZoomOut size={13} />
        </button>
        <button
          type="button"
          onClick={() => zoomIn({ duration: 200 })}
          title="Zoom in"
          aria-label="Zoom in"
          style={footerIconBtn}
        >
          <ZoomIn size={13} />
        </button>
        <span
          style={{
            fontSize: 11,
            fontFamily: "monospace",
            color: "#94a3b8",
            minWidth: 42,
            textAlign: "center",
          }}
        >
          {zoomPct}%
        </span>
        <div style={divider} />
        <button
          type="button"
          onClick={() => fitView({ duration: 300, padding: 0.18 })}
          title="Fit view"
          style={footerTextBtn}
        >
          <Maximize2 size={12} />
          <span>Fit</span>
        </button>
        <button
          type="button"
          onClick={onResetLayout}
          title="Reset ELK layout"
          style={footerTextBtn}
        >
          <RotateCcw size={12} />
          <span>Reset layout</span>
        </button>
        <button
          type="button"
          onClick={onToggleMiniMap}
          aria-pressed={showMiniMap}
          title={showMiniMap ? "Hide minimap" : "Show minimap"}
          style={{
            ...footerTextBtn,
            borderColor: showMiniMap ? "#60a5fa" : "#262d3d",
            color: showMiniMap ? "#93c5fd" : "#94a3b8",
            background: showMiniMap ? "rgba(96, 165, 250, 0.14)" : "#12151c",
          }}
        >
          <MapIcon size={12} />
          <span>Minimap</span>
        </button>
      </div>

      {/* Right: Export / Clear Highlight / Re-index */}
      <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
        {hasHighlight && (
          <button
            type="button"
            onClick={onClearHighlight}
            style={{
              ...footerTextBtn,
              borderColor: "rgba(248, 113, 113, 0.45)",
              color: "#fca5a5",
              background: "rgba(248, 113, 113, 0.1)",
            }}
          >
            <Eraser size={12} />
            <span>Clear Highlight</span>
          </button>
        )}

        <button
          type="button"
          onClick={onExportJson}
          title="Download RepoGraph JSON"
          style={footerTextBtn}
        >
          <Download size={12} />
          <span>Export JSON</span>
        </button>

        <button
          type="button"
          onClick={onReindex}
          title="Re-index current repository"
          style={{
            ...footerTextBtn,
            borderColor: "#2563eb",
            background: "#2563eb",
            color: "#ffffff",
          }}
        >
          <RefreshCw size={12} />
          <span>Re-index</span>
        </button>
      </div>
    </footer>
  );
}

export function MapCanvas({
  graph,
  drillScopeId,
  viewMode,
  inlineCodeExpanded,
  selectedNodeId,
  selectedEdgeId,
  filters,
  focusRequest,
  fitViewSeq,
  blastResult,
  onDrillInto,
  onToggleInlineCode,
  onSelectNode,
  onSelectEdge,
  onClearHighlight,
  onReindex,
}: MapCanvasProps) {
  const [showMiniMap, setShowMiniMap] = useState(false);
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
  const [hoveredEdgeId, setHoveredEdgeId] = useState<string | null>(null);
  const [baseLayout, setBaseLayout] = useState<{
    nodes: AppFlowNode[];
    edges: AppFlowEdge[];
    resolvedKey: string;
  }>({ nodes: [], edges: [], resolvedKey: "" });
  const [layoutVersion, setLayoutVersion] = useState(0);
  const [resetSeq, setResetSeq] = useState(0);
  const [localFitSeq, setLocalFitSeq] = useState(0);

  const layoutReqIdRef = useRef(0);
  const measuredSizesRef = useRef<Map<string, { width: number; height: number }>>(new Map());
  const [measureVersion, setMeasureVersion] = useState(0);

  const lod = useMemo(
    () => computeLodGraph(graph, drillScopeId, viewMode, filters, blastResult),
    [graph, drillScopeId, viewMode, filters, blastResult]
  );

  const currentLayoutKey = `${graph.repo.name}::${graph.repo.indexed_at}::${drillScopeId ?? ""}::${viewMode}::${resetSeq}::${filters.showTests}::${filters.showExternal}::${filters.similarityThreshold}::${filters.confidenceFilter.certain}-${filters.confidenceFilter.likely}-${filters.confidenceFilter.possible}`;

  // Clear stale hover state whenever drilldown scope, view mode, or repo changes
  useEffect(() => {
    setHoveredNodeId(null);
    setHoveredEdgeId(null);
  }, [graph, drillScopeId, viewMode]);

  // Structural layout ONLY (never triggered by click selection or hover)
  useEffect(() => {
    let cancelled = false;
    const reqId = ++layoutReqIdRef.current;

    computeElkPositions({
      primaryNodes: lod.primaryNodes,
      satellites: lod.satellites,
      edges: lod.edges,
      viewMode,
      childrenCountById: lod.childrenCountById,
      callCountsById: lod.callCountsById,
      inlineCodeExpanded,
      measuredSizes: measuredSizesRef.current,
    })
      .then(({ baseNodes, baseEdges }) => {
        if (cancelled || reqId !== layoutReqIdRef.current) return;
        setBaseLayout({
          nodes: baseNodes,
          edges: baseEdges,
          resolvedKey: currentLayoutKey,
        });
        setLayoutVersion((v) => v + 1);
      })
      .catch((err) => {
        if (!cancelled) {
          console.error("[MapCanvas] ELK layout failed:", err);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [lod, viewMode, inlineCodeExpanded, measureVersion, resetSeq, currentLayoutKey]);

  // Synchronous highlight / dimming pass on selection, hover, or blast change
  const { flowNodes, flowEdges } = useMemo(
    () =>
      applyHighlightState({
        baseNodes: baseLayout.nodes,
        baseEdges: baseLayout.edges,
        viewMode,
        satellites: lod.satellites,
        edges: lod.edges,
        blastResult,
        selectedNodeId,
        selectedEdgeId,
        hoveredNodeId,
        hoveredEdgeId,
      }),
    [
      baseLayout,
      viewMode,
      lod.satellites,
      lod.edges,
      blastResult,
      selectedNodeId,
      selectedEdgeId,
      hoveredNodeId,
      hoveredEdgeId,
    ]
  );

  // Capture real React Flow node dimensions after render so expanded previews push neighbors cleanly
  const handleNodesChange = useCallback((changes: NodeChange<AppFlowNode>[]) => {
    let changed = false;
    for (const ch of changes) {
      if (ch.type === "dimensions" && ch.dimensions) {
        const prev = measuredSizesRef.current.get(ch.id);
        const w = Math.round(ch.dimensions.width);
        const h = Math.round(ch.dimensions.height);
        if (w > 0 && h > 0 && (!prev || Math.abs(prev.width - w) > 2 || Math.abs(prev.height - h) > 2)) {
          measuredSizesRef.current.set(ch.id, { width: w, height: h });
          changed = true;
        }
      }
    }
    if (changed) {
      setMeasureVersion((v) => v + 1);
    }
  }, []);

  const handleNodeClick: NodeMouseHandler<AppFlowNode> = (_event, node) => {
    if (node.type === "satellite") {
      const targetId = node.data.attachment.targetNodeId ?? node.data.attachment.parentCardId;
      onSelectNode(targetId);
      return;
    }
    onSelectNode(node.id);
  };

  const handleEdgeClick: EdgeMouseHandler<AppFlowEdge> = (_event, edge) => {
    onSelectEdge(edge.id);
  };

  const handleResetLayout = useCallback(() => {
    measuredSizesRef.current.clear();
    setResetSeq((s) => s + 1);
    setLocalFitSeq((s) => s + 1);
  }, []);

  const handleExportJson = useCallback(() => {
    const blob = new Blob([JSON.stringify(graph, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${graph.repo.name || "graph"}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }, [graph]);

  const actions = useMemo(
    () => ({
      onDrillInto,
      onToggleInlineCode,
    }),
    [onDrillInto, onToggleInlineCode]
  );

  if (lod.primaryNodes.length === 0) {
    return (
      <div
        style={{
          height: "100%",
          display: "flex",
          flexDirection: "column",
          background: "#12151c",
        }}
      >
        <div
          style={{
            flex: 1,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            color: "#94a3b8",
            fontSize: 13,
          }}
        >
          No supported source files found in this view.
        </div>
      </div>
    );
  }

  const hasHighlight = Boolean(blastResult || selectedNodeId || selectedEdgeId);

  return (
    <CanvasActionsContext.Provider value={actions}>
      <div
        style={{
          position: "relative",
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          background: "#12151c",
        }}
      >
        {lod.warning && (
          <div
            style={{
              position: "absolute",
              top: 12,
              left: "50%",
              transform: "translateX(-50%)",
              zIndex: 25,
              background: "#451a03",
              color: "#fed7aa",
              border: "1px solid #d97706",
              borderRadius: 8,
              padding: "6px 12px",
              fontSize: 12,
            }}
          >
            {lod.warning}
          </div>
        )}

        <div style={{ flex: 1, minHeight: 0, position: "relative" }}>
          <ReactFlow
            style={{ width: "100%", height: "100%", background: "#12151c" }}
            nodes={flowNodes}
            edges={flowEdges}
            nodeTypes={nodeTypes}
            edgeTypes={edgeTypes}
            panOnDrag
            zoomOnScroll
            panOnScroll={false}
            zoomOnDoubleClick={false}
            nodesDraggable={false}
            elevateEdgesOnSelect={false}
            onNodesChange={handleNodesChange}
            onNodeClick={handleNodeClick}
            onEdgeClick={handleEdgeClick}
            onNodeMouseEnter={(_e, node) => setHoveredNodeId(node.id)}
            onNodeMouseLeave={() => setHoveredNodeId(null)}
            onEdgeMouseEnter={(_e, edge) => setHoveredEdgeId(edge.id)}
            onEdgeMouseLeave={() => setHoveredEdgeId(null)}
            onPaneClick={() => {
              onSelectNode(null);
              onSelectEdge(null);
            }}
            minZoom={0.12}
            maxZoom={2.2}
          >
            <Background
              variant={BackgroundVariant.Dots}
              color="#252b3b"
              gap={20}
              size={1.4}
            />
            {showMiniMap && (
              <MiniMap
                nodeColor="#323b4f"
                maskColor="rgba(18, 21, 28, 0.75)"
                style={{
                  background: "#171b24",
                  border: "1px solid #262d3d",
                  borderRadius: 8,
                }}
              />
            )}
            <ViewportController
              focusRequest={focusRequest}
              fitViewSeq={fitViewSeq + localFitSeq}
              layoutVersion={layoutVersion}
              currentLayoutKey={currentLayoutKey}
              resolvedLayoutKey={baseLayout.resolvedKey}
            />
          </ReactFlow>
        </div>

        <CanvasFooter
          showMiniMap={showMiniMap}
          hasHighlight={hasHighlight}
          onToggleMiniMap={() => setShowMiniMap((v) => !v)}
          onResetLayout={handleResetLayout}
          onExportJson={handleExportJson}
          onClearHighlight={onClearHighlight}
          onReindex={onReindex}
        />
      </div>
    </CanvasActionsContext.Provider>
  );
}

const footerIconBtn: React.CSSProperties = {
  width: 26,
  height: 26,
  borderRadius: 5,
  border: "1px solid #262d3d",
  background: "#12151c",
  color: "#cbd5e1",
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  cursor: "pointer",
};

const footerTextBtn: React.CSSProperties = {
  height: 26,
  padding: "0 9px",
  borderRadius: 5,
  border: "1px solid #262d3d",
  background: "#12151c",
  color: "#cbd5e1",
  fontSize: 11,
  fontWeight: 600,
  display: "inline-flex",
  alignItems: "center",
  gap: 5,
  cursor: "pointer",
};

const divider: React.CSSProperties = {
  width: 1,
  height: 16,
  background: "#262d3d",
  margin: "0 4px",
};
