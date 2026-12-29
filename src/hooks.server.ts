import type { Handle } from "@sveltejs/kit";
import { defaultLocale, getTextDirection, isLocale } from "$lib/locale";
import { pageMeta } from "$lib/page-meta";
import { loadStrings } from "$lib/strings.server";

/**
 * Writes the page language and direction into <html> at prerender time, and
 * the preview image and structured data into each language page's <head>.
 */
export const handle: Handle = ({ event, resolve }) => {
  const param = event.params.lang ?? "";
  const lang = isLocale(param) ? param : defaultLocale;
  // The Now page only: share links get their own preview from the Worker,
  // and settings and "/" stay out of search.
  const meta =
    event.route.id === "/[lang=lang]" && isLocale(param)
      ? pageMeta(lang, loadStrings(lang, ["seoDescription"]).seoDescription)
      : "";
  return resolve(event, {
    transformPageChunk: ({ html }) =>
      html
        .replace("%lang%", lang)
        .replace("%dir%", getTextDirection(lang))
        .replace("%page-meta%", () => meta),
  });
};
