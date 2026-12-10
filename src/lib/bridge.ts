import { decodeShift, type Shift } from "@/lib/share";

/**
 * A shift brought over from the classic site: `?s=0900-1800&from=classic`,
 * the share link's own format. It carries the hours only; pay stays in the
 * browser it was set in.
 */
export function classicShift(search: string): Shift | null {
  const params = new URLSearchParams(search);
  return params.get("from") === "classic" ? decodeShift(params.get("s")) : null;
}

/** "Mon, Tue, Wed" in the page's language, Monday first (0 is Sunday). */
export function workdayList(lang: string, workdays: readonly number[]): string {
  const sunday = Date.UTC(2024, 0, 7);
  const ordered = [...workdays].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7));
  const names = ordered.map((day) => {
    try {
      return new Intl.DateTimeFormat(lang, { weekday: "short", timeZone: "UTC" }).format(sunday + day * 86_400_000);
    } catch {
      return new Intl.DateTimeFormat("en", { weekday: "short", timeZone: "UTC" }).format(sunday + day * 86_400_000);
    }
  });
  try {
    return new Intl.ListFormat(lang, { style: "short", type: "unit" }).format(names);
  } catch {
    return names.join(", ");
  }
}
