import type { GraphPayload } from "./types";

const RAW_BASE_URL =
  (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? "http://localhost:8000";

export const API_BASE_URL = RAW_BASE_URL.replace(/\/+$/, "");

let currentAccessToken: string | null = null;

export function setApiAccessToken(token: string | null): void {
  currentAccessToken = token && token.trim() ? token.trim() : null;
}

function buildAuthHeaders(extra?: Record<string, string>): Record<string, string> {
  const headers: Record<string, string> = { ...(extra ?? {}) };
  if (currentAccessToken) {
    headers.Authorization = `Bearer ${currentAccessToken}`;
  }
  return headers;
}

export type JobStatus = "queued" | "cloning" | "indexing" | "done" | "error";

export interface AnalyzeStartResponse {
  job_id: string;
  status: JobStatus;
  repo_id?: string | null;
}

export interface JobStatusResponse {
  job_id: string;
  status: JobStatus;
  repo_id?: string | null;
  repo_url?: string | null;
  stage?: string | null;
  message?: string | null;
  progress?: number | null;
  error?: string | null;
}

async function extractErrorMessage(response: Response, fallback: string): Promise<string> {
  try {
    const body = (await response.json()) as { detail?: string };
    if (body && typeof body.detail === "string" && body.detail.trim()) {
      return body.detail;
    }
  } catch {
    // Ignore non-JSON error bodies
  }
  return `${fallback} (${response.status} ${response.statusText})`;
}

export async function loadDemoGraph(name = "sample_shop"): Promise<GraphPayload> {
  const url = `/demos/${encodeURIComponent(name)}.json`;
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Failed to load demo "${name}" (${response.status} ${response.statusText})`);
  }
  const data = (await response.json()) as Partial<GraphPayload>;
  if (!data || !data.repo || !Array.isArray(data.nodes) || !Array.isArray(data.edges)) {
    throw new Error(`Invalid graph payload received from ${url}`);
  }
  return data as GraphPayload;
}

export async function checkHealth(): Promise<{ status: string }> {
  const response = await fetch(`${API_BASE_URL}/api/health`);
  if (!response.ok) {
    throw new Error(await extractErrorMessage(response, "Health check failed"));
  }
  return (await response.json()) as { status: string };
}

export async function startAnalysis(url: string): Promise<AnalyzeStartResponse> {
  const response = await fetch(`${API_BASE_URL}/api/analyze`, {
    method: "POST",
    headers: buildAuthHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify({ url }),
  });
  if (!response.ok) {
    throw new Error(await extractErrorMessage(response, "Failed to start analysis"));
  }
  return (await response.json()) as AnalyzeStartResponse;
}

export async function getJobStatus(jobId: string): Promise<JobStatusResponse> {
  const response = await fetch(`${API_BASE_URL}/api/jobs/${encodeURIComponent(jobId)}`, {
    headers: buildAuthHeaders(),
  });
  if (!response.ok) {
    throw new Error(await extractErrorMessage(response, "Failed to fetch job status"));
  }
  return (await response.json()) as JobStatusResponse;
}

export async function fetchGraph(jobId: string): Promise<GraphPayload> {
  const response = await fetch(`${API_BASE_URL}/api/graphs/${encodeURIComponent(jobId)}`, {
    headers: buildAuthHeaders(),
  });
  if (!response.ok) {
    throw new Error(await extractErrorMessage(response, "Failed to fetch graph"));
  }
  const data = (await response.json()) as Partial<GraphPayload>;
  if (!data || !data.repo || !Array.isArray(data.nodes) || !Array.isArray(data.edges)) {
    throw new Error("Invalid graph payload received from backend");
  }
  return data as GraphPayload;
}
