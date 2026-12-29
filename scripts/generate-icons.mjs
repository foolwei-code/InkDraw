import { deflateSync } from "node:zlib";
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

// CRC32 table for PNG chunks
const crcTable = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  crcTable[n] = c >>> 0;
}

function crc32(buf) {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc = crcTable[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const typeBuf = Buffer.from(type, "ascii");
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([lenBuf, body, crcBuf]);
}

function encodePng(width, height, rgba) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // color type RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0; // filter none
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }

  const compressed = deflateSync(raw, { level: 9 });

  return Buffer.concat([
    signature,
    makeChunk("IHDR", ihdr),
    makeChunk("IDAT", compressed),
    makeChunk("IEND", Buffer.alloc(0)),
  ]);
}

function distToSegment(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  let t = lenSq === 0 ? 0 : ((px - x1) * dx + (py - y1) * dy) / lenSq;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

function renderIcon(size) {
  const rgba = Buffer.alloc(size * size * 4);
  const radius = size * 0.22;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const nx = (x + 0.5) / size;
      const ny = (y + 0.5) / size;

      // Rounded square SDF
      const cx = x + 0.5 - size / 2;
      const cy = y + 0.5 - size / 2;
      const half = size / 2 - size * 0.04;
      const qx = Math.abs(cx) - (half - radius);
      const qy = Math.abs(cy) - (half - radius);
      const outsideDist =
        Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) +
        Math.min(Math.max(qx, qy), 0) -
        radius;

      const bgAlpha = Math.max(0, Math.min(1, 0.5 - outsideDist));
      if (bgAlpha <= 0) continue;

      // Indigo gradient background (#6366f1 -> #4338ca)
      const t = (nx + ny) / 2;
      let r = 99 + (67 - 99) * t;
      let g = 102 + (56 - 102) * t;
      let b = 241 + (202 - 241) * t;

      // Draw crisp white pencil + squiggle stroke
      const pencilDist = distToSegment(nx, ny, 0.28, 0.72, 0.72, 0.28);
      const squiggle1 = distToSegment(nx, ny, 0.24, 0.76, 0.36, 0.76);
      const squiggle2 = distToSegment(nx, ny, 0.44, 0.76, 0.76, 0.76);

      const strokeW = size <= 16 ? 0.08 : 0.062;
      const lineDist = Math.min(pencilDist, squiggle1, squiggle2);
      const fgAlpha = Math.max(0, Math.min(1, (strokeW - lineDist) * size * 0.8));

      r = r * (1 - fgAlpha) + 255 * fgAlpha;
      g = g * (1 - fgAlpha) + 255 * fgAlpha;
      b = b * (1 - fgAlpha) + 255 * fgAlpha;

      const idx = (y * size + x) * 4;
      rgba[idx] = Math.round(r);
      rgba[idx + 1] = Math.round(g);
      rgba[idx + 2] = Math.round(b);
      rgba[idx + 3] = Math.round(bgAlpha * 255);
    }
  }

  return encodePng(size, size, rgba);
}

const outDir = resolve(process.cwd(), "public", "icons");
mkdirSync(outDir, { recursive: true });

for (const size of [16, 32, 48, 128]) {
  const png = renderIcon(size);
  writeFileSync(resolve(outDir, `icon${size}.png`), png);
}

console.log("Generated extension icons in public/icons/");
