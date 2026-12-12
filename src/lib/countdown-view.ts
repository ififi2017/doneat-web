import {
  getActiveBreakEndAtMs,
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
  overtimeElapsedMs,
  type ShiftTimeline,
} from "@/lib/countdown";
import { webOvertimePresentation } from "@/lib/web-overtime-presentation";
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
 * `getDailySalary`, `summaryRows`). The optional break is a gap between work segments, in local time.
 */

export type StartResult =
  | { kind: "sameTime" }
  | { kind: "before"; startAtMs: number }
  | { kind: "running"; shift: ShiftTimeline; reminderAlreadyDue: boolean };

type Hours = Pick<Settings, "startTime" | "endTime"> & Partial<Pick<Settings, "lunch" | "lunchStart" | "lunchMinutes">>;

export function plannedShift(s: Hours, nowMs: number) {
  return buildWebCountdownStartShift(s.startTime, s.endTime, new Date(nowMs), s.lunch
    ? { breakStartTime: s.lunchStart, breakDurationMinutes: s.lunchMinutes }
    : {});
}

/** Classic `handleStart`: same start and end is refused; a later start waits. */
export function startShift(settings: Hours, nowMs: number): StartResult {
  if (settings.startTime === settings.endTime) return { kind: "sameTime" };
  const shift = plannedShift(settings, nowMs);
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
  breakEnd: number | null;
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
  /** The pay multiple in force: this overtime's own, else the default. */
  overtimeMultiplier: number;
  /** Present once the shift has overtime (classic's overtime info line). */
  overtime: OvertimeInfo | null;
  /** Presentation (iOS 4.0 `FillLevel`): water from the bottom, 0–1. */
  fill: number;
  /** Overtime poured in from the top, 0–1; 0.3–0.6 while in overtime. */
  overflow: number;
}

export interface OvertimeInfo {
  elapsedMs: number;
  /** Daily pay spread over every hour worked, when pay is set and shown. */
  unpaidHourlyRate: number | null;
  unpaidRateDecreasePercent: number | null;
}

/** iOS 4.0 keeps overtime between these, so text above the fold stays on it. */
export const OVERFLOW_FLOOR = 0.3;
export const OVERFLOW_CEILING = 0.6;

const pad2 = (n: number) => String(n).padStart(2, "0");

/**
 * `sessionMultiplier` is the pay multiple chosen for this overtime, if any;
 * classic uses it only while the shift has overtime.
 */
export function nowView(
  s: Settings,
  shift: ShiftTimeline,
  nowMs: number,
  sessionMultiplier: number | null = null,
): NowView {
  const overtimeMultiplier = shift.overtimeEndAtMs ? (sessionMultiplier ?? s.overtimePayMultiplier) : s.overtimePayMultiplier;
  const remainingMs = getShiftRemainingMs(shift, nowMs);
  const done = remainingMs <= 0;
  // Whole seconds rounded up, as DoneAt 4.0 on iPhone shows them: the last
  // second reads 0:00:01 and 0:00:00 arrives with the full day.
  const left = Math.ceil(remainingMs / 1000);
  const hours = Math.floor(left / 3600);
  const minutes = Math.floor((left % 3600) / 60);
  const seconds = left % 60;
  const durationMs = getShiftDurationMs(shift);
  const hoursText = durationMs / 3_600_000 >= 10 ? pad2(hours) : String(hours);
  // Classic sets progress to exactly 100 once the shift is over.
  const progress = done ? 100 : calculateTimelineProgress(shift, nowMs);
  const bounded = Math.min(100, Math.max(0, progress));
  const progressText = (Math.floor(bounded * 10) / 10).toFixed(1);

  const daily = dailySalary(s, getShiftStartAtMs(shift));
  const payRatio = calculateTimelinePayRatio(shift, nowMs, overtimeMultiplier);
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
    breakEnd: getActiveBreakEndAtMs(shift, nowMs),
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
    overtimeMultiplier,
    overtime: overtimeInfo(shift, nowMs, daily, s.hideEarnings),
    ...fillLevels(shift, nowMs, done),
  };
}

function overtimeInfo(shift: ShiftTimeline, nowMs: number, daily: number | null, hide: boolean): OvertimeInfo | null {
  const p = webOvertimePresentation(shift, nowMs, daily, hide);
  return p
    ? { elapsedMs: p.elapsedOvertimeMs, unpaidHourlyRate: p.unpaidHourlyRate, unpaidRateDecreasePercent: p.unpaidRateDecreasePercent }
    : null;
}

/**
 * How the screen fills (iOS 4.0 `FillLevel`). Progress here is elapsed over
 * the planned time, so the water is full at the planned clock-off; overtime
 * then pours in from the top. A finished day is full.
 */
function fillLevels(shift: ShiftTimeline, nowMs: number, done: boolean): { fill: number; overflow: number } {
  const planned = getPlannedShiftDurationMs(shift);
  const ratio = planned > 0 ? getShiftElapsedMs(shift, nowMs) / planned : 0;
  const inOvertime = !done && overtimeElapsedMs(shift, nowMs) > 0;
  if (inOvertime) {
    return { fill: 1, overflow: Math.min(Math.max(ratio - 1, OVERFLOW_FLOOR), OVERFLOW_CEILING) };
  }
  return { fill: done ? 1 : Math.min(Math.max(ratio, 0), 1), overflow: 0 };
}

/** Whether this tick should send the 15-minute reminder (classic rule). */
export function reminderDue(s: Settings, shift: ShiftTimeline, nowMs: number, alreadyFired: boolean): boolean {
  if (getShiftRemainingMs(shift, nowMs) <= 0) return false;
  return shouldSendWebReminder({ enabled: s.reminder, alreadyFired, endAtMs: getShiftEndAtMs(shift), nowMs });
}
