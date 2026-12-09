import { error } from "@sveltejs/kit";
import type { Strings } from "./i18n";

const classic = import.meta.glob<Strings>("/vendor/off-work-countdown/public/locales/*/translation.json", {
  eager: true,
  import: "default",
});
const own = import.meta.glob<Strings>("/src/locales/*.json", { eager: true, import: "default" });

/**
 * The strings for one language: this app's own sentences win over the
 * classic ones, and English fills any key a language lacks.
 */
export function loadStrings(lang: string, keys: readonly string[]): Strings {
  const pick = (table: Strings | undefined) => table ?? {};
  const classicFor = (l: string) => pick(classic[`/vendor/off-work-countdown/public/locales/${l}/translation.json`]);
  const ownFor = (l: string) => pick(own[`/src/locales/${l}.json`]);
  if (!classic[`/vendor/off-work-countdown/public/locales/${lang}/translation.json`]) error(404);
  const layers = [classicFor("en"), ownFor("en"), classicFor(lang), ownFor(lang)];
  const out: Strings = {};
  for (const key of keys) {
    for (const layer of layers) if (typeof layer[key] === "string") out[key] = layer[key];
    if (!(key in out)) throw new Error(`Missing string "${key}" (also in English)`);
  }
  return out;
}
