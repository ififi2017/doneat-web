import {
  DEFAULT_MONTHLY_WORKING_DAYS,
  calculateTimelinePayRatio,
  calculateTimelineProgress,
  getDailySalary,
  getPlannedShiftDurationMs,
  getShiftBounds,
  getShiftDurationMs,
  getShiftElapsedMs,
  getShiftEndAtMs,
  getShiftRemainingMs,
  getShiftStartAtMs,
  isScheduledWorkday,
  type ShiftTimeline,
} from "@/lib/countdown";
import {
  countScheduledWorkdaysInMonth,
  dailySalaryInMonth,
  startOfWeek,
  startOfYear,
  summarize,
  type MonthBasisSalary,
  type PeriodSummary,
} from "@/lib/summary";
import { buildWebCountdownStartShift } from "@/lib/web-countdown-start";
import { isWithinWebReminderLead, shouldSendWebReminder } from "@/lib/web-reminder";
import type { Settings } from "./settings";

/**
 * Every number the countdown shows, derived from settings, the shift and the
 * time exactly the way the classic Web app does it (classic
 * `components/off-work-countdown.tsx`: `handleStart`, `updateCountdown`,
 * `getDailySalary`, `summaryRows`). Web shifts are a single segment: no
 * lunch break, no micro-breaks, local time zone.
 */

export type StartResult =
  | { kind: "sameTime" }
  | { kind: "before"; startAtMs: number }
  | { kind: "running"; shift: ShiftTimeline; reminderAlreadyDue: boolean };

/** Classic `handleStart`: same start and end is refused; a later start waits. */
export function startShift(settings: Pick<Settings, "startTime" | "endTime">, nowMs: number): StartResult {
  if (settings.startTime === settings.endTime) return { kind: "sameTime" };
  const shift = buildWebCountdownStartShift(settings.startTime, settings.endTime, new Date(nowMs), {
    extendedSchedule: undefined,
  });
  const startAtMs = getShiftStartAtMs(shift);
  if (startAtMs > nowMs) return { kind: "before", startAtMs };
  // A run that begins inside the last 15 minutes counts as already reminded.
  return { kind: "running", shift, reminderAlreadyDue: isWithinWebReminderLead(getShiftEndAtMs(shift), nowMs) };
}

function workingDaysNumber(raw: string): number | undefined {
  return raw.trim() ? Number(raw) : undefined;
}

export function monthBasisSalary(s: Settings): MonthBasisSalary {
  return {
    amount: s.salaryAmount,
    type: s.salaryType,
    monthlyWorkingDays: workingDaysNumber(s.monthlyWorkingDays) ?? DEFAULT_MONTHLY_WORKING_DAYS,
    annualBonusMonths: 0,
    basis: s.dailySalaryBasis,
  };
}

/** Classic `getDailySalary` wrapper; null when pay is off or not a valid amount. */
export function dailySalary(s: Settings, anchorMs: number): number | null {
  if (!s.showSalary) return null;
  if (s.dailySalaryBasis !== "scheduledMonth" || s.salaryType !== "monthly") {
    return getDailySalary(s.salaryAmount, s.salaryType, workingDaysNumber(s.monthlyWorkingDays));
  }
  return dailySalaryInMonth({ salary: monthBasisSalary(s), anchorMs, workdays: s.workdays, schedule: undefined });
}

/** The count shown next to "By Monthly Schedule": workdays in this month. */
export function scheduledWorkdaysThisMonth(s: Settings, nowMs: number): number {
  return countScheduledWorkdaysInMonth({ anchorMs: nowMs, workdays: s.workdays, schedule: undefined });
}

/** Classic shows "Not a workday today" on the form for a rest day. */
export function isRestDayToday(s: Settings, nowMs: number): boolean {
  const { start } = getShiftBounds(s.startTime, s.endTime, new Date(nowMs), undefined, undefined);
  return !isScheduledWorkday(new Date(start), s.workdays, undefined);
}

export interface NowView {
  done: boolean;
  remainingMs: number;
  /** Remaining time split with floor, as classic. */
  hours: number;
  minutes: number;
  seconds: number;
  /** Classic pads hours to two digits only for shifts of 10 hours or more. */
  hoursText: string;
  /** 0–100, unrounded. */
  progress: number;
  /** Classic's progress label: floored to one decimal. */
  progressText: string;
  endAtMs: number;
  /** Effective time worked so far in this shift. */
  workedMs: number;
  /** Null when pay is off or invalid. */
  earned: number | null;
  week: PeriodSummary;
  year: PeriodSummary;
}

const pad2 = (n: number) => String(n).padStart(2, "0");

export function nowView(s: Settings, shift: ShiftTimeline, nowMs: number): NowView {
  const remainingMs = getShiftRemainingMs(shift, nowMs);
  const done = remainingMs <= 0;
  const hours = Math.floor(remainingMs / 3_600_000);
  const minutes = Math.floor((remainingMs % 3_600_000) / 60_000);
  const seconds = Math.floor((remainingMs % 60_000) / 1000);
  const durationMs = getShiftDurationMs(shift);
  const hoursText = durationMs / 3_600_000 >= 10 ? pad2(hours) : String(hours);
  // Classic sets progress to exactly 100 once the shift is over.
  const progress = done ? 100 : calculateTimelineProgress(shift, nowMs);
  const bounded = Math.min(100, Math.max(0, progress));
  const progressText = (Math.floor(bounded * 10) / 10).toFixed(1);

  const daily = dailySalary(s, getShiftStartAtMs(shift));
  const payRatio = calculateTimelinePayRatio(shift, nowMs, s.overtimePayMultiplier);
  const earned = daily === null ? null : daily * payRatio;

  const asOf = new Date(nowMs);
  const common = {
    asOf,
    workdays: s.workdays,
    schedule: undefined,
    currentShiftStart: new Date(getShiftStartAtMs(shift)),
    currentShiftEnd: new Date(getShiftEndAtMs(shift)),
    plannedDailyHours: getPlannedShiftDurationMs(shift) / 3_600_000,
    todayProgress: progress,
    dailySalary: daily,
    todayEffectiveHours: durationMs / 3_600_000,
    todayPayRatio: payRatio,
    salary: s.showSalary && s.dailySalaryBasis === "scheduledMonth" ? monthBasisSalary(s) : null,
  };

  return {
    done,
    remainingMs,
    hours,
    minutes,
    seconds,
    hoursText,
    progress,
    progressText,
    endAtMs: getShiftEndAtMs(shift),
    workedMs: getShiftElapsedMs(shift, nowMs),
    earned,
    week: summarize({ ...common, periodStart: startOfWeek(asOf) }),
    year: summarize({ ...common, periodStart: startOfYear(asOf) }),
  };
}

/** Whether this tick should send the 15-minute reminder (classic rule). */
export function reminderDue(s: Settings, shift: ShiftTimeline, nowMs: number, alreadyFired: boolean): boolean {
  if (getShiftRemainingMs(shift, nowMs) <= 0) return false;
  return shouldSendWebReminder({ enabled: s.reminder, alreadyFired, endAtMs: getShiftEndAtMs(shift), nowMs });
}
