import { useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Copy,
  FolderGit2,
  FolderTree,
  GitBranch,
  Layers,
  Network,
  SlidersHorizontal,
} from "lucide-react";
import type { GraphViewMode, RecentRepo, SidebarTab } from "../store";
import type { GraphPayload } from "../types";
import { FileTree } from "./FileTree";
import { RepoPicker } from "./RepoPicker";

export interface SidebarProps {
  graph: GraphPayload | null;
  selectedNodeId: string | null;
  viewMode: GraphViewMode;
  sidebarTab: SidebarTab;
  showTests: boolean;
  recentRepos: RecentRepo[];
  onChangeSidebarTab: (tab: SidebarTab) => void;
  onChangeViewMode: (mode: GraphViewMode) => void;
  onSelectDemo: (name: string) => void;
  onGraphLoaded: (payload: GraphPayload) => void;
  onBackendSlow: () => void;
  onAnalyzeUrl: (url: string) => void;
  onFocusNode: (nodeId: string) => void;
  onDrillInto: (scopeId: string | null) => void;
}

const VIEW_ITEMS: Array<{ id: GraphViewMode; label: string; icon: typeof Layers }> = [
  { id: "architecture", label: "Architecture", icon: Layers },
  { id: "calls", label: "Call Graph", icon: Network },
  { id: "clones", label: "Clones Overlay", icon: Copy },
];

export function Sidebar({
  graph,
  selectedNodeId,
  viewMode,
  sidebarTab,
  showTests,
  recentRepos,
  onChangeSidebarTab,
  onChangeViewMode,
  onSelectDemo,
  onGraphLoaded,
  onBackendSlow,
  onAnalyzeUrl,
  onFocusNode,
  onDrillInto,
}: SidebarProps) {
  const [collapsed, setCollapsed] = useState(false);

  return (
    <aside
      aria-label="Workspace Navigation"
      style={{
        width: collapsed ? 54 : 244,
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

      {/* Segmented Switcher: Explorer | Controls */}
      {!collapsed ? (
        <div
          role="tablist"
          aria-label="Sidebar tabs"
          style={{
            padding: "7px 10px",
            borderBottom: "1px solid #262d3d",
            background: "#151923",
            flexShrink: 0,
          }}
        >
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1fr 1fr",
              gap: 4,
              padding: 3,
              borderRadius: 7,
              background: "#11151d",
              border: "1px solid #262d3d",
            }}
          >
            <button
              type="button"
              role="tab"
              aria-selected={sidebarTab === "controls"}
              onClick={() => onChangeSidebarTab("controls")}
              style={segmentedTabStyle(sidebarTab === "controls")}
            >
              <SlidersHorizontal size={13} />
              <span>Controls</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={sidebarTab === "explorer"}
              onClick={() => onChangeSidebarTab("explorer")}
              style={segmentedTabStyle(sidebarTab === "explorer")}
            >
              <FolderTree size={13} />
              <span>Explorer</span>
            </button>
          </div>
        </div>
      ) : (
        <div
          style={{
            padding: "10px 6px",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: 6,
            flex: 1,
            minHeight: 0,
          }}
        >
          <button
            type="button"
            onClick={() => {
              onChangeSidebarTab("controls");
              setCollapsed(false);
            }}
            title="Controls"
            aria-label="Open Controls tab"
            style={railIconBtnStyle(sidebarTab === "controls")}
          >
            <SlidersHorizontal size={15} />
          </button>
          <button
            type="button"
            onClick={() => {
              onChangeSidebarTab("explorer");
              setCollapsed(false);
            }}
            title="Explorer"
            aria-label="Open Explorer tab"
            style={railIconBtnStyle(sidebarTab === "explorer")}
          >
            <FolderTree size={15} />
          </button>
          <div style={{ width: 22, height: 1, background: "#262d3d", margin: "4px 0" }} />
          <button
            type="button"
            onClick={() => {
              onChangeSidebarTab("controls");
              setCollapsed(false);
            }}
            title={graph?.repo.name ?? "Select Repo"}
            style={railIconBtnStyle(false)}
          >
            <FolderGit2 size={15} />
          </button>
          {VIEW_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onChangeViewMode(item.id)}
                title={item.label}
                style={railIconBtnStyle(viewMode === item.id)}
              >
                <Icon size={15} />
              </button>
            );
          })}
        </div>
      )}

      {/* Body */}
      {!collapsed && sidebarTab === "explorer" && (
        <div
          style={{
            flex: 1,
            minHeight: 0,
            display: "flex",
            flexDirection: "column",
            overflow: "hidden",
          }}
        >
          <FileTree
            graph={graph}
            selectedNodeId={selectedNodeId}
            showTests={showTests}
            onFocusNode={onFocusNode}
            onDrillInto={onDrillInto}
            onOpenControls={() => onChangeSidebarTab("controls")}
          />
        </div>
      )}

      {!collapsed && sidebarTab === "controls" && (
        <div
          className="dark-scroll"
          style={{
            flex: 1,
            minHeight: 0,
            overflowY: "auto",
            padding: "14px 12px",
            display: "flex",
            flexDirection: "column",
            gap: 22,
          }}
        >
          {/* WORKSPACE */}
          <div>
            <SidebarSectionTitle title="Workspace" />
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <RepoPicker
                currentRepoName={graph?.repo.name ?? null}
                currentSource={graph?.repo.source ?? null}
                onSelectDemo={onSelectDemo}
                onGraphLoaded={onGraphLoaded}
                onBackendSlow={onBackendSlow}
              />

              {recentRepos.map((repo) => {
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
                      padding: "6px 9px",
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
            <SidebarSectionTitle title="Graph Views" />
            <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
              {VIEW_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = viewMode === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onChangeViewMode(item.id)}
                    title={item.label}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 8,
                      width: "100%",
                      padding: "7px 10px",
                      borderRadius: 6,
                      border: "none",
                      background: active ? "#2563eb" : "transparent",
                      color: active ? "#ffffff" : "#94a3b8",
                      fontSize: 12,
                      fontWeight: active ? 600 : 500,
                      cursor: "pointer",
                      textAlign: "left",
                    }}
                  >
                    <Icon size={14} style={{ flexShrink: 0 }} />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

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
            flexShrink: 0,
          }}
        >
          <span>{graph.repo.stats.files} files</span>
          <span>{graph.repo.stats.functions} symbols</span>
        </div>
      )}
    </aside>
  );
}

function segmentedTabStyle(active: boolean): React.CSSProperties {
  return {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    padding: "5px 8px",
    borderRadius: 5,
    border: "none",
    background: active ? "#1e293b" : "transparent",
    color: active ? "#f8fafc" : "#94a3b8",
    fontSize: 11.5,
    fontWeight: active ? 600 : 500,
    cursor: "pointer",
    boxShadow: active ? "inset 0 0 0 1px rgba(96, 165, 250, 0.35)" : "none",
  };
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
        marginBottom: 7,
      }}
    >
      {title}
    </div>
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
