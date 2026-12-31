// Generates every icon from /public/icon.svg: the website's in /public, and
// the store apps' sources in /mobile/assets. After editing the SVG:
//   node scripts/icons.mjs && npx capacitor-assets generate --assetPath mobile/assets --android --ios
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import sharp from "sharp";

const pub = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "public");
const svg = await readFile(path.join(pub, "icon.svg"), "utf8");

// Maskable variant: Android crops up to a centered circle covering 80% of
// the canvas, so the glyph shrinks into that safe zone; background stays
// full-bleed.
const maskable = svg.replace(
  '<g id="glyph" transform="',
  '<g id="glyph" transform="translate(256 256) scale(0.68) translate(-256 -256) ',
);

async function render(source, size, file) {
  const buf = await sharp(Buffer.from(source), { density: 300 })
    .resize(size, size)
    .png()
    .toBuffer();
  await writeFile(path.join(pub, file), buf);
  console.log(`✓ ${file} (${size}×${size})`);
}

await render(svg, 192, "icon-192.png");
await render(svg, 512, "icon-512.png");
await render(maskable, 192, "icon-maskable-192.png");
await render(maskable, 512, "icon-maskable-512.png");
await render(svg, 180, "apple-touch-icon.png");

// The store apps: background and glyph apart (Android moves them separately),
// and a splash of the glyph alone on the app's own background colour.
const glyphOnly = (scale) => maskable
  .replace(/<rect width="512" height="512"[^>]*\/>\s*<ellipse[^>]*\/>/, "")
  .replace("scale(0.68)", `scale(${scale})`);
const app = path.join(pub, "..", "mobile", "assets");
await mkdir(app, { recursive: true });
const save = async (source, size, file) => {
  await sharp(Buffer.from(source), { density: 300 }).resize(size, size).png().toFile(path.join(app, file));
  console.log(`✓ mobile/assets/${file}`);
};
await save(svg, 1024, "icon-only.png");
await save(svg.replace(/<g id="glyph"[\s\S]*<\/g>/, ""), 1024, "icon-background.png");
await save(glyphOnly(0.62), 1024, "icon-foreground.png");
const splash = glyphOnly(0.2).replace("</defs>", '</defs><rect width="512" height="512" fill="#0a0d12"/>');
await save(splash, 2732, "splash.png");
await save(splash, 2732, "splash-dark.png");
// Android's status-bar icon must be a white shape on nothing.
const white = glyphOnly(1).replace(/fill="(#[0-9a-f]{6}|url\(#plate\))"/g, 'fill="#fff"');
for (const [dpi, size] of Object.entries({ mdpi: 24, hdpi: 36, xhdpi: 48, xxhdpi: 72, xxxhdpi: 96 })) {
  const dir = path.join(pub, "..", "android/app/src/main/res", `drawable-${dpi}`);
  await mkdir(dir, { recursive: true });
  await sharp(Buffer.from(white), { density: 300 }).resize(size, size).png().toFile(path.join(dir, "ic_stat_repup.png"));
}
