import { locales } from "$lib/locale";
import type { EntryGenerator } from "./$types";

export const entries: EntryGenerator = () => locales.map((lang) => ({ lang }));
