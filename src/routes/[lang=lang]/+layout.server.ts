import { isLocale } from "$lib/locale";
import { error } from "@sveltejs/kit";
import type { LayoutServerLoad } from "./$types";

/** Strings shared with the classic Web app, read at build time only. */
const translations = import.meta.glob<Record<string, string>>(
  "/vendor/off-work-countdown/public/locales/*/translation.json",
  { eager: true, import: "default" },
);

function strings(lang: string) {
  const table = translations[`/vendor/off-work-countdown/public/locales/${lang}/translation.json`];
  if (!table) error(404);
  return { tagline: table.landingTagline };
}

export const load: LayoutServerLoad = ({ params }) => {
  if (!isLocale(params.lang)) error(404);
  return { lang: params.lang, strings: strings(params.lang) };
};
