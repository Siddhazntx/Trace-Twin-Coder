import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const rawSupabaseUrl = (
  (import.meta.env.VITE_SUPABASE_URL as string | undefined) ?? ""
).trim();
const rawSupabaseAnonKey = (
  (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) ?? ""
).trim();

function normalizeSupabaseUrl(raw: string): { url: string; error: string | null } {
  if (!raw) {
    return { url: "", error: null };
  }
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return {
        url: "",
        error: "Invalid VITE_SUPABASE_URL: must start with http:// or https://.",
      };
    }
    // Strip accidental API endpoint suffixes (e.g. .../rest/v1/ or .../auth/v1)
    const strippedPath = parsed.pathname.replace(/\/(rest|auth|storage|functions)\/v1\/?.*$/i, "");
    const normalized = `${parsed.origin}${strippedPath === "/" ? "" : strippedPath}`.replace(
      /\/+$/,
      ""
    );
    return { url: normalized, error: null };
  } catch {
    return {
      url: "",
      error: "Invalid VITE_SUPABASE_URL: expected a full URL like https://your-project.supabase.co.",
    };
  }
}

const parsedUrl = normalizeSupabaseUrl(rawSupabaseUrl);

let client: SupabaseClient | null = null;
let configError: string | null = parsedUrl.error;

if (parsedUrl.url && rawSupabaseAnonKey && !configError) {
  try {
    client = createClient(parsedUrl.url, rawSupabaseAnonKey, {
      auth: {
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: true,
      },
    });
  } catch (err: unknown) {
    client = null;
    configError =
      err instanceof Error ? err.message : "Failed to initialize Supabase Auth client.";
  }
}

export const isSupabaseConfigured: boolean = Boolean(client);
export const supabaseConfigError: string | null = configError;
export const supabase: SupabaseClient | null = client;
