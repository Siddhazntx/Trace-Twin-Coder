import { useEffect, useRef, useState } from "react";
import type { ConfidenceFilter } from "../store";
import type { CallConfidence, GraphPayload } from "../types";
import { RepoPicker } from "./RepoPicker";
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
  onExpandAll: () => void;
  onFocusNode: (nodeId: string) => void;
  onSelectDemo: (name: string) => void;
  onGraphLoaded: (payload: GraphPayload) => void;
  onBackendSlow: () => void;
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
  onExpandAll,
  onFocusNode,
  onSelectDemo,
  onGraphLoaded,
  onBackendSlow,
}: TopBarProps) {
  const [filtersOpen, setFiltersOpen] = useState(false);
  const filtersRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutside = (event: MouseEvent) => {
      if (filtersRef.current && !filtersRef.current.contains(event.target as Node)) {
        setFiltersOpen(false);
      }
    };
    const handleEsc = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setFiltersOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    window.addEventListener("keydown", handleEsc);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      window.removeEventListener("keydown", handleEsc);
    };
  }, []);

  const activeFilterCount =
    (!confidenceFilter.certain ? 1 : 0) +
    (!confidenceFilter.likely ? 1 : 0) +
    (!confidenceFilter.possible ? 1 : 0) +
    (Math.abs(similarityThreshold - 0.7) > 0.001 ? 1 : 0) +
    (showTests ? 1 : 0) +
    (showExternal ? 1 : 0);

  return (
    <header
      style={{
        minHeight: 48,
        padding: "6px 14px",
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        flexWrap: "wrap",
        gap: 10,
        borderBottom: "1px solid #1e293b",
        background: "#0f172a",
        position: "relative",
        zIndex: 40,
        flexShrink: 0,
      }}
    >
      {/* Left: Title + RepoPicker + Search */}
      <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", minWidth: 0 }}>
        <span style={{ fontWeight: 700, fontSize: 15, color: "#f8fafc" }}>
          Trace-Twin-Coder
        </span>

        <RepoPicker
          currentRepoName={graph?.repo.name ?? null}
          currentSource={graph?.repo.source ?? null}
          onSelectDemo={onSelectDemo}
          onGraphLoaded={onGraphLoaded}
          onBackendSlow={onBackendSlow}
        />

        {graph && (
          <SearchBox
            nodes={graph.nodes}
            showTests={showTests}
            showExternal={showExternal}
            onSelectNode={onFocusNode}
          />
        )}
      </div>

      {/* Right: Filters Popover + Collapse/Expand All */}
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <div ref={filtersRef} style={{ position: "relative" }}>
          <button
            type="button"
            onClick={() => setFiltersOpen((v) => !v)}
            aria-expanded={filtersOpen}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
              padding: "5px 10px",
              fontSize: 12,
              fontWeight: 600,
              borderRadius: 6,
              border: `1px solid ${filtersOpen || activeFilterCount > 0 ? "#38bdf8" : "#334155"}`,
              background: filtersOpen ? "rgba(56, 189, 248, 0.14)" : "#1e293b",
              color: "#e2e8f0",
              cursor: "pointer",
            }}
          >
            <span>Filters</span>
            {activeFilterCount > 0 && (
              <span
                style={{
                  fontSize: 10,
                  fontWeight: 700,
                  padding: "0px 5px",
                  borderRadius: 999,
                  background: "#38bdf8",
                  color: "#0b1020",
                  lineHeight: "15px",
                }}
              >
                {activeFilterCount}
              </span>
            )}
            <span style={{ fontSize: 10, color: "#94a3b8" }}>▾</span>
          </button>

          {filtersOpen && (
            <div
              role="dialog"
              aria-label="Graph Filters"
              style={{
                position: "absolute",
                top: "calc(100% + 6px)",
                right: 0,
                width: 280,
                background: "#0f172a",
                border: "1px solid #334155",
                borderRadius: 10,
                padding: 12,
                boxShadow: "0 16px 32px rgba(2, 6, 23, 0.8)",
                zIndex: 60,
                display: "flex",
                flexDirection: "column",
                gap: 12,
              }}
            >
              <div>
                <div style={popoverLabelStyle}>Call Confidence</div>
                <div style={{ display: "flex", gap: 6 }}>
                  {CONFIDENCE_OPTIONS.map(({ key, color }) => {
                    const active = confidenceFilter[key];
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => onToggleConfidence(key)}
                        aria-pressed={active}
                        style={{
                          flex: 1,
                          padding: "4px 8px",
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
              </div>

              <div>
                <div
                  style={{
                    ...popoverLabelStyle,
                    display: "flex",
                    justifyContent: "space-between",
                  }}
                >
                  <span>Clone Similarity</span>
                  <span style={{ color: "#e2e8f0" }}>≥ {similarityThreshold.toFixed(2)}</span>
                </div>
                <input
                  type="range"
                  min={0.5}
                  max={1.0}
                  step={0.05}
                  value={similarityThreshold}
                  onChange={(e) => onSimilarityChange(parseFloat(e.target.value))}
                  style={{ width: "100%", accentColor: "#c084fc", cursor: "pointer" }}
                />
              </div>

              <div style={{ display: "flex", gap: 6 }}>
                <button
                  type="button"
                  onClick={onToggleShowTests}
                  aria-pressed={showTests}
                  style={{ ...toggleButtonStyle(showTests), flex: 1 }}
                >
                  Show tests
                </button>
                <button
                  type="button"
                  onClick={onToggleShowExternal}
                  aria-pressed={showExternal}
                  style={{ ...toggleButtonStyle(showExternal), flex: 1 }}
                >
                  Show external
                </button>
              </div>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={expandedCount > 0 ? onCollapseAll : onExpandAll}
          disabled={!graph}
          style={{
            padding: "5px 10px",
            fontSize: 12,
            fontWeight: 600,
            borderRadius: 6,
            border: "1px solid #334155",
            background: graph ? "#1e293b" : "transparent",
            color: graph ? "#e2e8f0" : "#475569",
            cursor: graph ? "pointer" : "not-allowed",
          }}
        >
          {expandedCount > 0 ? "Collapse all" : "Expand all"}
        </button>
      </div>
    </header>
  );
}

const popoverLabelStyle: React.CSSProperties = {
  fontSize: 10,
  fontWeight: 700,
  textTransform: "uppercase",
  letterSpacing: "0.05em",
  color: "#94a3b8",
  marginBottom: 6,
};

function toggleButtonStyle(active: boolean): React.CSSProperties {
  return {
    padding: "5px 8px",
    fontSize: 11,
    fontWeight: 600,
    borderRadius: 6,
    border: `1px solid ${active ? "#38bdf8" : "#334155"}`,
    background: active ? "rgba(56, 189, 248, 0.14)" : "transparent",
    color: active ? "#7dd3fc" : "#94a3b8",
    cursor: "pointer",
  };
}
