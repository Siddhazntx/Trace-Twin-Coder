import { useId, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Copy,
  FileCode2,
  Flame,
  Folder,
  GitBranch,
  Loader2,
  Mail,
  Network,
  ShieldCheck,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

type BusyProvider = "github" | "google" | "magic" | null;

function validateEmail(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) {
    return "Please enter an email address (e.g. you@company.com).";
  }
  if (!EMAIL_PATTERN.test(trimmed)) {
    return "Enter an email address in the format you@company.com.";
  }
  return null;
}

function GitHubIcon() {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12 0.297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12" />
    </svg>
  );
}

function GoogleIcon() {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.3 0 6.08-1.09 8.1-2.96l-3.88-3.05c-1.08.72-2.45 1.16-4.22 1.16-3.25 0-6-2.19-6.98-5.14H1.01v3.14C3.05 21.2 7.21 24 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.02 14.01c-.25-.74-.39-1.54-.39-2.36 0-.82.14-1.62.39-2.36V6.15H1.01C.37 7.43 0 8.88 0 11.65s.37 4.22 1.01 5.5l4.01-3.14Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.8 0 3.41.62 4.68 1.84l3.51-3.51C18.07 1.19 15.3 0 12 0 7.21 0 3.05 2.8 1.01 6.85l4.01 3.14c.98-2.95 3.73-5.24 6.98-5.24Z"
      />
    </svg>
  );
}

function GraphPreviewGraphic() {
  return (
    <div
      className="ttc-login-preview-frame"
      aria-hidden="true"
      style={{
        position: "relative",
        borderRadius: 12,
        border: "1px solid #262d3d",
        backgroundColor: "#12151c",
        backgroundImage: "radial-gradient(#252b3b 1.25px, transparent 1.25px)",
        backgroundSize: "18px 18px",
        padding: "20px 18px 18px",
        overflow: "hidden",
        boxShadow: "inset 0 1px 0 rgba(255, 255, 255, 0.03), 0 14px 36px rgba(0, 0, 0, 0.4)",
      }}
    >
      {/* Subtle ambient glow */}
      <div
        style={{
          position: "absolute",
          top: -40,
          left: "30%",
          width: 240,
          height: 140,
          background: "radial-gradient(circle, rgba(96, 165, 250, 0.14), transparent 70%)",
          pointerEvents: "none",
        }}
      />

      {/* Preview Header Chrome */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          marginBottom: 14,
          fontSize: 10.5,
          color: "#64748b",
          fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <span
            style={{
              width: 7,
              height: 7,
              borderRadius: 999,
              background: "#34d399",
              display: "inline-block",
            }}
          />
          <span style={{ color: "#94a3b8", fontWeight: 600 }}>sample_shop</span>
          <span>/ architecture</span>
        </div>
        <span
          style={{
            padding: "1px 6px",
            borderRadius: 4,
            background: "rgba(96, 165, 250, 0.12)",
            color: "#93c5fd",
            fontSize: 9.5,
            fontWeight: 600,
          }}
        >
          ELK ORTHOGONAL
        </span>
      </div>

      {/* 3 Connected Mini FileCardNodes: main.py -> services -> utils */}
      <div
        style={{
          position: "relative",
          height: 158,
          width: "100%",
        }}
      >
        <svg
          viewBox="0 0 540 158"
          width="100%"
          height="158"
          style={{ position: "absolute", inset: 0, overflow: "visible", pointerEvents: "none" }}
        >
          {/* main.py -> services (calls) */}
          <path
            d="M 152 60 C 174 60, 174 52, 196 52"
            fill="none"
            stroke="#60a5fa"
            strokeWidth="2"
          />
          {/* services -> utils (calls) */}
          <path
            d="M 344 52 C 366 52, 366 44, 388 44"
            fill="none"
            stroke="#34d399"
            strokeWidth="2"
          />
          {/* services -> utils (near clone dashed) */}
          <path
            d="M 344 82 C 366 82, 366 112, 388 112"
            fill="none"
            stroke="#c084fc"
            strokeWidth="1.75"
            strokeDasharray="4 3"
          />

          {/* Mid-edge pills */}
          <g transform="translate(174, 42)">
            <rect x="-18" y="-9" width="36" height="17" rx="8.5" fill="#171b24" stroke="#60a5fa" strokeWidth="1" />
            <text
              x="0"
              y="3"
              textAnchor="middle"
              fill="#93c5fd"
              fontSize="8.5"
              fontWeight="700"
              fontFamily="ui-monospace, monospace"
            >
              4 calls
            </text>
          </g>

          <g transform="translate(366, 108)">
            <rect x="-24" y="-9" width="48" height="17" rx="8.5" fill="#221a2d" stroke="#c084fc" strokeWidth="1" />
            <text
              x="0"
              y="3"
              textAnchor="middle"
              fill="#e9d5ff"
              fontSize="8"
              fontWeight="700"
              fontFamily="ui-monospace, monospace"
            >
              92% clone
            </text>
          </g>
        </svg>

        {/* Card 1: main.py */}
        <MiniGraphCard
          leftPct={0}
          top={14}
          icon={<FileCode2 size={12} style={{ color: "#818cf8" }} />}
          title="main.py"
          loc="16"
          kind="PYTHON"
          callers="0"
          callees="4"
          calleesColor="#60a5fa"
          rightPorts={["#818cf8", "#60a5fa"]}
        />

        {/* Card 2: services */}
        <MiniGraphCard
          leftPct={36.3}
          top={6}
          icon={<Folder size={12} style={{ color: "#60a5fa" }} />}
          title="services"
          loc="142"
          kind="FOLDER"
          callers="4"
          callersColor="#34d399"
          callees="2"
          calleesColor="#60a5fa"
          highlighted
          leftPorts={["#34d399"]}
          rightPorts={["#60a5fa", "#c084fc"]}
        />

        {/* Card 3: utils */}
        <MiniGraphCard
          leftPct={71.8}
          top={28}
          icon={<Folder size={12} style={{ color: "#60a5fa" }} />}
          title="utils"
          loc="64"
          kind="FOLDER"
          callers="2"
          callersColor="#34d399"
          callees="0"
          leftPorts={["#34d399", "#c084fc"]}
        />
      </div>
    </div>
  );
}

function MiniGraphCard({
  leftPct,
  top,
  icon,
  title,
  loc,
  kind,
  callers,
  callees,
  callersColor,
  calleesColor,
  highlighted,
  leftPorts = [],
  rightPorts = [],
}: {
  leftPct: number;
  top: number;
  icon: React.ReactNode;
  title: string;
  loc: string;
  kind: string;
  callers: string;
  callees: string;
  callersColor?: string;
  calleesColor?: string;
  highlighted?: boolean;
  leftPorts?: string[];
  rightPorts?: string[];
}) {
  return (
    <div
      style={{
        position: "absolute",
        left: `${leftPct}%`,
        top,
        width: "28.2%",
        borderRadius: 9,
        background: "#1e2330",
        border: highlighted ? "1.5px solid #60a5fa" : "1px solid #323b4f",
        boxShadow: highlighted
          ? "0 0 0 3px rgba(96, 165, 250, 0.16), 0 10px 24px rgba(0, 0, 0, 0.45)"
          : "0 8px 18px rgba(0, 0, 0, 0.35)",
      }}
    >
      {leftPorts.map((color, idx) => (
        <span
          key={`l-${idx}`}
          style={{
            position: "absolute",
            left: -4,
            top: idx === 0 ? "38%" : "72%",
            width: 7,
            height: 7,
            borderRadius: 999,
            background: color,
            border: "1.5px solid #12151c",
          }}
        />
      ))}
      {rightPorts.map((color, idx) => (
        <span
          key={`r-${idx}`}
          style={{
            position: "absolute",
            right: -4,
            top: idx === 0 ? "38%" : "72%",
            width: 7,
            height: 7,
            borderRadius: 999,
            background: color,
            border: "1.5px solid #12151c",
          }}
        />
      ))}

      <div
        style={{
          padding: "7px 9px",
          borderBottom: "1px solid #262d3d",
          display: "flex",
          alignItems: "center",
          gap: 6,
        }}
      >
        {icon}
        <span
          style={{
            fontSize: 11,
            fontWeight: 600,
            color: "#f1f5f9",
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap",
          }}
        >
          {title}
        </span>
      </div>

      <div
        style={{
          padding: "6px 9px 7px",
          display: "grid",
          gridTemplateColumns: "1fr 1fr",
          gap: "5px 8px",
        }}
      >
        <MiniCell label="LOC" value={loc} />
        <MiniCell label="KIND" value={kind} />
        <MiniCell label="CALLERS" value={callers} color={callersColor} />
        <MiniCell label="CALLEES" value={callees} color={calleesColor} />
      </div>
    </div>
  );
}

function MiniCell({ label, value, color }: { label: string; value: string; color?: string }) {
  return (
    <div style={{ minWidth: 0 }}>
      <div style={{ fontSize: 7.5, fontWeight: 700, color: "#64748b", letterSpacing: "0.05em" }}>
        {label}
      </div>
      <div
        style={{
          fontSize: 10,
          fontWeight: 600,
          color: color ?? "#cbd5e1",
          fontFamily: "ui-monospace, monospace",
          overflow: "hidden",
          textOverflow: "ellipsis",
          whiteSpace: "nowrap",
        }}
      >
        {value}
      </div>
    </div>
  );
}

export function LoginPage() {
  const { signInWithGitHub, signInWithGoogle, signInWithMagicLink, continueAsGuest } = useAuth();

  const [includePrivateRepos, setIncludePrivateRepos] = useState(false);
  const [email, setEmail] = useState("");
  const [hasEditedEmail, setHasEditedEmail] = useState(false);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [magicLinkSentTo, setMagicLinkSentTo] = useState<string | null>(null);
  const [busyProvider, setBusyProvider] = useState<BusyProvider>(null);

  const emailInputRef = useRef<HTMLInputElement>(null);
  const authHeadingId = useId();
  const privateScopeCheckboxId = useId();
  const privateScopeHintId = useId();
  const emailInputId = useId();
  const emailHintId = useId();
  const emailErrorId = useId();

  const isBusy = busyProvider !== null;

  const handleGitHubSignIn = async () => {
    setAuthError(null);
    setBusyProvider("github");
    try {
      const result = await signInWithGitHub(includePrivateRepos);
      if (result.error) {
        setAuthError(result.error);
        setBusyProvider(null);
      }
    } catch (err: unknown) {
      setAuthError(err instanceof Error ? err.message : "Failed to start GitHub sign-in.");
      setBusyProvider(null);
    }
  };

  const handleGoogleSignIn = async () => {
    setAuthError(null);
    setBusyProvider("google");
    try {
      const result = await signInWithGoogle();
      if (result.error) {
        setAuthError(result.error);
        setBusyProvider(null);
      }
    } catch (err: unknown) {
      setAuthError(err instanceof Error ? err.message : "Failed to start Google sign-in.");
      setBusyProvider(null);
    }
  };

  const handleEmailChange = (value: string) => {
    setEmail(value);
    setHasEditedEmail(true);
    setAuthError(null);
    if (emailError && validateEmail(value) === null) {
      setEmailError(null);
    }
  };

  const handleEmailBlur = () => {
    if (!hasEditedEmail) return;
    setEmailError(validateEmail(email));
  };

  const handleMagicLinkSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setAuthError(null);
    const validationErr = validateEmail(email);
    if (validationErr) {
      setEmailError(validationErr);
      emailInputRef.current?.focus();
      return;
    }

    setEmailError(null);
    setBusyProvider("magic");
    try {
      const trimmed = email.trim();
      const result = await signInWithMagicLink(trimmed);
      if (result.error) {
        setAuthError(result.error);
      } else {
        setMagicLinkSentTo(trimmed);
      }
    } catch (err: unknown) {
      setAuthError(err instanceof Error ? err.message : "Could not send magic link.");
    } finally {
      setBusyProvider(null);
    }
  };

  return (
    <main className="ttc-login-shell dark-scroll">
      <div className="ttc-login-grid">
        {/* Left Panel: Brand & Value Preview */}
        <section
          aria-label="Trace-Twin-Coder Overview"
          style={{ display: "flex", flexDirection: "column", gap: 22 }}
        >
          {/* Logo & Wordmark */}
          <div style={{ display: "flex", alignItems: "center", gap: 11 }}>
            <div
              style={{
                width: 34,
                height: 34,
                borderRadius: 9,
                background: "linear-gradient(135deg, #3b82f6, #8b5cf6)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: "#ffffff",
                boxShadow: "0 6px 18px rgba(59, 130, 246, 0.35)",
                flexShrink: 0,
              }}
            >
              <GitBranch size={18} aria-hidden="true" />
            </div>
            <div>
              <div
                style={{
                  fontSize: 16,
                  fontWeight: 700,
                  color: "#f8fafc",
                  letterSpacing: "-0.015em",
                }}
              >
                Trace-Twin-Coder
              </div>
              <div style={{ fontSize: 11.5, color: "#64748b", fontWeight: 500 }}>
                Codebase Intelligence &amp; Clone Explorer
              </div>
            </div>
          </div>

          <h1
            style={{
              margin: 0,
              fontSize: "clamp(1.45rem, 2.5vw, 1.95rem)",
              lineHeight: 1.24,
              fontWeight: 700,
              letterSpacing: "-0.02em",
              color: "#f8fafc",
            }}
          >
            Deterministic codebase intelligence &amp; call-graph visualization
          </h1>

          {/* Static Mini-Preview of 3 Connected Dark Cards */}
          <GraphPreviewGraphic />

          {/* 3 Feature Bullets */}
          <ul
            style={{
              margin: 0,
              padding: 0,
              listStyle: "none",
              display: "flex",
              flexDirection: "column",
              gap: 11,
            }}
          >
            <FeatureItem
              icon={<Network size={15} style={{ color: "#60a5fa" }} aria-hidden="true" />}
              title="11-Language Static Analysis"
              description="Tree-sitter + AST call & import resolution"
            />
            <FeatureItem
              icon={<Flame size={15} style={{ color: "#fb923c" }} aria-hidden="true" />}
              title="Blast Radius Tracing"
              description="Multi-hop caller impact before you refactor"
            />
            <FeatureItem
              icon={<Copy size={15} style={{ color: "#c084fc" }} aria-hidden="true" />}
              title="Exact & Near Clone Detection"
              description="Token-normalized side-by-side diffs"
            />
          </ul>

          {/* Trust Footer */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              paddingTop: 6,
              borderTop: "1px solid #202636",
              fontSize: 12,
              color: "#94a3b8",
            }}
          >
            <ShieldCheck size={15} style={{ color: "#34d399", flexShrink: 0 }} aria-hidden="true" />
            <span>
              Cloned repositories are analyzed in isolation and deleted immediately after indexing.
            </span>
          </div>
        </section>

        {/* Right Panel: Auth Card */}
        <section
          aria-labelledby={authHeadingId}
          style={{
            background: "#1e2330",
            border: "1px solid #323b4f",
            borderRadius: 14,
            padding: "26px 24px",
            boxShadow: "0 24px 60px rgba(0, 0, 0, 0.55)",
            display: "flex",
            flexDirection: "column",
            gap: 18,
          }}
        >
          <div>
            <h2
              id={authHeadingId}
              style={{
                margin: 0,
                fontSize: 19,
                fontWeight: 700,
                color: "#f8fafc",
                letterSpacing: "-0.015em",
              }}
            >
              Sign in to Trace-Twin-Coder
            </h2>
            <p style={{ margin: "5px 0 0", fontSize: 12.5, color: "#94a3b8", lineHeight: 1.45 }}>
              Analyze public or private repositories, trace blast radius, and spot duplicate logic.
            </p>
          </div>

          {authError && (
            <div
              role="alert"
              style={{
                display: "flex",
                alignItems: "flex-start",
                gap: 8,
                padding: "10px 12px",
                borderRadius: 8,
                background: "rgba(239, 68, 68, 0.12)",
                border: "1px solid rgba(248, 113, 113, 0.42)",
                color: "#fecaca",
                fontSize: 12.5,
                lineHeight: 1.45,
              }}
            >
              <AlertCircle size={16} style={{ color: "#f87171", flexShrink: 0, marginTop: 1 }} aria-hidden="true" />
              <span>{authError}</span>
            </div>
          )}

          {/* 1. Primary GitHub OAuth + Private Repo Scope Checkbox */}
          <div style={{ display: "flex", flexDirection: "column", gap: 9 }}>
            <button
              type="button"
              disabled={isBusy}
              onClick={() => void handleGitHubSignIn()}
              className="ttc-login-btn-primary"
            >
              {busyProvider === "github" ? (
                <>
                  <Loader2 size={16} className="ttc-spin" aria-hidden="true" />
                  <span>Connecting to GitHub...</span>
                </>
              ) : (
                <>
                  <GitHubIcon />
                  <span>Continue with GitHub</span>
                </>
              )}
            </button>

            <div
              style={{
                display: "flex",
                alignItems: "flex-start",
                gap: 8,
                padding: "4px 4px 2px",
              }}
            >
              <input
                id={privateScopeCheckboxId}
                name="include_private_repos"
                type="checkbox"
                checked={includePrivateRepos}
                disabled={isBusy}
                onChange={(e) => setIncludePrivateRepos(e.target.checked)}
                aria-describedby={privateScopeHintId}
                style={{
                  margin: "2px 0 0",
                  width: 15,
                  height: 15,
                  accentColor: "#60a5fa",
                  cursor: "pointer",
                  flexShrink: 0,
                }}
              />
              <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                <label
                  htmlFor={privateScopeCheckboxId}
                  style={{
                    fontSize: 12,
                    fontWeight: 500,
                    color: "#cbd5e1",
                    cursor: "pointer",
                    lineHeight: 1.35,
                  }}
                >
                  Include private repository access
                </label>
                <span id={privateScopeHintId} style={{ fontSize: 11, color: "#64748b" }}>
                  {includePrivateRepos
                    ? "Requests read:user, user:email, and repo scopes"
                    : "Public profile only (read:user, user:email)"}
                </span>
              </div>
            </div>
          </div>

          {/* 2. Secondary Google OAuth */}
          <button
            type="button"
            disabled={isBusy}
            onClick={() => void handleGoogleSignIn()}
            className="ttc-login-btn-secondary"
          >
            {busyProvider === "google" ? (
              <>
                <Loader2 size={16} className="ttc-spin" aria-hidden="true" />
                <span>Connecting to Google...</span>
              </>
            ) : (
              <>
                <GoogleIcon />
                <span>Continue with Google</span>
              </>
            )}
          </button>

          {/* 3. Divider */}
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <div style={{ flex: 1, height: 1, background: "#323b4f" }} />
            <span style={{ fontSize: 11.5, color: "#64748b", fontWeight: 500 }}>
              or sign in with email
            </span>
            <div style={{ flex: 1, height: 1, background: "#323b4f" }} />
          </div>

          {/* 4. Email + Magic Link Form */}
          {magicLinkSentTo ? (
            <div
              role="status"
              style={{
                display: "flex",
                flexDirection: "column",
                gap: 8,
                padding: "12px 13px",
                borderRadius: 9,
                background: "rgba(52, 211, 153, 0.1)",
                border: "1px solid rgba(52, 211, 153, 0.38)",
                color: "#d1fae5",
                fontSize: 12.5,
                lineHeight: 1.45,
              }}
            >
              <div style={{ display: "flex", alignItems: "flex-start", gap: 8 }}>
                <CheckCircle2
                  size={16}
                  style={{ color: "#34d399", flexShrink: 0, marginTop: 1 }}
                  aria-hidden="true"
                />
                <span>
                  Magic link sent to <strong>{magicLinkSentTo}</strong>. Check your inbox to sign
                  in.
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setMagicLinkSentTo(null);
                  setAuthError(null);
                }}
                style={{
                  alignSelf: "flex-start",
                  background: "transparent",
                  border: "none",
                  padding: 0,
                  color: "#6ee7b7",
                  fontSize: 11.5,
                  fontWeight: 600,
                  cursor: "pointer",
                  textDecoration: "underline",
                }}
              >
                Use a different email
              </button>
            </div>
          ) : (
            <form
              onSubmit={(e) => void handleMagicLinkSubmit(e)}
              noValidate
              style={{ display: "flex", flexDirection: "column", gap: 10 }}
            >
              <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                <div
                  style={{
                    display: "flex",
                    alignItems: "baseline",
                    justifyContent: "space-between",
                    gap: 8,
                  }}
                >
                  <label
                    htmlFor={emailInputId}
                    style={{ fontSize: 12.5, fontWeight: 600, color: "#e2e8f0" }}
                  >
                    Email address
                  </label>
                  <span id={emailHintId} style={{ fontSize: 11, color: "#64748b" }}>
                    you@company.com
                  </span>
                </div>

                <input
                  ref={emailInputRef}
                  id={emailInputId}
                  name="email"
                  type="email"
                  required
                  value={email}
                  disabled={isBusy}
                  placeholder="you@company.com"
                  autoComplete="username"
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  enterKeyHint="done"
                  aria-invalid={emailError ? "true" : "false"}
                  aria-describedby={emailError ? `${emailHintId} ${emailErrorId}` : emailHintId}
                  onChange={(e) => handleEmailChange(e.target.value)}
                  onBlur={handleEmailBlur}
                  className={`ttc-login-input${emailError ? " ttc-input-invalid" : ""}`}
                />

                {emailError && (
                  <div
                    id={emailErrorId}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 6,
                      fontSize: 12,
                      color: "#fca5a5",
                      marginTop: 2,
                    }}
                  >
                    <AlertCircle size={13} style={{ color: "#f87171", flexShrink: 0 }} aria-hidden="true" />
                    <span>{emailError}</span>
                  </div>
                )}
              </div>

              <button type="submit" disabled={busyProvider === "magic"} className="ttc-login-btn-secondary">
                {busyProvider === "magic" ? (
                  <>
                    <Loader2 size={15} className="ttc-spin" aria-hidden="true" />
                    <span>Sending Magic Link...</span>
                  </>
                ) : (
                  <>
                    <Mail size={15} aria-hidden="true" />
                    <span>Send Magic Link</span>
                  </>
                )}
              </button>
            </form>
          )}

          {/* 5. Guest / Demo Action */}
          <div style={{ height: 1, background: "#2a3244" }} />

          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <button
              type="button"
              disabled={isBusy}
              onClick={continueAsGuest}
              className="ttc-login-btn-guest"
            >
              <span>Try Demo / Continue as Guest</span>
              <ArrowRight size={15} aria-hidden="true" />
            </button>
            <div style={{ textAlign: "center", fontSize: 11.5, color: "#64748b" }}>
              Explore <code style={{ color: "#94a3b8" }}>sample_shop</code> and public repos — no
              account required
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}

function FeatureItem({
  icon,
  title,
  description,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
}) {
  return (
    <li style={{ display: "flex", alignItems: "flex-start", gap: 11 }}>
      <div
        style={{
          width: 28,
          height: 28,
          borderRadius: 7,
          background: "#171b24",
          border: "1px solid #262d3d",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          flexShrink: 0,
          marginTop: 1,
        }}
      >
        {icon}
      </div>
      <div style={{ fontSize: 13, lineHeight: 1.45, color: "#94a3b8" }}>
        <strong style={{ color: "#f1f5f9", fontWeight: 600 }}>{title}</strong>{" "}
        <span>({description})</span>
      </div>
    </li>
  );
}
