import type { ConfidenceFilter } from "../store";
import type { CallConfidence, GraphPayload } from "../types";
import { SearchBox } from "./SearchBox";

export interface TopBarProps {
  graph: GraphPayload | null;
  confidenceFilter: ConfidenceFilter;
  similarityThreshold: number;
  showTests: boolean;
  showExternal: boolean;
  expandedCount: number;
  onToggleConfidence: (key: CallConfidence) => void;
  onSimilarityChange: (value: number) => void;
  onToggleShowTests: () => void;
  onToggleShowExternal: () => void;
  onCollapseAll: () => void;
  onFocusNode: (nodeId: string) => void;
}

const CONFIDENCE_OPTIONS: Array<{ key: CallConfidence; color: string }> = [
  { key: "certain", color: "#22c55e" },
  { key: "likely", color: "#eab308" },
  { key: "possible", color: "#f97316" },
];

export function TopBar({
  graph,
  confidenceFilter,
  similarityThreshold,
  showTests,
  showExternal,
  expandedCount,
  onToggleConfidence,
  onSimilarityChange,
  onToggleShowTests,
  onToggleShowExternal,
  onCollapseAll,
  onFocusNode,
}: TopBarProps) {
  return (
    <header
      style={{
        minHeight: 52,
        padding: "6px 14px",
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        flexWrap: "wrap",
        gap: 10,
        borderBottom: "1px solid #1e293b",
        background: "#0f172a",
        flexShrink: 0,
      }}
    >
      {/* Left: Title + repo summary + Search */}
      <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
        <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
          <span style={{ fontWeight: 700, fontSize: 15, color: "#f8fafc" }}>
            Trace-Twin-Coder
          </span>
          {graph && (
            <span style={{ fontSize: 11, color: "#94a3b8" }}>
              {graph.repo.name} · {graph.repo.stats.files}f · {graph.repo.stats.functions}fn
            </span>
          )}
        </div>

        {graph && (
          <SearchBox
            nodes={graph.nodes}
            showTests={showTests}
            showExternal={showExternal}
            onSelectNode={onFocusNode}
          />
        )}
      </div>

      {/* Right: Filters + Collapse All */}
      <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
        {/* Confidence toggles */}
        <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
          <span style={{ fontSize: 11, color: "#64748b", marginRight: 2 }}>Calls:</span>
          {CONFIDENCE_OPTIONS.map(({ key, color }) => {
            const active = confidenceFilter[key];
            return (
              <button
                key={key}
                type="button"
                onClick={() => onToggleConfidence(key)}
                aria-pressed={active}
                style={{
                  padding: "3px 8px",
                  fontSize: 11,
                  fontWeight: 600,
                  borderRadius: 5,
                  border: `1px solid ${active ? color : "#334155"}`,
                  background: active ? "rgba(30, 41, 59, 0.95)" : "transparent",
                  color: active ? color : "#64748b",
                  cursor: "pointer",
                }}
              >
                {key}
              </button>
            );
          })}
        </div>

        {/* Similarity threshold slider */}
        <label
          style={{
            display: "flex",
            alignItems: "center",
            gap: 6,
            fontSize: 11,
            color: "#94a3b8",
          }}
        >
          <span>Clones ≥ {similarityThreshold.toFixed(2)}</span>
          <input
            type="range"
            min={0.5}
            max={1.0}
            step={0.05}
            value={similarityThreshold}
            onChange={(e) => onSimilarityChange(parseFloat(e.target.value))}
            style={{ width: 78, accentColor: "#c084fc", cursor: "pointer" }}
          />
        </label>

        {/* Show tests toggle */}
        <button
          type="button"
          onClick={onToggleShowTests}
          aria-pressed={showTests}
          style={toggleButtonStyle(showTests)}
        >
          Show tests
        </button>

        {/* Show external toggle */}
        <button
          type="button"
          onClick={onToggleShowExternal}
          aria-pressed={showExternal}
          style={toggleButtonStyle(showExternal)}
        >
          Show external
        </button>

        {/* Collapse all */}
        <button
          type="button"
          onClick={onCollapseAll}
          disabled={expandedCount === 0}
          style={{
            padding: "4px 10px",
            fontSize: 11,
            fontWeight: 600,
            borderRadius: 6,
            border: "1px solid #334155",
            background: expandedCount > 0 ? "#1e293b" : "transparent",
            color: expandedCount > 0 ? "#e2e8f0" : "#475569",
            cursor: expandedCount > 0 ? "pointer" : "not-allowed",
          }}
        >
          Collapse all
        </button>
      </div>
    </header>
  );
}

function toggleButtonStyle(active: boolean): React.CSSProperties {
  return {
    padding: "4px 8px",
    fontSize: 11,
    fontWeight: 600,
    borderRadius: 6,
    border: `1px solid ${active ? "#38bdf8" : "#334155"}`,
    background: active ? "rgba(56, 189, 248, 0.14)" : "transparent",
    color: active ? "#7dd3fc" : "#94a3b8",
    cursor: "pointer",
  };
}
