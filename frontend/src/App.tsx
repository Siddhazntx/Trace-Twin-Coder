import { useMemo } from "react";
import { Inspector } from "./components/Inspector";
import { MapCanvas } from "./components/MapCanvas";
import { TopBar } from "./components/TopBar";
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
    toggleExpand,
    selectNode,
    focusNode,
    collapseAll,
    toggleConfidence,
    setSimilarityThreshold,
    toggleShowTests,
    toggleShowExternal,
    reloadDemo,
  } = useGraphStore("sample_shop");

  const filters = useMemo(
    () => ({
      confidenceFilter,
      similarityThreshold,
      showTests,
      showExternal,
    }),
    [confidenceFilter, similarityThreshold, showTests, showExternal]
  );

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
        onFocusNode={focusNode}
      />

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
            Loading sample_shop graph...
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
            <div style={{ flex: 1, minWidth: 0, height: "100%" }}>
              <MapCanvas
                graph={graph}
                expanded={expanded}
                selectedNodeId={selectedNodeId}
                filters={filters}
                focusRequest={focusRequest}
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
                onSelectNode={(id) => selectNode(id)}
                onClose={() => selectNode(null)}
              />
            )}
          </div>
        )}
      </main>
    </div>
  );
}
