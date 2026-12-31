import { ImageResponse } from "next/og";

export const alt = "RepUp — your personal trainer";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/** The picture shown when someone shares the link. */
export default function Image() {
  return new ImageResponse(
    <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "center", padding: 90, color: "#f2f4f7", backgroundColor: "#0a0d12", backgroundImage: "radial-gradient(circle at 88% 0%, rgba(61,139,253,.62), rgba(10,13,18,0) 58%), radial-gradient(circle at 0% 100%, rgba(48,209,88,.42), rgba(10,13,18,0) 52%)" }}>
      <div style={{ fontSize: 46, fontWeight: 800, color: "#7ab0ff" }}>RepUp</div>
      <div style={{ marginTop: 26, fontSize: 92, fontWeight: 800, lineHeight: 1.04, letterSpacing: -3, maxWidth: 900 }}>The trainer that never lets you skip.</div>
      <div style={{ marginTop: 34, fontSize: 36, color: "#b4bdca" }}>Plan · 3D technique · Reminders · Free</div>
    </div>,
    size,
  );
}
