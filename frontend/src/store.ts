import { useCallback, useEffect, useState } from "react";
import { loadDemoGraph } from "./api";
import type { GraphPayload } from "./types";

export interface GraphStore {
  graph: GraphPayload | null;
  loading: boolean;
  error: string | null;
  expanded: Set<string>;
  selectedNodeId: string | null;
  toggleExpand: (nodeId: string) => void;
  selectNode: (nodeId: string | null) => void;
  collapseAll: () => void;
  reloadDemo: (name?: string) => void;
}

export function useGraphStore(initialDemo = "sample_shop"): GraphStore {
  const [graph, setGraph] = useState<GraphPayload | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);

  const reloadDemo = useCallback((name = initialDemo) => {
    setLoading(true);
    setError(null);
    loadDemoGraph(name)
      .then((payload) => {
        setGraph(payload);
        setExpanded(new Set());
        setSelectedNodeId(null);
      })
      .catch((err: unknown) => {
        const message = err instanceof Error ? err.message : "Failed to load graph";
        setError(message);
        setGraph(null);
      })
      .finally(() => {
        setLoading(false);
      });
  }, [initialDemo]);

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

  const collapseAll = useCallback(() => {
    setExpanded(new Set());
  }, []);

  return {
    graph,
    loading,
    error,
    expanded,
    selectedNodeId,
    toggleExpand,
    selectNode,
    collapseAll,
    reloadDemo,
  };
}
