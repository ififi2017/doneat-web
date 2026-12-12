import QRCode from "qrcode";
import { formatShareDisplayUrl } from "@/lib/share";

/**
 * The share card, redrawn in the Fill style: a cream card with orange water
 * risen to today's progress, plum type, the link as a QR code. It always
 * uses the light palette, so a card looks the same wherever it is posted.
 * Only the shift's countdown is drawn — never pay.
 */
export type ShareFormat = "square" | "story";

export interface ShareCard {
  format: ShareFormat;
  /** Small line above the big one, e.g. "Off work in"; empty when off. */
  headline: string;
  /** The big line: "1:23:45", or "Time to clock out!". */
  big: string;
  /** Whether `big` is a countdown (drawn in the digits face). */
  bigIsDigits: boolean;
  paused?: boolean;
  emoji: string;
  /** 0–1: how far the water has risen. */
  fill: number;
  url: string;
  brand: string;
  rtl?: boolean;
}

export interface ShareImage {
  blob: Blob;
  objectUrl: string;
}

const CREAM = "#fff1d8";
const ORANGE = "#f97316";
const PLUM = "#2b1935";
const BODY = '"Geist Variable", system-ui, -apple-system, "PingFang TC", "PingFang SC", "Hiragino Sans", "Noto Sans CJK", sans-serif';
const DIGITS = `"DoneAt Digits", ${BODY}`;
const EMOJI = '"Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';

const LAYOUT = {
  square: { w: 1080, h: 1080, top: 120, emojiSize: 104, headline: 430, big: 620, bigSize: 250, foot: 960, qr: 190 },
  story: { w: 1080, h: 1920, top: 170, emojiSize: 136, headline: 800, big: 1020, bigSize: 270, foot: 1760, qr: 230 },
} as const;

const PAD = 84;

function fit(ctx: CanvasRenderingContext2D, text: string, family: string, weight: number, start: number, max: number): number {
  let size = start;
  for (; size > 40; size -= 6) {
    ctx.font = `${weight} ${size}px ${family}`;
    if (ctx.measureText(text).width <= max) break;
  }
  return size;
}

/** Some browsers (older iOS Safari) draw colour emoji as nothing on canvas. */
function emojiDraws(emoji: string): boolean {
  const c = document.createElement("canvas");
  c.width = c.height = 32;
  const x = c.getContext("2d");
  if (!x) return false;
  x.font = `28px ${EMOJI}`;
  x.textBaseline = "top";
  x.fillText(emoji, 0, 0);
  const data = x.getImageData(0, 0, 32, 32).data;
  for (let i = 3; i < data.length; i += 4) if (data[i] > 0) return true;
  return false;
}

function wave(ctx: CanvasRenderingContext2D, w: number, y: number, h: number) {
  ctx.beginPath();
  ctx.moveTo(0, h);
  ctx.lineTo(0, y);
  for (let x = 0; x <= w; x += 10) ctx.lineTo(x, y + Math.sin((x / w) * Math.PI * 4) * 10);
  ctx.lineTo(w, h);
  ctx.closePath();
  ctx.fill();
}

export async function drawShareCard(card: ShareCard): Promise<ShareImage> {
  const L = LAYOUT[card.format];
  await Promise.all([
    document.fonts.load(`700 40px ${BODY}`),
    card.bigIsDigits ? document.fonts.load(`1000 100px ${DIGITS}`, "0123456789:") : null,
  ]).catch(() => undefined);

  const canvas = document.createElement("canvas");
  canvas.width = L.w;
  canvas.height = L.h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas");

  ctx.fillStyle = CREAM;
  ctx.fillRect(0, 0, L.w, L.h);
  // The water: at least a sliver, so the card reads as Fill even at 0%.
  const level = Math.min(1, Math.max(0.06, card.fill));
  ctx.fillStyle = ORANGE;
  if (level >= 1) ctx.fillRect(0, 0, L.w, L.h);
  else if (card.paused) {
    const y = L.h * (1 - level);
    ctx.fillRect(0, y, L.w, L.h - y);
    ctx.save();
    ctx.lineWidth = 9;
    ctx.strokeStyle = ORANGE;
    ctx.globalAlpha = .55;
    for (let left = -20; left < L.w; left += 24) {
      ctx.beginPath();
      ctx.moveTo(left, y);
      ctx.lineTo(left + 20, y - 40);
      ctx.stroke();
    }
    ctx.restore();
  } else wave(ctx, L.w, L.h * (1 - level), L.h);

  const rtl = Boolean(card.rtl);
  const x = rtl ? L.w - PAD : PAD;
  ctx.direction = rtl ? "rtl" : "ltr";
  ctx.textAlign = "start";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = PLUM;

  ctx.font = `700 44px ${BODY}`;
  ctx.fillText(card.brand, x, L.top);

  // Keep the mood on the waterline, moving inwards to clear the QR tile.
  const moodY = Math.max(L.top * .8, Math.min(L.foot - 125, L.h * (1 - level)));
  const mood = card.emoji && emojiDraws(card.emoji);
  const clear = mood && moodY > L.headline - 140 && moodY < L.big + 100 ? L.emojiSize + 40 : 0;
  if (mood) {
    ctx.save();
    const inset = PAD + L.emojiSize / 2 + (moodY > L.foot - L.qr - 110 ? L.qr + 70 : 0);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = L.emojiSize + "px " + EMOJI;
    ctx.fillText(card.emoji, rtl ? inset : L.w - inset, moodY);
    ctx.restore();
  }

  if (card.headline) {
    ctx.font = `600 54px ${BODY}`;
    ctx.fillText(card.headline, x, L.headline, L.w - PAD * 2 - clear);
  }

  const family = card.bigIsDigits ? DIGITS : BODY;
  const weight = card.bigIsDigits ? 1000 : 800;
  const size = fit(ctx, card.big, family, weight, card.bigIsDigits ? L.bigSize : 150, L.w - PAD * 2 - clear);
  ctx.font = `${weight} ${size}px ${family}`;
  // Digits read left to right in every language.
  if (card.bigIsDigits) ctx.direction = "ltr";
  ctx.textAlign = card.bigIsDigits && rtl ? "right" : "start";
  ctx.fillText(card.big, card.bigIsDigits && rtl ? L.w - PAD : x, L.big);
  ctx.direction = rtl ? "rtl" : "ltr";
  ctx.textAlign = "start";

  // Footer: the address, and a QR code on a cream tile so it scans on water.
  const qr = document.createElement("canvas");
  await QRCode.toCanvas(qr, card.url, { margin: 1, width: L.qr, color: { dark: PLUM, light: CREAM } });
  const tile = L.qr + 24;
  const qx = rtl ? PAD : L.w - PAD - tile;
  const qy = L.foot - tile + 20;
  ctx.fillStyle = CREAM;
  ctx.beginPath();
  ctx.roundRect(qx, qy, tile, tile, 24);
  ctx.fill();
  ctx.drawImage(qr, qx + 12, qy + 12, L.qr, L.qr);

  ctx.fillStyle = PLUM;
  ctx.font = `500 34px ${BODY}`;
  ctx.fillText(formatShareDisplayUrl(card.url), x, L.foot);

  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("toBlob"))), "image/png"),
  );
  return { blob, objectUrl: URL.createObjectURL(blob) };
}

export interface CompareCard {
  headline: string;
  tiles: { label: string; time: string; caption: string; fill: number }[];
  footer: string;
  emoji: string;
  url: string;
  brand: string;
  rtl?: boolean;
}

/** Breaks a line at spaces, or anywhere in scripts without them. */
function wrap(ctx: CanvasRenderingContext2D, text: string, max: number): string[] {
  const words = /\s/.test(text) ? text.split(/(\s+)/) : [...text];
  const lines: string[] = [];
  let line = "";
  for (const w of words) {
    if (line && ctx.measureText(line + w).width > max) {
      lines.push(line.trim());
      line = w.trimStart();
    } else line += w;
  }
  if (line.trim()) lines.push(line.trim());
  return lines;
}

/** The reply card: who is off first, as two Fill tiles side by side. */
export async function drawCompareCard(card: CompareCard): Promise<ShareImage> {
  const W = 1080;
  const H = 1080;
  await Promise.all([document.fonts.load(`700 40px ${BODY}`), document.fonts.load(`1000 100px ${DIGITS}`, "0123456789:")]).catch(
    () => undefined,
  );
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas");
  const rtl = Boolean(card.rtl);
  const x = rtl ? W - PAD : PAD;
  ctx.direction = rtl ? "rtl" : "ltr";
  ctx.textAlign = "start";

  ctx.fillStyle = CREAM;
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = PLUM;
  ctx.font = `700 44px ${BODY}`;
  ctx.fillText(card.brand, x, 120);

  let y = 220;
  if (card.emoji && emojiDraws(card.emoji)) {
    ctx.font = `96px ${EMOJI}`;
    ctx.fillText(card.emoji, x, y + 20);
    y += 110;
  }
  ctx.fillStyle = PLUM;
  ctx.font = `800 64px ${BODY}`;
  for (const line of wrap(ctx, card.headline, W - PAD * 2).slice(0, 2)) {
    ctx.fillText(line, x, y + 50);
    y += 78;
  }

  // Two tiles; in right-to-left the first sits on the right.
  const gap = 32;
  const tw = (W - PAD * 2 - gap) / 2;
  const th = 340;
  const ty = Math.max(y + 40, 470);
  card.tiles.slice(0, 2).forEach((tile, i) => {
    const tx = rtl ? W - PAD - tw - i * (tw + gap) : PAD + i * (tw + gap);
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(tx, ty, tw, th, 36);
    ctx.clip();
    ctx.fillStyle = "#fbe3bd";
    ctx.fillRect(tx, ty, tw, th);
    const level = Math.min(1, Math.max(0, tile.fill));
    ctx.fillStyle = ORANGE;
    ctx.fillRect(tx, ty + th * (1 - level), tw, th * level);
    ctx.restore();

    const ix = rtl ? tx + tw - 36 : tx + 36;
    ctx.fillStyle = PLUM;
    ctx.font = `700 40px ${BODY}`;
    ctx.fillText(tile.label, ix, ty + 70);
    ctx.font = `1000 ${fit(ctx, tile.time, DIGITS, 1000, 150, tw - 72)}px ${DIGITS}`;
    ctx.direction = "ltr";
    ctx.textAlign = rtl ? "right" : "left";
    ctx.fillText(tile.time, ix, ty + 220);
    ctx.direction = rtl ? "rtl" : "ltr";
    ctx.textAlign = "start";
    ctx.font = `600 36px ${BODY}`;
    ctx.fillText(tile.caption, ix, ty + th - 44);
  });

  const qrSize = 150;
  const qr = document.createElement("canvas");
  await QRCode.toCanvas(qr, card.url, { margin: 1, width: qrSize, color: { dark: PLUM, light: CREAM } });
  const qx = rtl ? PAD : W - PAD - qrSize;
  const qy = H - PAD - qrSize + 20;
  ctx.drawImage(qr, qx, qy, qrSize, qrSize);
  ctx.fillStyle = PLUM;
  ctx.font = `700 40px ${BODY}`;
  ctx.fillText(card.footer, x, qy + 70);
  ctx.font = `500 30px ${BODY}`;
  ctx.fillText(formatShareDisplayUrl(card.url), x, qy + 120);

  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("toBlob"))), "image/png"),
  );
  return { blob, objectUrl: URL.createObjectURL(blob) };
}
