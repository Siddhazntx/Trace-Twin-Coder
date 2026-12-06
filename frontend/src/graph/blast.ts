import type { ConfidenceFilter } from "../store";
import type { GraphNode, GraphPayload } from "../types";

export type BlastDepth = 1 | 2 | 3 | "all";

export interface BlastSummary {
  functions: number;
  files: number;
  folders: number;
  text: string;
}

export interface BlastResult {
  rootId: string;
  depthByNode: Map<string, number>;
  affectedCountsByAncestor: Map<string, number>;
  summary: BlastSummary;
}

export function computeBlastRadius(
  graph: GraphPayload,
  rootId: string,
  maxDepth: BlastDepth,
  confidenceFilter: ConfidenceFilter
): BlastResult {
  const nodeById = new Map<string, GraphNode>(graph.nodes.map((n) => [n.id, n]));

  // Build reverse call adjacency list: callee -> callers
  const callersByCallee = new Map<string, string[]>();
  for (const edge of graph.edges) {
    if (edge.type !== "calls") continue;
    if (!confidenceFilter[edge.confidence]) continue;
    const list = callersByCallee.get(edge.dst) ?? [];
    list.push(edge.src);
    callersByCallee.set(edge.dst, list);
  }

  const depthLimit = maxDepth === "all" ? Number.POSITIVE_INFINITY : maxDepth;
  const depthByNode = new Map<string, number>([[rootId, 0]]);
  const queue: string[] = [rootId];
  let head = 0;

  while (head < queue.length) {
    const current = queue[head++];
    const currentDepth = depthByNode.get(current) ?? 0;
    if (currentDepth >= depthLimit) continue;

    for (const callerId of callersByCallee.get(current) ?? []) {
      if (!depthByNode.has(callerId)) {
        depthByNode.set(callerId, currentDepth + 1);
        queue.push(callerId);
      }
    }
  }

  // Count affected callers (depth >= 1) per ancestor file and folder
  const affectedCountsByAncestor = new Map<string, number>();
  const affectedFiles = new Set<string>();
  const affectedFolders = new Set<string>();
  let affectedFunctionCount = 0;

  for (const [nodeId, depth] of depthByNode.entries()) {
    if (depth === 0) continue;
    affectedFunctionCount += 1;

    let cur: string | null | undefined = nodeById.get(nodeId)?.parent;
    const visited = new Set<string>();
    while (cur && !visited.has(cur)) {
      visited.add(cur);
      const ancestor = nodeById.get(cur);
      if (!ancestor) break;

      if (ancestor.type === "file") {
        affectedFiles.add(ancestor.id);
        affectedCountsByAncestor.set(
          ancestor.id,
          (affectedCountsByAncestor.get(ancestor.id) ?? 0) + 1
        );
      } else if (ancestor.type === "folder") {
        affectedFolders.add(ancestor.id);
        affectedCountsByAncestor.set(
          ancestor.id,
          (affectedCountsByAncestor.get(ancestor.id) ?? 0) + 1
        );
      }

      cur = ancestor.parent;
    }
  }

  const fCount = affectedFunctionCount;
  const fileCount = affectedFiles.size;
  const folderCount = affectedFolders.size;

  const text = `${fCount} function${fCount === 1 ? "" : "s"} in ${fileCount} file${
    fileCount === 1 ? "" : "s"
  } across ${folderCount} folder${folderCount === 1 ? "" : "s"} ${
    fCount === 1 ? "is" : "are"
  } affected`;

  return {
    rootId,
    depthByNode,
    affectedCountsByAncestor,
    summary: {
      functions: fCount,
      files: fileCount,
      folders: folderCount,
      text,
    },
  };
}
