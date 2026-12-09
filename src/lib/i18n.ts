/**
 * Translations: the classic app's 19-locale `translation.json` (shared keys,
 * already reviewed) plus this app's own `src/locales/{lang}.json` for 4.0-only
 * sentences. A page receives only the keys it lists, picked at build time.
 */
export type Strings = Record<string, string>;

/** Replaces `{{name}}` placeholders, the same syntax i18next uses upstream. */
export function format(template: string, values: Record<string, string | number> = {}): string {
  return template.replace(/\{\{\s*(\w+)\s*\}\}/g, (match, name: string) =>
    name in values ? String(values[name]) : match,
  );
}
