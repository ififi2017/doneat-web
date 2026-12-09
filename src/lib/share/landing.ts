import { compareTile, formatHm, formatHms, type CompareTile, type ShareComparison } from "@/lib/share-compare";
import type { Shift } from "@/lib/share";
import { format, type Strings } from "$lib/i18n";

/**
 * The share landing's sentences, as classic `components/ShareLanding.tsx`
 * writes them; figures come from `lib/share-compare`.
 */
export function durationText(s: Strings, minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return format(s.shareDurationMinutes, { m });
  if (m === 0) return format(s.shareDurationHours, { h });
  return format(s.shareDurationHoursMinutes, { h, m });
}

/** The headline for the visitor, comparing their pick with the sharer. */
export function resultLine(s: Strings, c: ShareComparison): string {
  const duration = durationText(s, c.minutes);
  return c.outcome === "later"
    ? format(s.shareResultLater, { duration })
    : c.outcome === "earlier"
      ? format(s.shareResultEarlier, { duration })
      : s.shareResultSame;
}

/**
 * On a reply, `s` is the person replying and `vs` is the visitor, so the
 * comparison is the visitor's (`mine` = vs) and the line is about "them".
 */
export function replyResultLine(s: Strings, c: ShareComparison): string {
  const duration = durationText(s, c.minutes);
  return c.outcome === "earlier"
    ? format(s.shareReplyResultLater, { duration })
    : c.outcome === "later"
      ? format(s.shareReplyResultEarlier, { duration })
      : s.shareResultSame;
}

/** The line under a result, about the visitor's own remaining time. */
export function subLine(s: Strings, c: ShareComparison): string {
  if (c.mine.phase === "done") return s.shareSubDone;
  const time = formatHms(c.mine.remainingMs);
  if (c.outcome === "later") return format(s.shareSubLater, { time });
  if (c.outcome === "earlier") return format(s.shareSubEarlier, { time });
  return format(s.shareSubSame, { time });
}

export interface ReplyTile {
  label: string;
  time: string;
  caption: string;
  /** 0–1 */
  fill: number;
}

export interface ReplyContent {
  /** The other person's shift, sent back as `vs`. */
  vs: Shift;
  message: string;
  headline: string;
  tiles: [ReplyTile, ReplyTile];
  footer: string;
  moodId: string;
}

/** What the visitor sends back, written as "I" to "you". */
export function replyContent(s: Strings, c: ShareComparison): ReplyContent {
  const duration = durationText(s, c.minutes);
  const time = c.mine.shift.end;
  const tile = (label: string, x: CompareTile): ReplyTile => ({
    label,
    time: formatHm(x.remainingMs),
    caption: format(s.shareCardOffAt, { time: x.shift.end }),
    fill: x.progress / 100,
  });
  return {
    vs: c.theirs.shift,
    message:
      c.outcome === "later"
        ? format(s.shareReplyTextLater, { time, duration })
        : c.outcome === "earlier"
          ? format(s.shareReplyTextEarlier, { time, duration })
          : format(s.shareReplyTextSame, { time }),
    headline:
      c.outcome === "later"
        ? format(s.shareCardLater, { duration })
        : c.outcome === "earlier"
          ? format(s.shareCardEarlier, { duration })
          : s.shareCardSame,
    tiles: [tile(s.shareYouLabel, c.theirs), tile(s.shareCardMe, c.mine)],
    footer: s.shareCardFooter,
    moodId: c.outcome === "later" ? "tired" : c.outcome === "earlier" ? "celebrating" : "happy",
  };
}

/**
 * A group link (`g`): every shift on the same clock, first off first. Ties
 * keep the link's order (people may share hours).
 */
export function groupOrder(shifts: Shift[], nowMs: number): CompareTile[] {
  return shifts
    .map((shift, index) => ({ tile: compareTile(shift, nowMs), index }))
    .sort((a, b) => a.tile.endAtMs - b.tile.endAtMs || a.index - b.index)
    .map(({ tile }) => tile);
}

export type Device = "ios" | "android" | "desktop";

/** Read in the browser only, to order the store buttons; never sent. */
export function detectDevice(ua: string, touchPoints: number): Device {
  if (/android/i.test(ua)) return "android";
  if (/iphone|ipad|ipod|mobile/i.test(ua)) return "ios";
  if (/macintosh/i.test(ua) && touchPoints > 1) return "ios";
  return "desktop";
}

export const APP_STORE_URL = "https://apps.apple.com/app/id6802803318";
export const GOOGLE_PLAY_URL = "https://play.google.com/store/apps/details?id=com.rainif.doneat";

/** App Store link with the campaign classic uses, so 4.0 shares count the same. */
export function appStoreUrl(campaign: "share-landing" | "share-reply" | "share-plan" | "share-group"): string {
  const url = new URL(APP_STORE_URL);
  url.searchParams.set("ct", campaign);
  url.searchParams.set("mt", "8");
  return url.toString();
}
