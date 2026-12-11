// Builds the Windows app icon from the InvestorTools logo mark.
// Outputs build/icon.png (1024) and build/icon.ico (16–256, PNG-compressed).
// Run: node scripts/make-icon.mjs
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const clamp01 = (value) => Math.min(1, Math.max(0, value));

function roundedBoxDistance(px, py, size, half, radius) {
  const qx = Math.abs(px - size / 2) - (half - radius);
  const qy = Math.abs(py - size / 2) - (half - radius);
  return Math.min(Math.max(qx, qy), 0) + Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) - radius;
}

function segmentDistance(px, py, ax, ay, bx, by) {
  const vx = bx - ax;
  const vy = by - ay;
  const wx = px - ax;
  const wy = py - ay;
  const lengthSquared = vx * vx + vy * vy;
  const t = lengthSquared === 0 ? 0 : clamp01((wx * vx + wy * vy) / lengthSquared);
  return Math.hypot(px - (ax + t * vx), py - (ay + t * vy));
}

function render(size) {
  const pixels = Buffer.alloc(size * size * 4);
  const scale = size / 64;

  function blend(x, y, red, green, blue, alpha) {
    if (x < 0 || y < 0 || x >= size || y >= size || alpha <= 0) return;
    const offset = (y * size + x) * 4;
    const dstA = pixels[offset + 3] / 255;
    const outA = alpha + dstA * (1 - alpha);
    if (outA <= 0) return;
    pixels[offset] = Math.round((red * alpha + pixels[offset] * dstA * (1 - alpha)) / outA);
    pixels[offset + 1] = Math.round((green * alpha + pixels[offset + 1] * dstA * (1 - alpha)) / outA);
    pixels[offset + 2] = Math.round((blue * alpha + pixels[offset + 2] * dstA * (1 - alpha)) / outA);
    pixels[offset + 3] = Math.round(outA * 255);
  }

  // Dark rounded tile (matches src/app/icon.svg).
  const radius = (228 / 1024) * size;
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const distance = roundedBoxDistance(x + 0.5, y + 0.5, size, size / 2, radius);
      const alpha = clamp01(0.5 - distance);
      if (alpha > 0) blend(x, y, 0x18, 0x18, 0x18, alpha);
    }
  }

  // White chart line: (14,44) → (26,32) → (34,38) → (50,20) in a 64px box.
  const points = [
    [14, 44],
    [26, 32],
    [34, 38],
    [50, 20],
  ].map(([x, y]) => [x * scale, y * scale]);
  const strokeHalf = Math.max(0.5, 2 * scale);

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      let distance = Infinity;
      for (let i = 0; i < points.length - 1; i += 1) {
        const [ax, ay] = points[i];
        const [bx, by] = points[i + 1];
        distance = Math.min(distance, segmentDistance(x + 0.5, y + 0.5, ax, ay, bx, by));
      }
      const alpha = clamp01(strokeHalf + 0.5 - distance);
      if (alpha > 0) blend(x, y, 0xf5, 0xf5, 0xf5, alpha);
    }
  }

  // Green endpoint dot at (50,20) r=4.
  const [dotX, dotY] = points[points.length - 1];
  const dotRadius = Math.max(0.5, 4 * scale);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const distance = Math.hypot(x + 0.5 - dotX, y + 0.5 - dotY);
      const alpha = clamp01(dotRadius + 0.5 - distance);
      if (alpha > 0) blend(x, y, 0x4a, 0xde, 0x80, alpha);
    }
  }

  return pixels;
}

/* -------------------------------- PNG encode ------------------------------- */

const crcTable = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) crc = crcTable[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type, payload) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(payload.length, 0);
  const typeAndPayload = Buffer.concat([Buffer.from(type, "ascii"), payload]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(typeAndPayload), 0);
  return Buffer.concat([length, typeAndPayload, crc]);
}

function encodePng(size, pixels) {
  const raw = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y += 1) {
    const rowStart = y * (size * 4 + 1);
    raw[rowStart] = 0; // no filter
    pixels.copy(raw, rowStart + 1, y * size * 4, (y + 1) * size * 4);
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", zlib.deflateSync(raw, { level: 9 })),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

function encodeIco(images) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2); // icon
  header.writeUInt16LE(images.length, 4);

  const directory = Buffer.alloc(images.length * 16);
  let offset = 6 + directory.length;
  images.forEach(({ size, png }, index) => {
    const entry = index * 16;
    directory[entry] = size >= 256 ? 0 : size;
    directory[entry + 1] = size >= 256 ? 0 : size;
    directory[entry + 2] = 0;
    directory[entry + 3] = 0;
    directory.writeUInt16LE(1, entry + 4); // planes
    directory.writeUInt16LE(32, entry + 6); // bits per pixel
    directory.writeUInt32LE(png.length, entry + 8);
    directory.writeUInt32LE(offset, entry + 12);
    offset += png.length;
  });

  return Buffer.concat([header, directory, ...images.map((image) => image.png)]);
}

const sizes = [16, 24, 32, 48, 64, 128, 256];
const images = sizes.map((size) => ({ size, png: encodePng(size, render(size)) }));

const png = encodePng(1024, render(1024));
const ico = encodeIco(images);

fs.mkdirSync(path.join(root, "build"), { recursive: true });
fs.writeFileSync(path.join(root, "build", "icon.png"), png);
fs.writeFileSync(path.join(root, "build", "icon.ico"), ico);
console.log(
  `[icon] wrote build/icon.png (${Math.round(png.length / 1024)} KB) and build/icon.ico (${Math.round(ico.length / 1024)} KB)`
);
