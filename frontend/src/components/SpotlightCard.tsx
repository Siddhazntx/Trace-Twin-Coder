import { useRef, type CSSProperties, type HTMLAttributes, type ReactNode } from "react";

export type SpotlightAccent = "blue" | "emerald" | "purple" | "orange";

export interface SpotlightCardProps extends HTMLAttributes<HTMLDivElement> {
  accent?: SpotlightAccent;
  hoverLift?: boolean;
  children: ReactNode;
}

const ACCENT_TOKENS: Record<SpotlightAccent, { sheen: string; border: string }> = {
  blue: {
    sheen: "rgba(96, 165, 250, 0.14)",
    border: "rgba(96, 165, 250, 0.6)",
  },
  emerald: {
    sheen: "rgba(52, 211, 153, 0.13)",
    border: "rgba(52, 211, 153, 0.55)",
  },
  purple: {
    sheen: "rgba(167, 139, 250, 0.14)",
    border: "rgba(167, 139, 250, 0.58)",
  },
  orange: {
    sheen: "rgba(251, 146, 60, 0.14)",
    border: "rgba(251, 146, 60, 0.58)",
  },
};

export function SpotlightCard({
  accent = "blue",
  hoverLift = true,
  children,
  className = "",
  style,
  onMouseMove,
  ...rest
}: SpotlightCardProps) {
  const cardRef = useRef<HTMLDivElement>(null);
  const tokens = ACCENT_TOKENS[accent];

  const handleMouseMove = (event: React.MouseEvent<HTMLDivElement>) => {
    const el = cardRef.current;
    if (el) {
      const rect = el.getBoundingClientRect();
      el.style.setProperty("--spot-x", `${event.clientX - rect.left}px`);
      el.style.setProperty("--spot-y", `${event.clientY - rect.top}px`);
    }
    onMouseMove?.(event);
  };

  const mergedStyle = {
    "--spot-color": tokens.sheen,
    "--spot-border": tokens.border,
    ...style,
  } as CSSProperties;

  return (
    <div
      ref={cardRef}
      onMouseMove={handleMouseMove}
      className={`ttc-spotlight-card${hoverLift ? " ttc-spotlight-hover-lift" : ""}${
        className ? ` ${className}` : ""
      }`}
      style={mergedStyle}
      {...rest}
    >
      <div style={{ position: "relative", zIndex: 2, height: "100%" }}>{children}</div>
    </div>
  );
}
