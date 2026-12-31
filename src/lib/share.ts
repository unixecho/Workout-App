import { isNativeApp } from "@/lib/native";

export interface ShareCard { headline: string; tiles: { value: string; label: string }[]; lines: string[]; footer: string; rtl: boolean }

/** Draws the achievement as a picture (story size), on the device: nothing is uploaded. */
export async function drawCard(card: ShareCard): Promise<Blob> {
  const W = 1080, H = 1350;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const g = canvas.getContext("2d")!;
  const font = (weight: number, size: number) => `${weight} ${size}px Heebo, -apple-system, "SF Pro Display", system-ui, sans-serif`;
  // A canvas never waits for a font: without this the first card falls back.
  if (card.rtl) await Promise.all([600, 700, 800].map((w) => document.fonts.load(font(w, 46), "\u05d0"))).catch(() => undefined);
  g.fillStyle = "#0a0d12";
  g.fillRect(0, 0, W, H);
  for (const [x, y, r, color] of [[W, -40, 900, "61,139,253"], [0, H, 820, "48,209,88"]] as const) {
    const glow = g.createRadialGradient(x, y, 0, x, y, r);
    glow.addColorStop(0, `rgba(${color},0.42)`);
    glow.addColorStop(1, `rgba(${color},0)`);
    g.fillStyle = glow;
    g.fillRect(0, 0, W, H);
  }
  g.direction = card.rtl ? "rtl" : "ltr";
  const start = card.rtl ? W - 84 : 84;
  g.textAlign = card.rtl ? "right" : "left";
  g.fillStyle = "#7ab0ff";
  g.font = font(800, 46);
  g.fillText("RepUp", start, 130);
  g.fillStyle = "#f2f4f7";
  let size = 104;
  do { g.font = font(800, size); size -= 6; } while (g.measureText(card.headline).width > W - 168 && size > 48);
  g.fillText(card.headline, start, 300);

  const gap = 28, cols = 2, w = (W - 168 - gap) / cols, h = 230;
  card.tiles.slice(0, 4).forEach((tile, i) => {
    const col = card.rtl ? cols - 1 - (i % cols) : i % cols;
    const x = 84 + col * (w + gap), y = 380 + Math.floor(i / cols) * (h + gap);
    g.fillStyle = "rgba(255,255,255,0.09)";
    g.beginPath();
    g.roundRect(x, y, w, h, 44);
    g.fill();
    g.strokeStyle = "rgba(255,255,255,0.2)";
    g.lineWidth = 2;
    g.stroke();
    g.textAlign = "center";
    g.fillStyle = "#ffffff";
    g.font = font(800, 92);
    g.fillText(tile.value, x + w / 2, y + 124);
    g.fillStyle = "#a9b3c1";
    g.font = font(600, 36);
    g.fillText(tile.label, x + w / 2, y + 184);
  });
  g.textAlign = card.rtl ? "right" : "left";
  g.font = font(700, 44);
  g.fillStyle = "#30d158";
  card.lines.slice(0, 4).forEach((line, i) => g.fillText(line, start, 975 + i * 66, W - 168));
  g.fillStyle = "#a9b3c1";
  g.font = font(600, 36);
  g.fillText(card.footer, start, H - 84, W - 168);
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("no image"))), "image/png"));
}

/** Opens the phone's share sheet with the picture; a computer downloads it. */
export async function shareImage(blob: Blob, text: string): Promise<"shared" | "saved" | "cancelled"> {
  const name = "repup.png";
  if (isNativeApp()) {
    // Android's web view has no share sheet of its own, so the app's is used.
    const [{ Filesystem, Directory }, { Share }] = await Promise.all([import("@capacitor/filesystem"), import("@capacitor/share")]);
    const data = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result).split(",")[1]);
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(blob);
    });
    const { uri } = await Filesystem.writeFile({ path: name, data, directory: Directory.Cache });
    try { await Share.share({ text, files: [uri] }); return "shared"; } catch { return "cancelled"; }
  }
  const file = new File([blob], name, { type: "image/png" });
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], text }); return "shared"; } catch (e) { if ((e as Error).name === "AbortError") return "cancelled"; }
  }
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement("a"), { href: url, download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return "saved";
}
