import type { Handle } from "@sveltejs/kit";
import { defaultLocale, getTextDirection, isLocale } from "$lib/locale";

/** Writes the page language and direction into <html> at prerender time. */
export const handle: Handle = ({ event, resolve }) => {
  const param = event.params.lang ?? "";
  const lang = isLocale(param) ? param : defaultLocale;
  return resolve(event, {
    transformPageChunk: ({ html }) =>
      html.replace("%lang%", lang).replace("%dir%", getTextDirection(lang)),
  });
};
