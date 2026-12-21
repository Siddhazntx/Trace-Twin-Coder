import { useEffect, useId, useMemo, useRef, useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  Copy,
  Eye,
  ExternalLink,
  Flame,
  FolderGit2,
  LogIn,
  LogOut,
  Maximize2,
  RotateCcw,
  SlidersHorizontal,
} from "lucide-react";
import type { AuthStatus, AuthUser } from "../context/AuthContext";
import { navigate } from "../lib/router";
import type { ConfidenceFilter, GraphViewMode } from "../store";
import type { CallConfidence, GraphNode, GraphPayload } from "../types";
import { SearchBox } from "./SearchBox";

export interface TopBarProps {
  graph: GraphPayload | null;
  drillScopeId: string | null;
  viewMode: GraphViewMode;
  selectedNode: GraphNode | null;
  confidenceFilter: ConfidenceFilter;
  similarityThreshold: number;
  showTests: boolean;
  showExternal: boolean;
  hasSimilarForSelected: boolean;
  authStatus: AuthStatus;
  authUser: AuthUser | null;
  onOpenLogin: () => void;
  onSignOut: () => void;
  onDrillInto: (scopeId: string | null) => void;
  onToggleConfidence: (key: CallConfidence) => void;
  onSimilarityChange: (value: number) => void;
  onToggleShowTests: () => void;
  onToggleShowExternal: () => void;
  onCollapseAll: () => void;
  onFitView: () => void;
  onFocusNode: (nodeId: string) => void;
  onInspectSelected: () => void;
  onStartBlastRadius: (nodeId: string) => void;
  onCompareSelected: () => void;
  onOpenVsCodeSelected: () => void;
}

const CONFIDENCE_OPTIONS: Array<{ key: CallConfidence; color: string }> = [
  { key: "certain", color: "#34d399" },
  { key: "likely", color: "#fbbf24" },
  { key: "possible", color: "#f87171" },
];

function formatProviderLabel(provider: string): string {
  const lower = provider.toLowerCase();
  if (lower === "github") return "GitHub";
  if (lower === "google") return "Google";
  return "Email";
}

function getUserInitials(user: AuthUser): string {
  const source = (user.name || user.email || "U").trim();
  const parts = source.split(/[\s@._-]+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

export function TopBar({
  graph,
  drillScopeId,
  viewMode,
  selectedNode,
  confidenceFilter,
  similarityThreshold,
  showTests,
  showExternal,
  hasSimilarForSelected,
  authStatus,
  authUser,
  onOpenLogin,
  onSignOut,
  onDrillInto,
  onToggleConfidence,
  onSimilarityChange,
  onToggleShowTests,
  onToggleShowExternal,
  onCollapseAll,
  onFitView,
  onFocusNode,
  onInspectSelected,
  onStartBlastRadius,
  onCompareSelected,
  onOpenVsCodeSelected,
}: TopBarProps) {
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const filtersRef = useRef<HTMLDivElement>(null);
  const accountRef = useRef<HTMLDivElement>(null);
  const accountTriggerRef = useRef<HTMLButtonElement>(null);
  const accountTriggerId = useId();

  useEffect(() => {
    setAvatarFailed(false);
  }, [authUser?.avatarUrl]);

  useEffect(() => {
    const handleOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (filtersRef.current && !filtersRef.current.contains(target)) {
        setFiltersOpen(false);
      }
      if (accountRef.current && !accountRef.current.contains(target)) {
        setAccountMenuOpen(false);
      }
    };
    const handleEsc = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setFiltersOpen(false);
        if (accountMenuOpen) {
          setAccountMenuOpen(false);
          accountTriggerRef.current?.focus();
        }
      }
    };
    document.addEventListener("mousedown", handleOutside);
    window.addEventListener("keydown", handleEsc);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      window.removeEventListener("keydown", handleEsc);
    };
  }, [accountMenuOpen]);

  const breadcrumbs = useMemo(() => {
    if (!graph) return [];
    const byId = new Map(graph.nodes.map((n) => [n.id, n]));
    const trail: Array<{ id: string | null; label: string }> = [];
    if (drillScopeId) {
      let cur: string | null | undefined = drillScopeId;
      const seen = new Set<string>();
      const parts: Array<{ id: string | null; label: string }> = [];
      while (cur && cur !== "dir:." && !seen.has(cur)) {
        seen.add(cur);
        const n = byId.get(cur);
        if (!n) break;
        parts.unshift({ id: n.id, label: n.name });
        cur = n.parent;
      }
      trail.push(...parts);
    }
    return trail;
  }, [graph, drillScopeId]);

  const activeFilterCount =
    (!confidenceFilter.certain ? 1 : 0) +
    (!confidenceFilter.likely ? 1 : 0) +
    (!confidenceFilter.possible ? 1 : 0) +
    (Math.abs(similarityThreshold - 0.7) > 0.001 ? 1 : 0) +
    (showTests ? 1 : 0) +
    (showExternal ? 1 : 0);

  const canBlast =
    selectedNode != null &&
    (selectedNode.type === "function" || selectedNode.type === "method");
  const canVsCode = selectedNode != null && Boolean(selectedNode.path);

  return (
    <header
      style={{
        background: "#171b24",
        borderBottom: "1px solid #262d3d",
        position: "relative",
        zIndex: 40,
        flexShrink: 0,
      }}
    >
      {/* Upper Row: Breadcrumbs + Search + Filters */}
      <div
        style={{
          height: 46,
          padding: "0 14px",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 12,
          borderBottom: "1px solid #202636",
        }}
      >
        {/* Breadcrumb trail */}
        <nav
          aria-label="Breadcrumb"
          style={{
            display: "flex",
            alignItems: "center",
            gap: 4,
            minWidth: 0,
            overflow: "hidden",
          }}
        >
          <button
            type="button"
            onClick={() => onDrillInto(null)}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
              padding: "3px 7px",
              borderRadius: 5,
              border: "none",
              background: drillScopeId === null ? "rgba(96, 165, 250, 0.14)" : "transparent",
              color: drillScopeId === null ? "#f8fafc" : "#94a3b8",
              fontSize: 13,
              fontWeight: 600,
              cursor: "pointer",
              whiteSpace: "nowrap",
            }}
          >
            <FolderGit2 size={14} style={{ color: "#60a5fa" }} />
            <span>{graph?.repo.name ?? "Repository"}</span>
          </button>

          {breadcrumbs.map((crumb, idx) => {
            const isLast = idx === breadcrumbs.length - 1;
            return (
              <div
                key={crumb.id ?? crumb.label}
                style={{ display: "inline-flex", alignItems: "center", gap: 4, minWidth: 0 }}
              >
                <ChevronRight size={13} style={{ color: "#475569", flexShrink: 0 }} />
                <button
                  type="button"
                  onClick={() => onDrillInto(crumb.id)}
                  style={{
                    padding: "3px 7px",
                    borderRadius: 5,
                    border: "none",
                    background: isLast ? "rgba(96, 165, 250, 0.14)" : "transparent",
                    color: isLast ? "#f8fafc" : "#94a3b8",
                    fontSize: 12.5,
                    fontWeight: isLast ? 600 : 500,
                    cursor: "pointer",
                    whiteSpace: "nowrap",
                  }}
                >
                  {crumb.label}
                </button>
              </div>
            );
          })}

          {viewMode !== "architecture" && (
            <span
              style={{
                marginLeft: 6,
                fontSize: 10,
                fontWeight: 700,
                textTransform: "uppercase",
                padding: "2px 6px",
                borderRadius: 4,
                background: "rgba(96, 165, 250, 0.14)",
                color: "#93c5fd",
              }}
            >
              {viewMode === "calls" ? "Call Graph" : "Clones"}
            </span>
          )}
        </nav>

        {/* Right: Search + Filters Popover + Public Links + Auth */}
        <div style={{ display: "flex", alignItems: "center", gap: 8, flexShrink: 0 }}>
          {graph && (
            <SearchBox
              nodes={graph.nodes}
              showTests={showTests}
              showExternal={showExternal}
              onSelectNode={onFocusNode}
            />
          )}

          <nav aria-label="Documentation" style={{ display: "inline-flex", alignItems: "center", gap: 2 }}>
            <a
              href="/tutorial"
              onClick={(e) => {
                e.preventDefault();
                navigate("/tutorial");
              }}
              className="ttc-public-nav-link"
              style={{
                padding: "4px 8px",
                borderRadius: 6,
                fontSize: 12,
                whiteSpace: "nowrap",
              }}
            >
              Tutorial
            </a>
            <a
              href="/about"
              onClick={(e) => {
                e.preventDefault();
                navigate("/about");
              }}
              className="ttc-public-nav-link"
              style={{
                padding: "4px 8px",
                borderRadius: 6,
                fontSize: 12,
                whiteSpace: "nowrap",
              }}
            >
              About
            </a>
          </nav>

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
                border: `1px solid ${filtersOpen || activeFilterCount > 0 ? "#60a5fa" : "#262d3d"}`,
                background: filtersOpen ? "rgba(96, 165, 250, 0.15)" : "#12151c",
                color: "#e2e8f0",
                cursor: "pointer",
              }}
            >
              <SlidersHorizontal size={13} />
              <span>Filters{activeFilterCount > 0 ? ` (${activeFilterCount})` : ""}</span>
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
                  background: "#171b24",
                  border: "1px solid #323b4f",
                  borderRadius: 10,
                  padding: 12,
                  boxShadow: "0 18px 36px rgba(0, 0, 0, 0.75)",
                  zIndex: 70,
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
                            border: `1px solid ${active ? color : "#323b4f"}`,
                            background: active ? "rgba(30, 35, 48, 0.95)" : "transparent",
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

          {/* Auth Control: Guest pill + Sign in, OR Authenticated avatar popover */}
          {authStatus === "guest" && (
            <div style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
              <span
                style={{
                  fontSize: 10.5,
                  fontWeight: 600,
                  padding: "3px 7px",
                  borderRadius: 999,
                  background: "#12151c",
                  border: "1px solid #262d3d",
                  color: "#94a3b8",
                }}
              >
                Guest
              </span>
              <button
                type="button"
                onClick={onOpenLogin}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 5,
                  padding: "5px 10px",
                  fontSize: 12,
                  fontWeight: 600,
                  borderRadius: 6,
                  border: "1px solid rgba(96, 165, 250, 0.45)",
                  background: "rgba(96, 165, 250, 0.12)",
                  color: "#93c5fd",
                  cursor: "pointer",
                  whiteSpace: "nowrap",
                }}
              >
                <LogIn size={12} aria-hidden="true" />
                <span>Sign in</span>
              </button>
            </div>
          )}

          {authStatus === "authenticated" && authUser && (
            <div ref={accountRef} style={{ position: "relative" }}>
              <button
                ref={accountTriggerRef}
                id={accountTriggerId}
                type="button"
                aria-haspopup="menu"
                aria-expanded={accountMenuOpen}
                aria-label={`Account menu for ${authUser.name || authUser.email || "user"}`}
                onClick={() => setAccountMenuOpen((v) => !v)}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 6,
                  padding: "3px 7px 3px 4px",
                  borderRadius: 999,
                  border: `1px solid ${accountMenuOpen ? "#60a5fa" : "#262d3d"}`,
                  background: accountMenuOpen ? "rgba(96, 165, 250, 0.14)" : "#12151c",
                  color: "#e2e8f0",
                  cursor: "pointer",
                }}
              >
                {authUser.avatarUrl && !avatarFailed ? (
                  <img
                    src={authUser.avatarUrl}
                    alt=""
                    referrerPolicy="no-referrer"
                    onError={() => setAvatarFailed(true)}
                    style={{
                      width: 24,
                      height: 24,
                      borderRadius: "50%",
                      objectFit: "cover",
                      display: "block",
                      border: "1px solid #323b4f",
                    }}
                  />
                ) : (
                  <span
                    aria-hidden="true"
                    style={{
                      width: 24,
                      height: 24,
                      borderRadius: "50%",
                      background: "#1e3a5f",
                      border: "1px solid #3b82f6",
                      color: "#bfdbfe",
                      fontSize: 10.5,
                      fontWeight: 700,
                      display: "inline-flex",
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    {getUserInitials(authUser)}
                  </span>
                )}
                <ChevronDown size={12} style={{ color: "#94a3b8" }} aria-hidden="true" />
              </button>

              {accountMenuOpen && (
                <div
                  role="menu"
                  aria-labelledby={accountTriggerId}
                  style={{
                    position: "absolute",
                    top: "calc(100% + 6px)",
                    right: 0,
                    minWidth: 232,
                    maxWidth: 280,
                    background: "#171b24",
                    border: "1px solid #323b4f",
                    borderRadius: 10,
                    padding: 10,
                    boxShadow: "0 18px 36px rgba(0, 0, 0, 0.78)",
                    zIndex: 75,
                    display: "flex",
                    flexDirection: "column",
                    gap: 6,
                  }}
                >
                  <div
                    style={{
                      padding: "4px 6px 6px",
                      display: "flex",
                      flexDirection: "column",
                      gap: 4,
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: 8,
                      }}
                    >
                      <span
                        style={{
                          fontSize: 12.5,
                          fontWeight: 600,
                          color: "#f8fafc",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          whiteSpace: "nowrap",
                        }}
                      >
                        {authUser.name || authUser.email || "Signed in"}
                      </span>
                      <span
                        style={{
                          fontSize: 10,
                          fontWeight: 700,
                          padding: "1px 6px",
                          borderRadius: 4,
                          background: "rgba(96, 165, 250, 0.14)",
                          border: "1px solid rgba(96, 165, 250, 0.35)",
                          color: "#93c5fd",
                          flexShrink: 0,
                        }}
                      >
                        {formatProviderLabel(authUser.provider)}
                      </span>
                    </div>
                    {authUser.email && (
                      <div
                        style={{
                          fontSize: 11.5,
                          color: "#94a3b8",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          whiteSpace: "nowrap",
                        }}
                      >
                        {authUser.email}
                      </div>
                    )}
                  </div>

                  <hr
                    aria-hidden="true"
                    style={{
                      border: "none",
                      borderTop: "1px solid #262d3d",
                      margin: "2px 0",
                    }}
                  />

                  <button
                    type="button"
                    role="menuitem"
                    className="hover-row"
                    onClick={() => {
                      setAccountMenuOpen(false);
                      onSignOut();
                    }}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 8,
                      width: "100%",
                      padding: "7px 8px",
                      borderRadius: 6,
                      border: "none",
                      background: "transparent",
                      color: "#fca5a5",
                      fontSize: 12,
                      fontWeight: 600,
                      cursor: "pointer",
                      textAlign: "left",
                    }}
                  >
                    <LogOut size={13} aria-hidden="true" />
                    <span>Sign out</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Sub-Toolbar: Contextual Selection Actions */}
      <div
        style={{
          height: 38,
          padding: "0 14px",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 10,
          background: "#141821",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
          <button
            type="button"
            disabled={!selectedNode}
            onClick={onInspectSelected}
            style={actionBtnStyle(Boolean(selectedNode))}
          >
            <Eye size={12} />
            <span>Inspect</span>
          </button>

          <button
            type="button"
            disabled={!canBlast}
            onClick={() => selectedNode && onStartBlastRadius(selectedNode.id)}
            style={actionBtnStyle(canBlast, "#f87171")}
          >
            <Flame size={12} />
            <span>Blast Radius</span>
          </button>

          <button
            type="button"
            disabled={!hasSimilarForSelected}
            onClick={onCompareSelected}
            style={actionBtnStyle(hasSimilarForSelected, "#c084fc")}
          >
            <Copy size={12} />
            <span>Compare Clones</span>
          </button>

          <button
            type="button"
            disabled={!canVsCode}
            onClick={onOpenVsCodeSelected}
            style={actionBtnStyle(canVsCode)}
          >
            <ExternalLink size={12} />
            <span>Open in VS Code</span>
          </button>

          <span
            style={{
              marginLeft: 6,
              fontSize: 10.5,
              fontWeight: 600,
              letterSpacing: "0.04em",
              color: selectedNode ? "#94a3b8" : "#475569",
              textTransform: "uppercase",
            }}
          >
            {selectedNode ? `1 item selected · ${selectedNode.name}` : "No selection"}
          </span>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <button
            type="button"
            disabled={!drillScopeId}
            onClick={onCollapseAll}
            style={actionBtnStyle(Boolean(drillScopeId))}
          >
            <RotateCcw size={12} />
            <span>Root View</span>
          </button>

          <button
            type="button"
            disabled={!graph}
            onClick={onFitView}
            style={actionBtnStyle(Boolean(graph))}
          >
            <Maximize2 size={12} />
            <span>Fit View</span>
          </button>
        </div>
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
    border: `1px solid ${active ? "#60a5fa" : "#323b4f"}`,
    background: active ? "rgba(96, 165, 250, 0.14)" : "transparent",
    color: active ? "#93c5fd" : "#94a3b8",
    cursor: "pointer",
  };
}

function actionBtnStyle(enabled: boolean, accentColor?: string): React.CSSProperties {
  return {
    display: "inline-flex",
    alignItems: "center",
    gap: 5,
    padding: "4px 9px",
    fontSize: 11.5,
    fontWeight: 500,
    borderRadius: 5,
    border: "1px solid #262d3d",
    background: enabled ? "#1e2330" : "transparent",
    color: enabled ? accentColor ?? "#cbd5e1" : "#475569",
    cursor: enabled ? "pointer" : "not-allowed",
  };
}
