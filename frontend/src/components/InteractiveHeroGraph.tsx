import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Copy, FileCode2, Flame, Network } from "lucide-react";

export type HeroGraphMode = "calls" | "blast" | "clones";

export interface InteractiveHeroGraphProps {
  activeMode?: HeroGraphMode;
  onModeChange?: (mode: HeroGraphMode) => void;
}

type HeroNodeId = "main.py" | "services/orders.py" | "services/billing.py" | "utils/pricing.py";

interface HeroNodeMeta {
  id: HeroNodeId;
  shortName: string;
  folderHint: string;
  loc: number;
  kind: string;
  callers: number;
  callees: number;
  leftPct: number;
  topPx: number;
  blastRole?: string;
  blastColor?: string;
  footerSummary: string;
}

const HERO_NODES: HeroNodeMeta[] = [
  {
    id: "main.py",
    shortName: "main.py",
    folderHint: "entry",
    loc: 16,
    kind: "PYTHON",
    callers: 0,
    callees: 4,
    leftPct: 0,
    topPx: 72,
    blastRole: "Hop 2",
    blastColor: "#fbbf24",
    footerSummary: "Selected: main.py • Entry orchestrator • 4 outgoing calls",
  },
  {
    id: "services/orders.py",
    shortName: "orders.py",
    folderHint: "services/",
    loc: 84,
    kind: "PYTHON",
    callers: 2,
    callees: 3,
    leftPct: 37,
    topPx: 12,
    blastRole: "Hop 1",
    blastColor: "#fb923c",
    footerSummary: "Selected: services/orders.py • 2 callers • 92% clone pair with billing.py",
  },
  {
    id: "services/billing.py",
    shortName: "billing.py",
    folderHint: "services/",
    loc: 72,
    kind: "PYTHON",
    callers: 1,
    callees: 2,
    leftPct: 37,
    topPx: 136,
    blastRole: "Hop 1",
    blastColor: "#fb923c",
    footerSummary: "Selected: services/billing.py • 1 caller • Shares duplicated tax logic",
  },
  {
    id: "utils/pricing.py",
    shortName: "pricing.py",
    folderHint: "utils/",
    loc: 58,
    kind: "PYTHON",
    callers: 4,
    callees: 0,
    leftPct: 74.5,
    topPx: 72,
    blastRole: "Target",
    blastColor: "#f87171",
    footerSummary: "Selected: utils/pricing.py • 4 upstream callers • High refactor impact",
  },
];

const MODES: Array<{ id: HeroGraphMode; label: string; icon: typeof Network; accent: string }> = [
  { id: "calls", label: "Call Graph", icon: Network, accent: "#60a5fa" },
  { id: "blast", label: "Blast Radius", icon: Flame, accent: "#fb923c" },
  { id: "clones", label: "Clone Diff", icon: Copy, accent: "#a78bfa" },
];

function isEdgeConnected(src: HeroNodeId, dst: HeroNodeId, selectedId: HeroNodeId | null): boolean {
  if (!selectedId) return true;
  return src === selectedId || dst === selectedId;
}

export function InteractiveHeroGraph({
  activeMode,
  onModeChange,
}: InteractiveHeroGraphProps) {
  const [internalMode, setInternalMode] = useState<HeroGraphMode>("calls");
  const [selectedNodeId, setSelectedNodeId] = useState<HeroNodeId | null>("utils/pricing.py");

  const mode = activeMode ?? internalMode;
  const setMode = (next: HeroGraphMode) => {
    if (activeMode === undefined) {
      setInternalMode(next);
    }
    onModeChange?.(next);
    if (next === "blast") {
      setSelectedNodeId("utils/pricing.py");
    } else if (next === "clones") {
      setSelectedNodeId("services/orders.py");
    }
  };

  const selectedMeta = HERO_NODES.find((n) => n.id === selectedNodeId) ?? null;

  const isNodeFocused = (id: HeroNodeId): boolean => {
    if (mode === "blast") {
      if (!selectedNodeId || selectedNodeId === "utils/pricing.py") return true;
    }
    if (mode === "clones") {
      return id === "services/orders.py" || id === "services/billing.py";
    }
    if (!selectedNodeId) return true;
    if (id === selectedNodeId) return true;
    // Neighbor check for 4-node graph
    const edges: Array<[HeroNodeId, HeroNodeId]> = [
      ["main.py", "services/orders.py"],
      ["main.py", "services/billing.py"],
      ["services/orders.py", "utils/pricing.py"],
      ["services/billing.py", "utils/pricing.py"],
      ["services/orders.py", "services/billing.py"],
    ];
    return edges.some(
      ([a, b]) => (a === selectedNodeId && b === id) || (b === selectedNodeId && a === id)
    );
  };

  const edgeStroke = (kind: "call" | "import" | "clone", src: HeroNodeId, dst: HeroNodeId) => {
    if (mode === "blast") {
      if (kind === "clone") return { color: "#323b4f", opacity: 0.16, animated: false };
      return { color: "#fb923c", opacity: 0.95, animated: true };
    }
    if (mode === "clones") {
      if (kind === "clone") return { color: "#a78bfa", opacity: 1, animated: true };
      return { color: "#323b4f", opacity: 0.2, animated: false };
    }
    const connected = isEdgeConnected(src, dst, selectedNodeId);
    const color = kind === "import" ? "#34d399" : kind === "clone" ? "#a78bfa" : "#60a5fa";
    return {
      color,
      opacity: connected ? (kind === "clone" ? 0.45 : 0.92) : 0.18,
      animated: connected && kind !== "clone",
    };
  };

  const eMainOrders = edgeStroke("call", "main.py", "services/orders.py");
  const eMainBilling = edgeStroke("import", "main.py", "services/billing.py");
  const eOrdersPricing = edgeStroke("call", "services/orders.py", "utils/pricing.py");
  const eBillingPricing = edgeStroke("call", "services/billing.py", "utils/pricing.py");
  const eOrdersBillingClone = edgeStroke("clone", "services/orders.py", "services/billing.py");

  return (
    <div
      style={{
        borderRadius: 12,
        border: "1px solid #323b4f",
        background: "#12151c",
        overflow: "hidden",
        boxShadow: "inset 0 1px 0 rgba(255, 255, 255, 0.04), 0 18px 44px rgba(0, 0, 0, 0.48)",
      }}
    >
      {/* Top Window Chrome */}
      <div
        style={{
          padding: "9px 12px",
          background: "#171b24",
          borderBottom: "1px solid #262d3d",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: 8,
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            fontSize: 11,
            color: "#94a3b8",
            fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
          }}
        >
          <span style={{ display: "inline-flex", gap: 5 }} aria-hidden="true">
            <span style={{ width: 8, height: 8, borderRadius: "50%", background: "#f87171" }} />
            <span style={{ width: 8, height: 8, borderRadius: "50%", background: "#fbbf24" }} />
            <span style={{ width: 8, height: 8, borderRadius: "50%", background: "#34d399" }} />
          </span>
          <span>
            <strong style={{ color: "#e2e8f0" }}>sample_shop</strong> / architecture
          </span>
        </div>

        {/* Mode Switcher Pills */}
        <div
          role="group"
          aria-label="Preview visualization mode"
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 3,
            padding: 3,
            borderRadius: 8,
            background: "#12151c",
            border: "1px solid #262d3d",
          }}
        >
          {MODES.map((m) => {
            const Icon = m.icon;
            const isActive = mode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                aria-pressed={isActive}
                onClick={() => setMode(m.id)}
                style={{
                  position: "relative",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 5,
                  padding: "4px 8px",
                  borderRadius: 6,
                  border: "none",
                  background: "transparent",
                  color: isActive ? "#ffffff" : "#94a3b8",
                  fontSize: 10.5,
                  fontWeight: 600,
                  cursor: "pointer",
                  whiteSpace: "nowrap",
                }}
              >
                {isActive && (
                  <motion.span
                    layoutId="hero-mode-pill"
                    transition={{ type: "spring", stiffness: 400, damping: 32 }}
                    style={{
                      position: "absolute",
                      inset: 0,
                      borderRadius: 6,
                      background: "rgba(30, 41, 59, 0.95)",
                      border: `1px solid ${m.accent}66`,
                      zIndex: 0,
                    }}
                  />
                )}
                <Icon
                  size={11}
                  aria-hidden="true"
                  style={{ position: "relative", zIndex: 1, color: isActive ? m.accent : "#64748b" }}
                />
                <span style={{ position: "relative", zIndex: 1 }}>{m.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Scrollable/Responsive Interactive Orthogonal Canvas */}
      <div
        className="dark-scroll"
        style={{
          position: "relative",
          backgroundColor: "#12151c",
          backgroundImage: "radial-gradient(#252b3b 1.25px, transparent 1.25px)",
          backgroundSize: "18px 18px",
          padding: "16px 14px 14px",
          overflowX: "auto",
        }}
      >
        <div
          style={{
            position: "relative",
            width: "100%",
            minWidth: 470,
            height: 234,
          }}
        >
          {/* Orthogonal SVG Connectors */}
          <svg
            viewBox="0 0 600 234"
            preserveAspectRatio="none"
            width="100%"
            height="234"
            aria-hidden="true"
            style={{
              position: "absolute",
              inset: 0,
              overflow: "visible",
              pointerEvents: "none",
              zIndex: 0,
            }}
          >
            {/* main.py -> orders.py */}
            <path
              d="M 153 108 H 188 V 56 H 222"
              fill="none"
              stroke={eMainOrders.color}
              strokeOpacity={eMainOrders.opacity}
              strokeWidth="2"
              strokeDasharray={eMainOrders.animated ? "7 5" : undefined}
              className={eMainOrders.animated ? "ttc-dash-flow" : undefined}
              vectorEffect="non-scaling-stroke"
            />
            {/* main.py -> billing.py */}
            <path
              d="M 153 128 H 188 V 180 H 222"
              fill="none"
              stroke={eMainBilling.color}
              strokeOpacity={eMainBilling.opacity}
              strokeWidth="2"
              strokeDasharray={eMainBilling.animated ? "7 5" : undefined}
              className={eMainBilling.animated ? "ttc-dash-flow" : undefined}
              vectorEffect="non-scaling-stroke"
            />
            {/* orders.py -> pricing.py */}
            <path
              d="M 378 56 H 412 V 108 H 447"
              fill="none"
              stroke={eOrdersPricing.color}
              strokeOpacity={eOrdersPricing.opacity}
              strokeWidth="2"
              strokeDasharray={eOrdersPricing.animated ? "7 5" : undefined}
              className={eOrdersPricing.animated ? "ttc-dash-flow" : undefined}
              vectorEffect="non-scaling-stroke"
            />
            {/* billing.py -> pricing.py */}
            <path
              d="M 378 180 H 412 V 128 H 447"
              fill="none"
              stroke={eBillingPricing.color}
              strokeOpacity={eBillingPricing.opacity}
              strokeWidth="2"
              strokeDasharray={eBillingPricing.animated ? "7 5" : undefined}
              className={eBillingPricing.animated ? "ttc-dash-flow" : undefined}
              vectorEffect="non-scaling-stroke"
            />
            {/* orders.py <-> billing.py clone link */}
            <path
              d="M 300 98 V 136"
              fill="none"
              stroke={eOrdersBillingClone.color}
              strokeOpacity={eOrdersBillingClone.opacity}
              strokeWidth={mode === "clones" ? "2.4" : "1.8"}
              strokeDasharray="5 4"
              className={eOrdersBillingClone.animated ? "ttc-dash-flow" : undefined}
              vectorEffect="non-scaling-stroke"
            />
          </svg>

          {/* 4 Clickable Dark Cards */}
          {HERO_NODES.map((node) => {
            const focused = isNodeFocused(node.id);
            const isSelected = selectedNodeId === node.id;
            const isBlastTarget = mode === "blast" && node.id === "utils/pricing.py";
            const borderColor =
              mode === "blast"
                ? node.blastColor ?? "#fb923c"
                : mode === "clones" &&
                    (node.id === "services/orders.py" || node.id === "services/billing.py")
                  ? "#a78bfa"
                  : isSelected
                    ? "#60a5fa"
                    : "#323b4f";

            return (
              <button
                key={node.id}
                type="button"
                onClick={() =>
                  setSelectedNodeId((prev) => (prev === node.id ? null : node.id))
                }
                aria-pressed={isSelected}
                style={{
                  position: "absolute",
                  left: `${node.leftPct}%`,
                  top: node.topPx,
                  width: node.id.startsWith("services/") ? "26%" : "25.5%",
                  padding: 0,
                  textAlign: "left",
                  borderRadius: 9,
                  background: isBlastTarget ? "#261822" : "#1e2330",
                  border: `1.5px solid ${borderColor}`,
                  boxShadow: isSelected
                    ? `0 0 0 3px ${
                        mode === "blast"
                          ? "rgba(251, 146, 60, 0.22)"
                          : mode === "clones"
                            ? "rgba(167, 139, 250, 0.22)"
                            : "rgba(96, 165, 250, 0.22)"
                      }, 0 8px 18px rgba(0, 0, 0, 0.4)`
                    : "0 6px 14px rgba(0, 0, 0, 0.35)",
                  opacity: focused ? 1 : 0.34,
                  cursor: "pointer",
                  zIndex: isSelected ? 2 : 1,
                  transition: "opacity 160ms ease, border-color 160ms ease, box-shadow 160ms ease",
                }}
              >
                {/* Pulsing ripple for active Blast Radius target */}
                {isBlastTarget && (
                  <span
                    aria-hidden="true"
                    className="ttc-pulse-ring"
                    style={{
                      position: "absolute",
                      inset: -5,
                      borderRadius: 12,
                      border: "2px solid #fb923c",
                      pointerEvents: "none",
                    }}
                  />
                )}

                <div
                  style={{
                    padding: "6px 8px",
                    borderBottom: "1px solid #262d3d",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 4,
                  }}
                >
                  <span
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 5,
                      minWidth: 0,
                    }}
                  >
                    <FileCode2
                      size={11}
                      aria-hidden="true"
                      style={{
                        color:
                          mode === "blast" && isBlastTarget
                            ? "#f87171"
                            : mode === "clones" &&
                                (node.id === "services/orders.py" ||
                                  node.id === "services/billing.py")
                              ? "#a78bfa"
                              : "#60a5fa",
                        flexShrink: 0,
                      }}
                    />
                    <span
                      style={{
                        fontSize: 10.5,
                        fontWeight: 600,
                        color: "#f8fafc",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                      }}
                    >
                      {node.shortName}
                    </span>
                  </span>

                  {mode === "blast" && node.blastRole ? (
                    <span
                      style={{
                        fontSize: 8.5,
                        fontWeight: 700,
                        padding: "1px 5px",
                        borderRadius: 4,
                        background: `${node.blastColor}24`,
                        color: node.blastColor,
                        fontFamily: "ui-monospace, monospace",
                        flexShrink: 0,
                      }}
                    >
                      {node.blastRole}
                    </span>
                  ) : (
                    <span
                      style={{
                        fontSize: 8.5,
                        color: "#64748b",
                        fontFamily: "ui-monospace, monospace",
                        flexShrink: 0,
                      }}
                    >
                      {node.folderHint}
                    </span>
                  )}
                </div>

                <div
                  style={{
                    padding: "5px 8px 6px",
                    display: "grid",
                    gridTemplateColumns: "1fr 1fr",
                    gap: "4px 6px",
                    fontFamily: "ui-monospace, monospace",
                  }}
                >
                  <Cell label="LOC" value={String(node.loc)} />
                  <Cell label="KIND" value={node.kind} />
                  <Cell
                    label="CALLERS"
                    value={String(node.callers)}
                    color={node.callers > 0 ? "#34d399" : "#94a3b8"}
                  />
                  <Cell
                    label="CALLEES"
                    value={String(node.callees)}
                    color={node.callees > 0 ? "#60a5fa" : "#94a3b8"}
                  />
                </div>
              </button>
            );
          })}

          {/* Non-overlapping Edge Pills positioned squarely inside 69px corridors */}
          <EdgePill
            leftPct={31.25}
            topPx={56}
            text={mode === "blast" ? "Hop 2" : "4 calls"}
            color={mode === "blast" ? "#fbbf24" : "#93c5fd"}
            border={mode === "blast" ? "#fbbf24" : "#60a5fa"}
            bg="#171b24"
            dimmed={mode === "clones"}
          />

          <EdgePill
            leftPct={68.75}
            topPx={56}
            text={mode === "blast" ? "Hop 1" : "2 calls"}
            color={mode === "blast" ? "#fb923c" : "#93c5fd"}
            border={mode === "blast" ? "#fb923c" : "#60a5fa"}
            bg="#171b24"
            dimmed={mode === "clones"}
          />

          <EdgePill
            leftPct={50}
            topPx={117}
            text="92% clone"
            color="#e9d5ff"
            border="#a78bfa"
            bg="#221a2d"
            dimmed={mode === "blast"}
          />
        </div>

        {/* Clone Diff Drawer inside Canvas (Mode 3) */}
        <AnimatePresence initial={false}>
          {mode === "clones" && (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 8 }}
              transition={{ duration: 0.18 }}
              style={{
                marginTop: 10,
                padding: "9px 11px",
                borderRadius: 8,
                background: "#171b24",
                border: "1px solid rgba(167, 139, 250, 0.45)",
                display: "grid",
                gridTemplateColumns: "1fr 1fr",
                gap: 8,
                fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
                fontSize: 10.5,
              }}
            >
              <div style={{ color: "#fca5a5" }}>
                <div style={{ fontSize: 9, color: "#94a3b8", marginBottom: 2 }}>
                  services/orders.py:18-21
                </div>
                <code>- tax = subtotal * tax_rate</code>
              </div>
              <div style={{ color: "#6ee7b7" }}>
                <div style={{ fontSize: 9, color: "#94a3b8", marginBottom: 2 }}>
                  services/billing.py:42-45
                </div>
                <code>+ fee = amount * fee_pct</code>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Interactive Status Footer */}
      <div
        style={{
          padding: "8px 12px",
          background: "#171b24",
          borderTop: "1px solid #262d3d",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: 8,
          fontSize: 11,
          color: "#cbd5e1",
        }}
      >
        <span style={{ fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace" }}>
          {mode === "blast" && (!selectedNodeId || selectedNodeId === "utils/pricing.py")
            ? "Blast Radius: utils/pricing.py • 4 callers • 3 files impacted"
            : selectedMeta
              ? selectedMeta.footerSummary
              : "Click any node to inspect relationships"}
        </span>

        {mode === "blast" && (
          <span
            style={{
              padding: "2px 7px",
              borderRadius: 999,
              background: "rgba(251, 146, 60, 0.16)",
              border: "1px solid rgba(251, 146, 60, 0.45)",
              color: "#fdba74",
              fontSize: 10,
              fontWeight: 700,
              fontFamily: "ui-monospace, monospace",
            }}
          >
            3 files impacted
          </span>
        )}
      </div>
    </div>
  );
}

function Cell({ label, value, color }: { label: string; value: string; color?: string }) {
  return (
    <div style={{ minWidth: 0 }}>
      <div style={{ fontSize: 7.5, fontWeight: 700, color: "#64748b", letterSpacing: "0.04em" }}>
        {label}
      </div>
      <div
        style={{
          fontSize: 9.5,
          fontWeight: 600,
          color: color ?? "#cbd5e1",
          overflow: "hidden",
          textOverflow: "ellipsis",
          whiteSpace: "nowrap",
        }}
      >
        {value}
      </div>
    </div>
  );
}

function EdgePill({
  leftPct,
  topPx,
  text,
  color,
  border,
  bg,
  dimmed,
}: {
  leftPct: number;
  topPx: number;
  text: string;
  color: string;
  border: string;
  bg: string;
  dimmed?: boolean;
}) {
  return (
    <div
      style={{
        position: "absolute",
        left: `${leftPct}%`,
        top: topPx,
        transform: "translate(-50%, -50%)",
        zIndex: 3,
        padding: "2px 7px",
        borderRadius: 999,
        background: bg,
        border: `1px solid ${border}`,
        color,
        fontSize: 8.5,
        fontWeight: 700,
        fontFamily: "ui-monospace, monospace",
        whiteSpace: "nowrap",
        opacity: dimmed ? 0.22 : 1,
        boxShadow: "0 4px 10px rgba(0, 0, 0, 0.45)",
        pointerEvents: "none",
        transition: "opacity 160ms ease",
      }}
    >
      {text}
    </div>
  );
}
