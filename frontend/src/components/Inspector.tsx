import { useEffect, useMemo, useState } from "react";
import { ChevronRight, X } from "lucide-react";
import { codeToHtml } from "shiki";
import type { BlastResult } from "../graph/blast";
import type { ConfidenceFilter } from "../store";
import type {
  CallConfidence,
  CallsEdge,
  CloneType,
  GraphEdge,
  GraphNode,
  GraphPayload,
  UnresolvedReason,
} from "../types";

export interface InspectorProps {
  graph: GraphPayload;
  selectedNodeId: string | null;
  selectedEdgeId?: string | null;
  confidenceFilter: ConfidenceFilter;
  similarityThreshold: number;
  showExternal?: boolean;
  blastResult?: BlastResult | null;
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

type InspectorTab = "overview" | "code" | "connections" | "usage";
type SortColumn = "peer" | "direction" | "type" | "count";

interface ConnectionRow {
  key: string;
  peerId: string;
  peerName: string;
  peerType: GraphNode["type"];
  direction: "Incoming" | "Outgoing";
  edgeType: "imports" | "calls" | "similar";
  count: number;
}

interface GroupedUsageRow {
  key: string;
  kind: "calls" | "imports";
  localSymbolName: string;
  peerSymbolId: string;
  peerSymbolName: string;
  peerFileLabel: string;
  ownerFileLabel: string;
  lines: number[];
}

const KIND_STYLES: Record<string, { bg: string; fg: string }> = {
  folder: { bg: "#1e293b", fg: "#cbd5e1" },
  file: { bg: "#1e293b", fg: "#cbd5e1" },
  class: { bg: "#2e1f47", fg: "#d8b4fe" },
  function: { bg: "#14382c", fg: "#6ee7b7" },
  method: { bg: "#14382c", fg: "#6ee7b7" },
  external: { bg: "#3b2c16", fg: "#fcd34d" },
};

const CONFIDENCE_STYLES: Record<CallConfidence, { bg: string; fg: string }> = {
  certain: { bg: "rgba(52, 211, 153, 0.16)", fg: "#34d399" },
  likely: { bg: "rgba(251, 191, 36, 0.16)", fg: "#fbbf24" },
  possible: { bg: "rgba(248, 113, 113, 0.16)", fg: "#f87171" },
};

const REASON_STYLES: Record<UnresolvedReason, { bg: string; fg: string }> = {
  dynamic_call: { bg: "rgba(248, 113, 113, 0.16)", fg: "#f87171" },
  ambiguous_attribute: { bg: "rgba(251, 191, 36, 0.16)", fg: "#fbbf24" },
  unknown_receiver: { bg: "#1e293b", fg: "#cbd5e1" },
};

const CLONE_STYLES: Record<CloneType, { bg: string; fg: string }> = {
  exact: { bg: "#581c87", fg: "#e9d5ff" },
  near: { bg: "#3b0764", fg: "#d8b4fe" },
};

function clampInspectorWidth(raw: number): number {
  const innerW = typeof window !== "undefined" ? window.innerWidth : 1280;
  const maxAllowed = Math.max(320, Math.min(680, Math.floor(innerW * 0.45)));
  return Math.max(320, Math.min(maxAllowed, raw));
}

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

function shortFileName(filePath?: string | null): string {
  if (!filePath) return "";
  const parts = filePath.split("/");
  return parts[parts.length - 1] || filePath;
}

function groupUsages(
  items: Array<{
    kind: "calls" | "imports";
    localSymbolName: string;
    peerSymbolId: string;
    peerSymbolName: string;
    peerFileLabel: string;
    ownerFileLabel: string;
    line: number | null;
  }>
): GroupedUsageRow[] {
  const map = new Map<string, GroupedUsageRow>();
  for (const item of items) {
    const key = `${item.kind}:::${item.localSymbolName}:::${item.peerSymbolId}:::${item.peerFileLabel}`;
    const existing = map.get(key);
    if (!existing) {
      map.set(key, {
        key,
        kind: item.kind,
        localSymbolName: item.localSymbolName,
        peerSymbolId: item.peerSymbolId,
        peerSymbolName: item.peerSymbolName,
        peerFileLabel: item.peerFileLabel,
        ownerFileLabel: item.ownerFileLabel,
        lines: item.line != null ? [item.line] : [],
      });
    } else if (item.line != null && !existing.lines.includes(item.line)) {
      existing.lines.push(item.line);
    }
  }
  return Array.from(map.values())
    .map((row) => ({
      ...row,
      lines: [...row.lines].sort((a, b) => a - b),
    }))
    .sort((a, b) => b.lines.length - a.lines.length || a.localSymbolName.localeCompare(b.localSymbolName));
}

export function Inspector({
  graph,
  selectedNodeId,
  selectedEdgeId = null,
  confidenceFilter,
  similarityThreshold,
  showExternal = false,
  blastResult = null,
  onSelectNode: _onSelectNode,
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

  const node = selectedNodeId ? nodeById.get(selectedNodeId) ?? null : null;

  const [activeTab, setActiveTab] = useState<InspectorTab>(() =>
    !blastResult && (node?.type === "file" || node?.type === "folder")
      ? "connections"
      : "overview"
  );
  const [sortCol, setSortCol] = useState<SortColumn>("count");
  const [sortAsc, setSortAsc] = useState<boolean>(false);
  const [width, setWidth] = useState<number>(() => clampInspectorWidth(380));
  const [isResizing, setIsResizing] = useState(false);
  const [highlightedHtml, setHighlightedHtml] = useState<string | null>(null);
  const [copiedPath, setCopiedPath] = useState(false);

  // Clamp width dynamically on window resize
  useEffect(() => {
    const onResize = () => {
      setWidth((prev) => clampInspectorWidth(prev));
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  // Reset to sensible default tab when node changes
  useEffect(() => {
    if (!node) return;
    if (blastResult) {
      setActiveTab("overview");
    } else if (node.type === "file" || node.type === "folder") {
      setActiveTab("connections");
    } else {
      setActiveTab("overview");
    }
  }, [node?.id]); // eslint-disable-line react-hooks/exhaustive-deps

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
      setWidth(clampInspectorWidth(startWidth + delta));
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
        if (!cancelled) setHighlightedHtml(html);
      })
      .catch(() => {
        if (!cancelled) setHighlightedHtml(null);
      });

    return () => {
      cancelled = true;
    };
  }, [node?.id, node?.code, node?.path]);

  // Symbol-level callers/callees/unresolved/similar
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

  // File/Folder Connections + Grouped Cross-File Symbol Usage
  const { connections, groupedIncomingUsage, groupedOutgoingUsage } = useMemo(() => {
    if (!node || (node.type !== "file" && node.type !== "folder")) {
      return {
        connections: [] as ConnectionRow[],
        groupedIncomingUsage: [] as GroupedUsageRow[],
        groupedOutgoingUsage: [] as GroupedUsageRow[],
      };
    }

    const childrenByParent = new Map<string, GraphNode[]>();
    for (const n of graph.nodes) {
      if (n.parent) {
        const list = childrenByParent.get(n.parent) ?? [];
        list.push(n);
        childrenByParent.set(n.parent, list);
      }
    }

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
    const rawIncoming: Array<{
      kind: "calls" | "imports";
      localSymbolName: string;
      peerSymbolId: string;
      peerSymbolName: string;
      peerFileLabel: string;
      ownerFileLabel: string;
      line: number | null;
    }> = [];
    const rawOutgoing: typeof rawIncoming = [];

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
        const ownerFileLabel = srcIn
          ? shortFileName(node.path ?? node.name)
          : shortFileName(peer.path ?? peer.name);

        const item = {
          kind: edge.type,
          localSymbolName: localSym?.name ?? localId,
          peerSymbolId: otherRawId,
          peerSymbolName: peerSym?.name ?? otherRawId,
          peerFileLabel: peer.path ?? peer.name,
          ownerFileLabel,
          line: edge.line ?? null,
        };
        if (srcIn) {
          rawOutgoing.push(item);
        } else {
          rawIncoming.push(item);
        }
      }
    }

    return {
      connections: Array.from(grouped.values()),
      groupedIncomingUsage: groupUsages(rawIncoming),
      groupedOutgoingUsage: groupUsages(rawOutgoing),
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

  const sortedConnections = useMemo(() => {
    const copy = [...connections];
    copy.sort((a, b) => {
      let cmp = 0;
      if (sortCol === "count") cmp = a.count - b.count;
      else if (sortCol === "peer") cmp = a.peerName.localeCompare(b.peerName);
      else if (sortCol === "direction") cmp = a.direction.localeCompare(b.direction);
      else if (sortCol === "type") cmp = a.edgeType.localeCompare(b.edgeType);
      return sortAsc ? cmp : -cmp;
    });
    return copy;
  }, [connections, sortCol, sortAsc]);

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

  // Edge inspection view when an edge is clicked on the canvas
  const edgeInspection = useMemo(() => {
    if (!selectedEdgeId || node) return null;
    const parts = selectedEdgeId.split(":::");
    if (parts.length !== 3) return null;
    const [srcAnc, dstAnc, edgeType] = parts;
    const isDescendant = (candId: string, ancId: string): boolean => {
      let cur: string | null | undefined = candId;
      const seen = new Set<string>();
      while (cur && !seen.has(cur)) {
        if (cur === ancId) return true;
        seen.add(cur);
        cur = nodeById.get(cur)?.parent;
      }
      return false;
    };
    const matching: GraphEdge[] = [];
    for (const e of graph.edges) {
      if (edgeType === "connection") {
        if (e.type !== "calls" && e.type !== "imports") continue;
      } else if (e.type !== edgeType) {
        continue;
      }
      if (e.type === "calls" && !confidenceFilter[e.confidence]) continue;
      if (e.type === "similar" && e.similarity < similarityThreshold) continue;
      const forward = isDescendant(e.src, srcAnc) && isDescendant(e.dst, dstAnc);
      const revSim =
        edgeType === "similar" && isDescendant(e.src, dstAnc) && isDescendant(e.dst, srcAnc);
      if (forward || revSim) {
        matching.push(e);
      }
    }
    return {
      srcNode: nodeById.get(srcAnc),
      dstNode: nodeById.get(dstAnc),
      edgeType: edgeType === "connection" ? "calls & imports" : edgeType,
      matching,
    };
  }, [selectedEdgeId, node, graph.edges, nodeById, confidenceFilter, similarityThreshold]);

  if (!node && !edgeInspection) {
    return null;
  }

  if (!node && edgeInspection) {
    return (
      <aside
        aria-label="Edge Inspector"
        style={{
          position: "relative",
          width,
          height: "100%",
          background: "#171b24",
          borderLeft: "1px solid #262d3d",
          display: "flex",
          flexDirection: "column",
          flexShrink: 0,
          overflow: "hidden",
        }}
      >
        <div
          style={{
            padding: "12px 14px",
            background: "#171b24",
            borderBottom: "1px solid #262d3d",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 10,
            flexShrink: 0,
          }}
        >
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 10, fontWeight: 700, textTransform: "uppercase", color: "#60a5fa" }}>
              {edgeInspection.edgeType} bundle ({edgeInspection.matching.length})
            </div>
            <div
              style={{
                fontSize: 13,
                fontWeight: 700,
                color: "#f8fafc",
                fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
                marginTop: 2,
                wordBreak: "break-word",
              }}
            >
              {edgeInspection.srcNode?.name ?? ""} → {edgeInspection.dstNode?.name ?? ""}
            </div>
          </div>
          <button type="button" onClick={onClose} aria-label="Close inspector" style={closeBtnStyle}>
            <X size={14} />
          </button>
        </div>

        <div
          className="dark-scroll"
          style={{ flex: 1, minHeight: 0, overflowY: "auto", padding: "12px 14px", display: "flex", flexDirection: "column", gap: 6 }}
        >
          {edgeInspection.matching.map((e, idx) => {
            const srcSym = nodeById.get(e.src);
            const dstSym = nodeById.get(e.dst);
            const srcFile = shortFileName(srcSym?.path ?? srcSym?.id);
            return (
              <button
                key={idx}
                type="button"
                className="hover-row"
                onClick={() => onFocusNode(e.src)}
                style={rowButtonStyle}
              >
                <span style={{ fontSize: 11.5, fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace", color: "#e2e8f0", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {srcSym?.name ?? e.src} → {dstSym?.name ?? e.dst}
                </span>
                <span style={{ display: "flex", alignItems: "center", gap: 6, flexShrink: 0 }}>
                  {e.type === "calls" && (
                    <span style={{ ...pillStyle, ...CONFIDENCE_STYLES[e.confidence] }}>
                      {e.confidence}
                    </span>
                  )}
                  {"line" in e && e.line != null && (
                    <span style={lineChipStyle}>
                      {srcFile}:{e.line}
                    </span>
                  )}
                </span>
              </button>
            );
          })}
        </div>
      </aside>
    );
  }

  if (!node) return null;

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
      if (value) window.localStorage.setItem(localRootKey, value);
      else window.localStorage.removeItem(localRootKey);
    } catch {
      // Ignore storage errors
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
    const entered = window.prompt(`Edit local folder path for "${graph.repo.name}":`, localRoot);
    if (entered === null) return;
    saveLocalRoot(entered.trim());
  };

  const handleCopyPath = () => {
    if (!node.path) return;
    const text = node.start_line != null ? `${node.path}:${node.start_line}` : node.path;
    navigator.clipboard
      ?.writeText(text)
      .then(() => {
        setCopiedPath(true);
        window.setTimeout(() => setCopiedPath(false), 1500);
      })
      .catch(() => {});
  };

  const handleSortClick = (col: SortColumn) => {
    if (sortCol === col) {
      setSortAsc((v) => !v);
    } else {
      setSortCol(col);
      setSortAsc(col !== "count");
    }
  };

  const isBlastRoot = Boolean(blastResult && blastResult.rootId === node.id);
  const isContainerNode = node.type === "file" || node.type === "folder";

  const tabs: Array<{ id: InspectorTab; label: string }> = isContainerNode
    ? [
        { id: "overview", label: "Overview" },
        { id: "connections", label: `Connections (${connections.length})` },
        { id: "code", label: "Code" },
      ]
    : [
        { id: "overview", label: "Overview" },
        { id: "code", label: "Code" },
        { id: "connections", label: `Connections (${callers.length + callees.length})` },
        { id: "usage", label: `Clones & Unres (${similarFunctions.length + unresolvedCalls.length})` },
      ];

  return (
    <aside
      aria-label="Node Inspector"
      style={{
        position: "relative",
        width,
        height: "100%",
        background: "#171b24",
        borderLeft: "1px solid #262d3d",
        display: "flex",
        flexDirection: "column",
        flexShrink: 0,
        overflow: "hidden",
        userSelect: isResizing ? "none" : undefined,
        zIndex: 30,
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
          zIndex: 20,
          background: isResizing ? "rgba(96, 165, 250, 0.38)" : "transparent",
        }}
      />

      {/* Opaque Sticky Header */}
      <div
        style={{
          padding: "12px 14px 10px",
          background: "#171b24",
          borderBottom: "1px solid #262d3d",
          flexShrink: 0,
          zIndex: 15,
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "flex-start",
            justifyContent: "space-between",
            gap: 10,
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
                  fontSize: 14.5,
                  fontWeight: 700,
                  color: "#f8fafc",
                  fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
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

          <button type="button" onClick={onClose} aria-label="Close inspector" style={closeBtnStyle}>
            <X size={14} />
          </button>
        </div>

        {/* Section Pill Tabs */}
        <div
          role="tablist"
          aria-label="Inspector sections"
          style={{
            display: "flex",
            gap: 4,
            marginTop: 10,
            flexWrap: "wrap",
          }}
        >
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(tab.id)}
                style={{
                  padding: "4px 9px",
                  fontSize: 11,
                  fontWeight: 600,
                  borderRadius: 999,
                  border: `1px solid ${active ? "#60a5fa" : "#262d3d"}`,
                  background: active ? "rgba(96, 165, 250, 0.16)" : "#12151c",
                  color: active ? "#93c5fd" : "#94a3b8",
                  cursor: "pointer",
                }}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Scrollable Body */}
      <div
        className="dark-scroll"
        style={{
          flex: 1,
          minHeight: 0,
          overflowY: "auto",
          padding: "12px 14px",
          display: "flex",
          flexDirection: "column",
          gap: 14,
        }}
      >
        {activeTab === "overview" && (
          <>
            {/* Quick Actions */}
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {(node.type === "function" || node.type === "method") && (
                <button
                  type="button"
                  onClick={() =>
                    isBlastRoot ? onClearBlastRadius?.() : onStartBlastRadius(node.id)
                  }
                  style={{
                    padding: "7px 12px",
                    borderRadius: 7,
                    border: "1px solid #f87171",
                    background: isBlastRoot
                      ? "rgba(248, 113, 113, 0.24)"
                      : "rgba(248, 113, 113, 0.12)",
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
                    <button type="button" onClick={handleOpenVsCode} style={deepLinkButtonStyle}>
                      Open in VS Code
                    </button>
                  )}

                  <button type="button" onClick={handleCopyPath} style={deepLinkButtonStyle}>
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
                  border: "1px solid rgba(248, 113, 113, 0.45)",
                  background: "rgba(248, 113, 113, 0.08)",
                  display: "flex",
                  flexDirection: "column",
                  gap: 10,
                }}
              >
                <div style={{ fontSize: 12, color: "#e2e8f0", lineHeight: 1.45 }}>
                  Highlighting functions that directly or indirectly call{" "}
                  <strong style={{ fontFamily: "monospace" }}>{blastGroups.rootName}</strong>.
                </div>

                {blastResult.summary.functions === 0 ? (
                  <div
                    style={{
                      fontSize: 11,
                      color: "#fbbf24",
                      background: "rgba(251, 191, 36, 0.1)",
                      border: "1px solid rgba(251, 191, 36, 0.3)",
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
                      { title: "Direct callers", items: blastGroups.d1, color: "#fb923c" },
                      {
                        title: "Indirect callers",
                        items: [...blastGroups.d2, ...blastGroups.d3Plus],
                        color: "#fbbf24",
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
                                className="hover-row"
                                onClick={() => onFocusNode(item.id)}
                                style={rowButtonStyle}
                                title={item.id}
                              >
                                <span style={monoRowTitleStyle}>{item.name}</span>
                                <span
                                  style={{
                                    display: "inline-flex",
                                    alignItems: "center",
                                    gap: 4,
                                    fontSize: 10.5,
                                    color: "#94a3b8",
                                    fontFamily: "monospace",
                                    flexShrink: 0,
                                  }}
                                >
                                  <span style={{ maxWidth: 140, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                                    {item.path ?? item.id}
                                  </span>
                                  <ChevronRight size={12} />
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
                className="dark-scroll"
                style={{
                  padding: "7px 9px",
                  borderRadius: 6,
                  background: "#12151c",
                  border: "1px solid #262d3d",
                  fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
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

            {/* Quick Summary Metrics */}
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "1fr 1fr",
                gap: 8,
              }}
            >
              <MetricBox label="Lines of Code" value={node.loc != null ? String(node.loc) : "—"} />
              <MetricBox
                label={isContainerNode ? "Connections" : "Used by / Calls"}
                value={
                  isContainerNode
                    ? String(connections.length)
                    : `${callers.length} / ${callees.length}`
                }
              />
            </div>

            {!isContainerNode && (
              <section>
                <SectionTitle title={`Used by (${callers.length})`} />
                {callers.length === 0 ? (
                  <EmptyHint text="No incoming calls." />
                ) : (
                  <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
                    {callers.slice(0, 6).map(({ edge, peer }, idx) => {
                      const badge = CONFIDENCE_STYLES[edge.confidence];
                      const ownerFile = shortFileName(peer?.path ?? edge.src.split("::")[0]);
                      return (
                        <button
                          key={`${edge.src}-${edge.line}-${idx}`}
                          type="button"
                          className="hover-row"
                          onClick={() => onFocusNode(edge.src)}
                          style={rowButtonStyle}
                        >
                          <span style={monoRowTitleStyle}>{peer?.name ?? edge.src}</span>
                          <span style={{ display: "flex", alignItems: "center", gap: 5, flexShrink: 0 }}>
                            <span style={{ ...pillStyle, ...badge }}>{edge.confidence}</span>
                            <span style={lineChipStyle}>
                              {ownerFile}:{edge.line}
                            </span>
                            <ChevronRight size={12} style={{ color: "#64748b" }} />
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </section>
            )}
          </>
        )}

        {activeTab === "code" && (
          <section>
            <SectionTitle title="Source Preview" />
            {node.code ? (
              highlightedHtml ? (
                <div
                  className="shiki-preview dark-scroll"
                  style={{
                    borderRadius: 8,
                    border: "1px solid #262d3d",
                    overflow: "auto",
                    maxHeight: "65vh",
                    fontSize: 12,
                  }}
                  dangerouslySetInnerHTML={{ __html: highlightedHtml }}
                />
              ) : (
                <pre
                  className="dark-scroll"
                  style={{
                    margin: 0,
                    padding: 10,
                    borderRadius: 8,
                    border: "1px solid #262d3d",
                    background: "#12151c",
                    color: "#e2e8f0",
                    fontSize: 12,
                    overflow: "auto",
                    maxHeight: "65vh",
                  }}
                >
                  {node.code}
                </pre>
              )
            ) : (
              <EmptyHint text="No source code snippet stored for this node (expand a symbol or function to view its source)." />
            )}
          </section>
        )}

        {activeTab === "connections" && (
          <>
            {isContainerNode ? (
              <>
              <section>
                <SectionTitle title={`Connections (${connections.length})`} />
                {connections.length === 0 ? (
                  <EmptyHint text="No incoming or outgoing connections." />
                ) : (
                  <div
                    style={{
                      border: "1px solid #262d3d",
                      borderRadius: 8,
                      overflow: "hidden",
                      background: "#12151c",
                    }}
                  >
                    <table
                      style={{
                        width: "100%",
                        tableLayout: "fixed",
                        borderCollapse: "collapse",
                        fontSize: 11,
                      }}
                    >
                      <colgroup>
                        <col />
                        <col style={{ width: 72 }} />
                        <col style={{ width: 56 }} />
                        <col style={{ width: 52 }} />
                      </colgroup>
                      <thead>
                        <tr
                          style={{
                            borderBottom: "1px solid #262d3d",
                            background: "#1e2330",
                            color: "#94a3b8",
                            textAlign: "left",
                          }}
                        >
                          <SortHeader
                            label="File / Folder"
                            active={sortCol === "peer"}
                            asc={sortAsc}
                            onClick={() => handleSortClick("peer")}
                          />
                          <SortHeader
                            label="Direction"
                            active={sortCol === "direction"}
                            asc={sortAsc}
                            onClick={() => handleSortClick("direction")}
                          />
                          <SortHeader
                            label="Type"
                            active={sortCol === "type"}
                            asc={sortAsc}
                            onClick={() => handleSortClick("type")}
                          />
                          <SortHeader
                            label="Count"
                            active={sortCol === "count"}
                            asc={sortAsc}
                            align="right"
                            onClick={() => handleSortClick("count")}
                          />
                        </tr>
                      </thead>
                      <tbody>
                        {sortedConnections.map((row) => {
                          const peerKind = KIND_STYLES[row.peerType] ?? KIND_STYLES.file;
                          const isIncoming = row.direction === "Incoming";
                          return (
                            <tr
                              key={row.key}
                              className="hover-row"
                              style={{ borderBottom: "1px solid #202636" }}
                            >
                              <td style={{ ...tdStyle, paddingLeft: 8, minWidth: 0 }}>
                                <button
                                  type="button"
                                  onClick={() => onFocusNode(row.peerId)}
                                  title={row.peerId}
                                  style={{
                                    display: "inline-flex",
                                    alignItems: "center",
                                    gap: 5,
                                    width: "100%",
                                    minWidth: 0,
                                    overflow: "hidden",
                                    background: "transparent",
                                    border: "none",
                                    padding: 0,
                                    color: "#e2e8f0",
                                    fontSize: 11,
                                    fontWeight: 600,
                                    fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
                                    cursor: "pointer",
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
                              <td
                                style={{
                                  ...tdStyle,
                                  fontWeight: 600,
                                  color: isIncoming ? "#34d399" : "#60a5fa",
                                }}
                              >
                                {row.direction}
                              </td>
                              <td style={{ ...tdStyle, color: "#cbd5e1" }}>{row.edgeType}</td>
                              <td
                                style={{
                                  ...tdStyle,
                                  paddingRight: 10,
                                  textAlign: "right",
                                  fontWeight: 700,
                                  fontFamily: "monospace",
                                  color: "#f8fafc",
                                  whiteSpace: "nowrap",
                                }}
                              >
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

              {node.type === "file" ? (
                <section>
                  <SectionTitle
                    title={`Cross-File Symbol Usage (${groupedIncomingUsage.length + groupedOutgoingUsage.length})`}
                  />
                  <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                    <div>
                      <div
                        style={{
                          fontSize: 11,
                          fontWeight: 700,
                          color: "#34d399",
                          marginBottom: 6,
                        }}
                      >
                        Used in other files ({groupedIncomingUsage.length})
                      </div>
                      {groupedIncomingUsage.length === 0 ? (
                        <EmptyHint text="No incoming imports or calls from other files." />
                      ) : (
                        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                          {groupedIncomingUsage.map((row) => (
                            <UsageGroupCard
                              key={row.key}
                              row={row}
                              direction="incoming"
                              onFocusNode={onFocusNode}
                            />
                          ))}
                        </div>
                      )}
                    </div>

                    <div>
                      <div
                        style={{
                          fontSize: 11,
                          fontWeight: 700,
                          color: "#60a5fa",
                          marginBottom: 6,
                        }}
                      >
                        Uses other files ({groupedOutgoingUsage.length})
                      </div>
                      {groupedOutgoingUsage.length === 0 ? (
                        <EmptyHint text="No outgoing imports or calls to other files." />
                      ) : (
                        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                          {groupedOutgoingUsage.map((row) => (
                            <UsageGroupCard
                              key={row.key}
                              row={row}
                              direction="outgoing"
                              onFocusNode={onFocusNode}
                            />
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </section>
              ) : (
                <section>
                  <SectionTitle title="Cross-File Symbol Usage" />
                  <EmptyHint text="Select a specific file inside this folder to view per-symbol cross-file usage." />
                </section>
              )}
              </>
            ) : (
              <>
                <section>
                  <SectionTitle title={`Used by (${callers.length})`} />
                  {callers.length === 0 ? (
                    <EmptyHint text="No incoming calls." />
                  ) : (
                    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                      {callers.map(({ edge, peer }, idx) => {
                        const badge = CONFIDENCE_STYLES[edge.confidence];
                        const ownerFile = shortFileName(peer?.path ?? edge.src.split("::")[0]);
                        return (
                          <button
                            key={`${edge.src}-${edge.line}-${idx}`}
                            type="button"
                            className="hover-row"
                            onClick={() => onFocusNode(edge.src)}
                            style={rowButtonStyle}
                          >
                            <span style={monoRowTitleStyle}>{peer?.name ?? edge.src}</span>
                            <span style={{ display: "flex", alignItems: "center", gap: 6, flexShrink: 0 }}>
                              <span style={{ ...pillStyle, ...badge }}>{edge.confidence}</span>
                              <span style={lineChipStyle}>
                                {ownerFile}:{edge.line}
                              </span>
                              <ChevronRight size={12} style={{ color: "#64748b" }} />
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </section>

                <section>
                  <SectionTitle title={`Calls (${callees.length})`} />
                  {callees.length === 0 ? (
                    <EmptyHint text="No outgoing calls." />
                  ) : (
                    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                      {callees.map(({ edge, peer }, idx) => {
                        const badge = CONFIDENCE_STYLES[edge.confidence];
                        const ownerFile = shortFileName(node.path);
                        return (
                          <button
                            key={`${edge.dst}-${edge.line}-${idx}`}
                            type="button"
                            className="hover-row"
                            onClick={() => onFocusNode(edge.dst)}
                            style={rowButtonStyle}
                          >
                            <span style={monoRowTitleStyle}>{peer?.name ?? edge.dst}</span>
                            <span style={{ display: "flex", alignItems: "center", gap: 6, flexShrink: 0 }}>
                              <span style={{ ...pillStyle, ...badge }}>{edge.confidence}</span>
                              <span style={lineChipStyle}>
                                {ownerFile}:{edge.line}
                              </span>
                              <ChevronRight size={12} style={{ color: "#64748b" }} />
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </section>
              </>
            )}
          </>
        )}

        {activeTab === "usage" && !isContainerNode && (
          <>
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
                            style={{ ...rowButtonStyle, cursor: "default" }}
                          >
                            <span style={monoRowTitleStyle}>{u.expr}</span>
                            <span style={{ display: "flex", alignItems: "center", gap: 6, flexShrink: 0 }}>
                              <span style={{ ...pillStyle, ...badge }}>{u.reason}</span>
                              <span style={lineChipStyle}>
                                {shortFileName(node.path)}:{u.line}
                              </span>
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>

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
                          <div key={sim.peerId} className="hover-row" style={{ ...rowButtonStyle, cursor: "default" }}>
                            <button
                              type="button"
                              onClick={() => onFocusNode(sim.peerId)}
                              style={{
                                background: "transparent",
                                border: "none",
                                padding: 0,
                                color: "#93c5fd",
                                fontSize: 12,
                                fontWeight: 600,
                                fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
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
                              <span style={{ ...pillStyle, ...badge }}>{sim.cloneType}</span>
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
                                  border: "1px solid #a855f7",
                                  background: "rgba(192, 132, 252, 0.16)",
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

function UsageGroupCard({
  row,
  direction,
  onFocusNode,
}: {
  row: GroupedUsageRow;
  direction: "incoming" | "outgoing";
  onFocusNode: (nodeId: string) => void;
}) {
  const arrowColor = direction === "incoming" ? "#34d399" : "#60a5fa";
  const arrowChar = direction === "incoming" ? "←" : "→";
  const verb =
    row.kind === "imports"
      ? direction === "incoming"
        ? "imported by"
        : "imports"
      : direction === "incoming"
      ? "called by"
      : "calls";

  return (
    <div
      className="hover-row"
      style={{
        padding: "7px 9px",
        borderRadius: 6,
        border: "1px solid #262d3d",
        background: "#12151c",
        display: "flex",
        flexDirection: "column",
        gap: 6,
      }}
    >
      <button
        type="button"
        onClick={() => onFocusNode(row.peerSymbolId)}
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 8,
          width: "100%",
          background: "transparent",
          border: "none",
          padding: 0,
          cursor: "pointer",
          textAlign: "left",
        }}
      >
        <span
          style={{
            fontSize: 11.5,
            color: "#e2e8f0",
            fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap",
          }}
        >
          {row.kind === "imports" ? (
            <>
              <span style={{ color: arrowColor, fontWeight: 700 }}>{arrowChar}</span> {verb}{" "}
              <span style={{ color: "#e2e8f0", fontWeight: 600 }}>{row.peerFileLabel}</span>
            </>
          ) : (
            <>
              <strong style={{ color: "#f8fafc" }}>{row.localSymbolName}</strong>{" "}
              <span style={{ color: arrowColor, fontWeight: 700 }}>{arrowChar}</span> {verb}{" "}
              <span style={{ color: "#93c5fd" }}>{row.peerSymbolName}</span>{" "}
              <span style={{ color: "#94a3b8" }}>in {row.peerFileLabel}</span>
            </>
          )}
        </span>

        <span style={{ display: "inline-flex", alignItems: "center", gap: 4, flexShrink: 0 }}>
          {row.lines.length > 1 && (
            <span
              style={{
                fontSize: 10,
                fontWeight: 700,
                padding: "1px 5px",
                borderRadius: 4,
                background: "rgba(96, 165, 250, 0.16)",
                color: "#93c5fd",
                fontFamily: "monospace",
              }}
            >
              ×{row.lines.length}
            </span>
          )}
          <ChevronRight size={12} style={{ color: "#64748b" }} />
        </span>
      </button>

      {row.lines.length > 0 && (
        <div style={{ display: "flex", alignItems: "center", gap: 4, flexWrap: "wrap" }}>
          {row.lines.map((ln) => (
            <button
              key={ln}
              type="button"
              onClick={() => onFocusNode(row.peerSymbolId)}
              style={{
                ...lineChipStyle,
                cursor: "pointer",
              }}
              title={`Jump to ${row.peerSymbolId}`}
            >
              {row.ownerFileLabel}:{ln}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function SortHeader({
  label,
  active,
  asc,
  align = "left",
  onClick,
}: {
  label: string;
  active: boolean;
  asc: boolean;
  align?: "left" | "right";
  onClick: () => void;
}) {
  return (
    <th
      style={{
        ...thStyle,
        textAlign: align,
        paddingRight: align === "right" ? 10 : thStyle.padding,
        whiteSpace: "nowrap",
      }}
    >
      <button
        type="button"
        onClick={onClick}
        style={{
          background: "transparent",
          border: "none",
          padding: 0,
          color: active ? "#f8fafc" : "#94a3b8",
          fontSize: 10,
          fontWeight: 700,
          textTransform: "uppercase",
          letterSpacing: "0.04em",
          cursor: "pointer",
          display: "inline-flex",
          alignItems: "center",
          gap: 3,
          whiteSpace: "nowrap",
        }}
      >
        <span>{label}</span>
        <span style={{ fontSize: 8 }}>{active ? (asc ? "▲" : "▼") : "▾"}</span>
      </button>
    </th>
  );
}

function MetricBox({ label, value }: { label: string; value: string }) {
  return (
    <div
      style={{
        padding: "8px 10px",
        borderRadius: 7,
        background: "#12151c",
        border: "1px solid #262d3d",
      }}
    >
      <div
        style={{
          fontSize: 9.5,
          fontWeight: 700,
          textTransform: "uppercase",
          letterSpacing: "0.05em",
          color: "#64748b",
        }}
      >
        {label}
      </div>
      <div
        style={{
          marginTop: 2,
          fontSize: 14,
          fontWeight: 700,
          fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
          color: "#f8fafc",
        }}
      >
        {value}
      </div>
    </div>
  );
}

function SectionTitle({ title }: { title: string }) {
  return (
    <h3
      style={{
        margin: "0 0 8px 0",
        fontSize: 10.5,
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
  return <div style={{ fontSize: 12, color: "#64748b", lineHeight: 1.4 }}>{text}</div>;
}

const closeBtnStyle: React.CSSProperties = {
  background: "#12151c",
  border: "1px solid #262d3d",
  borderRadius: 6,
  color: "#94a3b8",
  width: 26,
  height: 26,
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  cursor: "pointer",
  flexShrink: 0,
};

const rowButtonStyle: React.CSSProperties = {
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  gap: 8,
  width: "100%",
  padding: "7px 9px",
  borderRadius: 6,
  border: "1px solid #262d3d",
  background: "#12151c",
  color: "#e2e8f0",
  cursor: "pointer",
  textAlign: "left",
};

const monoRowTitleStyle: React.CSSProperties = {
  fontSize: 12,
  fontWeight: 500,
  fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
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

const lineChipStyle: React.CSSProperties = {
  fontSize: 10,
  fontWeight: 600,
  color: "#cbd5e1",
  background: "#1e2330",
  border: "1px solid #262d3d",
  borderRadius: 4,
  padding: "1px 5px",
  fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
};

const deepLinkButtonStyle: React.CSSProperties = {
  padding: "4px 9px",
  fontSize: 11,
  fontWeight: 600,
  borderRadius: 6,
  border: "1px solid #323b4f",
  background: "#1e2330",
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
  padding: "6px 5px",
};

const tdStyle: React.CSSProperties = {
  padding: "6px 5px",
  verticalAlign: "middle",
};
