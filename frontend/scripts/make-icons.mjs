// Renders the Ledgerly logo (same shapes as public/icon.svg) to PNG app icons. No dependencies.
// iOS needs PNG icons for "Add to Home Screen"; Android/desktop use the manifest icons.
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { deflateSync } from "node:zlib";

const out = join(dirname(fileURLToPath(import.meta.url)), "..", "public", "icons");
mkdirSync(out, { recursive: true });

const CRC = new Uint32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc32 = (buf) => { let c = 0xffffffff; for (const b of buf) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function chunk(type, data) {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, "ascii");
  data.copy(out, 8);
  out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length);
  return out;
}
function png(size, pixel) {
  const raw = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y += 1) {
    raw[y * (size * 4 + 1)] = 0;
    for (let x = 0; x < size; x += 1) {
      const [r, g, b, a] = pixel(x, y);
      raw.set([r, g, b, a], y * (size * 4 + 1) + 1 + x * 4);
    }
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header.set([8, 6, 0, 0, 0], 8);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", header), chunk("IDAT", deflateSync(raw, { level: 9 })), chunk("IEND", Buffer.alloc(0))]);
}

const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const clamp = (v) => Math.max(0, Math.min(1, v));
const segmentDistance = (px, py, ax, ay, bx, by) => {
  const t = clamp(((px - ax) * (bx - ax) + (py - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2));
  return Math.hypot(px - (ax + t * (bx - ax)), py - (ay + t * (by - ay)));
};
const top = hex("#8b9bff");
const bottom = hex("#4b3fe0");
const mint = hex("#9ff0d6");

/**
 * @param size  output size in px
 * @param radius corner radius as a share of the size (0 = square; iOS rounds the corners itself)
 * @param inset  logo scale inside the tile (maskable icons keep the logo in the safe zone)
 */
function render(size, radius, inset = 1) {
  const s = size / 512;
  return png(size, (x, y) => {
    let alpha = 1;
    if (radius > 0) {
      const r = radius * size;
      const dx = Math.max(r - (x + 0.5), x + 0.5 - (size - r), 0);
      const dy = Math.max(r - (y + 0.5), y + 0.5 - (size - r), 0);
      alpha = clamp(r - Math.hypot(dx, dy) + 0.5);
    }
    const u = (x + 0.5) / size;
    const v = (y + 0.5) / size;
    let color = mix(top, bottom, clamp((u * 0.6 + v) / 1.36));
    const gloss = v < 0.5 ? 0.38 - (0.33 * v) / 0.5 : 0.05 * (1 - (v - 0.5) / 0.5);
    color = mix(color, [255, 255, 255], gloss);
    // Logo coordinates in the 512 grid, scaled around the center for maskable icons.
    const lx = 256 + ((x + 0.5) / s - 256) / inset;
    const ly = 256 + ((y + 0.5) / s - 256) / inset;
    const px = s * inset;
    const stroke = Math.min(segmentDistance(lx, ly, 178, 126, 178, 346), segmentDistance(lx, ly, 178, 346, 334, 346));
    color = mix(color, [255, 255, 255], clamp((23 - stroke) * px + 0.5));
    color = mix(color, mint, clamp((26 - Math.hypot(lx - 352, ly - 170)) * px + 0.5));
    return [...color.map(Math.round), Math.round(alpha * 255)];
  });
}

writeFileSync(join(out, "apple-touch-icon.png"), render(180, 0));
writeFileSync(join(out, "icon-192.png"), render(192, 0.225));
writeFileSync(join(out, "icon-512.png"), render(512, 0.225));
writeFileSync(join(out, "maskable-512.png"), render(512, 0, 0.8));
console.log("Icons written to public/icons/");
