import { ImageResponse } from "next/og";

export const runtime = "edge";
export const alt =
  "Smart School Office · Unified School Operations & ERP Suite";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        padding: "64px",
        background:
          "linear-gradient(135deg, #014241 0%, #016563 58%, #027A77 100%)",
        color: "#FFFFFF",
        fontFamily: "sans-serif",
      }}
    >
      {/* Top Badge */}
      <div style={{ display: "flex", alignItems: "center", gap: "14px" }}>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            width: "48px",
            height: "48px",
            borderRadius: "14px",
            background: "#E7F3F2",
            color: "#016563",
            fontSize: "24px",
            fontWeight: 800,
          }}
        >
          S
        </div>
        <div
          style={{
            display: "flex",
            fontSize: "22px",
            fontWeight: 700,
            letterSpacing: "0.5px",
            color: "#E7F3F2",
          }}
        >
          SMART SCHOOL OFFICE
        </div>
      </div>

      {/* Center Headline */}
      <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
        <div
          style={{
            display: "flex",
            fontSize: "58px",
            fontWeight: 800,
            lineHeight: 1.12,
            letterSpacing: "-1px",
          }}
        >
          Unified School Operations &amp; ERP Suite
        </div>
        <div
          style={{
            display: "flex",
            fontSize: "24px",
            color: "#D2ECEA",
            lineHeight: 1.4,
            maxWidth: "940px",
          }}
        >
          Attendance scanning &amp; manual roll call, dual-copy fee receipts,
          branded report cards, official circulars, and transfer certificates.
        </div>
      </div>

      {/* Bottom Feature Pills */}
      <div style={{ display: "flex", gap: "14px", flexWrap: "wrap" }}>
        {[
          "Principal Command Center",
          "Front-Office Admin",
          "Faculty Roll Call",
          "Instant A4 PDFs & WhatsApp",
        ].map((label) => (
          <div
            key={label}
            style={{
              display: "flex",
              padding: "10px 18px",
              borderRadius: "999px",
              background: "rgba(231, 243, 242, 0.14)",
              border: "1px solid rgba(231, 243, 242, 0.3)",
              fontSize: "18px",
              fontWeight: 600,
              color: "#FFFFFF",
            }}
          >
            {label}
          </div>
        ))}
      </div>
    </div>,
    { ...size },
  );
}
