import { useCallback, useEffect, useState } from "react";
import { loadDemoGraph } from "./api";
import type { BlastDepth } from "./graph/blast";
import type { CallConfidence, CloneType, GraphNode, GraphPayload } from "./types";

export type ConfidenceFilter = Record<CallConfidence, boolean>;

export interface FocusRequest {
  nodeId: string;
  seq: number;
}

export interface CompareTarget {
  leftId: string;
  rightId: string;
  similarity: number;
  cloneType: CloneType;
}

export interface GraphStore {
  graph: GraphPayload | null;
  loading: boolean;
  error: string | null;
  expanded: Set<string>;
  selectedNodeId: string | null;
  confidenceFilter: ConfidenceFilter;
  similarityThreshold: number;
  showTests: boolean;
  showExternal: boolean;
  focusRequest: FocusRequest | null;
  blastRootId: string | null;
  blastDepth: BlastDepth;
  compareTarget: CompareTarget | null;
  toggleExpand: (nodeId: string) => void;
  selectNode: (nodeId: string | null) => void;
  focusNode: (nodeId: string) => void;
  startBlastRadius: (nodeId: string) => void;
  setBlastDepth: (depth: BlastDepth) => void;
  clearBlastRadius: () => void;
  openCompare: (
    leftId: string,
    rightId: string,
    similarity: number,
    cloneType: CloneType
  ) => void;
  closeCompare: () => void;
  collapseAll: () => void;
  setLiveGraph: (payload: GraphPayload) => void;
  toggleConfidence: (key: CallConfidence) => void;
  setSimilarityThreshold: (value: number) => void;
  toggleShowTests: () => void;
  toggleShowExternal: () => void;
  reloadDemo: (name?: string) => void;
}

export function useGraphStore(initialDemo = "sample_shop"): GraphStore {
  const [graph, setGraph] = useState<GraphPayload | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);

  const [confidenceFilter, setConfidenceFilter] = useState<ConfidenceFilter>({
    certain: true,
    likely: true,
    possible: false,
  });
  const [similarityThreshold, setSimilarityThreshold] = useState<number>(0.7);
  const [showTests, setShowTests] = useState<boolean>(false);
  const [showExternal, setShowExternal] = useState<boolean>(false);
  const [focusRequest, setFocusRequest] = useState<FocusRequest | null>(null);
  const [blastRootId, setBlastRootId] = useState<string | null>(null);
  const [blastDepth, setBlastDepth] = useState<BlastDepth>(2);
  const [compareTarget, setCompareTarget] = useState<CompareTarget | null>(null);

  const expandAncestorsOf = useCallback(
    (nodeId: string) => {
      if (!graph) return;
      const nodeById = new Map<string, GraphNode>(graph.nodes.map((n) => [n.id, n]));
      const target = nodeById.get(nodeId);
      if (!target) return;
      setExpanded((prev) => {
        const next = new Set(prev);
        let cur: string | null | undefined = target.parent;
        const visited = new Set<string>();
        while (cur && !visited.has(cur)) {
          visited.add(cur);
          const parentNode = nodeById.get(cur);
          if (!parentNode) break;
          if (parentNode.type === "folder" || parentNode.type === "file") {
            next.add(parentNode.id);
          }
          cur = parentNode.parent;
        }
        return next;
      });
    },
    [graph]
  );

  const reloadDemo = useCallback(
    (name = initialDemo) => {
      setLoading(true);
      setError(null);
      loadDemoGraph(name)
        .then((payload) => {
          setGraph(payload);
          setExpanded(new Set());
          setSelectedNodeId(null);
          setFocusRequest(null);
          setBlastRootId(null);
          setCompareTarget(null);
        })
        .catch((err: unknown) => {
          const message = err instanceof Error ? err.message : "Failed to load graph";
          setError(message);
          setGraph(null);
        })
        .finally(() => {
          setLoading(false);
        });
    },
    [initialDemo]
  );

  useEffect(() => {
    reloadDemo(initialDemo);
  }, [initialDemo, reloadDemo]);

  const toggleExpand = useCallback((nodeId: string) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(nodeId)) {
        next.delete(nodeId);
      } else {
        next.add(nodeId);
      }
      return next;
    });
  }, []);

  const selectNode = useCallback((nodeId: string | null) => {
    setSelectedNodeId(nodeId);
  }, []);

  const focusNode = useCallback(
    (nodeId: string) => {
      expandAncestorsOf(nodeId);
      setSelectedNodeId(nodeId);
      setFocusRequest((prev) => ({ nodeId, seq: (prev?.seq ?? 0) + 1 }));
    },
    [expandAncestorsOf]
  );

  const startBlastRadius = useCallback(
    (nodeId: string) => {
      expandAncestorsOf(nodeId);
      setBlastRootId(nodeId);
      setSelectedNodeId(nodeId);
      setFocusRequest((prev) => ({ nodeId, seq: (prev?.seq ?? 0) + 1 }));
    },
    [expandAncestorsOf]
  );

  const clearBlastRadius = useCallback(() => {
    setBlastRootId(null);
  }, []);

  const openCompare = useCallback(
    (leftId: string, rightId: string, similarity: number, cloneType: CloneType) => {
      setCompareTarget({ leftId, rightId, similarity, cloneType });
    },
    []
  );

  const closeCompare = useCallback(() => {
    setCompareTarget(null);
  }, []);

  const setLiveGraph = useCallback((payload: GraphPayload) => {
    setGraph(payload);
    setError(null);
    setLoading(false);
    setExpanded(new Set());
    setSelectedNodeId(null);
    setFocusRequest(null);
    setBlastRootId(null);
    setCompareTarget(null);
  }, []);

  const collapseAll = useCallback(() => {
    setExpanded(new Set());
  }, []);

  const toggleConfidence = useCallback((key: CallConfidence) => {
    setConfidenceFilter((prev) => ({ ...prev, [key]: !prev[key] }));
  }, []);

  const toggleShowTests = useCallback(() => {
    setShowTests((prev) => !prev);
  }, []);

  const toggleShowExternal = useCallback(() => {
    setShowExternal((prev) => !prev);
  }, []);

  return {
    graph,
    loading,
    error,
    expanded,
    selectedNodeId,
    confidenceFilter,
    similarityThreshold,
    showTests,
    showExternal,
    focusRequest,
    blastRootId,
    blastDepth,
    compareTarget,
    toggleExpand,
    selectNode,
    focusNode,
    startBlastRadius,
    setBlastDepth,
    clearBlastRadius,
    openCompare,
    closeCompare,
    collapseAll,
    setLiveGraph,
    toggleConfidence,
    setSimilarityThreshold,
    toggleShowTests,
    toggleShowExternal,
    reloadDemo,
  };
}
