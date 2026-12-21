import { useCallback, useEffect, useMemo, useState } from "react";
import { ReactFlowProvider } from "@xyflow/react";
import { Loader2 } from "lucide-react";
import { checkHealth, fetchGraph, getJobStatus, startAnalysis } from "./api";
import { AboutPage } from "./components/AboutPage";
import { BlastPanel } from "./components/BlastPanel";
import { CompareModal } from "./components/CompareModal";
import { Inspector } from "./components/Inspector";
import { LoginPage } from "./components/LoginPage";
import { MapCanvas } from "./components/MapCanvas";
import { Sidebar } from "./components/Sidebar";
import { TopBar } from "./components/TopBar";
import { TutorialPage } from "./components/TutorialPage";
import {
  AuthProvider,
  useAuth,
  type AuthStatus,
  type AuthUser,
} from "./context/AuthContext";
import { computeBlastRadius } from "./graph/blast";
import { navigate, useRoute } from "./lib/router";
import { useGraphStore } from "./store";

interface WorkspaceAppProps {
  authStatus: AuthStatus;
  authUser: AuthUser | null;
  onOpenLogin: () => void;
  onSignOut: () => void;
}

function WorkspaceApp({
  authStatus,
  authUser,
  onOpenLogin,
  onSignOut,
}: WorkspaceAppProps) {
  const {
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
  } = useGraphStore("sample_shop");

  const [showColdStartBanner, setShowColdStartBanner] = useState(false);
  const [bannerDismissed, setBannerDismissed] = useState(false);

  useEffect(() => {
    let active = true;
    const slowTimer = window.setTimeout(() => {
      if (active) setShowColdStartBanner(true);
    }, 3000);

    checkHealth()
      .then(() => {
        window.clearTimeout(slowTimer);
        if (active) setShowColdStartBanner(false);
      })
      .catch(() => {
        window.clearTimeout(slowTimer);
        if (active) setShowColdStartBanner(true);
      });

    return () => {
      active = false;
      window.clearTimeout(slowTimer);
    };
  }, []);

  const filters = useMemo(
    () => ({
      confidenceFilter,
      similarityThreshold,
      showTests,
      showExternal,
    }),
    [confidenceFilter, similarityThreshold, showTests, showExternal]
  );

  const blastResult = useMemo(() => {
    if (!graph || !blastRootId) return null;
    return computeBlastRadius(graph, blastRootId, blastDepth, confidenceFilter);
  }, [graph, blastRootId, blastDepth, confidenceFilter]);

  const blastRootName = useMemo(() => {
    if (!graph || !blastRootId) return "";
    return graph.nodes.find((n) => n.id === blastRootId)?.name ?? blastRootId;
  }, [graph, blastRootId]);

  const selectedNode = useMemo(() => {
    if (!graph || !selectedNodeId) return null;
    return graph.nodes.find((n) => n.id === selectedNodeId) ?? null;
  }, [graph, selectedNodeId]);

  const firstSimilarForSelected = useMemo(() => {
    if (!graph || !selectedNodeId) return null;
    for (const e of graph.edges) {
      if (e.type !== "similar" || e.similarity < similarityThreshold) continue;
      if (e.src === selectedNodeId || e.dst === selectedNodeId) {
        return {
          leftId: selectedNodeId,
          rightId: e.src === selectedNodeId ? e.dst : e.src,
          similarity: e.similarity,
          cloneType: e.clone_type,
        };
      }
    }
    return null;
  }, [graph, selectedNodeId, similarityThreshold]);

  const handleAnalyzeUrl = useCallback(
    async (url: string) => {
      try {
        const started = await startAnalysis(url);
        const poll = async (jobId: string): Promise<void> => {
          const job = await getJobStatus(jobId);
          if (job.status === "done") {
            const payload = await fetchGraph(jobId);
            setLiveGraph(payload);
            return;
          }
          if (job.status === "error") {
            throw new Error(job.error || "Analysis failed");
          }
          await new Promise((resolve) => window.setTimeout(resolve, 1500));
          return poll(jobId);
        };
        await poll(started.job_id);
      } catch {
        setShowColdStartBanner(true);
      }
    },
    [setLiveGraph]
  );

  const handleReindex = useCallback(() => {
    if (!graph) return;
    if (graph.repo.source === "github" && graph.repo.url) {
      void handleAnalyzeUrl(graph.repo.url);
    } else {
      reloadDemo(graph.repo.name || "sample_shop");
    }
  }, [graph, handleAnalyzeUrl, reloadDemo]);

  const handleOpenVsCodeSelected = useCallback(() => {
    if (!graph || !selectedNode?.path) return;
    const key = `twintrace:localRoot:${graph.repo.name}`;
    let root = "";
    try {
      root = window.localStorage.getItem(key) ?? "";
    } catch {
      root = "";
    }
    if (!root) {
      const entered = window.prompt(
        `Enter the local folder path for "${graph.repo.name}":`
      );
      if (!entered || !entered.trim()) return;
      root = entered.trim();
      try {
        window.localStorage.setItem(key, root);
      } catch {
        // Ignore storage errors
      }
    }
    const normRoot = root.replace(/\\/g, "/").replace(/\/+$/, "");
    const cleanPath = selectedNode.path.replace(/^\/+/, "");
    const prefix = normRoot.startsWith("/") ? normRoot : `/${normRoot}`;
    window.location.href = `vscode://file${prefix}/${cleanPath}:${selectedNode.start_line ?? 1}:1`;
  }, [graph, selectedNode]);

  const handleClearHighlight = useCallback(() => {
    clearBlastRadius();
    selectNode(null);
    selectEdge(null);
  }, [clearBlastRadius, selectNode, selectEdge]);

  return (
    <ReactFlowProvider>
      <div style={{ display: "flex", width: "100%", height: "100%", background: "#12151c" }}>
      {/* Slim Left Sidebar */}
      <Sidebar
        graph={graph}
        selectedNodeId={selectedNodeId}
        viewMode={graphViewMode}
        sidebarTab={sidebarTab}
        showTests={showTests}
        recentRepos={recentRepos}
        onChangeSidebarTab={setSidebarTab}
        onChangeViewMode={setGraphViewMode}
        onSelectDemo={(name) => reloadDemo(name)}
        onGraphLoaded={setLiveGraph}
        onBackendSlow={() => setShowColdStartBanner(true)}
        onAnalyzeUrl={(url) => void handleAnalyzeUrl(url)}
        onFocusNode={focusNode}
        onDrillInto={drillInto}
      />

      {/* Right Main Workspace */}
      <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", height: "100%" }}>
        <TopBar
          graph={graph}
          drillScopeId={drillScopeId}
          viewMode={graphViewMode}
          selectedNode={selectedNode}
          confidenceFilter={confidenceFilter}
          similarityThreshold={similarityThreshold}
          showTests={showTests}
          showExternal={showExternal}
          hasSimilarForSelected={Boolean(firstSimilarForSelected)}
          authStatus={authStatus}
          authUser={authUser}
          onOpenLogin={onOpenLogin}
          onSignOut={onSignOut}
          onDrillInto={drillInto}
          onToggleConfidence={toggleConfidence}
          onSimilarityChange={setSimilarityThreshold}
          onToggleShowTests={toggleShowTests}
          onToggleShowExternal={toggleShowExternal}
          onCollapseAll={collapseAll}
          onFitView={triggerFitView}
          onFocusNode={focusNode}
          onInspectSelected={() => selectedNode && selectNode(selectedNode.id)}
          onStartBlastRadius={startBlastRadius}
          onCompareSelected={() => {
            if (firstSimilarForSelected) {
              openCompare(
                firstSimilarForSelected.leftId,
                firstSimilarForSelected.rightId,
                firstSimilarForSelected.similarity,
                firstSimilarForSelected.cloneType
              );
            }
          }}
          onOpenVsCodeSelected={handleOpenVsCodeSelected}
        />

        {showColdStartBanner && !bannerDismissed && (
          <div
            role="status"
            style={{
              padding: "5px 14px",
              background: "rgba(251, 191, 36, 0.1)",
              borderBottom: "1px solid rgba(251, 191, 36, 0.3)",
              color: "#fbbf24",
              fontSize: 11.5,
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 10,
              flexShrink: 0,
            }}
          >
            <span>
              Live analysis backend may be waking up or offline — built-in static demos still work
              immediately.
            </span>
            <button
              type="button"
              onClick={() => setBannerDismissed(true)}
              aria-label="Dismiss backend notice"
              style={{
                background: "transparent",
                border: "none",
                color: "#fbbf24",
                cursor: "pointer",
                fontSize: 14,
                lineHeight: 1,
              }}
            >
              ×
            </button>
          </div>
        )}

        <main style={{ flex: 1, minHeight: 0, position: "relative" }}>
          {loading && (
            <div
              style={{
                height: "100%",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: "#94a3b8",
                fontSize: 14,
              }}
            >
              Loading repository graph...
            </div>
          )}

          {!loading && error && (
            <div
              style={{
                height: "100%",
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                gap: 10,
                color: "#f87171",
                fontSize: 14,
              }}
            >
              <div>{error}</div>
              <button
                type="button"
                onClick={() => reloadDemo("sample_shop")}
                style={{
                  padding: "6px 14px",
                  borderRadius: 6,
                  border: "1px solid #323b4f",
                  background: "#1e2330",
                  color: "#e2e8f0",
                  cursor: "pointer",
                }}
              >
                Retry
              </button>
            </div>
          )}

          {!loading && !error && graph && (
            <div style={{ display: "flex", width: "100%", height: "100%", minHeight: 0 }}>
              <div
                style={{
                  flex: 1,
                  minWidth: 0,
                  height: "100%",
                  position: "relative",
                  overflow: "hidden",
                }}
              >
                {blastResult && (
                  <BlastPanel
                    rootName={blastRootName}
                    depth={blastDepth}
                    result={blastResult}
                    onChangeDepth={setBlastDepth}
                    onClear={clearBlastRadius}
                  />
                )}
                <MapCanvas
                  graph={graph}
                  drillScopeId={drillScopeId}
                  viewMode={graphViewMode}
                  inlineCodeExpanded={inlineCodeExpanded}
                  selectedNodeId={selectedNodeId}
                  selectedEdgeId={selectedEdgeId}
                  filters={filters}
                  focusRequest={focusRequest}
                  fitViewSeq={fitViewSeq}
                  blastResult={blastResult}
                  onDrillInto={drillInto}
                  onToggleInlineCode={toggleInlineCode}
                  onSelectNode={selectNode}
                  onSelectEdge={selectEdge}
                  onClearHighlight={handleClearHighlight}
                  onReindex={handleReindex}
                />
              </div>

              {(selectedNodeId || selectedEdgeId) && (
                <Inspector
                  graph={graph}
                  selectedNodeId={selectedNodeId}
                  selectedEdgeId={selectedEdgeId}
                  confidenceFilter={confidenceFilter}
                  similarityThreshold={similarityThreshold}
                  showExternal={showExternal}
                  blastResult={blastResult}
                  onSelectNode={(id) => selectNode(id)}
                  onFocusNode={focusNode}
                  onStartBlastRadius={startBlastRadius}
                  onClearBlastRadius={clearBlastRadius}
                  onOpenCompare={openCompare}
                  onClose={() => {
                    selectNode(null);
                    selectEdge(null);
                  }}
                />
              )}
            </div>
          )}
        </main>
      </div>

      {graph && compareTarget && (
        <CompareModal
          graph={graph}
          leftId={compareTarget.leftId}
          rightId={compareTarget.rightId}
          similarity={compareTarget.similarity}
          cloneType={compareTarget.cloneType}
          onClose={closeCompare}
        />
      )}
    </div>
    </ReactFlowProvider>
  );
}

function AppContent() {
  const route = useRoute();
  const { authStatus, user, continueAsGuest, openLogin, signOut } = useAuth();

  const launchDemo = useCallback(() => {
    if (authStatus !== "authenticated") {
      continueAsGuest();
    }
    navigate("/");
  }, [authStatus, continueAsGuest]);

  if (route === "/tutorial") {
    return <TutorialPage authStatus={authStatus} onLaunchDemo={launchDemo} />;
  }

  if (route === "/about") {
    return <AboutPage authStatus={authStatus} onLaunchDemo={launchDemo} />;
  }

  if (authStatus === "loading") {
    return (
      <div
        role="status"
        aria-live="polite"
        style={{
          width: "100%",
          height: "100%",
          backgroundColor: "#12151c",
          backgroundImage: "radial-gradient(#252b3b 1.3px, transparent 1.3px)",
          backgroundSize: "20px 20px",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          gap: 12,
          color: "#94a3b8",
          fontSize: 13,
        }}
      >
        <Loader2 size={22} className="ttc-spin" style={{ color: "#60a5fa" }} aria-hidden="true" />
        <span>Loading session...</span>
      </div>
    );
  }

  if (authStatus === "unauthenticated") {
    return <LoginPage />;
  }

  return (
    <WorkspaceApp
      authStatus={authStatus}
      authUser={user}
      onOpenLogin={openLogin}
      onSignOut={() => void signOut()}
    />
  );
}

export default function App() {
  return (
    <AuthProvider>
      <AppContent />
    </AuthProvider>
  );
}
