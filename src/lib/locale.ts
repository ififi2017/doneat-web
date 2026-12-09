import {
  defaultLocale,
  getBaseLanguage,
  getTextDirection,
  locales,
  type Locale,
} from "@/i18n-config";

export { defaultLocale, getTextDirection, locales, type Locale };

export function isLocale(value: string): value is Locale {
  return (locales as readonly string[]).includes(value);
}

/**
 * Picks the page language from an Accept-Language header, the same way the
 * classic Web app does: highest weight first, mapped through the shared
 * language table (zh-Hant → zh-TW, zh-HK/zh-MO → zh-HK, hi → hi-IN, …),
 * falling back to English. Exact supported tags (case-insensitive) match first.
 */
export function pickLocale(acceptLanguage: string | null | undefined): Locale {
  if (!acceptLanguage) return defaultLocale;
  const ranked = acceptLanguage
    .split(",")
    .map((part, index) => {
      const [tag, ...params] = part.trim().split(";");
      const q = params.map((p) => p.trim()).find((p) => p.startsWith("q="));
      const weight = q ? Number.parseFloat(q.slice(2)) : 1;
      return { tag: tag.trim(), weight: Number.isFinite(weight) ? weight : 0, index };
    })
    .filter(({ tag, weight }) => tag && tag !== "*" && weight > 0)
    .sort((a, b) => b.weight - a.weight || a.index - b.index);
  for (const { tag } of ranked) {
    // An exact supported tag wins first: the shared table alone would send
    // "zh-TW" to its base "zh" and so to zh-CN.
    const exact = locales.find((l) => l.toLowerCase() === tag.toLowerCase());
    if (exact) return exact;
    const mapped = getBaseLanguage(tag);
    if (isLocale(mapped)) return mapped;
  }
  return defaultLocale;
}
