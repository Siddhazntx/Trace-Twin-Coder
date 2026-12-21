import ELK, { type ElkNode } from "elkjs/lib/elk.bundled.js";
import type { Edge as FlowEdge, Node as FlowNode } from "@xyflow/react";
import type { GraphViewMode } from "../store";
import type { CallConfidence, CloneType, GraphEdge, GraphNode } from "../types";
import type { BlastResult } from "./blast";
import type { SatelliteAttachment, VisibleEdge } from "./lod";

const ElkCtor =
  (ELK as unknown as { default?: new () => InstanceType<typeof ELK> }).default ??
  (ELK as unknown as new () => InstanceType<typeof ELK>);

let elkInstance: InstanceType<typeof ELK> | null = null;
function getElk(): InstanceType<typeof ELK> {
  if (!elkInstance) {
    elkInstance = new ElkCtor();
  }
  return elkInstance;
}

export const PRIMARY_WIDTH = 268;
export const PRIMARY_BASE_HEIGHT = 122;
export const PRIMARY_INLINE_CODE_HEIGHT = 252;
export const SATELLITE_WIDTH = 104;
export const SATELLITE_HEIGHT = 86;
const SATELLITE_GAP = 14;
const SATELLITE_OFFSET_Y = 56;

export interface RoutePoint {
  x: number;
  y: number;
}

export interface FileCardNodeData extends Record<string, unknown> {
  node: GraphNode;
  label: string;
  nodeType: GraphNode["type"];
  languageLabel: string;
  loc: number;
  callerCount: number;
  calleeCount: number;
  childCount: number;
  inlineExpanded: boolean;
  hasSatellites: boolean;
  dimmed: boolean;
  blastDepth?: number;
  affectedCount?: number;
  blastActive: boolean;
}

export interface SatelliteNodeData extends Record<string, unknown> {
  attachment: SatelliteAttachment;
  dimmed: boolean;
}

export interface SemanticEdgeData extends Record<string, unknown> {
  edgeType: "connection" | "calls" | "imports" | "similar" | "satellite";
  count: number;
  callsCount?: number;
  importsCount?: number;
  confidence?: CallConfidence;
  similarity?: number;
  cloneType?: CloneType;
  rawEdges: GraphEdge[];
  routePoints?: RoutePoint[];
  hidden?: boolean;
  dimmed: boolean;
  highlighted: boolean;
  strokeColor: string;
  dashed: boolean;
  badgeText: string;
  microLabel: string;
}

export type FileCardFlowNode = FlowNode<FileCardNodeData, "fileCard">;
export type SatelliteFlowNode = FlowNode<SatelliteNodeData, "satellite">;
export type AppFlowNode = FileCardFlowNode | SatelliteFlowNode;
export type AppFlowEdge = FlowEdge<SemanticEdgeData, "semantic">;

export function detectLanguageBadge(node: GraphNode): string {
  if (node.type === "folder") return "FOLDER";
  const path = (node.path ?? node.name ?? "").toLowerCase();
  if (path.endsWith(".py")) return "PYTHON";
  if (path.endsWith(".tsx")) return "TSX";
  if (path.endsWith(".ts")) return "TS";
  if (path.endsWith(".jsx")) return "JSX";
  if (path.endsWith(".js") || path.endsWith(".mjs") || path.endsWith(".cjs")) return "JS";
  if (path.endsWith(".java")) return "JAVA";
  if (path.endsWith(".go")) return "GO";
  if (path.endsWith(".rs")) return "RUST";
  if (path.endsWith(".cs")) return "C#";
  if (path.endsWith(".cpp") || path.endsWith(".cc") || path.endsWith(".hpp") || path.endsWith(".h")) return "C++";
  if (path.endsWith(".c")) return "C";
  if (path.endsWith(".php")) return "PHP";
  if (path.endsWith(".rb")) return "RUBY";
  return node.type.toUpperCase();
}

export interface LayoutStructureInputs {
  primaryNodes: GraphNode[];
  satellites: SatelliteAttachment[];
  edges: VisibleEdge[];
  viewMode: GraphViewMode;
  childrenCountById: Map<string, number>;
  callCountsById: Map<string, { callers: number; callees: number }>;
  inlineCodeExpanded: Set<string>;
  measuredSizes: Map<string, { width: number; height: number }>;
}

function getSourceHandleForEdge(edge: VisibleEdge): string {
  if (edge.type === "similar") return "out-clones";
  if (edge.type === "imports") return "out-imports";
  if (edge.type === "connection") {
    return (edge.callsCount ?? 0) > 0 ? "out-calls" : "out-imports";
  }
  return "out-calls";
}

function getTargetHandleForEdge(edge: VisibleEdge): string {
  if (edge.type === "imports") return "in-imports";
  if (edge.type === "connection") {
    return (edge.callsCount ?? 0) > 0 ? "in-calls" : "in-imports";
  }
  return "in-calls";
}

function describeEdgeAppearance(edge: VisibleEdge): {
  strokeColor: string;
  dashed: boolean;
  badgeText: string;
  microLabel: string;
} {
  if (edge.type === "connection") {
    const callsN = edge.callsCount ?? 0;
    const importsN = edge.importsCount ?? 0;
    const parts: string[] = [];
    if (callsN > 0) parts.push(`${callsN} ${callsN === 1 ? "call" : "calls"}`);
    if (importsN > 0) parts.push(`${importsN} ${importsN === 1 ? "import" : "imports"}`);

    if (callsN === 0) {
      return {
        strokeColor: "#818cf8",
        dashed: true,
        badgeText: importsN > 1 ? String(importsN) : "→",
        microLabel: parts.join(" · ") || "Imports",
      };
    }

    if (edge.confidence === "likely" || edge.confidence === "possible") {
      return {
        strokeColor: "#fbbf24",
        dashed: edge.confidence === "possible",
        badgeText: String(callsN + importsN),
        microLabel: `${parts.join(" · ")} (${edge.confidence})`,
      };
    }

    return {
      strokeColor: "#60a5fa",
      dashed: false,
      badgeText: String(callsN + importsN),
      microLabel: parts.join(" · "),
    };
  }

  if (edge.type === "imports") {
    return {
      strokeColor: "#818cf8",
      dashed: true,
      badgeText: edge.count > 1 ? String(edge.count) : "→",
      microLabel: edge.count > 1 ? `${edge.count} imports` : "Imports",
    };
  }

  if (edge.type === "similar") {
    const pct = Math.round((edge.similarity ?? 0) * 100);
    return {
      strokeColor: "#c084fc",
      dashed: true,
      badgeText: `${pct}%`,
      microLabel: edge.cloneType === "exact" ? "Exact Clone" : "Near Clone",
    };
  }

  // calls
  if (edge.confidence === "likely") {
    return {
      strokeColor: "#fbbf24",
      dashed: false,
      badgeText: edge.count > 1 ? String(edge.count) : "~",
      microLabel: edge.count > 1 ? `${edge.count} likely` : "Likely",
    };
  }
  if (edge.confidence === "possible") {
    return {
      strokeColor: "#fbbf24",
      dashed: true,
      badgeText: edge.count > 1 ? String(edge.count) : "?",
      microLabel: edge.count > 1 ? `${edge.count} possible` : "Possible",
    };
  }
  return {
    strokeColor: "#60a5fa",
    dashed: false,
    badgeText: edge.count > 1 ? String(edge.count) : "✓",
    microLabel: edge.count > 1 ? `${edge.count} calls` : "Calls",
  };
}

export async function computeElkPositions(
  inputs: LayoutStructureInputs
): Promise<{ baseNodes: AppFlowNode[]; baseEdges: AppFlowEdge[] }> {
  const {
    primaryNodes,
    satellites,
    edges,
    viewMode,
    childrenCountById,
    callCountsById,
    inlineCodeExpanded,
    measuredSizes,
  } = inputs;

  if (primaryNodes.length === 0) {
    return { baseNodes: [], baseEdges: [] };
  }

  const satellitesByParent = new Map<string, SatelliteAttachment[]>();
  for (const sat of satellites) {
    const list = satellitesByParent.get(sat.parentCardId) ?? [];
    list.push(sat);
    satellitesByParent.set(sat.parentCardId, list);
  }

  const cardDimensions = new Map<string, { width: number; height: number }>();
  const elkChildren: ElkNode[] = primaryNodes.map((node) => {
    const measured = measuredSizes.get(node.id);
    const isCodeOpen = inlineCodeExpanded.has(node.id) && Boolean(node.code);
    const fallbackHeight = isCodeOpen ? PRIMARY_INLINE_CODE_HEIGHT : PRIMARY_BASE_HEIGHT;
    const cardW = measured?.width ? Math.max(PRIMARY_WIDTH, measured.width) : PRIMARY_WIDTH;
    const cardH = measured?.height ? Math.max(fallbackHeight, measured.height) : fallbackHeight;
    cardDimensions.set(node.id, { width: cardW, height: cardH });

    const attached = satellitesByParent.get(node.id) ?? [];
    const satRowW =
      attached.length > 0
        ? attached.length * SATELLITE_WIDTH + (attached.length - 1) * SATELLITE_GAP
        : 0;
    const totalW = Math.max(cardW, satRowW);
    const totalH =
      attached.length > 0 ? cardH + SATELLITE_OFFSET_Y + SATELLITE_HEIGHT : cardH;

    const cardLeft = Math.round((totalW - cardW) / 2);

    return {
      id: node.id,
      width: totalW,
      height: totalH,
      layoutOptions: {
        "elk.portConstraints": "FIXED_POS",
      },
      ports: [
        {
          id: `${node.id}::in-imports`,
          x: cardLeft,
          y: Math.round(cardH * 0.3),
          layoutOptions: { "elk.port.side": "WEST" },
        },
        {
          id: `${node.id}::in-calls`,
          x: cardLeft,
          y: Math.round(cardH * 0.66),
          layoutOptions: { "elk.port.side": "WEST" },
        },
        {
          id: `${node.id}::out-imports`,
          x: cardLeft + cardW,
          y: Math.round(cardH * 0.26),
          layoutOptions: { "elk.port.side": "EAST" },
        },
        {
          id: `${node.id}::out-calls`,
          x: cardLeft + cardW,
          y: Math.round(cardH * 0.54),
          layoutOptions: { "elk.port.side": "EAST" },
        },
        {
          id: `${node.id}::out-clones`,
          x: cardLeft + cardW,
          y: Math.round(cardH * 0.8),
          layoutOptions: { "elk.port.side": "EAST" },
        },
      ],
    };
  });

  // In non-clones views, exclude undirected similar edges from ELK layering so they don't distort L->R layers
  const elkEdges = edges
    .filter((e) => e.source !== e.target && (viewMode === "clones" || e.type !== "similar"))
    .map((e) => {
      const sh = getSourceHandleForEdge(e);
      const th = getTargetHandleForEdge(e);
      return {
        id: e.id,
        sources: [`${e.source}::${sh}`],
        targets: [`${e.target}::${th}`],
      };
    });

  const graphToLayout: ElkNode = {
    id: "root",
    layoutOptions: {
      "elk.algorithm": "layered",
      "elk.direction": "RIGHT",
      "elk.edgeRouting": "ORTHOGONAL",
      "elk.layered.crossingMinimization.strategy": "LAYER_SWEEP",
      "elk.layered.nodePlacement.strategy": "BRANDES_KOEPF",
      "elk.spacing.nodeNode": "72",
      "elk.layered.spacing.nodeNodeBetweenLayers": "170",
      "elk.layered.spacing.edgeNodeBetweenLayers": "48",
      "elk.layered.spacing.edgeEdgeBetweenLayers": "26",
      "elk.spacing.edgeNode": "36",
      "elk.padding": "[top=48,left=48,bottom=48,right=48]",
    },
    children: elkChildren,
    edges: elkEdges,
  };

  const laidOut = await getElk().layout(graphToLayout);
  const posById = new Map<string, { x: number; y: number; elkW: number }>();

  primaryNodes.forEach((n, idx) => {
    const child = (laidOut.children ?? []).find((c) => c.id === n.id);
    const rawX = child?.x;
    const rawY = child?.y;
    const x = typeof rawX === "number" && Number.isFinite(rawX) ? Math.round(rawX) : idx * 320;
    const y = typeof rawY === "number" && Number.isFinite(rawY) ? Math.round(rawY) : 60;
    const elkW =
      typeof child?.width === "number" && Number.isFinite(child.width)
        ? child.width
        : PRIMARY_WIDTH;
    posById.set(n.id, { x, y, elkW });
  });

  const routePointsByEdgeId = new Map<string, RoutePoint[]>();
  for (const laidEdge of laidOut.edges ?? []) {
    const section = laidEdge.sections?.[0];
    if (!section) continue;
    const pts: RoutePoint[] = [];
    if (section.startPoint && Number.isFinite(section.startPoint.x) && Number.isFinite(section.startPoint.y)) {
      pts.push({ x: section.startPoint.x, y: section.startPoint.y });
    }
    for (const bp of section.bendPoints ?? []) {
      if (Number.isFinite(bp.x) && Number.isFinite(bp.y)) {
        pts.push({ x: bp.x, y: bp.y });
      }
    }
    if (section.endPoint && Number.isFinite(section.endPoint.x) && Number.isFinite(section.endPoint.y)) {
      pts.push({ x: section.endPoint.x, y: section.endPoint.y });
    }
    if (pts.length >= 2) {
      routePointsByEdgeId.set(laidEdge.id, pts);
    }
  }

  const baseNodes: AppFlowNode[] = [];
  const baseEdges: AppFlowEdge[] = [];

  for (const node of primaryNodes) {
    const box = posById.get(node.id) ?? { x: 0, y: 0, elkW: PRIMARY_WIDTH };
    const cardDim = cardDimensions.get(node.id) ?? {
      width: PRIMARY_WIDTH,
      height: PRIMARY_BASE_HEIGHT,
    };
    const cardX = Math.round(box.x + (box.elkW - cardDim.width) / 2);
    const cardY = box.y;

    const counts = callCountsById.get(node.id) ?? { callers: 0, callees: 0 };
    const attached = satellitesByParent.get(node.id) ?? [];

    baseNodes.push({
      id: node.id,
      type: "fileCard",
      draggable: false,
      zIndex: 20,
      position: { x: cardX, y: cardY },
      data: {
        node,
        label: node.name,
        nodeType: node.type,
        languageLabel: detectLanguageBadge(node),
        loc: node.loc ?? 0,
        callerCount: counts.callers,
        calleeCount: counts.callees,
        childCount: childrenCountById.get(node.id) ?? 0,
        inlineExpanded: inlineCodeExpanded.has(node.id),
        hasSatellites: attached.length > 0,
        dimmed: false,
        blastDepth: undefined,
        affectedCount: undefined,
        blastActive: false,
      },
    });

    if (attached.length > 0) {
      const satRowW =
        attached.length * SATELLITE_WIDTH + (attached.length - 1) * SATELLITE_GAP;
      const startX = Math.round(box.x + (box.elkW - satRowW) / 2);
      const satY = cardY + cardDim.height + SATELLITE_OFFSET_Y;

      attached.forEach((sat, idx) => {
        const satX = startX + idx * (SATELLITE_WIDTH + SATELLITE_GAP);
        baseNodes.push({
          id: sat.id,
          type: "satellite",
          draggable: false,
          zIndex: 20,
          position: { x: satX, y: satY },
          data: {
            attachment: sat,
            dimmed: false,
          },
        });

        const satEdgeId = `edge::${sat.id}`;
        const satColor =
          sat.kind === "unresolved"
            ? "#f87171"
            : sat.kind === "test"
            ? "#34d399"
            : "#fbbf24";

        baseEdges.push({
          id: satEdgeId,
          source: node.id,
          target: sat.id,
          sourceHandle: "satellites",
          targetHandle: "sat-in",
          type: "semantic",
          zIndex: 0,
          data: {
            edgeType: "satellite",
            count: 1,
            rawEdges: [],
            dimmed: false,
            highlighted: false,
            strokeColor: satColor,
            dashed: true,
            badgeText: sat.kind === "unresolved" ? "!" : "•",
            microLabel:
              sat.kind === "unresolved"
                ? "Unresolved"
                : sat.kind === "test"
                ? "Test"
                : "Pkg",
          },
        });
      });
    }
  }

  for (const edge of edges) {
    const appearance = describeEdgeAppearance(edge);
    baseEdges.push({
      id: edge.id,
      source: edge.source,
      target: edge.target,
      sourceHandle: getSourceHandleForEdge(edge),
      targetHandle: getTargetHandleForEdge(edge),
      type: "semantic",
      zIndex: 0,
      data: {
        edgeType: edge.type,
        count: edge.count,
        callsCount: edge.callsCount,
        importsCount: edge.importsCount,
        confidence: edge.confidence,
        similarity: edge.similarity,
        cloneType: edge.cloneType,
        rawEdges: edge.rawEdges,
        routePoints: routePointsByEdgeId.get(edge.id),
        hidden: viewMode !== "clones" && edge.type === "similar",
        dimmed: false,
        highlighted: false,
        ...appearance,
      },
    });
  }

  return { baseNodes, baseEdges };
}

export function applyHighlightState(params: {
  baseNodes: AppFlowNode[];
  baseEdges: AppFlowEdge[];
  viewMode: GraphViewMode;
  satellites: SatelliteAttachment[];
  edges: VisibleEdge[];
  blastResult: BlastResult | null;
  selectedNodeId: string | null;
  selectedEdgeId: string | null;
  hoveredNodeId: string | null;
  hoveredEdgeId: string | null;
}): { flowNodes: AppFlowNode[]; flowEdges: AppFlowEdge[] } {
  const {
    baseNodes,
    baseEdges,
    viewMode,
    satellites,
    edges,
    blastResult,
    selectedNodeId,
    selectedEdgeId,
    hoveredNodeId,
    hoveredEdgeId,
  } = params;

  const visibleNodeIds = new Set(baseNodes.map((n) => n.id));
  const visibleEdgeIds = new Set(
    baseEdges.filter((e) => !e.data?.hidden).map((e) => e.id)
  );

  const rawFocusEdgeId = hoveredEdgeId ?? selectedEdgeId;
  const activeFocusEdgeId =
    rawFocusEdgeId && visibleEdgeIds.has(rawFocusEdgeId) ? rawFocusEdgeId : null;

  const rawFocusNodeId = activeFocusEdgeId ? null : hoveredNodeId ?? selectedNodeId;
  const activeFocusNodeId =
    rawFocusNodeId && visibleNodeIds.has(rawFocusNodeId) ? rawFocusNodeId : null;

  const connectedNodes = new Set<string>();
  const connectedEdges = new Set<string>();

  if (activeFocusEdgeId) {
    const targetEdge = edges.find((e) => e.id === activeFocusEdgeId);
    if (targetEdge) {
      connectedEdges.add(targetEdge.id);
      if (visibleNodeIds.has(targetEdge.source)) connectedNodes.add(targetEdge.source);
      if (visibleNodeIds.has(targetEdge.target)) connectedNodes.add(targetEdge.target);
    } else if (activeFocusEdgeId.startsWith("edge::")) {
      const satId = activeFocusEdgeId.slice("edge::".length);
      const sat = satellites.find((s) => s.id === satId);
      if (sat && visibleNodeIds.has(sat.id)) {
        connectedEdges.add(activeFocusEdgeId);
        connectedNodes.add(sat.id);
        if (visibleNodeIds.has(sat.parentCardId)) connectedNodes.add(sat.parentCardId);
      }
    }
  } else if (activeFocusNodeId) {
    connectedNodes.add(activeFocusNodeId);
    for (const e of edges) {
      if (e.source === activeFocusNodeId || e.target === activeFocusNodeId) {
        connectedEdges.add(e.id);
        if (visibleNodeIds.has(e.source)) connectedNodes.add(e.source);
        if (visibleNodeIds.has(e.target)) connectedNodes.add(e.target);
      }
    }
    for (const sat of satellites) {
      if (sat.parentCardId === activeFocusNodeId || sat.id === activeFocusNodeId) {
        if (visibleNodeIds.has(sat.id)) connectedNodes.add(sat.id);
        if (visibleNodeIds.has(sat.parentCardId)) connectedNodes.add(sat.parentCardId);
        connectedEdges.add(`edge::${sat.id}`);
      }
    }
  }

  const hasInteractiveFocus =
    !blastResult &&
    (activeFocusNodeId !== null || activeFocusEdgeId !== null) &&
    (connectedNodes.size > 0 || connectedEdges.size > 0);

  const isNodeActiveInBlast = (id: string): boolean => {
    if (!blastResult) return true;
    return (
      blastResult.depthByNode.has(id) ||
      (blastResult.affectedCountsByAncestor.get(id) ?? 0) > 0
    );
  };

  const isAffectedCallerSource = (id: string): boolean => {
    if (!blastResult) return true;
    const d = blastResult.depthByNode.get(id);
    return (
      (d != null && d >= 1) ||
      (blastResult.affectedCountsByAncestor.get(id) ?? 0) > 0
    );
  };

  const flowNodes: AppFlowNode[] = baseNodes.map((n) => {
    if (n.type === "fileCard") {
      const dimmed = blastResult
        ? !isNodeActiveInBlast(n.id)
        : hasInteractiveFocus && !connectedNodes.has(n.id);
      return {
        ...n,
        selected: n.id === selectedNodeId,
        zIndex: 20,
        data: {
          ...n.data,
          dimmed,
          blastDepth: blastResult?.depthByNode.get(n.id),
          affectedCount: blastResult?.affectedCountsByAncestor.get(n.id),
          blastActive: blastResult !== null,
        },
      };
    }

    const parentId = n.data.attachment.parentCardId;
    const dimmed = blastResult
      ? !isNodeActiveInBlast(parentId)
      : hasInteractiveFocus && !connectedNodes.has(n.id);
    return {
      ...n,
      selected: false,
      zIndex: 20,
      data: {
        ...n.data,
        dimmed,
      },
    };
  });

  const flowEdges: AppFlowEdge[] = baseEdges.map((e) => {
    const edgeData = e.data;
    if (!edgeData) return e;

    const highlighted = blastResult
      ? edgeData.edgeType === "calls" || edgeData.edgeType === "connection"
        ? isAffectedCallerSource(e.source) && isNodeActiveInBlast(e.target)
        : false
      : connectedEdges.has(e.id) || e.id === selectedEdgeId;

    // Show similar (clone) edges only in Clones Overlay OR when hovered/selected
    const hidden =
      edgeData.edgeType === "similar" && viewMode !== "clones" && !highlighted;

    const dimmed = blastResult
      ? !highlighted
      : hasInteractiveFocus && !highlighted;

    return {
      ...e,
      selected: e.id === selectedEdgeId,
      zIndex: highlighted ? 5 : 0,
      data: {
        ...edgeData,
        hidden,
        dimmed,
        highlighted,
      },
    };
  });

  return { flowNodes, flowEdges };
}
