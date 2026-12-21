import { ArrowRight, GitBranch } from "lucide-react";
import type { AuthStatus } from "../context/AuthContext";
import { navigate, type AppRoute } from "../lib/router";

export interface PublicNavProps {
  activeRoute: AppRoute;
  authStatus: AuthStatus;
  onLaunchDemo: () => void;
}

export function PublicNav({ activeRoute, authStatus, onLaunchDemo }: PublicNavProps) {
  const isInWorkspace = authStatus === "authenticated" || authStatus === "guest";

  return (
    <header
      style={{
        position: "sticky",
        top: 0,
        zIndex: 50,
        minHeight: 56,
        borderBottom: "1px solid #262e3f",
        background: "rgba(23, 27, 36, 0.9)",
        backdropFilter: "blur(12px)",
        WebkitBackdropFilter: "blur(12px)",
        flexShrink: 0,
      }}
    >
      <div
        className="ttc-public-nav-inner"
        style={{
          maxWidth: 1152,
          height: 56,
          margin: "0 auto",
          padding: "0 24px",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 16,
        }}
      >
        {/* Left: Brand */}
        <a
          href="/"
          onClick={(e) => {
            e.preventDefault();
            navigate("/");
          }}
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 9,
            textDecoration: "none",
            color: "#f8fafc",
            flexShrink: 0,
          }}
        >
          <span
            style={{
              width: 28,
              height: 28,
              borderRadius: 7,
              background: "linear-gradient(135deg, #3b82f6, #8b5cf6)",
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              color: "#ffffff",
              boxShadow: "0 4px 12px rgba(59, 130, 246, 0.28)",
            }}
          >
            <GitBranch size={15} aria-hidden="true" />
          </span>
          <span
            style={{
              fontWeight: 700,
              fontSize: 14.5,
              letterSpacing: "-0.015em",
              whiteSpace: "nowrap",
            }}
          >
            Trace-Twin-Coder
          </span>
        </a>

        {/* Center: Primary Navigation Links */}
        <nav
          aria-label="Primary"
          className="ttc-public-nav-center"
          style={{ display: "flex", alignItems: "center", gap: 6 }}
        >
          <a
            href="/tutorial"
            aria-current={activeRoute === "/tutorial" ? "page" : undefined}
            onClick={(e) => {
              e.preventDefault();
              navigate("/tutorial");
            }}
            className="ttc-public-nav-link"
          >
            Tutorial
          </a>
          <a
            href="/about"
            aria-current={activeRoute === "/about" ? "page" : undefined}
            onClick={(e) => {
              e.preventDefault();
              navigate("/about");
            }}
            className="ttc-public-nav-link"
          >
            About
          </a>
        </nav>

        {/* Right: Auth / Workspace CTA */}
        <div style={{ display: "flex", alignItems: "center", gap: 8, flexShrink: 0 }}>
          {isInWorkspace ? (
            <button
              type="button"
              onClick={() => navigate("/")}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
                padding: "7px 13px",
                borderRadius: 7,
                border: "1px solid #3b82f6",
                background: "#2563eb",
                color: "#ffffff",
                fontSize: 12.5,
                fontWeight: 600,
                cursor: "pointer",
                whiteSpace: "nowrap",
              }}
            >
              <span>Open Workspace</span>
              <ArrowRight size={14} aria-hidden="true" />
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={() => navigate("/")}
                style={{
                  padding: "6px 11px",
                  borderRadius: 7,
                  border: "1px solid #323b4f",
                  background: "transparent",
                  color: "#cbd5e1",
                  fontSize: 12.5,
                  fontWeight: 600,
                  cursor: "pointer",
                  whiteSpace: "nowrap",
                }}
              >
                Sign in
              </button>
              <button
                type="button"
                onClick={onLaunchDemo}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 6,
                  padding: "7px 13px",
                  borderRadius: 7,
                  border: "1px solid #3b82f6",
                  background: "#2563eb",
                  color: "#ffffff",
                  fontSize: 12.5,
                  fontWeight: 600,
                  cursor: "pointer",
                  whiteSpace: "nowrap",
                }}
              >
                <span>Try Demo</span>
                <ArrowRight size={14} aria-hidden="true" />
              </button>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
