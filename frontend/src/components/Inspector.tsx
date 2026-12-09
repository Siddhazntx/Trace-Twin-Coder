import { useEffect, useMemo, useState } from "react";
import { codeToHtml } from "shiki";
import type { BlastDepth, BlastResult } from "../graph/blast";
import type { ConfidenceFilter } from "../store";
import type {
  CallConfidence,
  CallsEdge,
  CloneType,
  GraphNode,
  GraphPayload,
  UnresolvedReason,
} from "../types";

export interface InspectorProps {
  graph: GraphPayload;
  selectedNodeId: string;
  confidenceFilter: ConfidenceFilter;
  similarityThreshold: number;
  showExternal?: boolean;
  blastResult?: BlastResult | null;
  blastDepth?: BlastDepth;
  onSelectNode: (nodeId: string) => void;
  onFocusNode: (nodeId: string) => void;
  onStartBlastRadius: (nodeId: string) => void;
  onClearBlastRadius?: () => void;
  onOpenCompare: (
    leftId: string,
    rightId: string,
    similarity: number,
    cloneType: CloneType
  ) => void;
  onClose: () => void;
}

interface ConnectionRow {
  key: string;
  peerId: string;
  peerName: string;
  peerType: GraphNode["type"];
  direction: "Incoming" | "Outgoing";
  edgeType: "imports" | "calls" | "similar";
  count: number;
}

interface CrossFileUsageItem {
  key: string;
  kind: "calls" | "imports";
  localSymbolName: string;
  peerSymbolId: string;
  peerSymbolName: string;
  peerFileLabel: string;
  line: number | null;
}

const KIND_STYLES: Record<string, { bg: string; fg: string }> = {
  folder: { bg: "#1e3a5f", fg: "#93c5fd" },
  file: { bg: "#1e293b", fg: "#7dd3fc" },
  class: { bg: "#3b1f5e", fg: "#d8b4fe" },
  function: { bg: "#14452f", fg: "#86efac" },
  method: { bg: "#164e63", fg: "#67e8f9" },
  external: { bg: "#3f2e18", fg: "#fcd34d" },
};

const CONFIDENCE_STYLES: Record<CallConfidence, { bg: string; fg: string }> = {
  certain: { bg: "#14532d", fg: "#86efac" },
  likely: { bg: "#713f12", fg: "#fde047" },
  possible: { bg: "#7c2d12", fg: "#fdba74" },
};

const REASON_STYLES: Record<UnresolvedReason, { bg: string; fg: string }> = {
  dynamic_call: { bg: "#7c2d12", fg: "#fdba74" },
  ambiguous_attribute: { bg: "#713f12", fg: "#fde047" },
  unknown_receiver: { bg: "#334155", fg: "#cbd5e1" },
};

const CLONE_STYLES: Record<CloneType, { bg: string; fg: string }> = {
  exact: { bg: "#581c87", fg: "#e9d5ff" },
  near: { bg: "#3b0764", fg: "#d8b4fe" },
};

function buildGithubUrl(
  repoUrl: string | null | undefined,
  commitSha: string | null | undefined,
  path: string | null | undefined,
  startLine: number | null | undefined,
  endLine: number | null | undefined
): string | null {
  if (!repoUrl || !commitSha || !path) return null;
  const match = repoUrl.match(/github\.com[:/]([^/]+)\/([^/]+?)(?:\.git)?\/?$/i);
  if (!match) return null;
  const [, owner, repo] = match;
  const cleanPath = path.replace(/^\/+/, "");
  const lineHash =
    startLine != null
      ? endLine != null && endLine !== startLine
        ? `#L${startLine}-L${endLine}`
        : `#L${startLine}`
      : "";
  return `https://github.com/${owner}/${repo}/blob/${commitSha}/${cleanPath}${lineHash}`;
}

function buildVsCodeUrl(
  localRoot: string,
  path: string,
  startLine: number | null | undefined
): string {
  const normRoot = localRoot.trim().replace(/\\/g, "/").replace(/\/+$/, "");
  const cleanPath = path.replace(/^\/+/, "");
  const prefix = normRoot.startsWith("/") ? normRoot : `/${normRoot}`;
  const line = startLine ?? 1;
  return `vscode://file${prefix}/${cleanPath}:${line}:1`;
}

function detectShikiLang(
  path: string | null | undefined
):
  | "python"
  | "javascript"
  | "jsx"
  | "typescript"
  | "tsx"
  | "java"
  | "go"
  | "cpp"
  | "c"
  | "csharp"
  | "rust"
  | "php"
  | "ruby" {
  const lower = (path ?? "").toLowerCase();
  if (lower.endsWith(".tsx")) return "tsx";
  if (lower.endsWith(".ts")) return "typescript";
  if (lower.endsWith(".jsx")) return "jsx";
  if (lower.endsWith(".js") || lower.endsWith(".mjs") || lower.endsWith(".cjs")) {
    return "javascript";
  }
  if (lower.endsWith(".java")) return "java";
  if (lower.endsWith(".go")) return "go";
  if (
    lower.endsWith(".cpp") ||
    lower.endsWith(".cc") ||
    lower.endsWith(".cxx") ||
    lower.endsWith(".hpp") ||
    lower.endsWith(".h")
  ) {
    return "cpp";
  }
  if (lower.endsWith(".c")) return "c";
  if (lower.endsWith(".cs")) return "csharp";
  if (lower.endsWith(".rs")) return "rust";
  if (lower.endsWith(".php")) return "php";
  if (lower.endsWith(".rb")) return "ruby";
  return "python";
}

export function Inspector({
  graph,
  selectedNodeId,
  confidenceFilter,
  similarityThreshold,
  showExternal = false,
  blastResult = null,
  onSelectNode,
  onFocusNode,
  onStartBlastRadius,
  onClearBlastRadius,
  onOpenCompare,
  onClose,
}: InspectorProps) {
  const nodeById = useMemo(
    () => new Map<string, GraphNode>(graph.nodes.map((n) => [n.id, n])),
    [graph.nodes]
  );

  const node = nodeById.get(selectedNodeId);

  const [width, setWidth] = useState(360);
  const [isResizing, setIsResizing] = useState(false);
  const [highlightedHtml, setHighlightedHtml] = useState<string | null>(null);
  const [copiedPath, setCopiedPath] = useState(false);

  const startResize = (e: React.MouseEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    const startX = e.clientX;
    const startWidth = width;
    setIsResizing(true);

    const prevUserSelect = document.body.style.userSelect;
    const prevCursor = document.body.style.cursor;
    document.body.style.userSelect = "none";
    document.body.style.cursor = "col-resize";

    const handleMouseMove = (moveEvent: MouseEvent) => {
      const delta = startX - moveEvent.clientX;
      const next = Math.min(680, Math.max(280, startWidth + delta));
      setWidth(next);
    };

    const handleMouseUp = () => {
      setIsResizing(false);
      document.body.style.userSelect = prevUserSelect;
      document.body.style.cursor = prevCursor;
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("mouseup", handleMouseUp);
    };

    window.addEventListener("mousemove", handleMouseMove);
    window.addEventListener("mouseup", handleMouseUp);
  };

  const localRootKey = `twintrace:localRoot:${graph.repo.name}`;
  const [localRoot, setLocalRoot] = useState<string>(() => {
    try {
      return window.localStorage.getItem(localRootKey) ?? "";
    } catch {
      return "";
    }
  });

  useEffect(() => {
    try {
      setLocalRoot(window.localStorage.getItem(localRootKey) ?? "");
    } catch {
      setLocalRoot("");
    }
  }, [localRootKey]);

  useEffect(() => {
    let cancelled = false;
    setHighlightedHtml(null);

    if (!node?.code) {
      return () => {
        cancelled = true;
      };
    }

    const lang = detectShikiLang(node.path);
    codeToHtml(node.code, { lang, theme: "github-dark" })
      .then((html) => {
        if (!cancelled) {
          setHighlightedHtml(html);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setHighlightedHtml(null);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [node?.id, node?.code]);

  const { callers, callees, unresolvedCalls, similarFunctions } = useMemo(() => {
    if (!node) {
      return {
        callers: [] as Array<{ edge: CallsEdge; peer?: GraphNode }>,
        callees: [] as Array<{ edge: CallsEdge; peer?: GraphNode }>,
        unresolvedCalls: [],
        similarFunctions: [] as Array<{
          peerId: string;
          peer?: GraphNode;
          similarity: number;
          cloneType: CloneType;
        }>,
      };
    }

    const incoming: Array<{ edge: CallsEdge; peer?: GraphNode }> = [];
    const outgoing: Array<{ edge: CallsEdge; peer?: GraphNode }> = [];
    const similar: Array<{
      peerId: string;
      peer?: GraphNode;
      similarity: number;
      cloneType: CloneType;
    }> = [];

    for (const edge of graph.edges) {
      if (edge.type === "calls") {
        if (!confidenceFilter[edge.confidence]) continue;
        if (edge.dst === node.id) {
          incoming.push({ edge, peer: nodeById.get(edge.src) });
        }
        if (edge.src === node.id) {
          outgoing.push({ edge, peer: nodeById.get(edge.dst) });
        }
      } else if (edge.type === "similar") {
        if (edge.similarity < similarityThreshold) continue;
        if (edge.src === node.id || edge.dst === node.id) {
          const peerId = edge.src === node.id ? edge.dst : edge.src;
          similar.push({
            peerId,
            peer: nodeById.get(peerId),
            similarity: edge.similarity,
            cloneType: edge.clone_type,
          });
        }
      }
    }

    const unresolved = graph.unresolved.filter((u) => u.function_id === node.id);

    return {
      callers: incoming,
      callees: outgoing,
      unresolvedCalls: unresolved,
      similarFunctions: similar.sort((a, b) => b.similarity - a.similarity),
    };
  }, [graph.edges, graph.unresolved, node, nodeById, confidenceFilter, similarityThreshold]);

  const { connections, crossFileIncoming, crossFileOutgoing } = useMemo<{
    connections: ConnectionRow[];
    crossFileIncoming: CrossFileUsageItem[];
    crossFileOutgoing: CrossFileUsageItem[];
  }>(() => {
    if (!node || (node.type !== "file" && node.type !== "folder")) {
      return { connections: [], crossFileIncoming: [], crossFileOutgoing: [] };
    }

    const childrenByParent = new Map<string, GraphNode[]>();
    for (const n of graph.nodes) {
      if (n.parent) {
        const list = childrenByParent.get(n.parent) ?? [];
        list.push(n);
        childrenByParent.set(n.parent, list);
      }
    }

    // Collect all descendant node IDs inside the selected file or folder
    const descendantIds = new Set<string>([node.id]);
    const queue: string[] = [node.id];
    let head = 0;
    while (head < queue.length) {
      const cur = queue[head++];
      for (const child of childrenByParent.get(cur) ?? []) {
        if (!descendantIds.has(child.id)) {
          descendantIds.add(child.id);
          queue.push(child.id);
        }
      }
    }

    const resolveEnclosingFile = (rawId: string): GraphNode | null => {
      const start = nodeById.get(rawId);
      if (!start) return null;
      if (start.type === "external" || start.type === "file") return start;
      let cur: string | null | undefined = start.parent;
      const visited = new Set<string>();
      while (cur && !visited.has(cur)) {
        visited.add(cur);
        const curNode = nodeById.get(cur);
        if (!curNode) return null;
        if (curNode.type === "file" || curNode.type === "external") return curNode;
        cur = curNode.parent;
      }
      return start;
    };

    const grouped = new Map<string, ConnectionRow>();
    const incomingUsage: CrossFileUsageItem[] = [];
    const outgoingUsage: CrossFileUsageItem[] = [];

    for (const edge of graph.edges) {
      if (edge.type === "calls" && !confidenceFilter[edge.confidence]) continue;
      if (edge.type === "similar" && edge.similarity < similarityThreshold) continue;

      const srcIn = descendantIds.has(edge.src);
      const dstIn = descendantIds.has(edge.dst);
      if (srcIn === dstIn) continue;

      const direction: "Incoming" | "Outgoing" = srcIn ? "Outgoing" : "Incoming";
      const otherRawId = srcIn ? edge.dst : edge.src;
      const peer = resolveEnclosingFile(otherRawId);
      if (!peer || descendantIds.has(peer.id)) continue;
      if (!showExternal && peer.type === "external") continue;

      const key = `${peer.id}:::${direction}:::${edge.type}`;
      const existing = grouped.get(key);
      if (existing) {
        existing.count += 1;
      } else {
        grouped.set(key, {
          key,
          peerId: peer.id,
          peerName: peer.path ?? peer.name,
          peerType: peer.type,
          direction,
          edgeType: edge.type,
          count: 1,
        });
      }

      if (node.type === "file" && (edge.type === "calls" || edge.type === "imports")) {
        const localId = srcIn ? edge.src : edge.dst;
        const localSym = nodeById.get(localId);
        const peerSym = nodeById.get(otherRawId);
        const item: CrossFileUsageItem = {
          key: `${edge.type}:${edge.src}->${edge.dst}:${edge.line ?? 0}`,
          kind: edge.type,
          localSymbolName: localSym?.name ?? localId,
          peerSymbolId: otherRawId,
          peerSymbolName: peerSym?.name ?? otherRawId,
          peerFileLabel: peer.path ?? peer.name,
          line: edge.line ?? null,
        };
        if (srcIn) {
          outgoingUsage.push(item);
        } else {
          incomingUsage.push(item);
        }
      }
    }

    return {
      connections: Array.from(grouped.values()).sort(
        (a, b) =>
          (a.peerType === "external" ? 1 : 0) - (b.peerType === "external" ? 1 : 0) ||
          b.count - a.count ||
          a.peerName.localeCompare(b.peerName)
      ),
      crossFileIncoming: incomingUsage,
      crossFileOutgoing: outgoingUsage,
    };
  }, [
    graph.edges,
    graph.nodes,
    node,
    nodeById,
    confidenceFilter,
    similarityThreshold,
    showExternal,
  ]);

  const blastGroups = useMemo(() => {
    if (!blastResult) {
      return {
        rootName: "",
        d1: [] as GraphNode[],
        d2: [] as GraphNode[],
        d3Plus: [] as GraphNode[],
      };
    }
    const rootNode = nodeById.get(blastResult.rootId);
    const d1: GraphNode[] = [];
    const d2: GraphNode[] = [];
    const d3Plus: GraphNode[] = [];

    for (const [id, depth] of blastResult.depthByNode.entries()) {
      if (depth === 0) continue;
      const n = nodeById.get(id);
      if (!n) continue;
      if (depth === 1) d1.push(n);
      else if (depth === 2) d2.push(n);
      else d3Plus.push(n);
    }

    const byName = (a: GraphNode, b: GraphNode) => a.name.localeCompare(b.name);
    d1.sort(byName);
    d2.sort(byName);
    d3Plus.sort(byName);

    return {
      rootName: rootNode?.name ?? blastResult.rootId,
      d1,
      d2,
      d3Plus,
    };
  }, [blastResult, nodeById]);

  if (!node) {
    return null;
  }

  const isBlastRoot = Boolean(blastResult && blastResult.rootId === node.id);

  const kindStyle = KIND_STYLES[node.type] ?? KIND_STYLES.function;
  const locationText = node.path
    ? node.start_line != null && node.end_line != null
      ? `${node.path}:${node.start_line}-${node.end_line}`
      : node.path
    : null;

  const githubUrl =
    graph.repo.source === "github"
      ? buildGithubUrl(
          graph.repo.url,
          graph.repo.commit_sha,
          node.path,
          node.start_line,
          node.end_line
        )
      : null;

  const showVsCodeButton = graph.repo.source !== "github" || Boolean(localRoot);

  const saveLocalRoot = (value: string) => {
    setLocalRoot(value);
    try {
      if (value) {
        window.localStorage.setItem(localRootKey, value);
      } else {
        window.localStorage.removeItem(localRootKey);
      }
    } catch {
      // Ignore storage errors in restricted environments
    }
  };

  const handleOpenVsCode = () => {
    if (!node.path) return;
    let root = localRoot.trim();
    if (!root) {
      const entered = window.prompt(
        `Enter the local folder path for "${graph.repo.name}" (e.g. D:/Trace-Twin-Coder/backend/tests/fixtures/sample_shop):`
      );
      if (!entered || !entered.trim()) return;
      root = entered.trim();
      saveLocalRoot(root);
    }
    window.location.href = buildVsCodeUrl(root, node.path, node.start_line);
  };

  const handleEditLocalRoot = () => {
    const entered = window.prompt(
      `Edit local folder path for "${graph.repo.name}":`,
      localRoot
    );
    if (entered === null) return;
    saveLocalRoot(entered.trim());
  };

  const handleCopyPath = () => {
    if (!node.path) return;
    const text =
      node.start_line != null ? `${node.path}:${node.start_line}` : node.path;
    navigator.clipboard
      ?.writeText(text)
      .then(() => {
        setCopiedPath(true);
        window.setTimeout(() => setCopiedPath(false), 1500);
      })
      .catch(() => {
        // Fallback ignored if clipboard unavailable
      });
  };

  return (
    <aside
      aria-label="Node Inspector"
      style={{
        position: "relative",
        width,
        maxWidth: "60vw",
        height: "100%",
        background: "#0f172a",
        borderLeft: "1px solid #1e293b",
        display: "flex",
        flexDirection: "column",
        flexShrink: 0,
        overflow: "hidden",
        userSelect: isResizing ? "none" : undefined,
      }}
    >
      {/* Left-edge drag resize handle */}
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label="Resize inspector sidebar"
        onMouseDown={startResize}
        style={{
          position: "absolute",
          top: 0,
          bottom: 0,
          left: 0,
          width: 6,
          cursor: "col-resize",
          zIndex: 10,
          background: isResizing ? "rgba(56, 189, 248, 0.35)" : "transparent",
        }}
      />
      {/* Header */}
      <div
        style={{
          padding: "12px 14px",
          borderBottom: "1px solid #1e293b",
          display: "flex",
          alignItems: "flex-start",
          justifyContent: "space-between",
          gap: 10,
          flexShrink: 0,
        }}
      >
        <div style={{ minWidth: 0 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <span
              style={{
                fontSize: 10,
                fontWeight: 700,
                textTransform: "uppercase",
                padding: "2px 6px",
                borderRadius: 4,
                background: kindStyle.bg,
                color: kindStyle.fg,
              }}
            >
              {node.type}
            </span>
            <h2
              style={{
                margin: 0,
                fontSize: 15,
                fontWeight: 700,
                color: "#f8fafc",
                wordBreak: "break-word",
              }}
            >
              {node.name}
            </h2>
          </div>
          {locationText && (
            <div
              style={{
                marginTop: 4,
                fontSize: 11,
                color: "#94a3b8",
                fontFamily: "monospace",
                wordBreak: "break-all",
              }}
            >
              {locationText}
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close inspector"
          style={{
            background: "transparent",
            border: "1px solid #334155",
            borderRadius: 6,
            color: "#94a3b8",
            width: 26,
            height: 26,
            cursor: "pointer",
            fontSize: 15,
            lineHeight: "22px",
            flexShrink: 0,
          }}
        >
          ×
        </button>
      </div>

      {/* Scrollable Body */}
      <div
        style={{
          flex: 1,
          minHeight: 0,
          overflowY: "auto",
          padding: "12px 14px",
          display: "flex",
          flexDirection: "column",
          gap: 16,
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {(node.type === "function" || node.type === "method") && (
            <button
              type="button"
              onClick={() =>
                isBlastRoot
                  ? onClearBlastRadius?.()
                  : onStartBlastRadius(node.id)
              }
              style={{
                padding: "7px 12px",
                borderRadius: 7,
                border: isBlastRoot ? "1.5px solid #ef4444" : "1px solid #ef4444",
                background: isBlastRoot
                  ? "rgba(220, 38, 38, 0.28)"
                  : "rgba(239, 68, 68, 0.14)",
                color: isBlastRoot ? "#fecaca" : "#fca5a5",
                fontSize: 12,
                fontWeight: 600,
                cursor: "pointer",
                textAlign: "center",
              }}
            >
              {isBlastRoot ? "Hide blast radius" : "Show blast radius"}
            </button>
          )}

          {node.path && (
            <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
              {githubUrl && (
                <a
                  href={githubUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={deepLinkButtonStyle}
                >
                  Open in GitHub
                </a>
              )}

              {showVsCodeButton && (
                <button
                  type="button"
                  onClick={handleOpenVsCode}
                  style={deepLinkButtonStyle}
                >
                  Open in VS Code
                </button>
              )}

              <button
                type="button"
                onClick={handleCopyPath}
                style={deepLinkButtonStyle}
              >
                {copiedPath ? "Copied!" : "Copy path"}
              </button>

              {localRoot && (
                <>
                  <button
                    type="button"
                    onClick={handleEditLocalRoot}
                    title={`Local root: ${localRoot}`}
                    style={subtleLinkButtonStyle}
                  >
                    Edit root
                  </button>
                  <button
                    type="button"
                    onClick={() => saveLocalRoot("")}
                    style={subtleLinkButtonStyle}
                  >
                    Clear
                  </button>
                </>
              )}
            </div>
          )}
        </div>

        {/* Simplified Blast Radius Card */}
        {blastResult && (
          <section
            aria-label="Blast radius details"
            style={{
              padding: "10px 12px",
              borderRadius: 8,
              border: "1px solid rgba(239, 68, 68, 0.45)",
              background: "rgba(239, 68, 68, 0.08)",
              display: "flex",
              flexDirection: "column",
              gap: 10,
            }}
          >
            <div style={{ fontSize: 12, color: "#e2e8f0", lineHeight: 1.45 }}>
              Highlighting functions that directly or indirectly call{" "}
              <strong>{blastGroups.rootName}</strong>.
            </div>

            {blastResult.summary.functions === 0 ? (
              <div
                style={{
                  fontSize: 11,
                  color: "#fde047",
                  background: "rgba(234, 179, 8, 0.1)",
                  border: "1px solid rgba(234, 179, 8, 0.3)",
                  borderRadius: 6,
                  padding: "6px 8px",
                  lineHeight: 1.4,
                }}
              >
                No callers found for this symbol.
                {!confidenceFilter.possible &&
                  ' Check Filters to enable "possible" calls.'}
              </div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {[
                  { title: "Direct callers", items: blastGroups.d1, color: "#fdba74" },
                  {
                    title: "Indirect callers",
                    items: [...blastGroups.d2, ...blastGroups.d3Plus],
                    color: "#fde047",
                  },
                ]
                  .filter((g) => g.items.length > 0)
                  .map((group) => (
                    <div key={group.title}>
                      <div
                        style={{
                          fontSize: 10,
                          fontWeight: 700,
                          textTransform: "uppercase",
                          color: group.color,
                          marginBottom: 4,
                        }}
                      >
                        {group.title} ({group.items.length})
                      </div>
                      <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                        {group.items.map((item) => (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => onFocusNode(item.id)}
                            style={rowButtonStyle}
                            title={item.id}
                          >
                            <span style={rowTitleStyle}>{item.name}</span>
                            <span
                              style={{
                                fontSize: 10,
                                color: "#94a3b8",
                                fontFamily: "monospace",
                                overflow: "hidden",
                                textOverflow: "ellipsis",
                                whiteSpace: "nowrap",
                                maxWidth: 160,
                                flexShrink: 0,
                              }}
                            >
                              {item.path ?? item.id}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
              </div>
            )}
          </section>
        )}

        {node.signature && (
          <div
            style={{
              padding: "6px 8px",
              borderRadius: 6,
              background: "#1e293b",
              border: "1px solid #334155",
              fontFamily: "monospace",
              fontSize: 11,
              color: "#e2e8f0",
              overflowX: "auto",
              whiteSpace: "pre",
            }}
          >
            {node.signature}
          </div>
        )}

        {node.docstring && (
          <div style={{ fontSize: 12, color: "#cbd5e1", lineHeight: 1.5 }}>
            {node.docstring}
          </div>
        )}

        {/* Code Preview */}
        <section>
          <SectionTitle title="Source Preview" />
          {node.code ? (
            highlightedHtml ? (
              <div
                className="shiki-preview"
                style={{
                  borderRadius: 8,
                  border: "1px solid #1e293b",
                  overflow: "auto",
                  maxHeight: 280,
                  fontSize: 12,
                }}
                dangerouslySetInnerHTML={{ __html: highlightedHtml }}
              />
            ) : (
              <pre
                style={{
                  margin: 0,
                  padding: 10,
                  borderRadius: 8,
                  border: "1px solid #1e293b",
                  background: "#020617",
                  color: "#e2e8f0",
                  fontSize: 12,
                  overflow: "auto",
                  maxHeight: 280,
                }}
              >
                {node.code}
              </pre>
            )
          ) : (
            <EmptyHint text="No source code snippet for this node." />
          )}
        </section>

        {/* Connections table for files and folders; Callers/Callees/Unresolved/Similar for symbols */}
        {node.type === "file" || node.type === "folder" ? (
          <>
            <section>
            <SectionTitle title={`Connections (${connections.length})`} />
            {connections.length === 0 ? (
              <EmptyHint text="No incoming or outgoing connections." />
            ) : (
              <div
                style={{
                  border: "1px solid #1e293b",
                  borderRadius: 8,
                  overflow: "hidden",
                  background: "#162033",
                }}
              >
                <table
                  style={{
                    width: "100%",
                    borderCollapse: "collapse",
                    fontSize: 11,
                  }}
                >
                  <thead>
                    <tr
                      style={{
                        borderBottom: "1px solid #1e293b",
                        background: "#0b1324",
                        color: "#94a3b8",
                        textAlign: "left",
                      }}
                    >
                      <th style={thStyle}>File / Folder</th>
                      <th style={thStyle}>Direction</th>
                      <th style={thStyle}>Type</th>
                      <th style={{ ...thStyle, textAlign: "right" }}>Count</th>
                    </tr>
                  </thead>
                  <tbody>
                    {connections.map((row) => {
                      const peerKind = KIND_STYLES[row.peerType] ?? KIND_STYLES.file;
                      return (
                        <tr
                          key={row.key}
                          style={{ borderBottom: "1px solid #1e293b" }}
                        >
                          <td style={tdStyle}>
                            <button
                              type="button"
                              onClick={() => onFocusNode(row.peerId)}
                              title={row.peerId}
                              style={{
                                display: "inline-flex",
                                alignItems: "center",
                                gap: 5,
                                background: "transparent",
                                border: "none",
                                padding: 0,
                                color: "#7dd3fc",
                                fontSize: 11,
                                fontWeight: 600,
                                cursor: "pointer",
                                maxWidth: 165,
                              }}
                            >
                              <span
                                style={{
                                  fontSize: 9,
                                  fontWeight: 700,
                                  textTransform: "uppercase",
                                  padding: "1px 4px",
                                  borderRadius: 3,
                                  background: peerKind.bg,
                                  color: peerKind.fg,
                                  flexShrink: 0,
                                }}
                              >
                                {row.peerType}
                              </span>
                              <span
                                style={{
                                  overflow: "hidden",
                                  textOverflow: "ellipsis",
                                  whiteSpace: "nowrap",
                                }}
                              >
                                {row.peerName}
                              </span>
                            </button>
                          </td>
                          <td style={{ ...tdStyle, color: row.direction === "Incoming" ? "#86efac" : "#93c5fd" }}>
                            {row.direction}
                          </td>
                          <td style={{ ...tdStyle, color: "#cbd5e1" }}>{row.edgeType}</td>
                          <td style={{ ...tdStyle, textAlign: "right", fontWeight: 700, color: "#f8fafc" }}>
                            {row.count}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

            {node.type === "file" && (
              <section>
                <SectionTitle title="Cross-File Symbol Usage" />
                <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                  <div>
                    <div
                      style={{
                        fontSize: 11,
                        fontWeight: 600,
                        color: "#86efac",
                        marginBottom: 6,
                      }}
                    >
                      Used in other files ({crossFileIncoming.length})
                    </div>
                    {crossFileIncoming.length === 0 ? (
                      <EmptyHint text="No incoming imports or calls from other files." />
                    ) : (
                      <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
                        {crossFileIncoming.map((item) => (
                          <button
                            key={item.key}
                            type="button"
                            onClick={() => onFocusNode(item.peerSymbolId)}
                            style={rowButtonStyle}
                            title={`${item.peerSymbolId}${item.line != null ? ` (L${item.line})` : ""}`}
                          >
                            <span style={{ fontSize: 11, color: "#e2e8f0", textAlign: "left" }}>
                              {item.kind === "imports" ? (
                                <>
                                  <span style={{ color: "#86efac" }}>←</span> imported by{" "}
                                  <span style={{ color: "#7dd3fc" }}>{item.peerFileLabel}</span>
                                </>
                              ) : (
                                <>
                                  <strong>{item.localSymbolName}</strong>{" "}
                                  <span style={{ color: "#86efac" }}>←</span> called by{" "}
                                  <span style={{ color: "#7dd3fc" }}>{item.peerSymbolName}</span>{" "}
                                  <span style={{ color: "#94a3b8" }}>in {item.peerFileLabel}</span>
                                </>
                              )}
                            </span>
                            {item.line != null && <span style={lineStyle}>L{item.line}</span>}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <div>
                    <div
                      style={{
                        fontSize: 11,
                        fontWeight: 600,
                        color: "#93c5fd",
                        marginBottom: 6,
                      }}
                    >
                      Uses other files ({crossFileOutgoing.length})
                    </div>
                    {crossFileOutgoing.length === 0 ? (
                      <EmptyHint text="No outgoing imports or calls to other files." />
                    ) : (
                      <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
                        {crossFileOutgoing.map((item) => (
                          <button
                            key={item.key}
                            type="button"
                            onClick={() => onFocusNode(item.peerSymbolId)}
                            style={rowButtonStyle}
                            title={`${item.peerSymbolId}${item.line != null ? ` (L${item.line})` : ""}`}
                          >
                            <span style={{ fontSize: 11, color: "#e2e8f0", textAlign: "left" }}>
                              {item.kind === "imports" ? (
                                <>
                                  <span style={{ color: "#93c5fd" }}>→</span> imports{" "}
                                  <span style={{ color: "#7dd3fc" }}>{item.peerFileLabel}</span>
                                </>
                              ) : (
                                <>
                                  <strong>{item.localSymbolName}</strong>{" "}
                                  <span style={{ color: "#93c5fd" }}>→</span> calls{" "}
                                  <span style={{ color: "#7dd3fc" }}>{item.peerSymbolName}</span>{" "}
                                  <span style={{ color: "#94a3b8" }}>in {item.peerFileLabel}</span>
                                </>
                              )}
                            </span>
                            {item.line != null && <span style={lineStyle}>L{item.line}</span>}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </section>
            )}
          </>
        ) : (
          <>
            {/* Used by */}
            <section>
              <SectionTitle title={`Used by (${callers.length})`} />
              {callers.length === 0 ? (
                <EmptyHint text="No incoming calls." />
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  {callers.map(({ edge, peer }, idx) => {
                    const badge = CONFIDENCE_STYLES[edge.confidence];
                    return (
                      <button
                        key={`${edge.src}-${edge.line}-${idx}`}
                        type="button"
                        onClick={() => onFocusNode(edge.src)}
                        style={rowButtonStyle}
                      >
                        <span style={rowTitleStyle}>{peer?.name ?? edge.src}</span>
                        <span style={{ display: "flex", alignItems: "center", gap: 6, flexShrink: 0 }}>
                          <span style={{ ...pillStyle, background: badge.bg, color: badge.fg }}>
                            {edge.confidence}
                          </span>
                          <span style={lineStyle}>L{edge.line}</span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Calls */}
            <section>
              <SectionTitle title={`Calls (${callees.length})`} />
              {callees.length === 0 ? (
                <EmptyHint text="No outgoing calls." />
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  {callees.map(({ edge, peer }, idx) => {
                    const badge = CONFIDENCE_STYLES[edge.confidence];
                    return (
                      <button
                        key={`${edge.dst}-${edge.line}-${idx}`}
                        type="button"
                        onClick={() => onFocusNode(edge.dst)}
                        style={rowButtonStyle}
                      >
                        <span style={rowTitleStyle}>{peer?.name ?? edge.dst}</span>
                        <span style={{ display: "flex", alignItems: "center", gap: 6, flexShrink: 0 }}>
                          <span style={{ ...pillStyle, background: badge.bg, color: badge.fg }}>
                            {edge.confidence}
                          </span>
                          <span style={lineStyle}>L{edge.line}</span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Unresolved calls */}
            <section>
              <SectionTitle title={`Unresolved Calls (${unresolvedCalls.length})`} />
              {unresolvedCalls.length === 0 ? (
                <EmptyHint text="No unresolved calls." />
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  {unresolvedCalls.map((u, idx) => {
                    const badge = REASON_STYLES[u.reason];
                    return (
                      <div
                        key={`${u.expr}-${u.line}-${idx}`}
                        style={{
                          ...rowButtonStyle,
                          cursor: "default",
                        }}
                      >
                        <span style={{ ...rowTitleStyle, fontFamily: "monospace" }}>{u.expr}</span>
                        <span style={{ display: "flex", alignItems: "center", gap: 6, flexShrink: 0 }}>
                          <span style={{ ...pillStyle, background: badge.bg, color: badge.fg }}>
                            {u.reason}
                          </span>
                          <span style={lineStyle}>L{u.line}</span>
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Similar functions */}
            <section>
              <SectionTitle title={`Similar Functions (${similarFunctions.length})`} />
              {similarFunctions.length === 0 ? (
                <EmptyHint text="No similar functions detected." />
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  {similarFunctions.map((sim) => {
                    const badge = CLONE_STYLES[sim.cloneType];
                    const pct = Math.round(sim.similarity * 100);
                    return (
                      <div key={sim.peerId} style={{ ...rowButtonStyle, cursor: "default" }}>
                        <button
                          type="button"
                          onClick={() => onSelectNode(sim.peerId)}
                          style={{
                            background: "transparent",
                            border: "none",
                            padding: 0,
                            color: "#7dd3fc",
                            fontSize: 12,
                            fontWeight: 500,
                            textAlign: "left",
                            cursor: "pointer",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                          }}
                          title={sim.peerId}
                        >
                          {sim.peer?.name ?? sim.peerId}
                        </button>
                        <span style={{ display: "flex", alignItems: "center", gap: 6, flexShrink: 0 }}>
                          <span style={{ fontSize: 11, color: "#cbd5e1", fontWeight: 600 }}>
                            {pct}%
                          </span>
                          <span style={{ ...pillStyle, background: badge.bg, color: badge.fg }}>
                            {sim.cloneType}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              onOpenCompare(
                                node.id,
                                sim.peerId,
                                sim.similarity,
                                sim.cloneType
                              )
                            }
                            style={{
                              padding: "2px 7px",
                              fontSize: 10,
                              fontWeight: 600,
                              borderRadius: 4,
                              border: "1px solid #7e22ce",
                              background: "rgba(168, 85, 247, 0.18)",
                              color: "#e9d5ff",
                              cursor: "pointer",
                            }}
                          >
                            Compare
                          </button>
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </>
        )}
      </div>
    </aside>
  );
}

function SectionTitle({ title }: { title: string }) {
  return (
    <h3
      style={{
        margin: "0 0 8px 0",
        fontSize: 11,
        fontWeight: 700,
        textTransform: "uppercase",
        letterSpacing: "0.05em",
        color: "#94a3b8",
      }}
    >
      {title}
    </h3>
  );
}

function EmptyHint({ text }: { text: string }) {
  return <div style={{ fontSize: 12, color: "#64748b" }}>{text}</div>;
}

const rowButtonStyle: React.CSSProperties = {
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  gap: 8,
  width: "100%",
  padding: "7px 9px",
  borderRadius: 6,
  border: "1px solid #1e293b",
  background: "#162033",
  color: "#e2e8f0",
  cursor: "pointer",
  textAlign: "left",
};

const rowTitleStyle: React.CSSProperties = {
  fontSize: 12,
  fontWeight: 500,
  overflow: "hidden",
  textOverflow: "ellipsis",
  whiteSpace: "nowrap",
};

const pillStyle: React.CSSProperties = {
  fontSize: 10,
  fontWeight: 600,
  padding: "1px 6px",
  borderRadius: 4,
};

const lineStyle: React.CSSProperties = {
  fontSize: 10,
  color: "#64748b",
  fontFamily: "monospace",
};

const deepLinkButtonStyle: React.CSSProperties = {
  padding: "4px 9px",
  fontSize: 11,
  fontWeight: 600,
  borderRadius: 6,
  border: "1px solid #334155",
  background: "#1e293b",
  color: "#e2e8f0",
  textDecoration: "none",
  cursor: "pointer",
};

const subtleLinkButtonStyle: React.CSSProperties = {
  padding: "3px 6px",
  fontSize: 10,
  borderRadius: 5,
  border: "1px solid transparent",
  background: "transparent",
  color: "#64748b",
  cursor: "pointer",
};

const thStyle: React.CSSProperties = {
  padding: "6px 8px",
  fontSize: 10,
  fontWeight: 700,
  textTransform: "uppercase",
  letterSpacing: "0.04em",
};

const tdStyle: React.CSSProperties = {
  padding: "6px 8px",
  verticalAlign: "middle",
};
