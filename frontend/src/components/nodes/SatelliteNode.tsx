import { Handle, Position, type NodeProps } from "@xyflow/react";
import { AlertTriangle, FlaskConical, Package } from "lucide-react";
import { SATELLITE_WIDTH, type SatelliteFlowNode } from "../../graph/layout";

export function SatelliteNode({ data, selected }: NodeProps<SatelliteFlowNode>) {
  const { attachment, dimmed } = data;
  const isUnresolved = attachment.kind === "unresolved";
  const isTest = attachment.kind === "test";

  const accent = isUnresolved ? "#f87171" : isTest ? "#34d399" : "#fbbf24";
  const iconBg = isUnresolved
    ? "rgba(248, 113, 113, 0.12)"
    : isTest
    ? "rgba(52, 211, 153, 0.12)"
    : "rgba(251, 191, 36, 0.12)";

  return (
    <div
      title={attachment.sublabel ?? attachment.label}
      style={{
        width: SATELLITE_WIDTH,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: 6,
        opacity: dimmed ? 0.16 : 1,
        transition: "opacity 150ms ease",
        userSelect: "none",
        position: "relative",
      }}
    >
      <Handle
        id="sat-in"
        type="target"
        position={Position.Top}
        style={{
          top: -4,
          width: 8,
          height: 8,
          background: accent,
          border: "2px solid #12151c",
        }}
      />

      {/* Compact Icon Tile */}
      <div
        style={{
          width: 44,
          height: 44,
          borderRadius: 10,
          background: "#1e2330",
          border: selected ? `1.5px solid #60a5fa` : `1px solid ${accent}55`,
          boxShadow: selected
            ? "0 0 0 3px rgba(96, 165, 250, 0.22)"
            : "0 6px 14px rgba(0, 0, 0, 0.35)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <div
          style={{
            width: 28,
            height: 28,
            borderRadius: 7,
            background: iconBg,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            color: accent,
          }}
        >
          {isUnresolved ? (
            <AlertTriangle size={15} />
          ) : isTest ? (
            <FlaskConical size={15} />
          ) : (
            <Package size={15} />
          )}
        </div>
      </div>

      {/* Centered Label Underneath */}
      <div style={{ textAlign: "center", width: "100%" }}>
        <div
          style={{
            fontSize: 10.5,
            fontWeight: 600,
            color: "#e2e8f0",
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap",
          }}
        >
          {attachment.label}
        </div>
        {attachment.sublabel && (
          <div
            style={{
              fontSize: 9.5,
              color: "#64748b",
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
            }}
          >
            {attachment.sublabel}
          </div>
        )}
      </div>
    </div>
  );
}
