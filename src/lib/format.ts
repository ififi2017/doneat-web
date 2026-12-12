import type { PeriodSummary } from "@/lib/summary";

/**
 * Display formats. Values match the classic Web app; only the layout
 * differs (a clock instead of "2 h 17 m 58 s", grouped amounts).
 */

function numberFormat(lang: string, options: Intl.NumberFormatOptions): Intl.NumberFormat {
  try {
    return new Intl.NumberFormat(lang, options);
  } catch {
    return new Intl.NumberFormat(undefined, options);
  }
}

const pad2 = (n: number) => String(n).padStart(2, "0");

/** H:MM:SS with the hours text already padded by the view model. */
export function clock(hoursText: string, minutes: number, seconds: number): string {
  return `${hoursText}:${pad2(minutes)}:${pad2(seconds)}`;
}

/** H:MM:SS for a plain duration. */
export function durationClock(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  return clock(String(Math.floor(total / 3600)), Math.floor((total % 3600) / 60), total % 60);
}

/** Earned today: two decimals like classic's toFixed(2), grouped for reading. */
export function money(lang: string, value: number): string {
  return numberFormat(lang, { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value);
}

/** Classic's progress label value, already floored to one decimal. */
export function percent(lang: string, progressText: string): string {
  return numberFormat(lang, { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(Number(progressText));
}

export const HIDDEN = "****";

/** A week or year row: days · hours · amount, with classic's Intl options. */
export function periodParts(lang: string, data: PeriodSummary, hideEarnings: boolean) {
  const parts = [
    numberFormat(lang, { style: "unit", unit: "day", unitDisplay: "short", maximumFractionDigits: 1 }).format(data.days),
    numberFormat(lang, { style: "unit", unit: "hour", unitDisplay: "short", maximumFractionDigits: 0 }).format(data.hours),
  ];
  if (data.earnings !== null) {
    parts.push(hideEarnings ? HIDDEN : numberFormat(lang, { maximumFractionDigits: 0 }).format(data.earnings));
  }
  return parts;
}

export function periodRow(lang: string, data: PeriodSummary, hideEarnings: boolean): string {
  return periodParts(lang, data, hideEarnings).join(" · ");
}

/** Hours worked, for the done screen. */
export function hoursWorked(lang: string, ms: number): string {
  return numberFormat(lang, { style: "unit", unit: "hour", unitDisplay: "long", maximumFractionDigits: 1 }).format(
    ms / 3_600_000,
  );
}

export function timeOfDay(lang: string, ms: number): string {
  try {
    return new Intl.DateTimeFormat(lang, { hour: "numeric", minute: "2-digit" }).format(ms);
  } catch {
    return new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" }).format(ms);
  }
}

/** The bar's date; without the weekday where a pill shares the bar. */
export function today(lang: string, ms: number, weekday = true): string {
  const options: Intl.DateTimeFormatOptions = { month: "short", day: "numeric", ...(weekday ? { weekday: "short" } : {}) };
  try {
    return new Intl.DateTimeFormat(lang, options).format(ms);
  } catch {
    return new Intl.DateTimeFormat(undefined, options).format(ms);
  }
}
