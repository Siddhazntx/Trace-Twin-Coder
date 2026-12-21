import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, MotionConfig } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ChevronRight,
  Copy,
  FileCode2,
  Flame,
  Folder,
  FolderOpen,
  GitBranch,
  Network,
  RotateCcw,
  Sparkles,
} from "lucide-react";
import type { AuthStatus } from "../context/AuthContext";
import { navigate } from "../lib/router";
import { PublicFooter } from "./PublicFooter";
import { PublicNav } from "./PublicNav";
import { SpotlightCard } from "./SpotlightCard";

export interface TutorialPageProps {
  authStatus: AuthStatus;
  onLaunchDemo: () => void;
}

interface WalkthroughStep {
  num: string;
  title: string;
  text: string;
  accent: string;
}

const WALKTHROUGH_STEPS: WalkthroughStep[] = [
  {
    num: "01",
    title: "Load Any Repo",
    text: "Open the Workspace menu, pick sample_shop, or paste any public GitHub URL.",
    accent: "#60a5fa",
  },
  {
    num: "02",
    title: "Click Folders to Expand",
    text: "Click any folder card to open the files inside and see how they talk to each other.",
    accent: "#34d399",
  },
  {
    num: "03",
    title: "Check Impact (Blast Radius)",
    text: "Before editing a file, click Blast Radius to see every file that could break.",
    accent: "#fb923c",
  },
  {
    num: "04",
    title: "Spot Copy-Pasted Code (Clones)",
    text: "Click any purple link to compare duplicate functions side by side.",
    accent: "#a78bfa",
  },
];

type TermId = "callers" | "callees" | "blast" | "clones" | "loc" | "colors";
type LineColorSub = "blue" | "green" | "purple" | "orange";

interface TermMeta {
  id: TermId;
  label: string;
  means: string;
  accent: string;
}

const TERM_ITEMS: TermMeta[] = [
  {
    id: "callers",
    label: "Callers",
    means: "Who uses this file?",
    accent: "#34d399",
  },
  {
    id: "callees",
    label: "Callees",
    means: "What does this file depend on?",
    accent: "#60a5fa",
  },
  {
    id: "blast",
    label: "Blast Radius",
    means: "What breaks if I change this?",
    accent: "#fb923c",
  },
  {
    id: "clones",
    label: "Code Clones",
    means: "Copy-pasted logic in two places.",
    accent: "#a78bfa",
  },
  {
    id: "loc",
    label: "LOC",
    means: "Lines of Code.",
    accent: "#94a3b8",
  },
  {
    id: "colors",
    label: "Line Colors",
    means: "How two files are connected.",
    accent: "#60a5fa",
  },
];

const LINE_COLOR_ITEMS: Array<{
  id: LineColorSub;
  name: string;
  color: string;
  badgeBg: string;
  meaning: string;
}> = [
  {
    id: "blue",
    name: "Blue",
    color: "#60a5fa",
    badgeBg: "rgba(96, 165, 250, 0.16)",
    meaning: "Function call (main.py runs orders.py)",
  },
  {
    id: "green",
    name: "Green",
    color: "#34d399",
    badgeBg: "rgba(52, 211, 153, 0.16)",
    meaning: "File import (orders.py imports pricing.py)",
  },
  {
    id: "purple",
    name: "Purple",
    color: "#a78bfa",
    badgeBg: "rgba(167, 139, 250, 0.18)",
    meaning: "Duplicate code (92% clone)",
  },
  {
    id: "orange",
    name: "Orange",
    color: "#fb923c",
    badgeBg: "rgba(251, 146, 60, 0.16)",
    meaning: "Blast Radius impact chain",
  },
];

export function TutorialPage({ authStatus, onLaunchDemo }: TutorialPageProps) {
  const [activeStep, setActiveStep] = useState(0);
  const [activeTerm, setActiveTerm] = useState<TermId>("callers");
  const [activeColorSub, setActiveColorSub] = useState<LineColorSub>("blue");

  const scrollToTerms = () => {
    document.getElementById("terms")?.scrollIntoView({ behavior: "smooth" });
  };

  const handleWalkthroughKeyDown = (e: React.KeyboardEvent<HTMLElement>) => {
    if (e.key === "ArrowRight") {
      e.preventDefault();
      setActiveStep((s) => Math.min(WALKTHROUGH_STEPS.length - 1, s + 1));
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      setActiveStep((s) => Math.max(0, s - 1));
    }
  };

  const currentTerm = TERM_ITEMS.find((t) => t.id === activeTerm) ?? TERM_ITEMS[0];

  return (
    <MotionConfig reducedMotion="user">
      <div className="ttc-public-shell dark-scroll" style={{ position: "relative" }}>
        <PublicNav
          activeRoute="/tutorial"
          authStatus={authStatus}
          onLaunchDemo={onLaunchDemo}
        />

        {/* Subtle Ambient Glow */}
        <div
          aria-hidden="true"
          className="ttc-ambient-glow"
          style={{
            position: "fixed",
            top: "5%",
            right: "8%",
            width: 440,
            height: 300,
            borderRadius: "50%",
            background:
              "radial-gradient(circle, rgba(59, 130, 246, 0.2), rgba(167, 139, 250, 0.12) 55%, transparent 75%)",
            filter: "blur(50px)",
            pointerEvents: "none",
            zIndex: 0,
          }}
        />

        <main
          style={{
            position: "relative",
            zIndex: 1,
            width: "100%",
            maxWidth: 1024,
            margin: "0 auto",
            padding: "40px 24px 64px",
            display: "flex",
            flexDirection: "column",
            gap: 64,
          }}
        >
          {/* Section A: Crisp 1-Line Hero */}
          <motion.section
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.24 }}
            style={{ display: "flex", flexDirection: "column", gap: 16, maxWidth: 760 }}
          >
            <div
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 8,
                alignSelf: "flex-start",
                padding: "5px 12px",
                borderRadius: 999,
                border: "1px solid #323b4f",
                background: "#171b24",
                fontSize: 11,
                fontWeight: 700,
                letterSpacing: "0.07em",
                color: "#60a5fa",
                fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
              }}
            >
              <span
                aria-hidden="true"
                className="ttc-status-beacon"
                style={{
                  width: 7,
                  height: 7,
                  borderRadius: "50%",
                  background: "#34d399",
                  display: "inline-block",
                }}
              />
              <span>60-SECOND TUTORIAL</span>
            </div>

            <h1
              style={{
                margin: 0,
                fontSize: "clamp(1.95rem, 3.8vw, 2.75rem)",
                lineHeight: 1.15,
                fontWeight: 800,
                letterSpacing: "-0.03em",
                color: "#f8fafc",
              }}
            >
              Learn Trace-Twin-Coder in 60 seconds.
            </h1>

            <p style={{ margin: 0, fontSize: 15.5, lineHeight: 1.55, color: "#94a3b8", maxWidth: 640 }}>
              Click through 4 quick steps and see what every card, number, and colored line
              means—no long docs.
            </p>

            <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap", paddingTop: 4 }}>
              <motion.button
                type="button"
                whileHover={{ y: -1 }}
                whileTap={{ scale: 0.985 }}
                onClick={onLaunchDemo}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 8,
                  padding: "11px 18px",
                  borderRadius: 9,
                  border: "1px solid #3b82f6",
                  background: "#2563eb",
                  color: "#ffffff",
                  fontSize: 13.5,
                  fontWeight: 600,
                  cursor: "pointer",
                  boxShadow: "0 10px 24px rgba(37, 99, 235, 0.25)",
                }}
              >
                <span>Try sample_shop Demo</span>
                <ArrowRight size={15} aria-hidden="true" />
              </motion.button>

              <motion.button
                type="button"
                whileHover={{ y: -1 }}
                whileTap={{ scale: 0.985 }}
                onClick={scrollToTerms}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 8,
                  padding: "11px 18px",
                  borderRadius: 9,
                  border: "1px solid #323b4f",
                  background: "#1e2330",
                  color: "#e2e8f0",
                  fontSize: 13.5,
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                <span>Term Cheat Sheet</span>
              </motion.button>
            </div>
          </motion.section>

          {/* Section B: Interactive 4-Step Visual Walkthrough */}
          <section
            aria-labelledby="walkthrough-heading"
            tabIndex={0}
            onKeyDown={handleWalkthroughKeyDown}
            style={{ display: "flex", flexDirection: "column", gap: 18, outline: "none" }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "flex-end",
                justifyContent: "space-between",
                flexWrap: "wrap",
                gap: 12,
              }}
            >
              <div>
                <h2
                  id="walkthrough-heading"
                  style={{
                    margin: 0,
                    fontSize: 22,
                    fontWeight: 750,
                    letterSpacing: "-0.02em",
                    color: "#f8fafc",
                  }}
                >
                  4-Step Interactive Walkthrough
                </h2>
                <p style={{ margin: "4px 0 0", fontSize: 13.5, color: "#94a3b8" }}>
                  Pick any step on the left, then click inside the live preview on the right.
                </p>
              </div>

              <div style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                <button
                  type="button"
                  disabled={activeStep === 0}
                  onClick={() => setActiveStep((s) => Math.max(0, s - 1))}
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 5,
                    padding: "6px 11px",
                    borderRadius: 7,
                    border: "1px solid #323b4f",
                    background: "#171b24",
                    color: activeStep === 0 ? "#475569" : "#e2e8f0",
                    fontSize: 12,
                    fontWeight: 600,
                    cursor: activeStep === 0 ? "not-allowed" : "pointer",
                  }}
                >
                  <ArrowLeft size={13} aria-hidden="true" />
                  <span>Prev</span>
                </button>
                <span
                  style={{
                    fontSize: 11.5,
                    color: "#94a3b8",
                    fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
                    padding: "0 4px",
                  }}
                >
                  {activeStep + 1} / {WALKTHROUGH_STEPS.length}
                </span>
                <button
                  type="button"
                  disabled={activeStep === WALKTHROUGH_STEPS.length - 1}
                  onClick={() => setActiveStep((s) => Math.min(WALKTHROUGH_STEPS.length - 1, s + 1))}
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 5,
                    padding: "6px 11px",
                    borderRadius: 7,
                    border: "1px solid #323b4f",
                    background: "#171b24",
                    color: activeStep === WALKTHROUGH_STEPS.length - 1 ? "#475569" : "#e2e8f0",
                    fontSize: 12,
                    fontWeight: 600,
                    cursor: activeStep === WALKTHROUGH_STEPS.length - 1 ? "not-allowed" : "pointer",
                  }}
                >
                  <span>Next</span>
                  <ArrowRight size={13} aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className="ttc-tutorial-grid">
              {/* Left: 4 Compact Clickable Step Pills */}
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                {WALKTHROUGH_STEPS.map((step, idx) => {
                  const selected = activeStep === idx;
                  return (
                    <button
                      key={step.num}
                      type="button"
                      onClick={() => setActiveStep(idx)}
                      aria-current={selected ? "step" : undefined}
                      style={{
                        position: "relative",
                        overflow: "hidden",
                        textAlign: "left",
                        padding: "13px 14px",
                        borderRadius: 11,
                        border: `1px solid ${selected ? step.accent : "#262e3f"}`,
                        background: selected ? "#1e2330" : "#171b24",
                        display: "flex",
                        alignItems: "flex-start",
                        gap: 12,
                        cursor: "pointer",
                        transition: "border-color 140ms ease, background-color 140ms ease",
                      }}
                    >
                      {selected && (
                        <motion.span
                          layoutId="tut-step-active"
                          transition={{ type: "spring", stiffness: 380, damping: 32 }}
                          style={{
                            position: "absolute",
                            left: 0,
                            top: 8,
                            bottom: 8,
                            width: 3,
                            borderRadius: 999,
                            background: step.accent,
                          }}
                        />
                      )}

                      <span
                        style={{
                          width: 28,
                          height: 28,
                          borderRadius: 8,
                          background: selected ? `${step.accent}22` : "#12151c",
                          border: `1px solid ${selected ? step.accent : "#323b4f"}`,
                          color: selected ? step.accent : "#94a3b8",
                          fontSize: 11.5,
                          fontWeight: 800,
                          fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
                          display: "inline-flex",
                          alignItems: "center",
                          justifyContent: "center",
                          flexShrink: 0,
                        }}
                      >
                        {step.num}
                      </span>

                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div
                          style={{
                            fontSize: 14,
                            fontWeight: 700,
                            color: selected ? "#f8fafc" : "#cbd5e1",
                            marginBottom: 4,
                          }}
                        >
                          {step.title}
                        </div>
                        <div style={{ fontSize: 12.5, lineHeight: 1.45, color: "#94a3b8" }}>
                          {step.text}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Right: Live Animated Preview Window inside SpotlightCard */}
              <SpotlightCard
                accent={
                  activeStep === 0
                    ? "blue"
                    : activeStep === 1
                      ? "emerald"
                      : activeStep === 2
                        ? "orange"
                        : "purple"
                }
                hoverLift={false}
                style={{
                  background: "#12151c",
                  display: "flex",
                  flexDirection: "column",
                  boxShadow: "0 18px 42px rgba(0, 0, 0, 0.45)",
                }}
              >
                {/* Preview Window Header */}
                <div
                  style={{
                    padding: "10px 14px",
                    background: "#171b24",
                    borderBottom: "1px solid #262e3f",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 8,
                  }}
                >
                  <span
                    style={{
                      fontSize: 11.5,
                      fontWeight: 600,
                      color: "#e2e8f0",
                      fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
                    }}
                  >
                    Step {WALKTHROUGH_STEPS[activeStep].num} • {WALKTHROUGH_STEPS[activeStep].title}
                  </span>
                  <span
                    style={{
                      fontSize: 10,
                      fontWeight: 700,
                      padding: "2px 8px",
                      borderRadius: 999,
                      background: `${WALKTHROUGH_STEPS[activeStep].accent}20`,
                      color: WALKTHROUGH_STEPS[activeStep].accent,
                    }}
                  >
                    Interactive Preview
                  </span>
                </div>

                {/* Preview Body */}
                <div style={{ padding: 16, minHeight: 286, display: "flex", flexDirection: "column" }}>
                  <AnimatePresence mode="wait">
                    <motion.div
                      key={activeStep}
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      transition={{ duration: 0.18 }}
                      style={{ flex: 1, display: "flex", flexDirection: "column" }}
                    >
                      <WalkthroughStage step={activeStep} />
                    </motion.div>
                  </AnimatePresence>
                </div>
              </SpotlightCard>
            </div>
          </section>

          {/* Section C: Interactive "What Do These Terms Mean?" Cheat Sheet */}
          <section
            id="terms"
            aria-labelledby="terms-heading"
            style={{ display: "flex", flexDirection: "column", gap: 18, scrollMarginTop: 76 }}
          >
            <div>
              <h2
                id="terms-heading"
                style={{
                  margin: 0,
                  fontSize: 22,
                  fontWeight: 750,
                  letterSpacing: "-0.02em",
                  color: "#f8fafc",
                }}
              >
                What do the numbers and colors mean?
              </h2>
              <p style={{ margin: "4px 0 0", fontSize: 13.5, color: "#94a3b8" }}>
                Hover or click any term below to see it live on the example graph.
              </p>
            </div>

            <div className="ttc-terms-grid">
              {/* Left Column: Live Mini-Graph Playground */}
              <SpotlightCard
                accent={
                  activeTerm === "callers" || (activeTerm === "colors" && activeColorSub === "green")
                    ? "emerald"
                    : activeTerm === "blast" || (activeTerm === "colors" && activeColorSub === "orange")
                      ? "orange"
                      : activeTerm === "clones" || (activeTerm === "colors" && activeColorSub === "purple")
                        ? "purple"
                        : "blue"
                }
                hoverLift={false}
                style={{
                  background: "#12151c",
                  padding: 16,
                  display: "flex",
                  flexDirection: "column",
                  justifyContent: "space-between",
                  gap: 12,
                }}
              >
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 8,
                    fontSize: 11,
                    color: "#94a3b8",
                    fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
                  }}
                >
                  <span>
                    Example: <strong style={{ color: "#e2e8f0" }}>sample_shop</strong>
                  </span>
                  <span
                    style={{
                      padding: "2px 8px",
                      borderRadius: 999,
                      background: `${currentTerm.accent}20`,
                      color: currentTerm.accent,
                      fontWeight: 700,
                    }}
                  >
                    Highlighting: {currentTerm.label}
                  </span>
                </div>

                <TermsMiniGraph activeTerm={activeTerm} activeColorSub={activeColorSub} />

                <div
                  style={{
                    fontSize: 11.5,
                    color: "#94a3b8",
                    borderTop: "1px solid #222938",
                    paddingTop: 10,
                    display: "flex",
                    alignItems: "center",
                    gap: 6,
                  }}
                >
                  <Sparkles size={13} style={{ color: currentTerm.accent, flexShrink: 0 }} aria-hidden="true" />
                  <span>
                    {activeTerm === "callers" && "pricing.py has 2 Callers: orders.py and billing.py both use it."}
                    {activeTerm === "callees" && "main.py has 4 Callees: it depends on 4 helper files."}
                    {activeTerm === "blast" && "Editing pricing.py ripples backward to orders.py (1 step) and main.py (2 steps)."}
                    {activeTerm === "clones" && "orders.py and billing.py share a 92% duplicate tax helper."}
                    {activeTerm === "loc" && "LOC: 142 on main.py counts lines of code at a glance."}
                    {activeTerm === "colors" &&
                      (LINE_COLOR_ITEMS.find((c) => c.id === activeColorSub)?.meaning ??
                        "Each line color represents a different kind of relationship.")}
                  </span>
                </div>
              </SpotlightCard>

              {/* Right Column: Clickable Term Chips + Plain-English Example Box */}
              <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                <div className="ttc-term-chips" role="tablist" aria-label="Glossary terms">
                  {TERM_ITEMS.map((item) => {
                    const active = activeTerm === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onMouseEnter={() => setActiveTerm(item.id)}
                        onFocus={() => setActiveTerm(item.id)}
                        onClick={() => setActiveTerm(item.id)}
                        style={{
                          padding: "10px 11px",
                          borderRadius: 9,
                          border: `1px solid ${active ? item.accent : "#2a3244"}`,
                          background: active ? "#1e2330" : "#171b24",
                          boxShadow: active ? `0 0 0 2px ${item.accent}22` : "none",
                          color: active ? "#f8fafc" : "#cbd5e1",
                          fontSize: 12.5,
                          fontWeight: 700,
                          cursor: "pointer",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          gap: 6,
                          transition: "border-color 140ms ease, background-color 140ms ease",
                        }}
                      >
                        <span
                          aria-hidden="true"
                          style={{
                            width: 7,
                            height: 7,
                            borderRadius: "50%",
                            background: item.accent,
                            flexShrink: 0,
                          }}
                        />
                        <span>{item.label}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Plain-English Meaning & Example Card */}
                <div
                  style={{
                    flex: 1,
                    minHeight: 215,
                    borderRadius: 12,
                    border: "1px solid #323b4f",
                    background: "#1e2330",
                    padding: 18,
                    display: "flex",
                    flexDirection: "column",
                    justifyContent: "space-between",
                  }}
                >
                  <AnimatePresence mode="wait">
                    <motion.div
                      key={activeTerm}
                      initial={{ opacity: 0, y: 5 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -5 }}
                      transition={{ duration: 0.16 }}
                      style={{ display: "flex", flexDirection: "column", gap: 14 }}
                    >
                      <div>
                        <div
                          style={{
                            fontSize: 10.5,
                            fontWeight: 700,
                            letterSpacing: "0.07em",
                            textTransform: "uppercase",
                            color: currentTerm.accent,
                            fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
                            marginBottom: 4,
                          }}
                        >
                          Plain-English Meaning
                        </div>
                        <div style={{ fontSize: 18, fontWeight: 750, color: "#f8fafc", lineHeight: 1.3 }}>
                          {currentTerm.means}
                        </div>
                      </div>

                      <div
                        style={{
                          padding: "12px 13px",
                          borderRadius: 9,
                          background: "#12151c",
                          border: "1px solid #262e3f",
                          display: "flex",
                          flexDirection: "column",
                          gap: 8,
                        }}
                      >
                        <div
                          style={{
                            fontSize: 10.5,
                            fontWeight: 700,
                            letterSpacing: "0.06em",
                            textTransform: "uppercase",
                            color: "#64748b",
                            fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
                          }}
                        >
                          Example
                        </div>

                        {activeTerm === "callers" && (
                          <p style={exampleTextStyle}>
                            Both <code style={inlineCodeStyle}>orders.py</code> and{" "}
                            <code style={inlineCodeStyle}>billing.py</code> call functions inside{" "}
                            <code style={inlineCodeStyle}>pricing.py</code> →{" "}
                            <code style={inlineCodeStyle}>pricing.py</code> has{" "}
                            <strong style={{ color: "#34d399" }}>2 Callers</strong>.
                          </p>
                        )}

                        {activeTerm === "callees" && (
                          <p style={exampleTextStyle}>
                            <code style={inlineCodeStyle}>main.py</code> runs functions from 4 helper
                            files → <code style={inlineCodeStyle}>main.py</code> has{" "}
                            <strong style={{ color: "#60a5fa" }}>4 Callees</strong>.
                          </p>
                        )}

                        {activeTerm === "blast" && (
                          <p style={exampleTextStyle}>
                            Editing <code style={inlineCodeStyle}>pricing.py</code> affects{" "}
                            <code style={inlineCodeStyle}>orders.py</code> (1 step away) and{" "}
                            <code style={inlineCodeStyle}>main.py</code> (2 steps away). Both light up
                            in <strong style={{ color: "#fb923c" }}>orange</strong>.
                          </p>
                        )}

                        {activeTerm === "clones" && (
                          <p style={exampleTextStyle}>
                            <code style={inlineCodeStyle}>orders.py</code> and{" "}
                            <code style={inlineCodeStyle}>billing.py</code> compute tax the exact same
                            way (even with renamed variables) → flagged as a{" "}
                            <strong style={{ color: "#a78bfa" }}>92% clone</strong>.
                          </p>
                        )}

                        {activeTerm === "loc" && (
                          <p style={exampleTextStyle}>
                            <code style={inlineCodeStyle}>LOC: 142</code> means the file has 142
                            lines—an instant way to spot giant files that need splitting.
                          </p>
                        )}

                        {activeTerm === "colors" && (
                          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 7 }}>
                            {LINE_COLOR_ITEMS.map((c) => {
                              const picked = activeColorSub === c.id;
                              return (
                                <button
                                  key={c.id}
                                  type="button"
                                  onMouseEnter={() => setActiveColorSub(c.id)}
                                  onClick={() => setActiveColorSub(c.id)}
                                  style={{
                                    textAlign: "left",
                                    padding: "7px 9px",
                                    borderRadius: 8,
                                    border: `1px solid ${picked ? c.color : "#262e3f"}`,
                                    background: picked ? c.badgeBg : "#171b24",
                                    cursor: "pointer",
                                    display: "flex",
                                    flexDirection: "column",
                                    gap: 2,
                                  }}
                                >
                                  <span
                                    style={{
                                      display: "inline-flex",
                                      alignItems: "center",
                                      gap: 6,
                                      fontSize: 11.5,
                                      fontWeight: 700,
                                      color: c.color,
                                    }}
                                  >
                                    <span
                                      aria-hidden="true"
                                      style={{
                                        width: 10,
                                        height: 3,
                                        borderRadius: 999,
                                        background: c.color,
                                      }}
                                    />
                                    {c.name}
                                  </span>
                                  <span style={{ fontSize: 11, color: "#cbd5e1", lineHeight: 1.35 }}>
                                    {c.meaning}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </motion.div>
                  </AnimatePresence>
                </div>
              </div>
            </div>
          </section>

          {/* Section D: Compact Bottom CTA Strip */}
          <SpotlightCard accent="blue" hoverLift={false}>
            <section
              style={{
                padding: "24px 26px",
                background:
                  "linear-gradient(135deg, rgba(37, 99, 235, 0.15), rgba(139, 92, 246, 0.1) 60%, rgba(30, 35, 48, 0.35))",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                flexWrap: "wrap",
                gap: 16,
              }}
            >
              <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                <h2 style={{ margin: 0, fontSize: 20, fontWeight: 800, color: "#f8fafc" }}>
                  Got the basics? Try it on real code.
                </h2>
                <p style={{ margin: 0, fontSize: 13, color: "#cbd5e1" }}>
                  Open <code style={inlineCodeStyle}>sample_shop</code> right now or sign in to
                  analyze any public GitHub repository.
                </p>
              </div>

              <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                <motion.button
                  type="button"
                  whileHover={{ y: -1 }}
                  whileTap={{ scale: 0.985 }}
                  onClick={onLaunchDemo}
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
                    cursor: "pointer",
                  }}
                >
                  <span>Launch sample_shop Demo</span>
                  <ArrowRight size={14} aria-hidden="true" />
                </motion.button>
                <motion.button
                  type="button"
                  whileHover={{ y: -1 }}
                  whileTap={{ scale: 0.985 }}
                  onClick={() => navigate("/")}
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
                    cursor: "pointer",
                  }}
                >
                  <GitBranch size={14} aria-hidden="true" />
                  <span>
                    {authStatus === "authenticated" ? "Open Workspace" : "Sign in with GitHub"}
                  </span>
                </motion.button>
              </div>
            </section>
          </SpotlightCard>
        </main>

        <PublicFooter />
      </div>
    </MotionConfig>
  );
}

function WalkthroughStage({ step }: { step: number }) {
  const [loadTick, setLoadTick] = useState(3);
  const [replaying, setReplaying] = useState(false);
  const [servicesExpanded, setServicesExpanded] = useState(true);
  const [blastActive, setBlastActive] = useState(true);
  const [highlightMatch, setHighlightMatch] = useState(true);
  const timersRef = useRef<number[]>([]);

  useEffect(() => {
    return () => {
      timersRef.current.forEach((id) => window.clearTimeout(id));
      timersRef.current = [];
    };
  }, []);

  const handleReplayLoad = () => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
    setReplaying(true);
    setLoadTick(0);
    timersRef.current.push(
      window.setTimeout(() => setLoadTick(1), 420),
      window.setTimeout(() => setLoadTick(2), 920),
      window.setTimeout(() => {
        setLoadTick(3);
        setReplaying(false);
      }, 1450)
    );
  };

  if (step === 0) {
    const ticks = ["Fetching files", "Mapping links", "Ready!"];
    return (
      <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", gap: 14, flex: 1 }}>
        {/* Mini Workspace Picker */}
        <div
          style={{
            padding: 12,
            borderRadius: 9,
            background: "#171b24",
            border: "1px solid #262e3f",
            display: "flex",
            flexDirection: "column",
            gap: 10,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
            <span style={{ fontSize: 11, fontWeight: 700, color: "#94a3b8" }}>WORKSPACE REPO</span>
            <button
              type="button"
              onClick={handleReplayLoad}
              disabled={replaying}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 5,
                padding: "4px 10px",
                borderRadius: 6,
                border: "1px solid #323b4f",
                background: "#1e2330",
                color: replaying ? "#64748b" : "#93c5fd",
                fontSize: 11,
                fontWeight: 600,
                cursor: replaying ? "wait" : "pointer",
              }}
            >
              <RotateCcw size={11} aria-hidden="true" />
              <span>{replaying ? "Loading..." : "Replay Load"}</span>
            </button>
          </div>

          <div
            style={{
              padding: "8px 10px",
              borderRadius: 7,
              background: "#12151c",
              border: "1px solid #323b4f",
              fontSize: 12,
              fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
              color: "#cbd5e1",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 8,
            }}
          >
            <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              https://github.com/owner/sample_shop
            </span>
            <span
              style={{
                fontSize: 10,
                padding: "2px 7px",
                borderRadius: 999,
                background: "rgba(96, 165, 250, 0.16)",
                color: "#60a5fa",
                flexShrink: 0,
              }}
            >
              or demo
            </span>
          </div>
        </div>

        {/* 3-Tick Progress Bar */}
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <div style={{ height: 6, borderRadius: 999, background: "#1e2330", overflow: "hidden" }}>
            <motion.div
              animate={{ width: `${(loadTick / 3) * 100}%` }}
              transition={{ duration: 0.32, ease: "easeOut" }}
              style={{
                height: "100%",
                background: "linear-gradient(90deg, #3b82f6, #34d399)",
              }}
            />
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 8 }}>
            {ticks.map((label, i) => {
              const done = loadTick >= i + 1;
              return (
                <div
                  key={label}
                  style={{
                    padding: "8px 10px",
                    borderRadius: 8,
                    border: `1px solid ${done ? "#34d399" : "#262e3f"}`,
                    background: done ? "rgba(52, 211, 153, 0.08)" : "#171b24",
                    display: "flex",
                    alignItems: "center",
                    gap: 6,
                    fontSize: 11.5,
                    fontWeight: 600,
                    color: done ? "#f8fafc" : "#64748b",
                  }}
                >
                  <CheckCircle2
                    size={13}
                    style={{ color: done ? "#34d399" : "#334155", flexShrink: 0 }}
                    aria-hidden="true"
                  />
                  <span>{label}</span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  if (step === 1) {
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 12, flex: 1 }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
          <span
            style={{
              fontSize: 11,
              padding: "3px 9px",
              borderRadius: 999,
              background: "rgba(52, 211, 153, 0.14)",
              color: "#6ee7b7",
              fontWeight: 600,
            }}
          >
            Click services/ to try
          </span>
          <span style={{ fontSize: 11, color: "#64748b", fontFamily: "ui-monospace, monospace" }}>
            {servicesExpanded ? "Expanded (2 files)" : "Collapsed"}
          </span>
        </div>

        <div
          style={{
            position: "relative",
            flex: 1,
            minHeight: 205,
            borderRadius: 10,
            backgroundColor: "#0f131a",
            backgroundImage: "radial-gradient(#252b3b 1.1px, transparent 1.1px)",
            backgroundSize: "16px 16px",
            border: "1px solid #262e3f",
            padding: 14,
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 14,
          }}
        >
          {/* Left Node: main.py */}
          <div
            style={{
              width: "34%",
              padding: "10px 11px",
              borderRadius: 9,
              background: "#1e2330",
              border: "1.5px solid #60a5fa",
              display: "flex",
              flexDirection: "column",
              gap: 4,
              zIndex: 2,
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, fontWeight: 700, color: "#f8fafc" }}>
              <FileCode2 size={13} style={{ color: "#60a5fa" }} aria-hidden="true" />
              <span>main.py</span>
            </div>
            <div style={{ fontSize: 10, color: "#94a3b8", fontFamily: "ui-monospace, monospace" }}>
              CALLEES: 2
            </div>
          </div>

          {/* Animated SVG Beam */}
          <svg
            viewBox="0 0 120 120"
            preserveAspectRatio="none"
            style={{ width: "20%", height: 110, overflow: "visible", flexShrink: 0 }}
            aria-hidden="true"
          >
            {servicesExpanded ? (
              <>
                <path
                  d="M 0 52 H 54 V 24 H 120"
                  fill="none"
                  stroke="#60a5fa"
                  strokeWidth="2.4"
                  strokeDasharray="6 4"
                  className="ttc-dash-flow"
                />
                <path
                  d="M 0 68 H 54 V 96 H 120"
                  fill="none"
                  stroke="#34d399"
                  strokeWidth="2.4"
                  strokeDasharray="6 4"
                  className="ttc-dash-flow"
                />
              </>
            ) : (
              <path
                d="M 0 60 H 120"
                fill="none"
                stroke="#60a5fa"
                strokeWidth="2.4"
                strokeDasharray="6 4"
                className="ttc-dash-flow"
              />
            )}
          </svg>

          {/* Right: Clickable services/ Folder */}
          <motion.div
            layout
            style={{
              width: "44%",
              borderRadius: 10,
              background: "#171b24",
              border: `1.5px solid ${servicesExpanded ? "#34d399" : "#323b4f"}`,
              padding: 9,
              display: "flex",
              flexDirection: "column",
              gap: 8,
              zIndex: 2,
            }}
          >
            <button
              type="button"
              onClick={() => setServicesExpanded((v) => !v)}
              aria-expanded={servicesExpanded}
              style={{
                width: "100%",
                padding: 0,
                border: "none",
                background: "transparent",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                color: "#f8fafc",
                fontSize: 12,
                fontWeight: 700,
                cursor: "pointer",
              }}
            >
              <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                {servicesExpanded ? (
                  <FolderOpen size={14} style={{ color: "#34d399" }} aria-hidden="true" />
                ) : (
                  <Folder size={14} style={{ color: "#94a3b8" }} aria-hidden="true" />
                )}
                <span>services/</span>
              </span>
              <span
                style={{
                  fontSize: 10,
                  padding: "1px 6px",
                  borderRadius: 999,
                  background: "#1e2330",
                  border: "1px solid #323b4f",
                  color: "#cbd5e1",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 2,
                }}
              >
                {servicesExpanded ? "−" : "2"}
                {!servicesExpanded && <ChevronRight size={10} aria-hidden="true" />}
              </span>
            </button>

            <AnimatePresence initial={false}>
              {servicesExpanded && (
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.16 }}
                  style={{ display: "flex", flexDirection: "column", gap: 6 }}
                >
                  <div style={miniChildFileStyle}>
                    <span style={{ color: "#f8fafc", fontWeight: 600 }}>orders.py</span>
                    <span style={{ color: "#60a5fa", fontSize: 9.5 }}>calls</span>
                  </div>
                  <div style={miniChildFileStyle}>
                    <span style={{ color: "#f8fafc", fontWeight: 600 }}>billing.py</span>
                    <span style={{ color: "#34d399", fontSize: 9.5 }}>imports</span>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        </div>
      </div>
    );
  }

  if (step === 2) {
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 12, flex: 1 }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
          <span style={{ fontSize: 11.5, color: "#94a3b8" }}>
            Target: <strong style={{ color: "#f87171" }}>pricing.py</strong>
          </span>
          <button
            type="button"
            onClick={() => setBlastActive((b) => !b)}
            aria-pressed={blastActive}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
              padding: "5px 11px",
              borderRadius: 7,
              border: `1px solid ${blastActive ? "#fb923c" : "#323b4f"}`,
              background: blastActive ? "rgba(251, 146, 60, 0.16)" : "#171b24",
              color: blastActive ? "#fdba74" : "#cbd5e1",
              fontSize: 11.5,
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            <Flame size={13} aria-hidden="true" />
            <span>Toggle Blast Radius</span>
          </button>
        </div>

        <div
          style={{
            flex: 1,
            display: "grid",
            gridTemplateColumns: "1fr 1fr",
            gap: 10,
            alignContent: "center",
          }}
        >
          {/* Target Node */}
          <div style={{ position: "relative" }}>
            {blastActive && (
              <span
                aria-hidden="true"
                className="ttc-pulse-ring"
                style={{
                  position: "absolute",
                  inset: -4,
                  borderRadius: 12,
                  border: "2px solid rgba(248, 113, 113, 0.55)",
                  pointerEvents: "none",
                }}
              />
            )}
            <div
              style={{
                padding: 11,
                borderRadius: 9,
                background: "#1e2330",
                border: `1.5px solid ${blastActive ? "#f87171" : "#323b4f"}`,
              }}
            >
              <div style={{ fontSize: 12, fontWeight: 700, color: "#f8fafc" }}>pricing.py</div>
              <div style={{ fontSize: 10.5, color: blastActive ? "#fca5a5" : "#94a3b8", marginTop: 3 }}>
                {blastActive ? "File being edited" : "Selected file"}
              </div>
            </div>
          </div>

          {/* 1 step away */}
          <div
            style={{
              padding: 11,
              borderRadius: 9,
              background: "#1e2330",
              border: `1.5px solid ${blastActive ? "#fb923c" : "#323b4f"}`,
              transition: "border-color 160ms ease, opacity 160ms ease",
            }}
          >
            <div style={{ fontSize: 12, fontWeight: 700, color: "#f8fafc" }}>orders.py</div>
            <div style={{ fontSize: 10.5, color: blastActive ? "#fdba74" : "#94a3b8", marginTop: 3 }}>
              {blastActive ? "1 step away (affected)" : "Direct caller"}
            </div>
          </div>

          {/* 2 steps away */}
          <div
            style={{
              padding: 11,
              borderRadius: 9,
              background: "#1e2330",
              border: `1.5px solid ${blastActive ? "#fbbf24" : "#323b4f"}`,
              transition: "border-color 160ms ease, opacity 160ms ease",
            }}
          >
            <div style={{ fontSize: 12, fontWeight: 700, color: "#f8fafc" }}>main.py</div>
            <div style={{ fontSize: 10.5, color: blastActive ? "#fde68a" : "#94a3b8", marginTop: 3 }}>
              {blastActive ? "2 steps away (affected)" : "Entry file"}
            </div>
          </div>

          {/* Unrelated file */}
          <div
            style={{
              padding: 11,
              borderRadius: 9,
              background: "#171b24",
              border: "1px solid #262e3f",
              opacity: blastActive ? 0.3 : 0.9,
              transition: "opacity 160ms ease",
            }}
          >
            <div style={{ fontSize: 12, fontWeight: 700, color: "#94a3b8" }}>logger.py</div>
            <div style={{ fontSize: 10.5, color: "#64748b", marginTop: 3 }}>
              {blastActive ? "Unrelated (dimmed)" : "Utility file"}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Step 4: Clone Comparison
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12, flex: 1 }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 8 }}>
        <span
          style={{
            fontSize: 10.5,
            fontWeight: 700,
            padding: "3px 9px",
            borderRadius: 999,
            background: "rgba(167, 139, 250, 0.18)",
            border: "1px solid #a78bfa",
            color: "#e9d5ff",
            fontFamily: "ui-monospace, monospace",
          }}
        >
          92% match
        </span>

        <button
          type="button"
          onClick={() => setHighlightMatch((h) => !h)}
          aria-pressed={highlightMatch}
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 6,
            padding: "5px 11px",
            borderRadius: 7,
            border: `1px solid ${highlightMatch ? "#a78bfa" : "#323b4f"}`,
            background: highlightMatch ? "rgba(167, 139, 250, 0.16)" : "#171b24",
            color: highlightMatch ? "#e9d5ff" : "#cbd5e1",
            fontSize: 11.5,
            fontWeight: 600,
            cursor: "pointer",
          }}
        >
          <Copy size={12} aria-hidden="true" />
          <span>Highlight Match</span>
        </button>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, flex: 1 }}>
        <div style={diffCardStyle}>
          <div style={{ fontSize: 11, fontWeight: 700, color: "#93c5fd", marginBottom: 6 }}>
            orders.py • calc_order_tax
          </div>
          <pre style={diffPreStyle}>
            <code>
              {`def calc_order_tax(`}
              <mark style={highlightMarkStyle(highlightMatch)}>subtotal</mark>
              {`):\n  tax = `}
              <mark style={highlightMarkStyle(highlightMatch)}>subtotal</mark>
              {` * 0.08\n  return round(tax, 2)`}
            </code>
          </pre>
        </div>

        <div style={diffCardStyle}>
          <div style={{ fontSize: 11, fontWeight: 700, color: "#d8b4fe", marginBottom: 6 }}>
            billing.py • calc_invoice_tax
          </div>
          <pre style={diffPreStyle}>
            <code>
              {`def calc_invoice_tax(`}
              <mark style={highlightMarkStyle(highlightMatch)}>amount</mark>
              {`):\n  tax = `}
              <mark style={highlightMarkStyle(highlightMatch)}>amount</mark>
              {` * 0.08\n  return round(tax, 2)`}
            </code>
          </pre>
        </div>
      </div>

      <div style={{ fontSize: 11.5, color: "#94a3b8" }}>
        {highlightMatch
          ? "Highlighted variables (subtotal vs amount) differ in name only—the math is identical."
          : "Click Highlight Match to see which variable names were renamed across the duplicate."}
      </div>
    </div>
  );
}

function TermsMiniGraph({
  activeTerm,
  activeColorSub,
}: {
  activeTerm: TermId;
  activeColorSub: LineColorSub;
}) {
  const focusCallers = activeTerm === "callers";
  const focusCallees = activeTerm === "callees";
  const focusBlast = activeTerm === "blast" || (activeTerm === "colors" && activeColorSub === "orange");
  const focusClone = activeTerm === "clones" || (activeTerm === "colors" && activeColorSub === "purple");
  const focusLoc = activeTerm === "loc";
  const focusBlue = activeTerm === "colors" && activeColorSub === "blue";
  const focusGreen = activeTerm === "colors" && activeColorSub === "green";

  const mainOpacity =
    focusCallers || focusClone || focusGreen ? 0.38 : 1;
  const ordersOpacity = focusLoc || focusCallees ? 0.55 : 1;
  const billingOpacity = focusLoc || focusCallees || focusGreen ? 0.45 : 1;
  const pricingOpacity = focusLoc || focusClone || focusBlue ? 0.45 : 1;

  const blueLineOpacity = focusBlue || focusCallees ? 1 : focusBlast || focusClone || focusGreen || focusLoc ? 0.16 : 0.45;
  const greenLineOpacity = focusGreen || focusCallees ? 1 : focusBlast || focusClone || focusBlue || focusLoc ? 0.16 : 0.5;
  const cloneLineOpacity = focusClone ? 1 : 0.18;
  const blastChainOpacity = focusBlast ? 1 : focusCallers ? 0.92 : 0.18;

  return (
    <div className="dark-scroll" style={{ overflowX: "auto" }}>
      <div
        style={{
          position: "relative",
          width: "100%",
          minWidth: 440,
          height: 244,
          borderRadius: 10,
          backgroundColor: "#0f131a",
          backgroundImage: "radial-gradient(#252b3b 1.1px, transparent 1.1px)",
          backgroundSize: "16px 16px",
          border: "1px solid #262e3f",
        }}
      >
        <svg
          viewBox="0 0 600 244"
          preserveAspectRatio="none"
          width="100%"
          height="244"
          aria-hidden="true"
          style={{ position: "absolute", inset: 0, pointerEvents: "none", zIndex: 1 }}
        >
          {/* Blue Call: main.py -> orders.py */}
          <path
            d="M 150 112 H 188 V 52 H 225"
            fill="none"
            stroke={focusBlast ? "#fb923c" : "#60a5fa"}
            strokeOpacity={focusBlast ? 0.95 : blueLineOpacity}
            strokeWidth={focusBlue || focusBlast ? 2.5 : 2}
            strokeDasharray={focusBlue || focusCallees || focusBlast ? "6 4" : undefined}
            className={focusBlue || focusCallees || focusBlast ? "ttc-dash-flow" : undefined}
          />

          {/* Blue Call: main.py -> billing.py */}
          <path
            d="M 150 132 H 188 V 192 H 225"
            fill="none"
            stroke="#60a5fa"
            strokeOpacity={blueLineOpacity}
            strokeWidth={focusBlue ? 2.4 : 1.8}
            strokeDasharray={focusBlue || focusCallees ? "6 4" : undefined}
            className={focusBlue || focusCallees ? "ttc-dash-flow" : undefined}
          />

          {/* Green Import: orders.py -> pricing.py */}
          <path
            d="M 375 44 H 412 V 104 H 450"
            fill="none"
            stroke="#34d399"
            strokeOpacity={greenLineOpacity}
            strokeWidth={focusGreen ? 2.5 : 1.9}
            strokeDasharray={focusGreen || focusCallees ? "6 4" : undefined}
            className={focusGreen || focusCallees ? "ttc-dash-flow" : undefined}
          />

          {/* Orange / Caller chain: orders.py & billing.py -> pricing.py */}
          <path
            d="M 375 64 H 405 V 118 H 450"
            fill="none"
            stroke={focusBlast ? "#fb923c" : "#34d399"}
            strokeOpacity={blastChainOpacity}
            strokeWidth={focusBlast || focusCallers ? 2.5 : 1.9}
            strokeDasharray={focusBlast || focusCallers ? "6 4" : undefined}
            className={focusBlast || focusCallers ? "ttc-dash-flow" : undefined}
          />
          <path
            d="M 375 192 H 412 V 132 H 450"
            fill="none"
            stroke={focusBlast ? "#fb923c" : "#34d399"}
            strokeOpacity={focusBlast || focusCallers ? 0.95 : 0.2}
            strokeWidth={focusBlast || focusCallers ? 2.4 : 1.8}
            strokeDasharray={focusBlast || focusCallers ? "6 4" : undefined}
            className={focusBlast || focusCallers ? "ttc-dash-flow" : undefined}
          />

          {/* Purple Clone: orders.py <-> billing.py */}
          <path
            d="M 300 94 V 150"
            fill="none"
            stroke="#a78bfa"
            strokeOpacity={cloneLineOpacity}
            strokeWidth={focusClone ? 2.6 : 1.8}
            strokeDasharray="5 4"
            className={focusClone ? "ttc-dash-flow" : undefined}
          />
        </svg>

        {/* main.py */}
        <div
          style={{
            ...miniGraphNodeBase,
            left: "2%",
            top: 80,
            width: "23%",
            opacity: mainOpacity,
            borderColor: focusBlast
              ? "#fbbf24"
              : focusCallees || focusBlue
                ? "#60a5fa"
                : focusLoc
                  ? "#94a3b8"
                  : "#323b4f",
          }}
        >
          <div style={miniNodeHeaderStyle}>
            <Network size={11} style={{ color: "#60a5fa" }} aria-hidden="true" />
            <span>main.py</span>
          </div>
          <div style={miniNodeMetricsStyle}>
            <span
              style={{
                ...metricPillStyle,
                borderColor: focusLoc ? "#f8fafc" : "#262e3f",
                background: focusLoc ? "rgba(248, 250, 252, 0.14)" : "#12151c",
                color: focusLoc ? "#ffffff" : "#cbd5e1",
              }}
            >
              LOC: 142
            </span>
            <span
              style={{
                ...metricPillStyle,
                borderColor: focusCallees ? "#60a5fa" : "#262e3f",
                background: focusCallees ? "rgba(96, 165, 250, 0.2)" : "#12151c",
                color: focusCallees ? "#93c5fd" : "#94a3b8",
              }}
            >
              CALLEES: 4
            </span>
          </div>
        </div>

        {/* orders.py */}
        <div
          style={{
            ...miniGraphNodeBase,
            left: "37.5%",
            top: 12,
            width: "25%",
            opacity: ordersOpacity,
            borderColor: focusBlast
              ? "#fb923c"
              : focusClone
                ? "#a78bfa"
                : focusGreen
                  ? "#34d399"
                  : focusBlue
                    ? "#60a5fa"
                    : "#323b4f",
          }}
        >
          <div style={miniNodeHeaderStyle}>
            <FileCode2 size={11} style={{ color: "#60a5fa" }} aria-hidden="true" />
            <span>orders.py</span>
          </div>
          <div style={miniNodeMetricsStyle}>
            <span style={metricPillStyle}>LOC: 84</span>
            {focusBlast ? (
              <span style={{ ...metricPillStyle, borderColor: "#fb923c", color: "#fdba74" }}>
                1 step away
              </span>
            ) : (
              <span style={metricPillStyle}>CALLS: pricing</span>
            )}
          </div>
        </div>

        {/* billing.py */}
        <div
          style={{
            ...miniGraphNodeBase,
            left: "37.5%",
            top: 150,
            width: "25%",
            opacity: billingOpacity,
            borderColor: focusClone
              ? "#a78bfa"
              : focusBlast
                ? "#fb923c"
                : focusCallers
                  ? "#34d399"
                  : "#323b4f",
          }}
        >
          <div style={miniNodeHeaderStyle}>
            <FileCode2 size={11} style={{ color: "#60a5fa" }} aria-hidden="true" />
            <span>billing.py</span>
          </div>
          <div style={miniNodeMetricsStyle}>
            <span style={metricPillStyle}>LOC: 72</span>
            <span style={metricPillStyle}>CALLS: pricing</span>
          </div>
        </div>

        {/* pricing.py */}
        <div
          style={{
            ...miniGraphNodeBase,
            left: "75%",
            top: 80,
            width: "23%",
            opacity: pricingOpacity,
            borderColor: focusBlast
              ? "#f87171"
              : focusCallers || focusGreen
                ? "#34d399"
                : "#323b4f",
          }}
        >
          {focusBlast && (
            <span
              aria-hidden="true"
              className="ttc-pulse-ring"
              style={{
                position: "absolute",
                inset: -4,
                borderRadius: 11,
                border: "2px solid rgba(251, 146, 60, 0.55)",
                pointerEvents: "none",
              }}
            />
          )}
          <div style={miniNodeHeaderStyle}>
            <FileCode2 size={11} style={{ color: "#34d399" }} aria-hidden="true" />
            <span>pricing.py</span>
          </div>
          <div style={miniNodeMetricsStyle}>
            <span style={metricPillStyle}>LOC: 58</span>
            <span
              style={{
                ...metricPillStyle,
                borderColor: focusCallers ? "#34d399" : "#262e3f",
                background: focusCallers ? "rgba(52, 211, 153, 0.2)" : "#12151c",
                color: focusCallers ? "#6ee7b7" : "#94a3b8",
              }}
            >
              CALLERS: 2
            </span>
          </div>
        </div>

        {/* Floating Non-Overlapping Edge Pills */}
        <div
          style={{
            ...miniEdgePillStyle,
            left: "31%",
            top: 46,
            borderColor: focusBlast ? "#fb923c" : "#60a5fa",
            color: focusBlast ? "#fdba74" : "#93c5fd",
            opacity: focusBlue || focusBlast ? 1 : 0.45,
          }}
        >
          {focusBlast ? "2 steps" : "call"}
        </div>

        <div
          style={{
            ...miniEdgePillStyle,
            left: "69%",
            top: 44,
            borderColor: "#34d399",
            color: "#6ee7b7",
            opacity: focusGreen ? 1 : 0.4,
          }}
        >
          import
        </div>

        <div
          style={{
            ...miniEdgePillStyle,
            left: "50%",
            top: 122,
            borderColor: "#a78bfa",
            background: "#221a2d",
            color: "#e9d5ff",
            opacity: focusClone ? 1 : 0.35,
          }}
        >
          92% clone
        </div>
      </div>
    </div>
  );
}

const inlineCodeStyle: React.CSSProperties = {
  padding: "1px 5px",
  borderRadius: 5,
  background: "#171b24",
  border: "1px solid #262e3f",
  color: "#e2e8f0",
  fontSize: "0.92em",
  fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
};

const exampleTextStyle: React.CSSProperties = {
  margin: 0,
  fontSize: 13.5,
  lineHeight: 1.55,
  color: "#cbd5e1",
};

const miniChildFileStyle: React.CSSProperties = {
  padding: "6px 8px",
  borderRadius: 7,
  background: "#12151c",
  border: "1px solid #262e3f",
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  fontSize: 11,
  fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
};

const diffCardStyle: React.CSSProperties = {
  padding: 10,
  borderRadius: 9,
  background: "#171b24",
  border: "1px solid #262e3f",
  display: "flex",
  flexDirection: "column",
};

const diffPreStyle: React.CSSProperties = {
  margin: 0,
  padding: 8,
  borderRadius: 7,
  background: "#0f131a",
  border: "1px solid #222938",
  color: "#cbd5e1",
  fontSize: 10.5,
  lineHeight: 1.5,
  fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
  overflowX: "auto",
};

function highlightMarkStyle(active: boolean): React.CSSProperties {
  return active
    ? {
        background: "rgba(167, 139, 250, 0.28)",
        color: "#f5d0fe",
        borderRadius: 3,
        padding: "0 3px",
      }
    : {
        background: "transparent",
        color: "inherit",
        padding: 0,
      };
}

const miniGraphNodeBase: React.CSSProperties = {
  position: "absolute",
  padding: "8px 9px",
  borderRadius: 9,
  background: "#1e2330",
  border: "1.5px solid #323b4f",
  display: "flex",
  flexDirection: "column",
  gap: 6,
  zIndex: 2,
  transition: "opacity 160ms ease, border-color 160ms ease",
};

const miniNodeHeaderStyle: React.CSSProperties = {
  display: "flex",
  alignItems: "center",
  gap: 5,
  fontSize: 11,
  fontWeight: 700,
  color: "#f8fafc",
  fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
};

const miniNodeMetricsStyle: React.CSSProperties = {
  display: "flex",
  flexDirection: "column",
  gap: 4,
};

const metricPillStyle: React.CSSProperties = {
  padding: "2px 6px",
  borderRadius: 5,
  border: "1px solid #262e3f",
  background: "#12151c",
  fontSize: 9.5,
  fontWeight: 700,
  color: "#94a3b8",
  fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
  whiteSpace: "nowrap",
  transition: "border-color 160ms ease, background-color 160ms ease, color 160ms ease",
};

const miniEdgePillStyle: React.CSSProperties = {
  position: "absolute",
  transform: "translate(-50%, -50%)",
  zIndex: 3,
  padding: "2px 7px",
  borderRadius: 999,
  background: "#171b24",
  border: "1px solid #60a5fa",
  fontSize: 9,
  fontWeight: 700,
  fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
  whiteSpace: "nowrap",
  pointerEvents: "none",
  transition: "opacity 160ms ease",
};
