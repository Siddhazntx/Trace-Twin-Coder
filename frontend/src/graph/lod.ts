import type { ConfidenceFilter } from "../store";
import type {
  CallConfidence,
  CloneType,
  GraphNode,
  GraphPayload,
} from "../types";

export const MAX_VISIBLE_NODES = 300;

export interface LodFilters {
  confidenceFilter: ConfidenceFilter;
  similarityThreshold: number;
  showTests: boolean;
  showExternal: boolean;
}

export interface VisibleEdge {
  id: string;
  source: string;
  target: string;
  type: "calls" | "imports" | "similar";
  count: number;
  confidence?: CallConfidence;
  similarity?: number;
  cloneType?: CloneType;
}

export interface LodResult {
  nodes: GraphNode[];
  edges: VisibleEdge[];
  childrenCountById: Map<string, number>;
  warning: string | null;
}

const CONFIDENCE_RANK: Record<CallConfidence, number> = {
  possible: 0,
  likely: 1,
  certain: 2,
};

function lowerConfidence(a: CallConfidence, b: CallConfidence): CallConfidence {
  return CONFIDENCE_RANK[a] <= CONFIDENCE_RANK[b] ? a : b;
}

function findVisibleAncestor(
  nodeId: string,
  visibleSet: Set<string>,
  nodeById: Map<string, GraphNode>
): string | null {
  let cur: string | null | undefined = nodeId;
  const visited = new Set<string>();
  while (cur) {
    if (visibleSet.has(cur)) {
      return cur;
    }
    if (visited.has(cur)) {
      return null;
    }
    visited.add(cur);
    const node = nodeById.get(cur);
    cur = node?.parent;
  }
  return null;
}

export function computeLodGraph(
  payload: GraphPayload,
  expanded: Set<string>,
  filters: LodFilters
): LodResult {
  const nodeById = new Map<string, GraphNode>();
  const childrenByParent = new Map<string, GraphNode[]>();

  for (const node of payload.nodes) {
    if (!filters.showTests && node.is_test) {
      continue;
    }
    if (!filters.showExternal && node.type === "external") {
      continue;
    }
    nodeById.set(node.id, node);
    if (node.parent) {
      const list = childrenByParent.get(node.parent) ?? [];
      list.push(node);
      childrenByParent.set(node.parent, list);
    }
  }

  const rootChildren = childrenByParent.get("dir:.") ?? [];
  const rootFiles = rootChildren.filter((n) => n.type === "file");
  const topFolders = rootChildren.filter((n) => n.type === "folder");

  const visibleNodes: GraphNode[] = [];
  const visibleSet = new Set<string>();

  const addVisible = (node: GraphNode) => {
    if (!visibleSet.has(node.id)) {
      visibleSet.add(node.id);
      visibleNodes.push(node);
    }
  };

  // Show root group `dir:.` only if root-level files exist
  const rootNode = nodeById.get("dir:.");
  if (rootNode && rootFiles.length > 0) {
    addVisible(rootNode);
    if (expanded.has("dir:.")) {
      for (const file of rootFiles) {
        addVisible(file);
        if (expanded.has(file.id)) {
          revealFileContents(file.id, childrenByParent, addVisible, expanded);
        }
      }
    }
  }

  // Traverse top-level folders recursively based on `expanded`
  const visitFolder = (folder: GraphNode) => {
    addVisible(folder);
    if (!expanded.has(folder.id)) {
      return;
    }
    const children = childrenByParent.get(folder.id) ?? [];
    for (const child of children) {
      if (child.type === "folder") {
        visitFolder(child);
      } else if (child.type === "file") {
        addVisible(child);
        if (expanded.has(child.id)) {
          revealFileContents(child.id, childrenByParent, addVisible, expanded);
        }
      }
    }
  };

  for (const folder of topFolders) {
    visitFolder(folder);
  }

  // When showExternal is enabled, include external nodes in visibleSet so edges can target them,
  // but only materialize external nodes that actually have a visible edge.
  const externalCandidates = new Set<string>();
  if (filters.showExternal) {
    for (const node of nodeById.values()) {
      if (node.type === "external") {
        externalCandidates.add(node.id);
      }
    }
  }

  const lookupSet = new Set<string>([...visibleSet, ...externalCandidates]);
  const referencedExternals = new Set<string>();
  const edgeBundles = new Map<string, VisibleEdge>();

  for (const edge of payload.edges) {
    if (edge.type === "calls" && !filters.confidenceFilter[edge.confidence]) {
      continue;
    }
    if (edge.type === "similar" && edge.similarity < filters.similarityThreshold) {
      continue;
    }

    const srcVis = findVisibleAncestor(edge.src, lookupSet, nodeById);
    const dstVis = findVisibleAncestor(edge.dst, lookupSet, nodeById);
    if (!srcVis || !dstVis || srcVis === dstVis) {
      continue;
    }

    if (externalCandidates.has(srcVis)) referencedExternals.add(srcVis);
    if (externalCandidates.has(dstVis)) referencedExternals.add(dstVis);

    const [a, b] =
      edge.type === "similar" && srcVis > dstVis
        ? [dstVis, srcVis]
        : [srcVis, dstVis];

    const key = `${a}:::${b}:::${edge.type}`;
    const existing = edgeBundles.get(key);

    if (!existing) {
      const created: VisibleEdge = {
        id: key,
        source: a,
        target: b,
        type: edge.type,
        count: 1,
      };
      if (edge.type === "calls") {
        created.confidence = edge.confidence;
      } else if (edge.type === "similar") {
        created.similarity = edge.similarity;
        created.cloneType = edge.clone_type;
      }
      edgeBundles.set(key, created);
    } else {
      existing.count += 1;
      if (edge.type === "calls" && existing.confidence) {
        existing.confidence = lowerConfidence(existing.confidence, edge.confidence);
      } else if (edge.type === "similar") {
        existing.similarity = Math.max(existing.similarity ?? 0, edge.similarity);
        if (edge.clone_type === "near") {
          existing.cloneType = "near";
        }
      }
    }
  }

  for (const extId of referencedExternals) {
    const extNode = nodeById.get(extId);
    if (extNode) {
      addVisible(extNode);
    }
  }

  let warning: string | null = null;
  let finalNodes = visibleNodes;
  let finalEdges = Array.from(edgeBundles.values());

  if (visibleNodes.length > MAX_VISIBLE_NODES) {
    warning = `Showing ${MAX_VISIBLE_NODES} of ${visibleNodes.length} visible nodes. Collapse folders or files to reduce clutter.`;
    finalNodes = visibleNodes.slice(0, MAX_VISIBLE_NODES);
    const keptSet = new Set(finalNodes.map((n) => n.id));
    finalEdges = finalEdges.filter((e) => keptSet.has(e.source) && keptSet.has(e.target));
  }

  const childrenCountById = new Map<string, number>();
  for (const [parentId, kids] of childrenByParent.entries()) {
    if (parentId === "dir:.") {
      childrenCountById.set(parentId, rootFiles.length);
    } else {
      childrenCountById.set(parentId, kids.length);
    }
  }

  return {
    nodes: finalNodes,
    edges: finalEdges,
    childrenCountById,
    warning,
  };
}

function revealFileContents(
  fileId: string,
  childrenByParent: Map<string, GraphNode[]>,
  addVisible: (node: GraphNode) => void,
  expanded: Set<string>
) {
  const fileKids = childrenByParent.get(fileId) ?? [];
  for (const sym of fileKids) {
    addVisible(sym);
    if (sym.type === "class" && expanded.has(sym.id)) {
      const methods = childrenByParent.get(sym.id) ?? [];
      for (const m of methods) {
        addVisible(m);
      }
    }
  }
}
