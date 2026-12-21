import {
  BaseEdge,
  EdgeLabelRenderer,
  getSmoothStepPath,
  type EdgeProps,
} from "@xyflow/react";
import type { AppFlowEdge, RoutePoint } from "../../graph/layout";

function buildRoundedOrthogonalPath(
  points: RoutePoint[],
  radius = 10
): { path: string; labelX: number; labelY: number } {
  // Collapse near-duplicate points
  const pts: RoutePoint[] = [];
  for (const p of points) {
    const prev = pts[pts.length - 1];
    if (!prev || Math.hypot(p.x - prev.x, p.y - prev.y) > 1.5) {
      pts.push(p);
    }
  }

  if (pts.length < 2) {
    const p = pts[0] ?? { x: 0, y: 0 };
    return { path: `M ${p.x} ${p.y}`, labelX: p.x, labelY: p.y };
  }

  if (pts.length === 2) {
    const [a, b] = pts;
    return {
      path: `M ${a.x} ${a.y} L ${b.x} ${b.y}`,
      labelX: (a.x + b.x) / 2,
      labelY: (a.y + b.y) / 2,
    };
  }

  const parts: string[] = [`M ${pts[0].x} ${pts[0].y}`];
  let bestLen = -1;
  let labelX = (pts[0].x + pts[pts.length - 1].x) / 2;
  let labelY = (pts[0].y + pts[pts.length - 1].y) / 2;

  for (let i = 1; i < pts.length - 1; i++) {
    const prev = pts[i - 1];
    const curr = pts[i];
    const next = pts[i + 1];

    const v1x = curr.x - prev.x;
    const v1y = curr.y - prev.y;
    const d1 = Math.hypot(v1x, v1y);

    const v2x = next.x - curr.x;
    const v2y = next.y - curr.y;
    const d2 = Math.hypot(v2x, v2y);

    if (d1 > bestLen) {
      bestLen = d1;
      labelX = (prev.x + curr.x) / 2;
      labelY = (prev.y + curr.y) / 2;
    }

    if (d1 < 1 || d2 < 1) {
      parts.push(`L ${curr.x} ${curr.y}`);
      continue;
    }

    const r = Math.min(radius, d1 / 2, d2 / 2);
    const p1x = curr.x - (v1x / d1) * r;
    const p1y = curr.y - (v1y / d1) * r;
    const p2x = curr.x + (v2x / d2) * r;
    const p2y = curr.y + (v2y / d2) * r;

    parts.push(`L ${p1x} ${p1y}`);
    parts.push(`Q ${curr.x} ${curr.y} ${p2x} ${p2y}`);
  }

  const lastPrev = pts[pts.length - 2];
  const lastPt = pts[pts.length - 1];
  const lastLen = Math.hypot(lastPt.x - lastPrev.x, lastPt.y - lastPrev.y);
  if (lastLen > bestLen) {
    labelX = (lastPrev.x + lastPt.x) / 2;
    labelY = (lastPrev.y + lastPt.y) / 2;
  }

  parts.push(`L ${lastPt.x} ${lastPt.y}`);
  return { path: parts.join(" "), labelX, labelY };
}

export function SemanticEdge({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  data,
  selected,
}: EdgeProps<AppFlowEdge>) {
  if (data?.hidden) {
    return null;
  }

  let edgePath = "";
  let labelX = (sourceX + targetX) / 2;
  let labelY = (sourceY + targetY) / 2;

  const routePoints = data?.routePoints;
  if (routePoints && routePoints.length >= 2) {
    const interior = routePoints.slice(1, -1);
    const adjusted: RoutePoint[] = [{ x: sourceX, y: sourceY }];

    // Align first/last bend corners cleanly with actual handle endpoints
    if (interior.length >= 1) {
      const firstBend = interior[0];
      const origStart = routePoints[0];
      const dyStart = Math.abs(origStart.y - firstBend.y);
      adjusted.push({
        x: firstBend.x,
        y: dyStart < 4 ? sourceY : firstBend.y,
      });
      for (let i = 1; i < interior.length - 1; i++) {
        adjusted.push(interior[i]);
      }
      if (interior.length >= 2) {
        const lastBend = interior[interior.length - 1];
        const origEnd = routePoints[routePoints.length - 1];
        const dyEnd = Math.abs(origEnd.y - lastBend.y);
        adjusted.push({
          x: lastBend.x,
          y: dyEnd < 4 ? targetY : lastBend.y,
        });
      }
    }

    adjusted.push({ x: targetX, y: targetY });
    const built = buildRoundedOrthogonalPath(adjusted, 10);
    edgePath = built.path;
    labelX = built.labelX;
    labelY = built.labelY;
  } else {
    const [smoothPath, sx, sy] = getSmoothStepPath({
      sourceX,
      sourceY,
      sourcePosition,
      targetX,
      targetY,
      targetPosition,
      borderRadius: 12,
      offset: 28,
    });
    edgePath = smoothPath;
    labelX = sx;
    labelY = sy;
  }

  const strokeColor = data?.strokeColor ?? "#60a5fa";
  const dimmed = data?.dimmed ?? false;
  const highlighted = Boolean((data?.highlighted ?? false) || selected);
  const dashed = data?.dashed ?? false;
  const opacity = dimmed ? 0.15 : highlighted ? 1 : 0.8;
  const strokeWidth = highlighted ? 2.4 : 1.7;
  const isSatellite = data?.edgeType === "satellite";
  const isDirectional =
    data?.edgeType === "connection" ||
    data?.edgeType === "calls" ||
    data?.edgeType === "imports";

  const markerId = `ttc-arrow-${id.replace(/[^a-zA-Z0-9_-]/g, "_")}`;

  return (
    <>
      {isDirectional && (
        <defs>
          <marker
            id={markerId}
            viewBox="0 0 10 10"
            refX="8.5"
            refY="5"
            markerWidth="6"
            markerHeight="6"
            orient="auto-start-reverse"
          >
            <path d="M 0 1 L 10 5 L 0 9 z" fill={strokeColor} />
          </marker>
        </defs>
      )}

      <BaseEdge
        id={id}
        path={edgePath}
        markerEnd={isDirectional ? `url(#${markerId})` : undefined}
        style={{
          stroke: strokeColor,
          strokeWidth,
          strokeDasharray: dashed ? "5 4" : undefined,
          opacity,
          transition: "opacity 150ms ease, stroke-width 150ms ease",
        }}
      />

      {/* Only reveal edge pills when hovered or selected to keep idle canvas uncluttered */}
      {!isSatellite && data && !dimmed && highlighted && (
        <EdgeLabelRenderer>
          <div
            className="nodrag nopan"
            style={{
              position: "absolute",
              transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)`,
              pointerEvents: "none",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: 2,
              zIndex: 15,
            }}
          >
            <span
              style={{
                minWidth: 20,
                height: 20,
                padding: "0 6px",
                borderRadius: 999,
                background: strokeColor,
                color: "#0b1020",
                fontSize: 10,
                fontWeight: 800,
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                boxShadow: "0 2px 8px rgba(0, 0, 0, 0.6)",
                border: selected ? "2px solid #f8fafc" : "1.5px solid #12151c",
              }}
            >
              {data.badgeText}
            </span>
            <span
              style={{
                fontSize: 9.5,
                fontWeight: 600,
                color: "#e2e8f0",
                background: "rgba(18, 21, 28, 0.94)",
                border: "1px solid #323b4f",
                padding: "1px 5px",
                borderRadius: 4,
                whiteSpace: "nowrap",
              }}
            >
              {data.microLabel}
            </span>
          </div>
        </EdgeLabelRenderer>
      )}
    </>
  );
}
