export interface SkippedFile {
  path: string;
  reason: string;
}

export interface RepoStats {
  files: number;
  functions: number;
  call_edges: number;
  unresolved: number;
  similar_pairs: number;
  index_seconds: number;
  skipped_files: number;
  skipped_reasons: Record<string, number>;
  skipped_details: SkippedFile[];
  clone_truncated: boolean;
  warnings: string[];
}

export interface RepoMeta {
  name: string;
  source: "github" | "local" | "demo";
  url?: string | null;
  commit_sha?: string | null;
  indexed_at: string;
  stats: RepoStats;
}

export type NodeType = "folder" | "file" | "class" | "function" | "method" | "external";

export interface GraphNode {
  id: string;
  type: NodeType;
  name: string;
  parent?: string | null;
  path?: string | null;
  start_line?: number | null;
  end_line?: number | null;
  loc?: number | null;
  signature?: string | null;
  docstring?: string | null;
  code?: string | null;
  is_test?: boolean;
}

export type CallConfidence = "certain" | "likely" | "possible";
export type CloneType = "exact" | "near";

export interface ImportsEdge {
  src: string;
  dst: string;
  type: "imports";
  line?: number | null;
}

export interface CallsEdge {
  src: string;
  dst: string;
  type: "calls";
  confidence: CallConfidence;
  line: number;
}

export interface SimilarEdge {
  src: string;
  dst: string;
  type: "similar";
  similarity: number;
  clone_type: CloneType;
}

export type GraphEdge = ImportsEdge | CallsEdge | SimilarEdge;

export type UnresolvedReason = "dynamic_call" | "ambiguous_attribute" | "unknown_receiver";

export interface UnresolvedCall {
  function_id: string;
  expr: string;
  line: number;
  reason: UnresolvedReason;
}

export interface AggregateEdge {
  src: string;
  dst: string;
  count: number;
}

export interface GraphAggregates {
  folder_edges: AggregateEdge[];
  file_edges: AggregateEdge[];
}

export interface GraphPayload {
  repo: RepoMeta;
  nodes: GraphNode[];
  edges: GraphEdge[];
  unresolved: UnresolvedCall[];
  aggregates: GraphAggregates;
}
