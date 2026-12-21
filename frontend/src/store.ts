import { useCallback, useEffect, useState } from "react";
import { loadDemoGraph } from "./api";
import type { BlastDepth } from "./graph/blast";
import type { CallConfidence, CloneType, GraphNode, GraphPayload } from "./types";

export type ConfidenceFilter = Record<CallConfidence, boolean>;
export type GraphViewMode = "architecture" | "calls" | "clones";
export type SidebarTab = "explorer" | "controls";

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

export interface RecentRepo {
  id: string;
  name: string;
  source: "github" | "local" | "demo";
  url?: string | null;
}

const RECENT_REPOS_KEY = "twintrace:recentRepos";
const SIDEBAR_TAB_KEY = "twintrace:sidebarTab";

function loadSidebarTab(): SidebarTab {
  try {
    const raw = window.localStorage.getItem(SIDEBAR_TAB_KEY);
    if (raw === "controls" || raw === "explorer") return raw;
  } catch {
    // Ignore storage errors
  }
  return "controls";
}

function saveSidebarTab(tab: SidebarTab): void {
  try {
    window.localStorage.setItem(SIDEBAR_TAB_KEY, tab);
  } catch {
    // Ignore storage errors
  }
}

function loadRecentRepos(): RecentRepo[] {
  try {
    const raw = window.localStorage.getItem(RECENT_REPOS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as RecentRepo[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed;
      }
    }
  } catch {
    // Ignore storage errors
  }
  return [{ id: "sample_shop", name: "sample_shop", source: "demo", url: null }];
}

function saveRecentRepos(repos: RecentRepo[]): void {
  try {
    window.localStorage.setItem(RECENT_REPOS_KEY, JSON.stringify(repos.slice(0, 6)));
  } catch {
    // Ignore storage errors
  }
}

export interface GraphStore {
  graph: GraphPayload | null;
  loading: boolean;
  error: string | null;
  drillScopeId: string | null;
  graphViewMode: GraphViewMode;
  inlineCodeExpanded: Set<string>;
  selectedNodeId: string | null;
  selectedEdgeId: string | null;
  confidenceFilter: ConfidenceFilter;
  similarityThreshold: number;
  showTests: boolean;
  showExternal: boolean;
  sidebarTab: SidebarTab;
  focusRequest: FocusRequest | null;
  fitViewSeq: number;
  blastRootId: string | null;
  blastDepth: BlastDepth;
  compareTarget: CompareTarget | null;
  recentRepos: RecentRepo[];
  drillInto: (scopeId: string | null) => void;
  setGraphViewMode: (mode: GraphViewMode) => void;
  toggleInlineCode: (nodeId: string) => void;
  selectNode: (nodeId: string | null) => void;
  selectEdge: (edgeId: string | null) => void;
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
  triggerFitView: () => void;
  setLiveGraph: (payload: GraphPayload) => void;
  toggleConfidence: (key: CallConfidence) => void;
  setSimilarityThreshold: (value: number) => void;
  toggleShowTests: () => void;
  toggleShowExternal: () => void;
  setSidebarTab: (tab: SidebarTab) => void;
  reloadDemo: (name?: string) => void;
}

export function useGraphStore(initialDemo = "sample_shop"): GraphStore {
  const [graph, setGraph] = useState<GraphPayload | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [drillScopeId, setDrillScopeId] = useState<string | null>(null);
  const [graphViewMode, setGraphViewModeState] = useState<GraphViewMode>("architecture");
  const [inlineCodeExpanded, setInlineCodeExpanded] = useState<Set<string>>(() => new Set());
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);

  const [confidenceFilter, setConfidenceFilter] = useState<ConfidenceFilter>({
    certain: true,
    likely: true,
    possible: true,
  });
  const [similarityThreshold, setSimilarityThreshold] = useState<number>(0.7);
  const [showTests, setShowTests] = useState<boolean>(false);
  const [showExternal, setShowExternal] = useState<boolean>(false);
  const [sidebarTab, setSidebarTabState] = useState<SidebarTab>(loadSidebarTab);
  const [focusRequest, setFocusRequest] = useState<FocusRequest | null>(null);
  const [fitViewSeq, setFitViewSeq] = useState<number>(1);
  const [blastRootId, setBlastRootId] = useState<string | null>(null);
  const [blastDepth, setBlastDepth] = useState<BlastDepth>(2);
  const [compareTarget, setCompareTarget] = useState<CompareTarget | null>(null);
  const [recentRepos, setRecentRepos] = useState<RecentRepo[]>(loadRecentRepos);

  const recordRecent = useCallback((entry: RecentRepo) => {
    setRecentRepos((prev) => {
      const filtered = prev.filter(
        (r) => !(r.name === entry.name && r.source === entry.source && r.url === entry.url)
      );
      const next = [entry, ...filtered].slice(0, 6);
      saveRecentRepos(next);
      return next;
    });
  }, []);

  const reloadDemo = useCallback(
    (name = initialDemo) => {
      setLoading(true);
      setError(null);
      loadDemoGraph(name)
        .then((payload) => {
          setGraph(payload);
          setDrillScopeId(null);
          setInlineCodeExpanded(new Set());
          setSelectedNodeId(null);
          setSelectedEdgeId(null);
          setFocusRequest(null);
          setBlastRootId(null);
          setCompareTarget(null);
          setFitViewSeq((s) => s + 1);
          recordRecent({
            id: name,
            name: payload.repo.name,
            source: "demo",
            url: null,
          });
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
    [initialDemo, recordRecent]
  );

  useEffect(() => {
    reloadDemo(initialDemo);
  }, [initialDemo, reloadDemo]);

  const drillInto = useCallback(
    (scopeId: string | null) => {
      const normalized = scopeId === "dir:." ? null : scopeId;
      if (normalized && graph) {
        const target = graph.nodes.find((n) => n.id === normalized);
        if (!target || (target.type !== "folder" && target.type !== "file")) {
          return;
        }
        const visibleChildren = graph.nodes.filter((n) => {
          if (n.parent !== normalized) return false;
          if (!showTests && n.is_test) return false;
          if (target.type === "folder") {
            return n.type === "folder" || n.type === "file";
          }
          return n.type !== "external";
        });
        if (visibleChildren.length === 0) {
          return;
        }
      }
      setDrillScopeId(normalized);
      setSelectedNodeId(null);
      setSelectedEdgeId(null);
      setFitViewSeq((s) => s + 1);
    },
    [graph, showTests]
  );

  const setGraphViewMode = useCallback((mode: GraphViewMode) => {
    setGraphViewModeState(mode);
    setSelectedNodeId(null);
    setSelectedEdgeId(null);
    setFitViewSeq((s) => s + 1);
  }, []);

  const toggleInlineCode = useCallback((nodeId: string) => {
    setInlineCodeExpanded((prev) => {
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
    if (nodeId !== null) {
      setSelectedEdgeId(null);
    }
  }, []);

  const selectEdge = useCallback((edgeId: string | null) => {
    setSelectedEdgeId(edgeId);
    if (edgeId !== null) {
      setSelectedNodeId(null);
    }
  }, []);

  const focusNode = useCallback(
    (nodeId: string) => {
      if (graph) {
        const nodeById = new Map<string, GraphNode>(graph.nodes.map((n) => [n.id, n]));
        const target = nodeById.get(nodeId);
        if (target) {
          if (target.type === "folder") {
            if (graphViewMode !== "architecture") {
              setGraphViewModeState("architecture");
            }
            setDrillScopeId(
              target.parent && target.parent !== "dir:." ? target.parent : null
            );
          } else if (target.type === "file") {
            if (graphViewMode !== "architecture") {
              setGraphViewModeState("architecture");
            }
            setDrillScopeId(
              target.parent && target.parent !== "dir:." ? target.parent : null
            );
          } else if (graphViewMode === "architecture" && (target.type === "class" || target.type === "function" || target.type === "method")) {
              // Walk up to enclosing file so the symbol is visible in the drilled view
              let cur: string | null | undefined = target.parent;
              let enclosingFile: string | null = null;
              const seen = new Set<string>();
              while (cur && !seen.has(cur)) {
                seen.add(cur);
                const p = nodeById.get(cur);
                if (!p) break;
                if (p.type === "file") {
                  enclosingFile = p.id;
                  break;
                }
                cur = p.parent;
              }
              if (enclosingFile) {
                setDrillScopeId(enclosingFile);
              }
            }
          }
      }
      setSelectedNodeId(nodeId);
      setSelectedEdgeId(null);
      setFocusRequest((prev) => ({ nodeId, seq: (prev?.seq ?? 0) + 1 }));
    },
    [graph, graphViewMode]
  );

  const startBlastRadius = useCallback((nodeId: string) => {
    setBlastRootId(nodeId);
    setSelectedNodeId(nodeId);
    setSelectedEdgeId(null);
    setGraphViewModeState("calls");
    setFitViewSeq((s) => s + 1);
  }, []);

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

  const setLiveGraph = useCallback(
    (payload: GraphPayload) => {
      setGraph(payload);
      setError(null);
      setLoading(false);
      setDrillScopeId(null);
      setInlineCodeExpanded(new Set());
      setSelectedNodeId(null);
      setSelectedEdgeId(null);
      setFocusRequest(null);
      setBlastRootId(null);
      setCompareTarget(null);
      setSidebarTabState("explorer");
      saveSidebarTab("explorer");
      setFitViewSeq((s) => s + 1);
      recordRecent({
        id: payload.repo.url || payload.repo.name,
        name: payload.repo.name,
        source: payload.repo.source,
        url: payload.repo.url ?? null,
      });
    },
    [recordRecent]
  );

  const collapseAll = useCallback(() => {
    setDrillScopeId(null);
    setInlineCodeExpanded(new Set());
    setSelectedEdgeId(null);
    setFitViewSeq((s) => s + 1);
  }, []);

  const triggerFitView = useCallback(() => {
    setFitViewSeq((s) => s + 1);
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

  const setSidebarTab = useCallback((tab: SidebarTab) => {
    setSidebarTabState(tab);
    saveSidebarTab(tab);
  }, []);

  return {
    graph,
    loading,
    error,
    drillScopeId,
    graphViewMode,
    inlineCodeExpanded,
    selectedNodeId,
    selectedEdgeId,
    confidenceFilter,
    similarityThreshold,
    showTests,
    showExternal,
    sidebarTab,
    focusRequest,
    fitViewSeq,
    blastRootId,
    blastDepth,
    compareTarget,
    recentRepos,
    drillInto,
    setGraphViewMode,
    toggleInlineCode,
    selectNode,
    selectEdge,
    focusNode,
    startBlastRadius,
    setBlastDepth,
    clearBlastRadius,
    openCompare,
    closeCompare,
    collapseAll,
    triggerFitView,
    setLiveGraph,
    toggleConfidence,
    setSimilarityThreshold,
    toggleShowTests,
    toggleShowExternal,
    setSidebarTab,
    reloadDemo,
  };
}
