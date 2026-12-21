import { useId, useRef, useState } from "react";
import { motion, MotionConfig } from "framer-motion";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Copy,
  Flame,
  GitBranch,
  Loader2,
  Mail,
  Network,
  ShieldCheck,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { navigate } from "../lib/router";
import { InteractiveHeroGraph, type HeroGraphMode } from "./InteractiveHeroGraph";
import { SpotlightCard } from "./SpotlightCard";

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

const FEATURE_ROWS: Array<{
  mode: HeroGraphMode;
  title: string;
  description: string;
  accent: string;
  icon: typeof Network;
}> = [
  {
    mode: "calls",
    title: "11-Language Static Analysis",
    description: "Tree-sitter + AST call & import resolution",
    accent: "#60a5fa",
    icon: Network,
  },
  {
    mode: "blast",
    title: "Blast Radius Tracing",
    description: "Multi-hop caller impact before you refactor",
    accent: "#fb923c",
    icon: Flame,
  },
  {
    mode: "clones",
    title: "Exact & Near Clone Detection",
    description: "Token-normalized side-by-side diffs",
    accent: "#a78bfa",
    icon: Copy,
  },
];

export function LoginPage() {
  const { signInWithGitHub, signInWithGoogle, signInWithMagicLink, continueAsGuest } = useAuth();

  const [heroMode, setHeroMode] = useState<HeroGraphMode>("calls");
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
    <MotionConfig reducedMotion="user">
      <main className="ttc-login-shell dark-scroll" style={{ position: "relative" }}>
        {/* Ambient Hero Backdrop */}
        <div
          aria-hidden="true"
          className="ttc-ambient-glow"
          style={{
            position: "fixed",
            top: "-12%",
            left: "8%",
            width: 520,
            height: 360,
            borderRadius: "50%",
            background:
              "radial-gradient(circle, rgba(59, 130, 246, 0.24), rgba(139, 92, 246, 0.14) 55%, transparent 75%)",
            filter: "blur(48px)",
            pointerEvents: "none",
            zIndex: 0,
          }}
        />

        <div className="ttc-login-grid" style={{ position: "relative", zIndex: 1 }}>
          {/* Left Panel: Brand & Interactive Hero Graph */}
          <section
            aria-label="Trace-Twin-Coder Overview"
            style={{ display: "flex", flexDirection: "column", gap: 18 }}
          >
            {/* Brand Header + Resource Links */}
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.24, delay: 0 }}
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                flexWrap: "wrap",
                gap: 12,
              }}
            >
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

              <nav aria-label="Resources" style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <a
                  href="/tutorial"
                  onClick={(e) => {
                    e.preventDefault();
                    navigate("/tutorial");
                  }}
                  className="ttc-public-nav-link"
                  style={{ fontSize: 12.5, padding: "5px 10px" }}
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
                  style={{ fontSize: 12.5, padding: "5px 10px" }}
                >
                  About
                </a>
              </nav>
            </motion.div>

            <motion.h1
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.24, delay: 0.06 }}
              style={{
                margin: 0,
                fontSize: "clamp(1.42rem, 2.4vw, 1.9rem)",
                lineHeight: 1.22,
                fontWeight: 700,
                letterSpacing: "-0.02em",
                color: "#f8fafc",
              }}
            >
              Deterministic codebase intelligence &amp; call-graph visualization
            </motion.h1>

            {/* Live Interactive Hero Graph */}
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.26, delay: 0.12 }}
            >
              <InteractiveHeroGraph activeMode={heroMode} onModeChange={setHeroMode} />
            </motion.div>

            {/* Hover-Linked Interactive Feature Rows */}
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.26, delay: 0.18 }}
              style={{ display: "flex", flexDirection: "column", gap: 8 }}
            >
              {FEATURE_ROWS.map((row) => {
                const Icon = row.icon;
                const active = heroMode === row.mode;
                return (
                  <button
                    key={row.mode}
                    type="button"
                    onMouseEnter={() => setHeroMode(row.mode)}
                    onFocus={() => setHeroMode(row.mode)}
                    onClick={() => setHeroMode(row.mode)}
                    aria-pressed={active}
                    style={{
                      width: "100%",
                      textAlign: "left",
                      padding: "9px 12px",
                      borderRadius: 10,
                      border: `1px solid ${active ? row.accent : "#262d3d"}`,
                      background: active ? "rgba(30, 35, 48, 0.92)" : "rgba(23, 27, 36, 0.65)",
                      boxShadow: active ? `0 0 0 2px ${row.accent}22` : "none",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 10,
                      cursor: "pointer",
                      transition: "border-color 140ms ease, background-color 140ms ease",
                    }}
                  >
                    <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
                      <div
                        style={{
                          width: 28,
                          height: 28,
                          borderRadius: 7,
                          background: "#171b24",
                          border: `1px solid ${active ? `${row.accent}66` : "#262d3d"}`,
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          color: row.accent,
                          flexShrink: 0,
                        }}
                      >
                        <Icon size={14} aria-hidden="true" />
                      </div>
                      <div style={{ fontSize: 12.5, lineHeight: 1.4, color: "#94a3b8", minWidth: 0 }}>
                        <strong style={{ color: "#f1f5f9", fontWeight: 600 }}>{row.title}</strong>{" "}
                        <span>— {row.description}</span>
                      </div>
                    </div>

                    {active && (
                      <span
                        style={{
                          fontSize: 9.5,
                          fontWeight: 700,
                          padding: "2px 7px",
                          borderRadius: 999,
                          background: `${row.accent}20`,
                          color: row.accent,
                          fontFamily: "ui-monospace, monospace",
                          flexShrink: 0,
                        }}
                      >
                        Previewing
                      </span>
                    )}
                  </button>
                );
              })}
            </motion.div>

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

          {/* Right Panel: Elevated Auth Card with Spotlight Border */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.26, delay: 0.2 }}
          >
            <SpotlightCard
              accent="blue"
              hoverLift={false}
              style={{
                borderRadius: 14,
                boxShadow: "0 24px 60px rgba(0, 0, 0, 0.55)",
              }}
            >
              <section
                aria-labelledby={authHeadingId}
                style={{
                  padding: "26px 24px",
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
                    Analyze public or private repositories, trace blast radius, and spot duplicate
                    logic.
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
                    <AlertCircle
                      size={16}
                      style={{ color: "#f87171", flexShrink: 0, marginTop: 1 }}
                      aria-hidden="true"
                    />
                    <span>{authError}</span>
                  </div>
                )}

                {/* 1. Primary GitHub OAuth + Private Repo Scope Checkbox */}
                <div style={{ display: "flex", flexDirection: "column", gap: 9 }}>
                  <motion.button
                    type="button"
                    disabled={isBusy}
                    whileHover={isBusy ? undefined : { y: -1 }}
                    whileTap={isBusy ? undefined : { scale: 0.985 }}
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
                  </motion.button>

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
                <motion.button
                  type="button"
                  disabled={isBusy}
                  whileHover={isBusy ? undefined : { y: -1 }}
                  whileTap={isBusy ? undefined : { scale: 0.985 }}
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
                </motion.button>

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
                        Magic link sent to <strong>{magicLinkSentTo}</strong>. Check your inbox to
                        sign in.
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
                          <AlertCircle
                            size={13}
                            style={{ color: "#f87171", flexShrink: 0 }}
                            aria-hidden="true"
                          />
                          <span>{emailError}</span>
                        </div>
                      )}
                    </div>

                    <motion.button
                      type="submit"
                      disabled={busyProvider === "magic"}
                      whileHover={busyProvider === "magic" ? undefined : { y: -1 }}
                      whileTap={busyProvider === "magic" ? undefined : { scale: 0.985 }}
                      className="ttc-login-btn-secondary"
                    >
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
                    </motion.button>
                  </form>
                )}

                {/* 5. Guest / Demo Action */}
                <div style={{ height: 1, background: "#2a3244" }} />

                <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  <motion.button
                    type="button"
                    disabled={isBusy}
                    whileHover={isBusy ? undefined : { y: -1 }}
                    whileTap={isBusy ? undefined : { scale: 0.985 }}
                    onClick={continueAsGuest}
                    className="ttc-login-btn-guest"
                  >
                    <span>Try Demo / Continue as Guest</span>
                    <ArrowRight size={15} aria-hidden="true" />
                  </motion.button>
                  <div style={{ textAlign: "center", fontSize: 11.5, color: "#64748b" }}>
                    Explore <code style={{ color: "#94a3b8" }}>sample_shop</code> and public repos —
                    no account required
                  </div>
                </div>
              </section>
            </SpotlightCard>
          </motion.div>
        </div>
      </main>
    </MotionConfig>
  );
}
