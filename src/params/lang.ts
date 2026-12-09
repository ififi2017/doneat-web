import type { ParamMatcher } from "@sveltejs/kit";
import { isLocale } from "$lib/locale";

export const match: ParamMatcher = (param) => isLocale(param);
