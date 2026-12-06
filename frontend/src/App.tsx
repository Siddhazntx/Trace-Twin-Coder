import { Inspector } from "./components/Inspector";
import { MapCanvas } from "./components/MapCanvas";
import { useGraphStore } from "./store";

export default function App() {
  const {
    graph,
    loading,
    error,
    expanded,
    selectedNodeId,
    toggleExpand,
    selectNode,
    collapseAll,
    reloadDemo,
  } = useGraphStore("sample_shop");

  return (
    <div style={{ display: "flex", flexDirection: "column", width: "100%", height: "100%" }}>
      <header
        style={{
          height: 48,
          padding: "0 16px",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          borderBottom: "1px solid #1e293b",
          background: "#0f172a",
          flexShrink: 0,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <span style={{ fontWeight: 700, fontSize: 15, color: "#f8fafc" }}>
            Trace-Twin-Coder
          </span>
          {graph && (
            <span style={{ fontSize: 12, color: "#94a3b8" }}>
              {graph.repo.name} · {graph.repo.stats.files} files ·{" "}
              {graph.repo.stats.functions} functions · {graph.repo.stats.call_edges} calls ·{" "}
              {graph.repo.stats.similar_pairs} clones
            </span>
          )}
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <span style={{ fontSize: 11, color: "#64748b" }}>
            Double-click folder/file to expand or collapse
          </span>
          {expanded.size > 0 && (
            <button
              type="button"
              onClick={collapseAll}
              style={{
                padding: "4px 10px",
                fontSize: 12,
                borderRadius: 6,
                border: "1px solid #334155",
                background: "#1e293b",
                color: "#e2e8f0",
                cursor: "pointer",
              }}
            >
              Collapse All
            </button>
          )}
        </div>
      </header>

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
                onToggleExpand={toggleExpand}
                onSelectNode={selectNode}
              />
            </div>
            {selectedNodeId && (
              <Inspector
                graph={graph}
                selectedNodeId={selectedNodeId}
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
