import { Bug, ExternalLink, GitBranch, Lightbulb } from "lucide-react";
import { navigate } from "../lib/router";

const GITHUB_REPO_URL = "https://github.com/Siddhazntx/Trace-Twin-Coder";

export function PublicFooter() {
  return (
    <footer
      style={{
        borderTop: "1px solid #262e3f",
        background: "#141821",
        marginTop: "auto",
        flexShrink: 0,
      }}
    >
      <div
        style={{
          maxWidth: 1152,
          margin: "0 auto",
          padding: "36px 24px 28px",
        }}
      >
        <div className="ttc-footer-grid">
          {/* Column 1: Brand Summary */}
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 9 }}>
              <span
                style={{
                  width: 24,
                  height: 24,
                  borderRadius: 6,
                  background: "linear-gradient(135deg, #3b82f6, #8b5cf6)",
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  color: "#ffffff",
                }}
              >
                <GitBranch size={13} aria-hidden="true" />
              </span>
              <span style={{ fontWeight: 700, fontSize: 14, color: "#f8fafc" }}>
                Trace-Twin-Coder
              </span>
            </div>
            <p
              style={{
                margin: 0,
                fontSize: 12.5,
                lineHeight: 1.55,
                color: "#94a3b8",
                maxWidth: 380,
              }}
            >
              Deterministic AST &amp; Tree-sitter call-graph mapping, multi-hop blast radius
              tracing, and clone detection across 11 languages. Repositories are analyzed in
              isolation and deleted immediately after indexing.
            </p>
          </div>

          {/* Column 2: Product Links */}
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <div
              style={{
                fontSize: 11,
                fontWeight: 700,
                textTransform: "uppercase",
                letterSpacing: "0.06em",
                color: "#64748b",
              }}
            >
              Product
            </div>
            <ul
              style={{
                margin: 0,
                padding: 0,
                listStyle: "none",
                display: "flex",
                flexDirection: "column",
                gap: 8,
              }}
            >
              <li>
                <a
                  href="/"
                  onClick={(e) => {
                    e.preventDefault();
                    navigate("/");
                  }}
                  style={footerLinkStyle}
                >
                  Workspace
                </a>
              </li>
              <li>
                <a
                  href="/tutorial"
                  onClick={(e) => {
                    e.preventDefault();
                    navigate("/tutorial");
                  }}
                  style={footerLinkStyle}
                >
                  Tutorial
                </a>
              </li>
              <li>
                <a
                  href="/about"
                  onClick={(e) => {
                    e.preventDefault();
                    navigate("/about");
                  }}
                  style={footerLinkStyle}
                >
                  About
                </a>
              </li>
            </ul>
          </div>

          {/* Column 3: Community & Feedback */}
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <div
              style={{
                fontSize: 11,
                fontWeight: 700,
                textTransform: "uppercase",
                letterSpacing: "0.06em",
                color: "#64748b",
              }}
            >
              Community &amp; Feedback
            </div>
            <ul
              style={{
                margin: 0,
                padding: 0,
                listStyle: "none",
                display: "flex",
                flexDirection: "column",
                gap: 8,
              }}
            >
              <li>
                <a
                  href={GITHUB_REPO_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={footerIconLinkStyle}
                >
                  <ExternalLink size={12} aria-hidden="true" />
                  <span>GitHub Repo</span>
                </a>
              </li>
              <li>
                <a
                  href={`${GITHUB_REPO_URL}/issues`}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={footerIconLinkStyle}
                >
                  <Bug size={12} aria-hidden="true" />
                  <span>Report a Bug</span>
                </a>
              </li>
              <li>
                <a
                  href={`${GITHUB_REPO_URL}/issues`}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={footerIconLinkStyle}
                >
                  <Lightbulb size={12} aria-hidden="true" />
                  <span>Request a Feature</span>
                </a>
              </li>
            </ul>
          </div>
        </div>

        <div
          style={{
            marginTop: 28,
            paddingTop: 18,
            borderTop: "1px solid #1e2534",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            flexWrap: "wrap",
            gap: 10,
            fontSize: 11.5,
            color: "#64748b",
          }}
        >
          <span>Trace-Twin-Coder • Deterministic Static Codebase Explorer</span>
          <span style={{ fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace" }}>
            Python AST • Tree-sitter • ELK • React Flow
          </span>
        </div>
      </div>
    </footer>
  );
}

const footerLinkStyle: React.CSSProperties = {
  color: "#94a3b8",
  textDecoration: "none",
  fontSize: 13,
  fontWeight: 500,
};

const footerIconLinkStyle: React.CSSProperties = {
  color: "#94a3b8",
  textDecoration: "none",
  fontSize: 13,
  fontWeight: 500,
  display: "inline-flex",
  alignItems: "center",
  gap: 6,
};
