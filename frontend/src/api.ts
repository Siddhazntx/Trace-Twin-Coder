import type { GraphPayload } from "./types";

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
