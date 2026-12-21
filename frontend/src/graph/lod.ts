import type { ConfidenceFilter, GraphViewMode } from "../store";
import type {
  CallConfidence,
  CloneType,
  GraphEdge,
  GraphNode,
  GraphPayload,
  UnresolvedReason,
} from "../types";
import type { BlastResult } from "./blast";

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
  type: "connection" | "calls" | "imports" | "similar";
  count: number;
  callsCount?: number;
  importsCount?: number;
  confidence?: CallConfidence;
  similarity?: number;
  cloneType?: CloneType;
  rawEdges: GraphEdge[];
}

export interface SatelliteAttachment {
  id: string;
  parentCardId: string;
  kind: "external" | "unresolved" | "test";
  label: string;
  sublabel?: string;
  targetNodeId?: string;
  reason?: UnresolvedReason;
  line?: number;
}

export interface LodResult {
  primaryNodes: GraphNode[];
  satellites: SatelliteAttachment[];
  edges: VisibleEdge[];
  childrenCountById: Map<string, number>;
  callCountsById: Map<string, { callers: number; callees: number }>;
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

function isDescendantOf(
  nodeId: string,
  ancestorId: string,
  nodeById: Map<string, GraphNode>
): boolean {
  let cur: string | null | undefined = nodeId;
  const visited = new Set<string>();
  while (cur && !visited.has(cur)) {
    if (cur === ancestorId) return true;
    visited.add(cur);
    cur = nodeById.get(cur)?.parent;
  }
  return false;
}

export function computeLodGraph(
  payload: GraphPayload,
  drillScopeId: string | null,
  viewMode: GraphViewMode,
  filters: LodFilters,
  blastResult: BlastResult | null = null
): LodResult {
  const nodeById = new Map<string, GraphNode>();
  const childrenByParent = new Map<string, GraphNode[]>();

  for (const node of payload.nodes) {
    if (!filters.showTests && node.is_test) {
      continue;
    }
    nodeById.set(node.id, node);
    if (node.parent) {
      const list = childrenByParent.get(node.parent) ?? [];
      list.push(node);
      childrenByParent.set(node.parent, list);
    }
  }

  // Compute rolled-up caller/callee counts for symbols, files, classes, and folders
  const collectAncestors = (startId: string): string[] => {
    const out: string[] = [];
    let cur: string | null | undefined = startId;
    const seen = new Set<string>();
    while (cur && !seen.has(cur)) {
      seen.add(cur);
      if (cur !== "dir:.") {
        out.push(cur);
      }
      cur = nodeById.get(cur)?.parent;
    }
    return out;
  };

  const callCountsById = new Map<string, { callers: number; callees: number }>();
  for (const edge of payload.edges) {
    if (edge.type !== "calls") continue;
    if (!filters.confidenceFilter[edge.confidence]) continue;
    if (!nodeById.has(edge.src) || !nodeById.has(edge.dst)) continue;

    const srcAncs = collectAncestors(edge.src);
    const dstAncs = collectAncestors(edge.dst);
    const srcAncSet = new Set(srcAncs);
    const dstAncSet = new Set(dstAncs);

    for (const anc of srcAncs) {
      if (!dstAncSet.has(anc)) {
        const s = callCountsById.get(anc) ?? { callers: 0, callees: 0 };
        s.callees += 1;
        callCountsById.set(anc, s);
      }
    }
    for (const anc of dstAncs) {
      if (!srcAncSet.has(anc)) {
        const d = callCountsById.get(anc) ?? { callers: 0, callees: 0 };
        d.callers += 1;
        callCountsById.set(anc, d);
      }
    }
  }

  const scopeNode = drillScopeId ? nodeById.get(drillScopeId) : undefined;
  let primaryNodes: GraphNode[] = [];

  if (viewMode === "calls") {
    // Flat call-graph view across the current scope (or entire repo at root)
    for (const node of nodeById.values()) {
      if (node.type !== "function" && node.type !== "method") continue;
      if (scopeNode && !isDescendantOf(node.id, scopeNode.id, nodeById)) continue;
      primaryNodes.push(node);
    }
    // If Blast Radius is active, ensure root and all affected nodes are included even if scoped
    if (blastResult) {
      const present = new Set(primaryNodes.map((n) => n.id));
      for (const id of blastResult.depthByNode.keys()) {
        if (!present.has(id)) {
          const n = nodeById.get(id);
          if (n && n.type !== "external") {
            primaryNodes.push(n);
            present.add(id);
          }
        }
      }
    }
  } else if (viewMode === "clones") {
    // Flat clones view: show functions involved in similar pairs above threshold
    const cloneIds = new Set<string>();
    for (const edge of payload.edges) {
      if (edge.type !== "similar") continue;
      if (edge.similarity < filters.similarityThreshold) continue;
      if (nodeById.has(edge.src) && nodeById.has(edge.dst)) {
        cloneIds.add(edge.src);
        cloneIds.add(edge.dst);
      }
    }
    for (const id of cloneIds) {
      const n = nodeById.get(id);
      if (!n) continue;
      if (scopeNode && !isDescendantOf(n.id, scopeNode.id, nodeById)) continue;
      primaryNodes.push(n);
    }
    // Fallback if zero clones at threshold: show current architecture level
    if (primaryNodes.length === 0) {
      primaryNodes = getArchitectureLevelNodes(drillScopeId, scopeNode, childrenByParent);
    }
  } else {
    // Architecture flat-layer drilldown view
    primaryNodes = getArchitectureLevelNodes(drillScopeId, scopeNode, childrenByParent);
  }

  let warning: string | null = null;
  if (primaryNodes.length > MAX_VISIBLE_NODES) {
    warning = `Showing ${MAX_VISIBLE_NODES} of ${primaryNodes.length} visible nodes. Drill into a folder or apply filters.`;
    primaryNodes = primaryNodes.slice(0, MAX_VISIBLE_NODES);
  }

  const primarySet = new Set(primaryNodes.map((n) => n.id));

  // Aggregate edges between primary cards
  const edgeBundles = new Map<string, VisibleEdge>();
  const externalAttachments = new Map<string, Set<string>>(); // parentCardId -> Set<extId>
  const testAttachments = new Map<string, Set<string>>(); // parentCardId -> Set<testFileId>

  for (const edge of payload.edges) {
    if (edge.type === "calls" && !filters.confidenceFilter[edge.confidence]) {
      continue;
    }
    if (edge.type === "similar" && edge.similarity < filters.similarityThreshold) {
      continue;
    }

    const srcNode = nodeById.get(edge.src);
    const dstNode = nodeById.get(edge.dst);

    // Collect external satellite attachments on visible primary cards
    if (filters.showExternal && dstNode?.type === "external") {
      const ownerCard = findVisibleAncestor(edge.src, primarySet, nodeById);
      if (ownerCard) {
        const set = externalAttachments.get(ownerCard) ?? new Set<string>();
        set.add(dstNode.id);
        externalAttachments.set(ownerCard, set);
      }
      continue;
    }
    if (filters.showExternal && srcNode?.type === "external") {
      const ownerCard = findVisibleAncestor(edge.dst, primarySet, nodeById);
      if (ownerCard) {
        const set = externalAttachments.get(ownerCard) ?? new Set<string>();
        set.add(srcNode.id);
        externalAttachments.set(ownerCard, set);
      }
      continue;
    }

    // Collect linked test satellite attachments when showTests is on
    if (filters.showTests && srcNode?.is_test && !dstNode?.is_test) {
      const ownerCard = findVisibleAncestor(edge.dst, primarySet, nodeById);
      if (ownerCard && !primarySet.has(edge.src)) {
        const testFile = findEnclosingFile(edge.src, nodeById);
        if (testFile) {
          const set = testAttachments.get(ownerCard) ?? new Set<string>();
          set.add(testFile.id);
          testAttachments.set(ownerCard, set);
        }
      }
    }

    const srcVis = findVisibleAncestor(edge.src, primarySet, nodeById);
    const dstVis = findVisibleAncestor(edge.dst, primarySet, nodeById);
    if (!srcVis || !dstVis || srcVis === dstVis) {
      continue;
    }

    const [a, b] =
      edge.type === "similar" && srcVis > dstVis
        ? [dstVis, srcVis]
        : [srcVis, dstVis];

    // At Architecture (DIR/FILE) level, merge parallel calls + imports between the same (source, target) pair
    const bundleType: VisibleEdge["type"] =
      viewMode === "architecture" && (edge.type === "calls" || edge.type === "imports")
        ? "connection"
        : edge.type;

    const key = `${a}:::${b}:::${bundleType}`;
    const existing = edgeBundles.get(key);

    if (!existing) {
      const created: VisibleEdge = {
        id: key,
        source: a,
        target: b,
        type: bundleType,
        count: 1,
        callsCount: edge.type === "calls" ? 1 : 0,
        importsCount: edge.type === "imports" ? 1 : 0,
        rawEdges: [edge],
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
      existing.rawEdges.push(edge);
      if (edge.type === "calls") {
        existing.callsCount = (existing.callsCount ?? 0) + 1;
        existing.confidence = existing.confidence
          ? lowerConfidence(existing.confidence, edge.confidence)
          : edge.confidence;
      } else if (edge.type === "imports") {
        existing.importsCount = (existing.importsCount ?? 0) + 1;
      } else if (edge.type === "similar") {
        existing.similarity = Math.max(existing.similarity ?? 0, edge.similarity);
        if (edge.clone_type === "near") {
          existing.cloneType = "near";
        }
      }
    }
  }

  // Build compact hanging satellite tiles below primary cards
  const satellites: SatelliteAttachment[] = [];

  for (const [parentCardId, extIds] of externalAttachments.entries()) {
    let count = 0;
    for (const extId of Array.from(extIds).sort()) {
      if (count >= 4) break;
      const extNode = nodeById.get(extId);
      const shortName = extNode?.name ?? extId.replace(/^ext::/, "");
      satellites.push({
        id: `sat::ext::${parentCardId}::${extId}`,
        parentCardId,
        kind: "external",
        label: shortName.split(".")[0],
        sublabel: shortName,
        targetNodeId: extId,
      });
      count += 1;
    }
  }

  // Attach unresolved call warning satellites directly beneath their owning card
  const unresolvedGrouped = new Map<string, { count: number; firstExpr: string; reason: UnresolvedReason; line: number }>();
  for (const u of payload.unresolved) {
    const ownerCard = findVisibleAncestor(u.function_id, primarySet, nodeById);
    if (!ownerCard) continue;
    const uKey = `${ownerCard}:::${u.reason}`;
    const prev = unresolvedGrouped.get(uKey);
    if (!prev) {
      unresolvedGrouped.set(uKey, {
        count: 1,
        firstExpr: u.expr,
        reason: u.reason,
        line: u.line,
      });
    } else {
      prev.count += 1;
    }
  }
  for (const [uKey, info] of unresolvedGrouped.entries()) {
    const parentCardId = uKey.split(":::")[0];
    satellites.push({
      id: `sat::unres::${uKey}`,
      parentCardId,
      kind: "unresolved",
      label: info.reason === "dynamic_call" ? "Dynamic Call" : info.reason === "ambiguous_attribute" ? "Ambiguous" : "Unknown Call",
      sublabel: info.count > 1 ? `${info.count} sites` : `L${info.line}: ${info.firstExpr}`,
      targetNodeId: parentCardId,
      reason: info.reason,
      line: info.line,
    });
  }

  for (const [parentCardId, testIds] of testAttachments.entries()) {
    let count = 0;
    for (const testId of Array.from(testIds).sort()) {
      if (count >= 2) break;
      const testNode = nodeById.get(testId);
      satellites.push({
        id: `sat::test::${parentCardId}::${testId}`,
        parentCardId,
        kind: "test",
        label: testNode?.name ?? "test",
        sublabel: "Test suite",
        targetNodeId: testId,
      });
      count += 1;
    }
  }

  // Child counts for drillable badges (+N)
  const childrenCountById = new Map<string, number>();
  for (const [parentId, kids] of childrenByParent.entries()) {
    childrenCountById.set(parentId, kids.length);
  }

  return {
    primaryNodes,
    satellites,
    edges: Array.from(edgeBundles.values()),
    childrenCountById,
    callCountsById,
    warning,
  };
}

function getArchitectureLevelNodes(
  drillScopeId: string | null,
  scopeNode: GraphNode | undefined,
  childrenByParent: Map<string, GraphNode[]>
): GraphNode[] {
  if (!drillScopeId || !scopeNode) {
    // Root level: top-level folders + root files cleanly in a flat layer
    const rootChildren = childrenByParent.get("dir:.") ?? [];
    return rootChildren.filter((n) => n.type === "folder" || n.type === "file");
  }

  if (scopeNode.type === "folder") {
    return (childrenByParent.get(scopeNode.id) ?? []).filter(
      (n) => n.type === "folder" || n.type === "file"
    );
  }

  if (scopeNode.type === "file") {
    // Inside a file: show top-level functions and classes (plus methods cleanly as cards)
    const result: GraphNode[] = [];
    for (const child of childrenByParent.get(scopeNode.id) ?? []) {
      result.push(child);
      if (child.type === "class") {
        for (const method of childrenByParent.get(child.id) ?? []) {
          result.push(method);
        }
      }
    }
    return result;
  }

  return childrenByParent.get(scopeNode.id) ?? [];
}

function findEnclosingFile(
  nodeId: string,
  nodeById: Map<string, GraphNode>
): GraphNode | null {
  let cur: string | null | undefined = nodeId;
  const seen = new Set<string>();
  while (cur && !seen.has(cur)) {
    seen.add(cur);
    const n = nodeById.get(cur);
    if (!n) return null;
    if (n.type === "file") return n;
    cur = n.parent;
  }
  return null;
}
