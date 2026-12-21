import type { BlastDepth, BlastResult } from "../graph/blast";

export interface BlastPanelProps {
  rootName: string;
  depth: BlastDepth;
  result: BlastResult;
  onChangeDepth: (depth: BlastDepth) => void;
  onClear: () => void;
}

const DEPTH_OPTIONS: Array<{ value: BlastDepth; label: string }> = [
  { value: 1, label: "1" },
  { value: 2, label: "2" },
  { value: 3, label: "3" },
  { value: "all", label: "All" },
];

const LEGEND_ITEMS: Array<{ label: string; color: string }> = [
  { label: "Root", color: "#f87171" },
  { label: "1 hop", color: "#fb923c" },
  { label: "2 hops", color: "#fbbf24" },
  { label: "3+ hops", color: "#c084fc" },
];

export function BlastPanel({
  rootName,
  depth,
  result,
  onChangeDepth,
  onClear,
}: BlastPanelProps) {
  return (
    <div
      role="region"
      aria-label="Blast Radius"
      style={{
        position: "absolute",
        top: 12,
        left: 12,
        right: 12,
        zIndex: 24,
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        flexWrap: "wrap",
        gap: 10,
        padding: "8px 12px",
        borderRadius: 10,
        background: "rgba(23, 27, 36, 0.96)",
        border: "1px solid rgba(248, 113, 113, 0.65)",
        boxShadow: "0 12px 28px rgba(0, 0, 0, 0.55)",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
        <span
          style={{
            fontSize: 10,
            fontWeight: 700,
            textTransform: "uppercase",
            padding: "2px 6px",
            borderRadius: 4,
            background: "rgba(248, 113, 113, 0.18)",
            color: "#fca5a5",
          }}
        >
          Blast Radius
        </span>
        <span
          style={{
            fontSize: 13,
            fontWeight: 700,
            color: "#f8fafc",
            fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
          }}
        >
          {rootName}
        </span>
        <span style={{ fontSize: 12, color: "#cbd5e1" }}>{result.summary.text}</span>
      </div>

      <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
        {/* Compact Hop-Color Legend */}
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          {LEGEND_ITEMS.map((item) => (
            <span
              key={item.label}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 4,
                fontSize: 10.5,
                color: "#94a3b8",
              }}
            >
              <span
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: "50%",
                  background: item.color,
                  display: "inline-block",
                }}
              />
              {item.label}
            </span>
          ))}
        </div>

        {/* Depth selector */}
        <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
          <span style={{ fontSize: 11, color: "#94a3b8", marginRight: 2 }}>Depth:</span>
          {DEPTH_OPTIONS.map((opt) => {
            const active = depth === opt.value;
            return (
              <button
                key={String(opt.value)}
                type="button"
                onClick={() => onChangeDepth(opt.value)}
                aria-pressed={active}
                style={{
                  padding: "3px 8px",
                  fontSize: 11,
                  fontWeight: 600,
                  borderRadius: 5,
                  border: `1px solid ${active ? "#fb923c" : "#323b4f"}`,
                  background: active ? "rgba(251, 146, 60, 0.2)" : "transparent",
                  color: active ? "#fdba74" : "#94a3b8",
                  cursor: "pointer",
                }}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={onClear}
          style={{
            padding: "4px 10px",
            fontSize: 11,
            fontWeight: 600,
            borderRadius: 6,
            border: "1px solid #323b4f",
            background: "#1e2330",
            color: "#e2e8f0",
            cursor: "pointer",
          }}
        >
          Clear
        </button>
      </div>
    </div>
  );
}
