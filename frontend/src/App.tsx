import { useEffect, useMemo, useState } from "react";
import { checkHealth } from "./api";
import { BlastPanel } from "./components/BlastPanel";
import { CompareModal } from "./components/CompareModal";
import { Inspector } from "./components/Inspector";
import { MapCanvas } from "./components/MapCanvas";
import { TopBar } from "./components/TopBar";
import { computeBlastRadius } from "./graph/blast";
import { useGraphStore } from "./store";

export default function App() {
  const {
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
    expandAllFolders,
    setLiveGraph,
    toggleConfidence,
    setSimilarityThreshold,
    toggleShowTests,
    toggleShowExternal,
    reloadDemo,
  } = useGraphStore("sample_shop");

  const [showColdStartBanner, setShowColdStartBanner] = useState(false);
  const [bannerDismissed, setBannerDismissed] = useState(false);

  useEffect(() => {
    let active = true;
    const slowTimer = window.setTimeout(() => {
      if (active) {
        setShowColdStartBanner(true);
      }
    }, 3000);

    checkHealth()
      .then(() => {
        window.clearTimeout(slowTimer);
        if (active) {
          setShowColdStartBanner(false);
        }
      })
      .catch(() => {
        window.clearTimeout(slowTimer);
        if (active) {
          setShowColdStartBanner(true);
        }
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

  return (
    <div style={{ display: "flex", flexDirection: "column", width: "100%", height: "100%" }}>
      <TopBar
        graph={graph}
        confidenceFilter={confidenceFilter}
        similarityThreshold={similarityThreshold}
        showTests={showTests}
        showExternal={showExternal}
        expandedCount={expanded.size}
        onToggleConfidence={toggleConfidence}
        onSimilarityChange={setSimilarityThreshold}
        onToggleShowTests={toggleShowTests}
        onToggleShowExternal={toggleShowExternal}
        onCollapseAll={collapseAll}
        onExpandAll={expandAllFolders}
        onFocusNode={focusNode}
        onSelectDemo={(name) => reloadDemo(name)}
        onGraphLoaded={setLiveGraph}
        onBackendSlow={() => setShowColdStartBanner(true)}
      />

      {showColdStartBanner && !bannerDismissed && (
        <div
          role="status"
          style={{
            padding: "5px 14px",
            background: "rgba(234, 179, 8, 0.12)",
            borderBottom: "1px solid rgba(234, 179, 8, 0.35)",
            color: "#fde047",
            fontSize: 12,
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
              color: "#fde047",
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
              color: "#fca5a5",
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
                border: "1px solid #475569",
                background: "#1e293b",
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
                expanded={expanded}
                selectedNodeId={selectedNodeId}
                filters={filters}
                focusRequest={focusRequest}
                blastResult={blastResult}
                onToggleExpand={toggleExpand}
                onSelectNode={selectNode}
              />
            </div>
            {selectedNodeId && (
              <Inspector
                graph={graph}
                selectedNodeId={selectedNodeId}
                confidenceFilter={confidenceFilter}
                similarityThreshold={similarityThreshold}
                showExternal={showExternal}
                blastResult={blastResult}
                blastDepth={blastDepth}
                onSelectNode={(id) => selectNode(id)}
                onFocusNode={focusNode}
                onStartBlastRadius={startBlastRadius}
                onClearBlastRadius={clearBlastRadius}
                onOpenCompare={openCompare}
                onClose={() => selectNode(null)}
              />
            )}
          </div>
        )}
      </main>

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
  );
}
