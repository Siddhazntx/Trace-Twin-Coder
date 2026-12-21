import {
  ArrowRight,
  Code2,
  Cpu,
  ExternalLink,
  GitBranch,
  Layers,
  Lock,
  MessageSquarePlus,
  Network,
  ShieldCheck,
  Sparkles,
  Zap,
} from "lucide-react";
import type { AuthStatus } from "../context/AuthContext";
import { navigate } from "../lib/router";
import { PublicFooter } from "./PublicFooter";
import { PublicNav } from "./PublicNav";

export interface AboutPageProps {
  authStatus: AuthStatus;
  onLaunchDemo: () => void;
}

const GITHUB_REPO_URL = "https://github.com/Siddhazntx/Trace-Twin-Coder";

// Exact 11 languages mapped from backend/app/config.py SUPPORTED_EXTENSIONS
const SUPPORTED_LANGUAGES: Array<{ name: string; exts: string; color: string }> = [
  { name: "Python", exts: ".py", color: "#60a5fa" },
  { name: "JavaScript", exts: ".js, .mjs, .cjs, .jsx", color: "#fbbf24" },
  { name: "TypeScript", exts: ".ts, .tsx", color: "#38bdf8" },
  { name: "Java", exts: ".java", color: "#fb923c" },
  { name: "Go", exts: ".go", color: "#22d3ee" },
  { name: "C++", exts: ".cpp, .cc, .cxx, .hpp, .h", color: "#a78bfa" },
  { name: "C", exts: ".c", color: "#94a3b8" },
  { name: "C#", exts: ".cs", color: "#c084fc" },
  { name: "Rust", exts: ".rs", color: "#f97316" },
  { name: "PHP", exts: ".php", color: "#818cf8" },
  { name: "Ruby", exts: ".rb", color: "#f87171" },
];

const STACK_GROUPS: Array<{ title: string; color: string; items: string[] }> = [
  {
    title: "Backend Engine",
    color: "#60a5fa",
    items: ["Python", "FastAPI", "Tree-sitter", "Python AST", "JWT Auth"],
  },
  {
    title: "Graph & UI",
    color: "#a78bfa",
    items: ["React", "TypeScript", "Vite", "React Flow", "ELKjs", "Shiki"],
  },
  {
    title: "Auth & Infra",
    color: "#34d399",
    items: ["Supabase Auth", "Docker"],
  },
];

const ROADMAP_COLUMNS: Array<{
  title: string;
  dotColor: string;
  borderColor: string;
  items: string[];
}> = [
  {
    title: "Live Now",
    dotColor: "#34d399",
    borderColor: "rgba(52, 211, 153, 0.35)",
    items: [
      "11-language AST & call graph",
      "ELK orthogonal layout",
      "Blast Radius multi-hop tracer",
      "Exact & near clone diffs",
      "Supabase Auth (GitHub, Google, Magic Link, Guest mode)",
    ],
  },
  {
    title: "Up Next",
    dotColor: "#60a5fa",
    borderColor: "rgba(96, 165, 250, 0.35)",
    items: [
      '"Your GitHub Repos" one-click picker',
      "Private repository cloning via OAuth token",
      "Synced analysis history in Postgres",
    ],
  },
  {
    title: "Exploring",
    dotColor: "#a78bfa",
    borderColor: "rgba(167, 139, 250, 0.35)",
    items: [
      "Graph-grounded AI agent with self-updating ARCHITECTURE.md memory",
      "Real-time VS Code extension",
    ],
  },
];

export function AboutPage({ authStatus, onLaunchDemo }: AboutPageProps) {
  return (
    <div className="ttc-public-shell dark-scroll">
      <PublicNav activeRoute="/about" authStatus={authStatus} onLaunchDemo={onLaunchDemo} />

      <main
        style={{
          width: "100%",
          maxWidth: 1152,
          margin: "0 auto",
          padding: "48px 24px 72px",
          display: "flex",
          flexDirection: "column",
          gap: 64,
        }}
      >
        {/* 1. Hero & Mission */}
        <section style={{ display: "flex", flexDirection: "column", gap: 18, maxWidth: 820 }}>
          <div
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 8,
              alignSelf: "flex-start",
              padding: "5px 11px",
              borderRadius: 999,
              border: "1px solid #323b4f",
              background: "#171b24",
              fontSize: 11,
              fontWeight: 700,
              letterSpacing: "0.06em",
              color: "#60a5fa",
              fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
            }}
          >
            ABOUT TRACE-TWIN-CODER
          </div>

          <h1
            style={{
              margin: 0,
              fontSize: "clamp(1.9rem, 3.6vw, 2.65rem)",
              lineHeight: 1.15,
              fontWeight: 800,
              letterSpacing: "-0.03em",
              color: "#f8fafc",
            }}
          >
            Built for developers who want to see how code actually connects.
          </h1>

          <p style={{ margin: 0, fontSize: 15.5, lineHeight: 1.65, color: "#94a3b8" }}>
            Plain-text search and <code style={inlineCode}>grep</code> give you matching lines
            without architecture—you still have to piece together callers, imports, and shared
            helpers across directories by hand. Meanwhile, asking general-purpose LLMs how an
            unfamiliar codebase works frequently produces confident hallucinations about functions or
            call paths that do not exist.
          </p>

          <p style={{ margin: 0, fontSize: 15.5, lineHeight: 1.65, color: "#cbd5e1" }}>
            Trace-Twin-Coder gives engineers a fast, deterministic visual truth layer over real
            source code. Every folder card, call edge, blast-radius hop, and clone diff maps
            directly to concrete AST nodes and line numbers.
          </p>

          <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap", paddingTop: 4 }}>
            <button
              type="button"
              onClick={onLaunchDemo}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 7,
                padding: "10px 18px",
                borderRadius: 8,
                border: "1px solid #3b82f6",
                background: "#2563eb",
                color: "#ffffff",
                fontSize: 13.5,
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              <span>Launch sample_shop Demo</span>
              <ArrowRight size={15} aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => navigate("/tutorial")}
              style={{
                padding: "10px 18px",
                borderRadius: 8,
                border: "1px solid #323b4f",
                background: "#1e2330",
                color: "#e2e8f0",
                fontSize: 13.5,
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              Tutorial
            </button>
          </div>
        </section>

        {/* 2. Deterministic vs. Guesswork (3-Pillar Grid) */}
        <section aria-labelledby="pillars-heading" style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          <h2 id="pillars-heading" style={sectionTitleStyle}>
            Deterministic vs. Guesswork
          </h2>

          <div className="ttc-benefits-grid">
            <div className="ttc-public-card" style={{ padding: 20, display: "flex", flexDirection: "column", gap: 10 }}>
              <div style={cardIconWrap("#60a5fa", "rgba(96, 165, 250, 0.14)")}>
                <Network size={17} aria-hidden="true" />
              </div>
              <h3 style={cardHeadingStyle}>Deterministic First</h3>
              <p style={cardBodyStyle}>
                Every node and edge comes directly from Tree-sitter and Python AST parsing, paired
                with explicit resolution confidence (<code style={inlineCode}>certain</code>,{" "}
                <code style={inlineCode}>likely</code>, <code style={inlineCode}>possible</code>)
                instead of probabilistic guesses.
              </p>
            </div>

            <div className="ttc-public-card" style={{ padding: 20, display: "flex", flexDirection: "column", gap: 10 }}>
              <div style={cardIconWrap("#a78bfa", "rgba(167, 139, 250, 0.14)")}>
                <Layers size={17} aria-hidden="true" />
              </div>
              <h3 style={cardHeadingStyle}>Readable by Design</h3>
              <p style={cardBodyStyle}>
                Orthogonal ELK routing, bundled edge badges, and collapsible folder drilldown
                cards prevent the unreadable hairball typical of force-directed graphs.
              </p>
            </div>

            <div className="ttc-public-card" style={{ padding: 20, display: "flex", flexDirection: "column", gap: 10 }}>
              <div style={cardIconWrap("#34d399", "rgba(52, 211, 153, 0.14)")}>
                <Zap size={17} aria-hidden="true" />
              </div>
              <h3 style={cardHeadingStyle}>Zero Local Setup</h3>
              <p style={cardBodyStyle}>
                Paste any public GitHub URL directly in the browser—no CLI installs, language
                servers, database setup, or heavy IDE plugins required.
              </p>
            </div>
          </div>
        </section>

        {/* 3. Supported Languages & Architecture Stack */}
        <section aria-labelledby="stack-heading" style={{ display: "flex", flexDirection: "column", gap: 22 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <Code2 size={19} style={{ color: "#60a5fa" }} aria-hidden="true" />
            <h2 id="stack-heading" style={sectionTitleStyle}>
              Supported Languages &amp; Architecture Stack
            </h2>
          </div>

          {/* 11 Supported Languages Pills */}
          <div className="ttc-public-card" style={{ padding: 20, display: "flex", flexDirection: "column", gap: 14 }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 8 }}>
              <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700, color: "#f8fafc" }}>
                11 Supported Languages
              </h3>
              <span
                style={{
                  fontSize: 11,
                  color: "#64748b",
                  fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
                }}
              >
                backend/app/config.py · 19 extensions
              </span>
            </div>

            <div style={{ display: "flex", flexWrap: "wrap", gap: 9 }}>
              {SUPPORTED_LANGUAGES.map((lang) => (
                <div
                  key={lang.name}
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 8,
                    padding: "7px 12px",
                    borderRadius: 999,
                    background: "#12151c",
                    border: "1px solid #323b4f",
                  }}
                >
                  <span
                    aria-hidden="true"
                    style={{
                      width: 8,
                      height: 8,
                      borderRadius: "50%",
                      background: lang.color,
                      flexShrink: 0,
                    }}
                  />
                  <span style={{ fontSize: 13, fontWeight: 600, color: "#f1f5f9" }}>
                    {lang.name}
                  </span>
                  <span
                    style={{
                      fontSize: 11,
                      color: "#64748b",
                      fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
                    }}
                  >
                    {lang.exts}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Tech Stack Breakdown */}
          <div className="ttc-benefits-grid">
            {STACK_GROUPS.map((group) => (
              <div
                key={group.title}
                className="ttc-public-card"
                style={{ padding: 18, display: "flex", flexDirection: "column", gap: 12 }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <Cpu size={15} style={{ color: group.color }} aria-hidden="true" />
                  <h3 style={{ margin: 0, fontSize: 14.5, fontWeight: 700, color: "#f8fafc" }}>
                    {group.title}
                  </h3>
                </div>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 7 }}>
                  {group.items.map((tech) => (
                    <span
                      key={tech}
                      style={{
                        fontSize: 12,
                        fontWeight: 600,
                        padding: "4px 10px",
                        borderRadius: 7,
                        background: "#12151c",
                        border: "1px solid #262e3f",
                        color: "#cbd5e1",
                        fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
                      }}
                    >
                      {tech}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* 4. Privacy & Ephemeral Processing Trust Card */}
        <section
          aria-labelledby="trust-heading"
          style={{
            borderRadius: 14,
            border: "1px solid rgba(16, 185, 129, 0.3)",
            background: "rgba(6, 78, 59, 0.12)",
            padding: 24,
            display: "flex",
            flexDirection: "column",
            gap: 18,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <ShieldCheck size={20} style={{ color: "#34d399" }} aria-hidden="true" />
            <h2 id="trust-heading" style={{ ...sectionTitleStyle, color: "#ecfdf5" }}>
              Privacy &amp; Ephemeral Processing Guarantees
            </h2>
          </div>

          <div className="ttc-benefits-grid">
            <div style={trustItemCard}>
              <div style={{ display: "flex", alignItems: "center", gap: 7, color: "#6ee7b7", fontWeight: 700, fontSize: 13.5 }}>
                <Zap size={14} aria-hidden="true" />
                <span>Ephemeral Analysis</span>
              </div>
              <p style={cardBodyStyle}>
                Repositories are fetched into isolated temporary directories and deleted immediately
                once the graph JSON has been indexed.
              </p>
            </div>

            <div style={trustItemCard}>
              <div style={{ display: "flex", alignItems: "center", gap: 7, color: "#6ee7b7", fontWeight: 700, fontSize: 13.5 }}>
                <Lock size={14} aria-hidden="true" />
                <span>No Source Code Retention</span>
              </div>
              <p style={cardBodyStyle}>
                Repository source files are never permanently stored on disk across analysis jobs.
              </p>
            </div>

            <div style={trustItemCard}>
              <div style={{ display: "flex", alignItems: "center", gap: 7, color: "#6ee7b7", fontWeight: 700, fontSize: 13.5 }}>
                <GitBranch size={14} aria-hidden="true" />
                <span>Minimal OAuth Scopes</span>
              </div>
              <p style={cardBodyStyle}>
                GitHub sign-in defaults strictly to{" "}
                <code style={inlineCode}>read:user user:email</code> (public profile only) unless
                you explicitly opt in to private repository access.
              </p>
            </div>
          </div>
        </section>

        {/* 5. Product Roadmap (3 Status Columns) */}
        <section aria-labelledby="roadmap-heading" style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 9 }}>
            <Sparkles size={18} style={{ color: "#a78bfa" }} aria-hidden="true" />
            <h2 id="roadmap-heading" style={sectionTitleStyle}>
              Product Roadmap
            </h2>
          </div>

          <div className="ttc-benefits-grid">
            {ROADMAP_COLUMNS.map((col) => (
              <div
                key={col.title}
                className="ttc-public-card"
                style={{
                  padding: 20,
                  borderColor: col.borderColor,
                  display: "flex",
                  flexDirection: "column",
                  gap: 14,
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <span
                    aria-hidden="true"
                    style={{
                      width: 9,
                      height: 9,
                      borderRadius: "50%",
                      background: col.dotColor,
                      boxShadow: `0 0 8px ${col.dotColor}`,
                    }}
                  />
                  <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700, color: "#f8fafc" }}>
                    {col.title}
                  </h3>
                </div>

                <ul
                  style={{
                    margin: 0,
                    padding: "0 0 0 16px",
                    display: "flex",
                    flexDirection: "column",
                    gap: 8,
                    fontSize: 13,
                    lineHeight: 1.5,
                    color: "#cbd5e1",
                  }}
                >
                  {col.items.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>

        {/* 6. Early-User Feedback & Open-Source CTA Card */}
        <section
          className="ttc-public-card"
          style={{
            padding: 28,
            background:
              "linear-gradient(135deg, rgba(37, 99, 235, 0.14), rgba(139, 92, 246, 0.1) 60%, #1e2330)",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            flexWrap: "wrap",
            gap: 20,
          }}
        >
          <div style={{ display: "flex", flexDirection: "column", gap: 6, maxWidth: 620 }}>
            <h2 style={{ margin: 0, fontSize: 20, fontWeight: 800, color: "#f8fafc" }}>
              Help shape Trace-Twin-Coder
            </h2>
            <p style={{ margin: 0, fontSize: 13.5, lineHeight: 1.6, color: "#cbd5e1" }}>
              Found a tricky repository, a parser or import resolution edge case, or a UX friction
              point? Open an issue—bug reports and feature ideas from early users directly guide
              what ships next.
            </p>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            <a
              href={`${GITHUB_REPO_URL}/issues/new`}
              target="_blank"
              rel="noopener noreferrer"
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 7,
                padding: "10px 16px",
                borderRadius: 8,
                border: "1px solid #3b82f6",
                background: "#2563eb",
                color: "#ffffff",
                fontSize: 13,
                fontWeight: 600,
                textDecoration: "none",
              }}
            >
              <MessageSquarePlus size={14} aria-hidden="true" />
              <span>Share Feedback / Request Feature</span>
            </a>

            <a
              href={GITHUB_REPO_URL}
              target="_blank"
              rel="noopener noreferrer"
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 7,
                padding: "10px 16px",
                borderRadius: 8,
                border: "1px solid #323b4f",
                background: "#171b24",
                color: "#e2e8f0",
                fontSize: 13,
                fontWeight: 600,
                textDecoration: "none",
              }}
            >
              <ExternalLink size={14} aria-hidden="true" />
              <span>View Source on GitHub</span>
            </a>
          </div>
        </section>
      </main>

      <PublicFooter />
    </div>
  );
}

const sectionTitleStyle: React.CSSProperties = {
  margin: 0,
  fontSize: "clamp(1.3rem, 2.2vw, 1.7rem)",
  fontWeight: 800,
  letterSpacing: "-0.02em",
  color: "#f8fafc",
};

const cardHeadingStyle: React.CSSProperties = {
  margin: 0,
  fontSize: 15.5,
  fontWeight: 700,
  color: "#f8fafc",
};

const cardBodyStyle: React.CSSProperties = {
  margin: 0,
  fontSize: 13,
  lineHeight: 1.6,
  color: "#94a3b8",
};

const inlineCode: React.CSSProperties = {
  fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
  fontSize: "0.9em",
  color: "#cbd5e1",
  background: "#12151c",
  padding: "1px 5px",
  borderRadius: 4,
  border: "1px solid #262e3f",
};

const trustItemCard: React.CSSProperties = {
  padding: 16,
  borderRadius: 10,
  background: "rgba(18, 21, 28, 0.72)",
  border: "1px solid rgba(52, 211, 153, 0.22)",
  display: "flex",
  flexDirection: "column",
  gap: 8,
};

function cardIconWrap(fg: string, bg: string): React.CSSProperties {
  return {
    width: 34,
    height: 34,
    borderRadius: 8,
    background: bg,
    color: fg,
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
  };
}
