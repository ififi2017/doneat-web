import { locales } from "$lib/locale";
import type { EntryGenerator } from "./$types";

/** Prerender one page per supported language. */
export const entries: EntryGenerator = () => locales.map((lang) => ({ lang }));
