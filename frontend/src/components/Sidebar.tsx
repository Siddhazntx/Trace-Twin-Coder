import { useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Copy,
  FolderGit2,
  GitBranch,
  Layers,
  Network,
} from "lucide-react";
import type { ConfidenceFilter, GraphViewMode, RecentRepo } from "../store";
import type { CallConfidence, GraphPayload } from "../types";
import { RepoPicker } from "./RepoPicker";

export interface SidebarProps {
  graph: GraphPayload | null;
  viewMode: GraphViewMode;
  confidenceFilter: ConfidenceFilter;
  showTests: boolean;
  showExternal: boolean;
  recentRepos: RecentRepo[];
  onChangeViewMode: (mode: GraphViewMode) => void;
  onToggleConfidence: (key: CallConfidence) => void;
  onToggleShowTests: () => void;
  onToggleShowExternal: () => void;
  onSelectDemo: (name: string) => void;
  onGraphLoaded: (payload: GraphPayload) => void;
  onBackendSlow: () => void;
  onAnalyzeUrl: (url: string) => void;
}

const VIEW_ITEMS: Array<{ id: GraphViewMode; label: string; icon: typeof Layers }> = [
  { id: "architecture", label: "Architecture", icon: Layers },
  { id: "calls", label: "Call Graph", icon: Network },
  { id: "clones", label: "Clones Overlay", icon: Copy },
];

const CONFIDENCE_ROWS: Array<{ key: CallConfidence; label: string; color: string }> = [
  { key: "certain", label: "Certain", color: "#34d399" },
  { key: "likely", label: "Likely", color: "#fbbf24" },
  { key: "possible", label: "Possible", color: "#f87171" },
];

export function Sidebar({
  graph,
  viewMode,
  confidenceFilter,
  showTests,
  showExternal,
  recentRepos,
  onChangeViewMode,
  onToggleConfidence,
  onToggleShowTests,
  onToggleShowExternal,
  onSelectDemo,
  onGraphLoaded,
  onBackendSlow,
  onAnalyzeUrl,
}: SidebarProps) {
  const [collapsed, setCollapsed] = useState(false);

  return (
    <aside
      aria-label="Workspace Navigation"
      style={{
        width: collapsed ? 54 : 224,
        height: "100%",
        background: "#171b24",
        borderRight: "1px solid #262d3d",
        display: "flex",
        flexDirection: "column",
        flexShrink: 0,
        transition: "width 160ms ease",
        zIndex: 35,
      }}
    >
      {/* Brand Header */}
      <div
        style={{
          height: 46,
          padding: collapsed ? "0 10px" : "0 12px",
          borderBottom: "1px solid #262d3d",
          display: "flex",
          alignItems: "center",
          justifyContent: collapsed ? "center" : "space-between",
          gap: 8,
          flexShrink: 0,
        }}
      >
        {!collapsed && (
          <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
            <div
              style={{
                width: 24,
                height: 24,
                borderRadius: 6,
                background: "linear-gradient(135deg, #3b82f6, #8b5cf6)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: "#fff",
                flexShrink: 0,
              }}
            >
              <GitBranch size={14} />
            </div>
            <span
              style={{
                fontWeight: 700,
                fontSize: 13.5,
                color: "#f8fafc",
                letterSpacing: "-0.01em",
                whiteSpace: "nowrap",
              }}
            >
              Trace-Twin
            </span>
          </div>
        )}
        <button
          type="button"
          onClick={() => setCollapsed((v) => !v)}
          title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          style={{
            width: 24,
            height: 24,
            borderRadius: 5,
            border: "1px solid #262d3d",
            background: "#12151c",
            color: "#94a3b8",
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            cursor: "pointer",
            flexShrink: 0,
          }}
        >
          {collapsed ? <ChevronRight size={13} /> : <ChevronLeft size={13} />}
        </button>
      </div>

      {/* Scrollable Sections */}
      <div
        className="dark-scroll"
        style={{
          flex: 1,
          minHeight: 0,
          overflowY: "auto",
          padding: collapsed ? "10px 6px" : "12px 10px",
          display: "flex",
          flexDirection: "column",
          gap: 18,
        }}
      >
        {/* WORKSPACE */}
        <div>
          {!collapsed && <SidebarSectionTitle title="Workspace" />}
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            {!collapsed ? (
              <RepoPicker
                currentRepoName={graph?.repo.name ?? null}
                currentSource={graph?.repo.source ?? null}
                onSelectDemo={onSelectDemo}
                onGraphLoaded={onGraphLoaded}
                onBackendSlow={onBackendSlow}
              />
            ) : (
              <button
                type="button"
                onClick={() => setCollapsed(false)}
                title={graph?.repo.name ?? "Select Repo"}
                style={railIconBtnStyle(false)}
              >
                <FolderGit2 size={15} />
              </button>
            )}

            {!collapsed &&
              recentRepos.map((repo) => {
                const isActive =
                  graph?.repo.name === repo.name && graph?.repo.source === repo.source;
                return (
                  <button
                    key={`${repo.source}:${repo.id}`}
                    type="button"
                    onClick={() => {
                      if (repo.source === "demo") {
                        onSelectDemo(repo.id);
                      } else if (repo.url) {
                        onAnalyzeUrl(repo.url);
                      }
                    }}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 6,
                      width: "100%",
                      padding: "5px 8px",
                      borderRadius: 6,
                      border: "none",
                      background: isActive ? "rgba(96, 165, 250, 0.14)" : "transparent",
                      color: isActive ? "#93c5fd" : "#94a3b8",
                      fontSize: 11.5,
                      fontWeight: isActive ? 600 : 500,
                      cursor: "pointer",
                      textAlign: "left",
                    }}
                  >
                    <span
                      style={{
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                      }}
                    >
                      {repo.name}
                    </span>
                    <span
                      style={{
                        fontSize: 9,
                        textTransform: "uppercase",
                        color: "#64748b",
                        flexShrink: 0,
                      }}
                    >
                      {repo.source}
                    </span>
                  </button>
                );
              })}
          </div>
        </div>

        {/* GRAPH VIEWS */}
        <div>
          {!collapsed && <SidebarSectionTitle title="Graph Views" />}
          <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
            {VIEW_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = viewMode === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onChangeViewMode(item.id)}
                  title={item.label}
                  style={
                    collapsed
                      ? railIconBtnStyle(active)
                      : {
                          display: "flex",
                          alignItems: "center",
                          gap: 8,
                          width: "100%",
                          padding: "6px 9px",
                          borderRadius: 6,
                          border: "none",
                          background: active ? "#2563eb" : "transparent",
                          color: active ? "#ffffff" : "#94a3b8",
                          fontSize: 12,
                          fontWeight: active ? 600 : 500,
                          cursor: "pointer",
                          textAlign: "left",
                        }
                  }
                >
                  <Icon size={14} style={{ flexShrink: 0 }} />
                  {!collapsed && <span>{item.label}</span>}
                </button>
              );
            })}
          </div>
        </div>

        {/* QUICK FILTERS */}
        {!collapsed && (
          <div>
            <SidebarSectionTitle title="Quick Filters" />
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <SwitchRow
                label="Show tests"
                checked={showTests}
                color="#34d399"
                onToggle={onToggleShowTests}
              />
              <SwitchRow
                label="Show external"
                checked={showExternal}
                color="#fbbf24"
                onToggle={onToggleShowExternal}
              />
              <div style={{ height: 1, background: "#262d3d", margin: "3px 0" }} />
              {CONFIDENCE_ROWS.map((row) => (
                <SwitchRow
                  key={row.key}
                  label={row.label}
                  checked={confidenceFilter[row.key]}
                  color={row.color}
                  onToggle={() => onToggleConfidence(row.key)}
                />
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Footer stats */}
      {!collapsed && graph && (
        <div
          style={{
            padding: "8px 12px",
            borderTop: "1px solid #262d3d",
            fontSize: 10.5,
            color: "#64748b",
            display: "flex",
            justifyContent: "space-between",
          }}
        >
          <span>{graph.repo.stats.files} files</span>
          <span>{graph.repo.stats.functions} symbols</span>
        </div>
      )}
    </aside>
  );
}

function SidebarSectionTitle({ title }: { title: string }) {
  return (
    <div
      style={{
        fontSize: 10,
        fontWeight: 700,
        textTransform: "uppercase",
        letterSpacing: "0.08em",
        color: "#64748b",
        padding: "0 4px",
        marginBottom: 6,
      }}
    >
      {title}
    </div>
  );
}

function SwitchRow({
  label,
  checked,
  color,
  onToggle,
}: {
  label: string;
  checked: boolean;
  color: string;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={onToggle}
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        width: "100%",
        padding: "4px 6px",
        borderRadius: 6,
        border: "none",
        background: "transparent",
        color: checked ? "#cbd5e1" : "#64748b",
        fontSize: 11.5,
        cursor: "pointer",
      }}
    >
      <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
        <span
          style={{
            width: 7,
            height: 7,
            borderRadius: "50%",
            background: checked ? color : "#334155",
          }}
        />
        {label}
      </span>
      <span
        style={{
          width: 28,
          height: 15,
          borderRadius: 999,
          background: checked ? `${color}44` : "#262d3d",
          border: `1px solid ${checked ? color : "#323b4f"}`,
          position: "relative",
          transition: "background 150ms ease",
        }}
      >
        <span
          style={{
            position: "absolute",
            top: 1.5,
            left: checked ? 14 : 2,
            width: 10,
            height: 10,
            borderRadius: "50%",
            background: checked ? color : "#64748b",
            transition: "left 150ms ease",
          }}
        />
      </span>
    </button>
  );
}

function railIconBtnStyle(active: boolean): React.CSSProperties {
  return {
    width: 36,
    height: 34,
    margin: "0 auto",
    borderRadius: 7,
    border: "none",
    background: active ? "#2563eb" : "transparent",
    color: active ? "#ffffff" : "#94a3b8",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    cursor: "pointer",
  };
}
