import {
  DEFAULT_MONTHLY_WORKING_DAYS,
  DEFAULT_WORKDAYS,
  normalizeOvertimePayMultiplier,
  parseWorkdays,
  serializeWorkdays,
  type DailySalaryBasis,
} from "@/lib/countdown";

/**
 * Everything the countdown reads, stored per key in localStorage under the
 * same names and formats as the classic Web app, parsed the same way
 * (classic `components/off-work-countdown.tsx`, settings loader). The two
 * sites have different origins, so nothing is actually shared; matching
 * formats keeps the rules and any future import simple.
 */
export interface Settings {
  startTime: string;
  endTime: string;
  workdays: number[];
  manualStart: number;
  lunch: boolean;
  lunchStart: string;
  lunchMinutes: number;
  reminder: boolean;
  showSalary: boolean;
  salaryType: "monthly" | "daily";
  /** The raw text the user typed, as classic keeps it. */
  salaryAmount: string;
  /** Raw text; "" while editing means the default 21.75. */
  monthlyWorkingDays: string;
  dailySalaryBasis: DailySalaryBasis;
  overtimePayMultiplier: number;
  hideEarnings: boolean;
  theme: Theme;
  /** 4.0 only: the first-run screen has been completed once. */
  setupComplete: boolean;
}

export type Theme = "light" | "dark" | "auto";

export const DEFAULT_SETTINGS: Settings = {
  startTime: "09:00",
  endTime: "18:00",
  workdays: [...DEFAULT_WORKDAYS],
  manualStart: 0,
  lunch: false,
  lunchStart: "12:00",
  lunchMinutes: 60,
  reminder: false,
  showSalary: false,
  salaryType: "monthly",
  salaryAmount: "",
  monthlyWorkingDays: String(DEFAULT_MONTHLY_WORKING_DAYS),
  dailySalaryBasis: "fixed",
  overtimePayMultiplier: 1,
  hideEarnings: false,
  theme: "auto",
  setupComplete: false,
};

type Codec<K extends keyof Settings> = {
  key: string;
  read(raw: string | null): Settings[K];
  write(value: Settings[K]): string;
};

const bool = <K extends keyof Settings>(key: string, fallback: boolean): Codec<K> => ({
  key,
  read: (raw) => (raw === null ? fallback : raw === "true") as Settings[K],
  write: (value) => String(value),
});

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Accepts only a finite number in (0, 31], as classic does. */
function validMonthlyWorkingDays(raw: string | null): string | null {
  if (raw === null) return null;
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 && n <= 31 ? String(n) : null;
}

export const codecs: { [K in keyof Settings]: Codec<K> } = {
  startTime: {
    key: "startTime",
    read: (raw) => (raw && TIME.test(raw) ? raw : DEFAULT_SETTINGS.startTime),
    write: (v) => v,
  },
  endTime: {
    key: "endTime",
    read: (raw) => (raw && TIME.test(raw) ? raw : DEFAULT_SETTINGS.endTime),
    write: (v) => v,
  },
  workdays: { key: "workdays", read: (raw) => parseWorkdays(raw), write: (v) => serializeWorkdays(v) },
  manualStart: {
    key: "doneatManualStart",
    read: (raw) => Number.isSafeInteger(Number(raw)) && Number(raw) > 0 ? Number(raw) : 0,
    write: String,
  },
  lunch: bool("doneatLunch", false),
  lunchStart: {
    key: "doneatLunchStart",
    read: (raw) => raw && TIME.test(raw) ? raw : DEFAULT_SETTINGS.lunchStart,
    write: String,
  },
  lunchMinutes: {
    key: "doneatLunchMinutes",
    read: (raw) => [15, 30, 45, 60, 90, 120].includes(Number(raw)) ? Number(raw) : 60,
    write: String,
  },
  reminder: bool("reminder", false),
  showSalary: bool("showSalary", false),
  salaryType: {
    key: "salaryType",
    read: (raw) => (raw === "daily" ? "daily" : "monthly"),
    write: (v) => v,
  },
  salaryAmount: { key: "salaryAmount", read: (raw) => raw ?? "", write: (v) => v },
  monthlyWorkingDays: {
    key: "monthlyWorkingDays",
    read: (raw) => validMonthlyWorkingDays(raw) ?? DEFAULT_SETTINGS.monthlyWorkingDays,
    write: (v) => v,
  },
  dailySalaryBasis: {
    key: "dailySalaryBasis",
    read: (raw) => (raw === "scheduledMonth" ? "scheduledMonth" : "fixed"),
    write: (v) => v,
  },
  overtimePayMultiplier: {
    key: "overtimePayMultiplier",
    read: (raw) => normalizeOvertimePayMultiplier(Number(raw ?? "1")),
    write: (v) => String(v),
  },
  hideEarnings: bool("hideEarnings", false),
  theme: {
    key: "theme",
    // Classic's cyberpunk and sunset themes are not part of 4.0.
    read: (raw) => (raw === "light" || raw === "dark" ? raw : "auto"),
    write: (v) => v,
  },
  setupComplete: bool("doneatSetupComplete", false),
};

export const settingKeys = Object.keys(codecs) as (keyof Settings)[];

export function readSettings(storage: Pick<Storage, "getItem">): Settings {
  const out = { ...DEFAULT_SETTINGS };
  for (const name of settingKeys) {
    let raw: string | null = null;
    try {
      raw = storage.getItem(codecs[name].key);
    } catch {
      raw = null;
    }
    (out as Record<string, unknown>)[name] = codecs[name].read(raw);
  }
  return out;
}

/** The setting a localStorage key belongs to, if any. */
export function settingForKey(key: string | null): keyof Settings | null {
  if (key === null) return null;
  return settingKeys.find((name) => codecs[name].key === key) ?? null;
}
