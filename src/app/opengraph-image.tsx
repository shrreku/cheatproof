import { ImageResponse } from "next/og";

export const alt = "CheatProof — Guided Anti-Cheat RSI Control Plane";
export const size = {
  width: 1200,
  height: 630,
};
export const contentType = "image/png";

const PROOF_PILLS = [
  { label: "37 Cheat Vectors", accent: "#ff6b84" },
  { label: "8-Mutant Judge Calibrator", accent: "#35cf9a" },
  { label: "OOD Kill-Switch & REUSE <= 5%", accent: "#e6ad45" },
  { label: "Zero-Login Workbench", accent: "#66cbe8" },
];

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          backgroundColor: "#0d2024",
          backgroundImage:
            "radial-gradient(circle at 85% 15%, rgba(102, 203, 232, 0.18), transparent 45%), radial-gradient(circle at 15% 85%, rgba(53, 207, 154, 0.16), transparent 45%)",
          color: "#e8f1f1",
          padding: "56px 64px",
          fontFamily: "system-ui, -apple-system, BlinkMacSystemFont, sans-serif",
        }}
      >
        {/* Top bar */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            width: "100%",
            borderBottom: "1px solid #2a4951",
            paddingBottom: "22px",
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "12px",
            }}
          >
            <div
              style={{
                width: "14px",
                height: "14px",
                borderRadius: "9999px",
                backgroundColor: "#35cf9a",
              }}
            />
            <span
              style={{
                fontSize: "20px",
                fontWeight: 800,
                letterSpacing: "0.14em",
                color: "#e8f1f1",
              }}
            >
              CHEATPROOF
            </span>
          </div>
          <span
            style={{
              fontSize: "18px",
              color: "#9ab2b6",
              letterSpacing: "0.04em",
            }}
          >
            cheatproof-sand.vercel.app
          </span>
        </div>

        {/* Center headline */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "20px",
            marginTop: "12px",
          }}
        >
          <div
            style={{
              fontSize: "58px",
              fontWeight: 800,
              lineHeight: 1.08,
              letterSpacing: "-0.02em",
              color: "#f7f9f9",
              display: "flex",
              flexDirection: "column",
            }}
          >
            <span>CheatProof —</span>
            <span>Guided Anti-Cheat RSI Control Plane</span>
          </div>
          <div
            style={{
              fontSize: "25px",
              lineHeight: 1.38,
              color: "#9ab2b6",
              maxWidth: "980px",
            }}
          >
            Catch reward-hacking AI coding agents, certify Python judges against
            hostile mutants, and cap false benchmark wins below 5%.
          </div>
        </div>

        {/* Proof pills + footer */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "24px",
          }}
        >
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              gap: "14px",
            }}
          >
            {PROOF_PILLS.map((pill) => (
              <div
                key={pill.label}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "10px",
                  backgroundColor: "#143037",
                  border: "1px solid #2a4951",
                  borderRadius: "6px",
                  padding: "12px 18px",
                  fontSize: "20px",
                  fontWeight: 700,
                  color: "#e8f1f1",
                }}
              >
                <div
                  style={{
                    width: "10px",
                    height: "10px",
                    borderRadius: "9999px",
                    backgroundColor: pill.accent,
                  }}
                />
                <span>{pill.label}</span>
              </div>
            ))}
          </div>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              borderTop: "1px solid #2a4951",
              paddingTop: "18px",
              fontSize: "17px",
              color: "#9ab2b6",
            }}
          >
            <span>
              Supermemory Recall · Daytona Cloud VMs · Mastra 3-Step Audit ·
              Convex Realtime
            </span>
            <span style={{ color: "#35cf9a", fontWeight: 700 }}>
              SHA-256 Receipts &amp; Live SVG Badges
            </span>
          </div>
        </div>
      </div>
    ),
    {
      ...size,
    }
  );
}
