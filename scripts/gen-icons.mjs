// Generates the PWA icon set (public/icons/*.png) from an inline SVG —
// no icon-asset dependency beyond `sharp` (devDependency-only rasterizer).
// Re-run this script (`node scripts/gen-icons.mjs`) whenever the mark
// changes; the PNGs it writes are committed to the repo, not built at
// deploy time.
import { writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_DIR = path.join(__dirname, '..', 'public', 'icons');

const BG = '#060606';
const ACCENT = '#10b981'; // --verdict-green (app/globals.css)

// Converging-highway glyph: a bold emerald road in one-point perspective
// (wider at the base, narrowing toward the horizon) with three near-black
// center-lane dashes that grow as they approach the viewer. Reads instantly
// as "miles / the open road". Drawn entirely with paths/rects (no text/fonts
// — text rendering in rasterized SVGs depends on system font availability,
// which isn't guaranteed in a build environment). The whole glyph sits
// inside the ~80% maskable safe zone (x 26–74, y 24–84).
function glyphMarkup() {
  return `
    <path d="M40 24 L60 24 L74 84 L26 84 Z" fill="${ACCENT}" />
    <rect x="47.6" y="28" width="4.8" height="9" rx="2.4" fill="${BG}" />
    <rect x="46.8" y="43" width="6.4" height="11" rx="3.2" fill="${BG}" />
    <rect x="45.6" y="60" width="8.8" height="14" rx="4.4" fill="${BG}" />
  `;
}

function svg(size, { maskable }) {
  // Non-maskable icons get rounded corners for a nicer standalone look.
  // Maskable icons must be edge-to-edge (the OS applies its own mask
  // shape), so the background stays a full-bleed square; the glyph
  // itself already sits within the ~80% "safe zone" either way.
  const cornerRadius = maskable ? 0 : 22;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 100 100">
    <rect width="100" height="100" rx="${cornerRadius}" fill="${BG}" />
    ${glyphMarkup()}
  </svg>`;
}

async function renderIcon(fileName, size, { maskable = false } = {}) {
  const markup = svg(size, { maskable });
  const buffer = await sharp(Buffer.from(markup)).resize(size, size).png().toBuffer();
  if (buffer.length < 1024) {
    throw new Error(`${fileName}: rendered PNG is suspiciously small (${buffer.length} bytes)`);
  }
  await writeFile(path.join(OUT_DIR, fileName), buffer);
  console.log(`wrote ${fileName} (${buffer.length} bytes)`);
}

async function main() {
  await mkdir(OUT_DIR, { recursive: true });
  await renderIcon('icon-192.png', 192);
  await renderIcon('icon-512.png', 512);
  await renderIcon('maskable-512.png', 512, { maskable: true });
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
