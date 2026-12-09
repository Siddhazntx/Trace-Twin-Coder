import dagre from "@dagrejs/dagre";
import {
  MarkerType,
  type Edge as FlowEdge,
  type Node as FlowNode,
} from "@xyflow/react";
import type { GraphNode } from "../types";
import type { BlastResult } from "./blast";
import type { VisibleEdge } from "./lod";

export interface CodeNodeData extends Record<string, unknown> {
  label: string;
  nodeType: GraphNode["type"];
  loc?: number | null;
  signature?: string | null;
  isExpanded: boolean;
  childCount: number;
  isTest?: boolean;
  callerCount?: number;
  calleeCount?: number;
  selectionDimmed?: boolean;
  blastActive?: boolean;
  blastDepth?: number;
  affectedCount?: number;
}

export type CodeFlowNode = FlowNode<CodeNodeData, "codeNode">;

const LEAF_WIDTH = 210;
const LEAF_HEIGHT = 54;
const PAD_X = 24;
const PAD_TOP = 46;
const PAD_BOTTOM = 20;

const CONFIDENCE_COLORS: Record<string, string> = {
  certain: "#22c55e",
  likely: "#eab308",
  possible: "#f97316",
};

function runDagreLayout(
  items: Array<{ id: string; width: number; height: number }>,
  edges: Array<{ source: string; target: string }>,
  rankdir: "LR" | "TB" = "LR"
): { positions: Map<string, { x: number; y: number }>; width: number; height: number } {
  const g = new dagre.graphlib.Graph();
  g.setDefaultEdgeLabel(() => ({}));
  g.setGraph({ rankdir, nodesep: 42, ranksep: 82, marginx: 0, marginy: 0 });

  for (const item of items) {
    g.setNode(item.id, { width: item.width, height: item.height });
  }
  for (const e of edges) {
    if (e.source !== e.target) {
      g.setEdge(e.source, e.target);
    }
  }

  dagre.layout(g);

  const positions = new Map<string, { x: number; y: number }>();
  let maxX = 0;
  let maxY = 0;

  for (const item of items) {
    const n = g.node(item.id);
    const x = Math.round(n.x - item.width / 2);
    const y = Math.round(n.y - item.height / 2);
    positions.set(item.id, { x, y });
    maxX = Math.max(maxX, x + item.width);
    maxY = Math.max(maxY, y + item.height);
  }

  return { positions, width: maxX, height: maxY };
}

export function buildFlowLayout(
  visibleNodes: GraphNode[],
  visibleEdges: VisibleEdge[],
  expanded: Set<string>,
  childrenCountById: Map<string, number>,
  blastResult: BlastResult | null = null,
  selectedNodeId: string | null = null,
  symbolCallCounts?: Map<string, { callers: number; callees: number }>
): { flowNodes: CodeFlowNode[]; flowEdges: FlowEdge[] } {
  const visibleSet = new Set(visibleNodes.map((n) => n.id));
  const nodeById = new Map(visibleNodes.map((n) => [n.id, n]));
  const visibleChildren = new Map<string, GraphNode[]>();
  const topLevelNodes: GraphNode[] = [];

  for (const node of visibleNodes) {
    const parentVisible = node.parent && visibleSet.has(node.parent);
    if (parentVisible && node.parent) {
      const list = visibleChildren.get(node.parent) ?? [];
      list.push(node);
      visibleChildren.set(node.parent, list);
    } else {
      topLevelNodes.push(node);
    }
  }

  const sizeById = new Map<string, { width: number; height: number }>();
  const relPosById = new Map<string, { x: number; y: number }>();

  // Bottom-up container sizing: compute sizes for deepest visible parents first
  const computeSize = (node: GraphNode): { width: number; height: number } => {
    const cached = sizeById.get(node.id);
    if (cached) return cached;

    const kids = visibleChildren.get(node.id) ?? [];
    if (kids.length === 0) {
      const leaf = { width: LEAF_WIDTH, height: LEAF_HEIGHT };
      sizeById.set(node.id, leaf);
      return leaf;
    }

    const kidItems = kids.map((kid) => {
      const sz = computeSize(kid);
      return { id: kid.id, width: sz.width, height: sz.height };
    });

    const kidSet = new Set(kids.map((k) => k.id));
    const innerEdges = visibleEdges
      .filter((e) => kidSet.has(e.source) && kidSet.has(e.target))
      .map((e) => ({ source: e.source, target: e.target }));

    const layout = runDagreLayout(kidItems, innerEdges, "TB");
    for (const [kidId, pos] of layout.positions.entries()) {
      relPosById.set(kidId, { x: pos.x + PAD_X, y: pos.y + PAD_TOP });
    }

    const containerSize = {
      width: Math.max(LEAF_WIDTH + PAD_X * 2, layout.width + PAD_X * 2),
      height: Math.max(LEAF_HEIGHT + PAD_TOP + PAD_BOTTOM, layout.height + PAD_TOP + PAD_BOTTOM),
    };
    sizeById.set(node.id, containerSize);
    return containerSize;
  };

  for (const top of topLevelNodes) {
    computeSize(top);
  }

  // Map edges to top-level ancestors for outer dagre positioning
  const findTopAncestor = (id: string): string | null => {
    let cur: string | null | undefined = id;
    while (cur) {
      const n = nodeById.get(cur);
      if (!n) return null;
      if (!n.parent || !visibleSet.has(n.parent)) return n.id;
      cur = n.parent;
    }
    return null;
  };

  const topItems = topLevelNodes.map((n) => ({
    id: n.id,
    ...(sizeById.get(n.id) ?? { width: LEAF_WIDTH, height: LEAF_HEIGHT }),
  }));
  const topEdges: Array<{ source: string; target: string }> = [];
  for (const e of visibleEdges) {
    const s = findTopAncestor(e.source);
    const t = findTopAncestor(e.target);
    if (s && t && s !== t) {
      topEdges.push({ source: s, target: t });
    }
  }

  const topLayout = runDagreLayout(topItems, topEdges, "LR");
  for (const [id, pos] of topLayout.positions.entries()) {
    relPosById.set(id, pos);
  }

  // Highlight directly connected nodes when a node is selected outside Blast Radius mode
  const connectedToSelected = new Set<string>();
  if (selectedNodeId && !blastResult) {
    const addWithAncestors = (id: string) => {
      let cur: string | null | undefined = id;
      const seen = new Set<string>();
      while (cur && !seen.has(cur)) {
        seen.add(cur);
        connectedToSelected.add(cur);
        cur = nodeById.get(cur)?.parent;
      }
    };
    addWithAncestors(selectedNodeId);
    for (const e of visibleEdges) {
      if (e.source === selectedNodeId || e.target === selectedNodeId) {
        addWithAncestors(e.source);
        addWithAncestors(e.target);
      }
    }
  }

  // Emit parent nodes before child nodes (required by React Flow)
  const orderedNodes: GraphNode[] = [];
  const emitOrder = (node: GraphNode) => {
    orderedNodes.push(node);
    for (const kid of visibleChildren.get(node.id) ?? []) {
      emitOrder(kid);
    }
  };
  for (const top of topLevelNodes) {
    emitOrder(top);
  }

  const flowNodes: CodeFlowNode[] = orderedNodes.map((node) => {
    const kids = visibleChildren.get(node.id) ?? [];
    const isContainer = kids.length > 0;
    const size = sizeById.get(node.id) ?? { width: LEAF_WIDTH, height: LEAF_HEIGHT };
    const pos = relPosById.get(node.id) ?? { x: 0, y: 0 };
    const parentId =
      node.parent && visibleSet.has(node.parent) ? node.parent : undefined;
    const counts = symbolCallCounts?.get(node.id);
    const selectionDimmed =
      Boolean(selectedNodeId && !blastResult && !connectedToSelected.has(node.id));

    return {
      id: node.id,
      type: "codeNode",
      draggable: false,
      parentId,
      extent: parentId ? "parent" : undefined,
      position: pos,
      style: {
        width: size.width,
        height: size.height,
      },
      data: {
        label: node.name,
        nodeType: node.type,
        loc: node.loc,
        signature: node.signature,
        isExpanded: expanded.has(node.id) || isContainer,
        childCount: childrenCountById.get(node.id) ?? 0,
        isTest: node.is_test,
        callerCount: counts?.callers,
        calleeCount: counts?.callees,
        selectionDimmed,
        blastActive: blastResult !== null,
        blastDepth: blastResult?.depthByNode.get(node.id),
        affectedCount: blastResult?.affectedCountsByAncestor.get(node.id),
      },
    };
  });

  const isAffectedVisualNode = (id: string): boolean => {
    if (!blastResult) return true;
    return (
      blastResult.depthByNode.has(id) ||
      (blastResult.affectedCountsByAncestor.get(id) ?? 0) > 0
    );
  };

  const flowEdges: FlowEdge[] = visibleEdges.map((edge) => {
    let stroke = "#64748b";
    let strokeDasharray: string | undefined;
    let label = `${edge.count}`;

    if (edge.type === "calls") {
      stroke = CONFIDENCE_COLORS[edge.confidence ?? "certain"] ?? "#22c55e";
      label = `${edge.count} call${edge.count > 1 ? "s" : ""}`;
    } else if (edge.type === "imports") {
      stroke = "#38bdf8";
      strokeDasharray = "5 4";
      label = `${edge.count} import${edge.count > 1 ? "s" : ""}`;
    } else if (edge.type === "similar") {
      stroke = "#c084fc";
      strokeDasharray = "3 3";
      const pct = Math.round((edge.similarity ?? 0) * 100);
      label = `${pct}% ${edge.cloneType ?? "similar"}`;
    }

    const isAffectedCallerSource = (id: string): boolean => {
      if (!blastResult) return true;
      const d = blastResult.depthByNode.get(id);
      return (d != null && d >= 1) || (blastResult.affectedCountsByAncestor.get(id) ?? 0) > 0;
    };

    const activeInBlast =
      !blastResult ||
      (edge.type === "calls" &&
        isAffectedCallerSource(edge.source) &&
        isAffectedVisualNode(edge.target));

    const isConnectedToSelected =
      selectedNodeId != null &&
      (edge.source === selectedNodeId || edge.target === selectedNodeId);

    const hasArrow = edge.type === "calls" || edge.type === "imports";
    const strokeWidth = isConnectedToSelected
      ? 2.6
      : blastResult && activeInBlast
      ? 2.2
      : 1.6;
    const opacity = blastResult
      ? activeInBlast
        ? 1
        : 0.12
      : selectedNodeId
      ? isConnectedToSelected
        ? 1
        : 0.45
      : 0.9;

    return {
      id: edge.id,
      source: edge.source,
      target: edge.target,
      type: "smoothstep",
      zIndex: isConnectedToSelected ? 5 : 0,
      label,
      animated: edge.type === "similar" && !blastResult,
      markerEnd: hasArrow
        ? {
            type: MarkerType.ArrowClosed,
            width: 16,
            height: 16,
            color: stroke,
          }
        : undefined,
      style: {
        stroke,
        strokeWidth,
        strokeDasharray,
        opacity,
      },
      labelStyle: {
        fill: "#cbd5e1",
        fontSize: 10,
        fontWeight: isConnectedToSelected ? 700 : 500,
        opacity: blastResult ? (activeInBlast ? 1 : 0.12) : isConnectedToSelected ? 1 : 0.8,
      },
      labelBgStyle: {
        fill: "#0f172a",
        fillOpacity: blastResult ? (activeInBlast ? 0.85 : 0.18) : 0.85,
      },
    };
  });

  return { flowNodes, flowEdges };
}
