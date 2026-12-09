import { OG_FONT } from "./og-glyphs";

/**
 * The share link's preview image (1200×630), as classic's `/og/share`
 * draws it: cream, orange water over the lower 58%, the mark and wordmark,
 * and the clock-out time in large figures. Only figures and the wordmark:
 * the sentence goes in og:title, set by the platform in its own type. No
 * countdown, since previews are cached; never pay.
 *
 * It is drawn here without a font engine or image library, so the Worker
 * stays small and fast: glyph outlines from `og-glyphs.ts` are filled with
 * a scanline rasterizer, the mark is drawn from its geometry, and the
 * pixels are written as a PNG with the runtime's own deflate.
 */
export const OG_WIDTH = 1200;
export const OG_HEIGHT = 630;

type RGB = readonly [number, number, number];
const CREAM: RGB = [0xff, 0xf1, 0xd8];
const PLUM: RGB = [0x2b, 0x19, 0x35];
const WATER: RGB = [0xf9, 0x73, 0x16];
const MARK: RGB = [0xf4, 0x5a, 0x1e];
const WATER_TOP = OG_HEIGHT * 0.42;

type Point = [number, number];

/** Glyph outlines as closed polygons in pixels, placed along a baseline. */
function textPolygons(text: string, left: number, baseline: number, size: number, letterSpacing: number): Point[][] {
  const scale = size / OG_FONT.unitsPerEm;
  const polygons: Point[][] = [];
  let x = left;
  for (const ch of text) {
    const glyph = OG_FONT.glyphs[ch as keyof typeof OG_FONT.glyphs];
    if (!glyph) continue;
    const at = (gx: number, gy: number): Point => [x + gx * scale, baseline - gy * scale];
    const path = glyph.path as readonly (string | number)[];
    let current: Point[] = [];
    let pen: Point = [0, 0];
    for (let i = 0; i < path.length; ) {
      const op = path[i++] as string;
      const n = (k: number) => path[i + k] as number;
      if (op === "M") {
        if (current.length > 2) polygons.push(current);
        pen = at(n(0), n(1));
        current = [pen];
        i += 2;
      } else if (op === "L") {
        pen = at(n(0), n(1));
        current.push(pen);
        i += 2;
      } else if (op === "Q") {
        const c = at(n(0), n(1));
        const end = at(n(2), n(3));
        for (let t = 1; t <= 12; t++) {
          const u = t / 12;
          const v = 1 - u;
          current.push([v * v * pen[0] + 2 * v * u * c[0] + u * u * end[0], v * v * pen[1] + 2 * v * u * c[1] + u * u * end[1]]);
        }
        pen = end;
        i += 4;
      } else if (op === "C") {
        const c1 = at(n(0), n(1));
        const c2 = at(n(2), n(3));
        const end = at(n(4), n(5));
        for (let t = 1; t <= 16; t++) {
          const u = t / 16;
          const v = 1 - u;
          const a = v * v * v;
          const b = 3 * v * v * u;
          const c = 3 * v * u * u;
          const d = u * u * u;
          current.push([a * pen[0] + b * c1[0] + c * c2[0] + d * end[0], a * pen[1] + b * c1[1] + c * c2[1] + d * end[1]]);
        }
        pen = end;
        i += 6;
      } else if (op === "Z") {
        if (current.length > 2) polygons.push(current);
        current = [];
      }
    }
    if (current.length > 2) polygons.push(current);
    x += glyph.advance * scale + letterSpacing;
  }
  return polygons;
}

const SUB = 4;

/** Adds the nonzero-winding coverage of `polygons` to `cov` (0–1 per pixel). */
function fill(cov: Float32Array, polygons: Point[][]) {
  const edges: { x0: number; y0: number; x1: number; y1: number; dir: number }[] = [];
  let minY = Infinity;
  let maxY = -Infinity;
  for (const poly of polygons) {
    for (let i = 0; i < poly.length; i++) {
      const [ax, ay] = poly[i];
      const [bx, by] = poly[(i + 1) % poly.length];
      if (ay === by) continue;
      edges.push(ay < by ? { x0: ax, y0: ay, x1: bx, y1: by, dir: 1 } : { x0: bx, y0: by, x1: ax, y1: ay, dir: -1 });
      minY = Math.min(minY, ay, by);
      maxY = Math.max(maxY, ay, by);
    }
  }
  const rowStart = Math.max(0, Math.floor(minY));
  const rowEnd = Math.min(OG_HEIGHT - 1, Math.ceil(maxY));
  const hits: { x: number; dir: number }[] = [];
  for (let row = rowStart; row <= rowEnd; row++) {
    for (let k = 0; k < SUB; k++) {
      const sy = row + (k + 0.5) / SUB;
      hits.length = 0;
      for (const e of edges) {
        if (sy < e.y0 || sy >= e.y1) continue;
        hits.push({ x: e.x0 + ((sy - e.y0) * (e.x1 - e.x0)) / (e.y1 - e.y0), dir: e.dir });
      }
      hits.sort((a, b) => a.x - b.x);
      let winding = 0;
      for (let h = 0; h < hits.length - 1; h++) {
        winding += hits[h].dir;
        if (winding !== 0) span(cov, row, hits[h].x, hits[h + 1].x, 1 / SUB);
      }
    }
  }
}

function span(cov: Float32Array, row: number, xa: number, xb: number, weight: number) {
  xa = Math.max(0, xa);
  xb = Math.min(OG_WIDTH, xb);
  if (xb <= xa) return;
  const base = row * OG_WIDTH;
  const pa = Math.floor(xa);
  const pb = Math.floor(xb);
  if (pa === pb) {
    cov[base + pa] += (xb - xa) * weight;
    return;
  }
  cov[base + pa] += (pa + 1 - xa) * weight;
  for (let p = pa + 1; p < pb; p++) cov[base + p] += weight;
  if (pb < OG_WIDTH) cov[base + pb] += (xb - pb) * weight;
}

function segmentDistance(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax;
  const dy = by - ay;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

/**
 * The mark in its 1024 box: a ring open at the lower right (centre 512,512,
 * radius 298, stroke 110, round caps), clock hands (stroke 88) and a dot.
 * Returns [colour, coverage] layers for one pixel, in mark units.
 */
function markLayers(x: number, y: number, unitsPerPixel: number): [RGB, number][] {
  const aa = (distance: number) => Math.max(0, Math.min(1, 0.5 - distance / unitsPerPixel));
  // Ring from 109.0° to 371.0° (y down, clockwise), i.e. all but the gap.
  const a1 = Math.atan2(793.8 - 512, 415 - 512);
  const a2 = Math.atan2(568.9 - 512, 804.5 - 512) + Math.PI * 2;
  let angle = Math.atan2(y - 512, x - 512);
  if (angle < a1) angle += Math.PI * 2;
  const ring =
    angle <= a2
      ? Math.abs(Math.hypot(x - 512, y - 512) - 298)
      : Math.min(Math.hypot(x - 415, y - 793.8), Math.hypot(x - 804.5, y - 568.9));
  const hands = Math.min(segmentDistance(x, y, 512, 347, 512, 512), segmentDistance(x, y, 512, 512, 573, 617.7));
  const dot = Math.hypot(x - 664.5, y - 776.1) - 86;
  return [
    [MARK, aa(ring - 55)],
    [PLUM, aa(hands - 44)],
    [MARK, aa(dot)],
  ];
}

const mix = (a: number, b: number, t: number) => Math.round(a + (b - a) * t);

/** RGB pixels of the preview for a clock-out time "HH:MM". */
export function drawSharePreview(end: string): Uint8Array {
  const cov = new Float32Array(OG_WIDTH * OG_HEIGHT);
  const ascender = OG_FONT.ascender;
  const descender = OG_FONT.descender;
  const em = OG_FONT.unitsPerEm;
  // Wordmark: 46 px beside a 72 px mark at (64, 52), centred on it.
  const wordLine = ((ascender - descender) / em) * 46;
  fill(cov, textPolygons("DoneAt", 154, 52 + (72 - wordLine) / 2 + (ascender / em) * 46, 46, -1));
  // The time: 300 px, line-height 1, 30 px from the bottom, 56 from the left.
  const top = OG_HEIGHT - 30 - 300;
  const baseline = top + (300 - ((ascender - descender) / em) * 300) / 2 + (ascender / em) * 300;
  fill(cov, textPolygons(end, 56, baseline, 300, -12));

  // Plain rows first, then only the pixels the mark or the type touch.
  const px = new Uint8Array(OG_WIDTH * OG_HEIGHT * 3);
  const row = (c: RGB) => {
    const r = new Uint8Array(OG_WIDTH * 3);
    for (let x = 0; x < OG_WIDTH; x++) r.set(c, x * 3);
    return r;
  };
  const creamRow = row(CREAM);
  const waterRow = row(WATER);
  const groundAt = (y: number) => (y + 0.5 >= WATER_TOP ? WATER : CREAM);
  for (let y = 0; y < OG_HEIGHT; y++) px.set(groundAt(y) === WATER ? waterRow : creamRow, y * OG_WIDTH * 3);

  const markScale = 1024 / 72;
  for (let y = 52; y < 124; y++) {
    for (let x = 64; x < 136; x++) {
      const i = (y * OG_WIDTH + x) * 3;
      for (const [colour, a] of markLayers((x + 0.5 - 64) * markScale, (y + 0.5 - 52) * markScale, markScale)) {
        if (a <= 0) continue;
        px[i] = mix(px[i], colour[0], a);
        px[i + 1] = mix(px[i + 1], colour[1], a);
        px[i + 2] = mix(px[i + 2], colour[2], a);
      }
    }
  }
  for (let p = 0; p < cov.length; p++) {
    const a = cov[p];
    if (a <= 0) continue;
    const t = Math.min(1, a);
    const i = p * 3;
    px[i] = mix(px[i], PLUM[0], t);
    px[i + 1] = mix(px[i + 1], PLUM[1], t);
    px[i + 2] = mix(px[i + 2], PLUM[2], t);
  }
  return px;
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (const byte of bytes) c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  view.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
  return out;
}

async function deflate(bytes: Uint8Array): Promise<Uint8Array> {
  // "deflate" is the zlib format PNG's IDAT expects.
  const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream("deflate"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** A truecolour PNG of RGB pixels. */
export async function encodePng(rgb: Uint8Array, width: number, height: number): Promise<Uint8Array> {
  const stride = width * 3;
  const raw = new Uint8Array((stride + 1) * height);
  for (let y = 0; y < height; y++) raw.set(rgb.subarray(y * stride, (y + 1) * stride), y * (stride + 1) + 1);
  const header = new Uint8Array(13);
  const view = new DataView(header.buffer);
  view.setUint32(0, width);
  view.setUint32(4, height);
  header.set([8, 2, 0, 0, 0], 8);
  const parts = [
    new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", header),
    chunk("IDAT", await deflate(raw)),
    chunk("IEND", new Uint8Array()),
  ];
  const png = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    png.set(p, at);
    at += p.length;
  }
  return png;
}

export async function sharePreviewPng(end: string): Promise<Uint8Array> {
  return encodePng(drawSharePreview(end), OG_WIDTH, OG_HEIGHT);
}
