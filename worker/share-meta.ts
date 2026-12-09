import { encodeShift, type Shift } from "../vendor/off-work-countdown/lib/share";
import { SHARE_META_STRINGS } from "./share-meta-strings";

/**
 * A share page's link preview, as classic's: "I'm off at 18:00. You?" and
 * the preview image of that time. Only the clock-out time is used — the
 * preview is cached by chat apps, so no countdown, and never pay.
 */
export function shareMeta(lang: string, shift: Shift, origin: string) {
  const strings = SHARE_META_STRINGS[lang] ?? SHARE_META_STRINGS.en;
  return {
    title: strings.title.replace("{{time}}", shift.end),
    description: strings.description,
    image: `${origin}/og/share.png?s=${encodeShift(shift)}`,
    url: `${origin}/${lang}/share/`,
  };
}

const escape = (value: string) =>
  value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Puts the preview's title and tags into the page's <head>. */
export function withShareMeta(html: string, lang: string, shift: Shift, origin: string): string {
  const m = shareMeta(lang, shift, origin);
  const tags = [
    ["property", "og:type", "website"],
    ["property", "og:site_name", "DoneAt"],
    ["property", "og:locale", lang],
    ["property", "og:url", m.url],
    ["property", "og:title", m.title],
    ["property", "og:description", m.description],
    ["property", "og:image", m.image],
    ["property", "og:image:width", "1200"],
    ["property", "og:image:height", "630"],
    ["property", "og:image:alt", m.title],
    ["name", "twitter:card", "summary_large_image"],
    ["name", "twitter:title", m.title],
    ["name", "twitter:description", m.description],
    ["name", "twitter:image", m.image],
    ["name", "description", m.description],
  ]
    .map(([attr, key, value]) => `<meta ${attr}="${key}" content="${escape(value)}">`)
    .join("");
  return html.replace(/<title>[^<]*<\/title>/, `<title>${escape(m.title)}</title>`).replace("</head>", `${tags}</head>`);
}
