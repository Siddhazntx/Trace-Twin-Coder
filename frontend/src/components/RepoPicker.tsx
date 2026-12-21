import { useEffect, useRef, useState } from "react";
import { fetchGraph, getJobStatus, startAnalysis, type JobStatus } from "../api";
import type { GraphPayload } from "../types";

export interface RepoPickerProps {
  currentRepoName: string | null;
  currentSource: "github" | "local" | "demo" | null;
  onSelectDemo: (name: string) => void;
  onGraphLoaded: (payload: GraphPayload) => void;
  onBackendSlow: () => void;
}

const STATIC_DEMOS = [
  { id: "sample_shop", label: "sample_shop", description: "Built-in Python e-commerce fixture" },
];

const STAGE_LABELS: Record<JobStatus, string> = {
  queued: "Queued...",
  cloning: "Cloning repository...",
  indexing: "Indexing AST & clones...",
  done: "Done! Loading graph...",
  error: "Failed",
};

export function RepoPicker({
  currentRepoName,
  currentSource,
  onSelectDemo,
  onGraphLoaded,
  onBackendSlow,
}: RepoPickerProps) {
  const [open, setOpen] = useState(false);
  const [urlInput, setUrlInput] = useState("");
  const [analyzing, setAnalyzing] = useState(false);
  const [status, setStatus] = useState<JobStatus | null>(null);
  const [stageText, setStageText] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const containerRef = useRef<HTMLDivElement>(null);
  const pollTimerRef = useRef<number | null>(null);
  const slowTimerRef = useRef<number | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (pollTimerRef.current !== null) window.clearTimeout(pollTimerRef.current);
      if (slowTimerRef.current !== null) window.clearTimeout(slowTimerRef.current);
    };
  }, []);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const clearTimers = () => {
    if (pollTimerRef.current !== null) {
      window.clearTimeout(pollTimerRef.current);
      pollTimerRef.current = null;
    }
    if (slowTimerRef.current !== null) {
      window.clearTimeout(slowTimerRef.current);
      slowTimerRef.current = null;
    }
  };

  const handleAnalyzeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = urlInput.trim();
    if (!trimmed) {
      setErrorMsg("Enter a public GitHub URL (e.g. https://github.com/owner/repo).");
      return;
    }

    clearTimers();
    setErrorMsg(null);
    setAnalyzing(true);
    setStatus("queued");
    setStageText("Submitting repository...");

    slowTimerRef.current = window.setTimeout(() => {
      if (mountedRef.current) {
        onBackendSlow();
      }
    }, 3000);

    try {
      const started = await startAnalysis(trimmed);
      if (!mountedRef.current) return;
      if (slowTimerRef.current !== null) {
        window.clearTimeout(slowTimerRef.current);
        slowTimerRef.current = null;
      }

      const poll = async (jobId: string) => {
        try {
          const job = await getJobStatus(jobId);
          if (!mountedRef.current) return;

          setStatus(job.status);
          setStageText(job.stage || STAGE_LABELS[job.status]);

          if (job.status === "done") {
            const graph = await fetchGraph(jobId);
            if (!mountedRef.current) return;
            onGraphLoaded(graph);
            setAnalyzing(false);
            setOpen(false);
            return;
          }

          if (job.status === "error") {
            setErrorMsg(job.error || "Analysis failed.");
            setAnalyzing(false);
            return;
          }

          pollTimerRef.current = window.setTimeout(() => {
            void poll(jobId);
          }, 1500);
        } catch (err: unknown) {
          if (!mountedRef.current) return;
          setErrorMsg(
            err instanceof Error ? err.message : "Failed to poll analysis status."
          );
          setAnalyzing(false);
          onBackendSlow();
        }
      };

      await poll(started.job_id);
    } catch (err: unknown) {
      if (!mountedRef.current) return;
      if (slowTimerRef.current !== null) {
        window.clearTimeout(slowTimerRef.current);
        slowTimerRef.current = null;
      }
      const msg =
        err instanceof Error ? err.message : "Could not reach analysis backend.";
      setErrorMsg(msg);
      setAnalyzing(false);
      if (msg.toLowerCase().includes("failed to fetch")) {
        onBackendSlow();
      }
    }
  };

  return (
    <div ref={containerRef} style={{ position: "relative" }}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          width: "100%",
          gap: 6,
          padding: "5px 9px",
          fontSize: 12,
          fontWeight: 600,
          borderRadius: 6,
          border: "1px solid #262d3d",
          background: "#12151c",
          color: "#e2e8f0",
          cursor: "pointer",
        }}
      >
        <span>{currentRepoName ?? "Select Repo"}</span>
        {currentSource && (
          <span
            style={{
              fontSize: 9,
              textTransform: "uppercase",
              padding: "1px 5px",
              borderRadius: 4,
              background: currentSource === "github" ? "#1e3a5f" : "#14452f",
              color: currentSource === "github" ? "#93c5fd" : "#86efac",
            }}
          >
            {currentSource}
          </span>
        )}
        <span style={{ fontSize: 10, color: "#94a3b8" }}>▾</span>
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Repository Picker"
          style={{
            position: "absolute",
            top: "calc(100% + 6px)",
            left: 0,
            width: 340,
            background: "#171b24",
            border: "1px solid #323b4f",
            borderRadius: 10,
            padding: 12,
            boxShadow: "0 18px 36px rgba(0, 0, 0, 0.8)",
            zIndex: 80,
            display: "flex",
            flexDirection: "column",
            gap: 12,
          }}
        >
          {/* Built-in demos */}
          <div>
            <div
              style={{
                fontSize: 10,
                fontWeight: 700,
                textTransform: "uppercase",
                letterSpacing: "0.05em",
                color: "#94a3b8",
                marginBottom: 6,
              }}
            >
              Built-in Demos
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
              {STATIC_DEMOS.map((demo) => (
                <button
                  key={demo.id}
                  type="button"
                  disabled={analyzing}
                  onClick={() => {
                    onSelectDemo(demo.id);
                    setErrorMsg(null);
                    setOpen(false);
                  }}
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "flex-start",
                    padding: "6px 9px",
                    borderRadius: 6,
                    border: "1px solid #1e293b",
                    background: "#162033",
                    color: "#e2e8f0",
                    cursor: analyzing ? "not-allowed" : "pointer",
                    textAlign: "left",
                  }}
                >
                  <span style={{ fontSize: 12, fontWeight: 600 }}>{demo.label}</span>
                  <span style={{ fontSize: 10, color: "#64748b" }}>
                    {demo.description}
                  </span>
                </button>
              ))}
            </div>
          </div>

          <div style={{ height: 1, background: "#1e293b" }} />

          {/* Live GitHub URL form */}
          <form onSubmit={handleAnalyzeSubmit} style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <div
              style={{
                fontSize: 10,
                fontWeight: 700,
                textTransform: "uppercase",
                letterSpacing: "0.05em",
                color: "#94a3b8",
              }}
            >
              Analyze Public GitHub Repo
            </div>
            <div style={{ display: "flex", gap: 6 }}>
              <input
                type="url"
                value={urlInput}
                disabled={analyzing}
                onChange={(e) => setUrlInput(e.target.value)}
                placeholder="https://github.com/owner/repo"
                aria-label="GitHub repository URL"
                style={{
                  flex: 1,
                  minWidth: 0,
                  padding: "6px 8px",
                  fontSize: 12,
                  borderRadius: 6,
                  border: "1px solid #334155",
                  background: "#1e293b",
                  color: "#e2e8f0",
                  outline: "none",
                }}
              />
              <button
                type="submit"
                disabled={analyzing}
                style={{
                  padding: "6px 12px",
                  fontSize: 12,
                  fontWeight: 600,
                  borderRadius: 6,
                  border: "1px solid #2563eb",
                  background: analyzing ? "#1e3a5f" : "#2563eb",
                  color: "#ffffff",
                  cursor: analyzing ? "wait" : "pointer",
                  flexShrink: 0,
                }}
              >
                {analyzing ? "Running" : "Analyze"}
              </button>
            </div>

            {analyzing && status && (
              <div
                style={{
                  fontSize: 11,
                  color: "#7dd3fc",
                  background: "rgba(56, 189, 248, 0.1)",
                  border: "1px solid rgba(56, 189, 248, 0.3)",
                  borderRadius: 6,
                  padding: "6px 8px",
                }}
              >
                Status: <strong>{status}</strong> — {stageText ?? STAGE_LABELS[status]}
              </div>
            )}

            {errorMsg && (
              <div
                role="alert"
                style={{
                  fontSize: 11,
                  color: "#fecaca",
                  background: "rgba(239, 68, 68, 0.14)",
                  border: "1px solid rgba(239, 68, 68, 0.4)",
                  borderRadius: 6,
                  padding: "6px 8px",
                }}
              >
                {errorMsg}
              </div>
            )}
          </form>
        </div>
      )}
    </div>
  );
}
