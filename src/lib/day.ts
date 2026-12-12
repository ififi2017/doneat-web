import {
  buildShiftTimeline,
  calculateTimelinePayRatio,
  findNextShiftTimeline,
  getActiveBreakEndAtMs,
  getPlannedShiftDurationMs,
  getShiftElapsedMs,
  getShiftStartAtMs,
  isScheduledWorkday,
  type ShiftTimeline,
} from "@/lib/countdown";
import type { Settings } from "./settings";
import { dailySalary, plannedShift } from "./countdown-view";

export function clockValue(at: number) {
  const date = new Date(at);
  return [date.getHours(), date.getMinutes()].map(n => String(n).padStart(2, "0")).join(":");
}

export function nextWorkday(s: Settings, at: number) {
  const next = findNextShiftTimeline({ startTime: s.startTime, endTime: s.endTime, workdays: s.workdays, afterMs: at });
  return next && getShiftStartAtMs(next);
}

// A preview runs on the planned shift. It never restarts a shift, changes
// the stored clock or advances notifications, overtime or the daily celebration.
export function atLevel(shift: ShiftTimeline, level: number) {
  let work = Math.round(Math.max(0, Math.min(level, 1)) * getPlannedShiftDurationMs(shift) / 60000) * 60000;
  for (const { startAtMs, endAtMs } of shift.segments) {
    if (work <= endAtMs - startAtMs) return Math.min(shift.plannedEndAtMs, startAtMs + work);
    work -= endAtMs - startAtMs;
  }
  return shift.plannedEndAtMs;
}

export function previewAt(shift: ShiftTimeline, s: Settings, time: number) {
  const at = Math.max(getShiftStartAtMs(shift), Math.min(shift.plannedEndAtMs, time));
  const duration = getPlannedShiftDurationMs(shift);
  const elapsed = getShiftElapsedMs(shift, at);
  const salary = s.hideEarnings ? null : dailySalary(s, getShiftStartAtMs(shift));
  return {
    at, elapsed, fill: elapsed / duration, remaining: duration - elapsed,
    earned: salary === null ? null : salary * calculateTimelinePayRatio(shift, at, 1),
    breakEnd: at < shift.plannedEndAtMs ? getActiveBreakEndAtMs(shift, at) : null,
  };
}

export type TimePreview = ReturnType<typeof previewAt>;

export function hourTicks(shift: ShiftTimeline) {
  const first = new Date(getShiftStartAtMs(shift));
  first.setMinutes(0, 0, 0);
  const ticks = [];
  let previous = -1;
  for (let at = first.getTime() + 3600000; at < shift.plannedEndAtMs; at += 3600000) {
    const level = getShiftElapsedMs(shift, at) / getPlannedShiftDurationMs(shift);
    // A break has a single level. Keep one label instead of stacking hours.
    if (level === previous) continue;
    ticks.push({ level, at });
    previous = level;
  }
  return ticks;
}

/** Resolve by the day the shift starts on, including Friday nights on Saturday. */
export function scheduleAt(s: Settings, at: number) {
  const regular = plannedShift(s, at);
  const scheduled = (shift: ShiftTimeline) => isScheduledWorkday(new Date(getShiftStartAtMs(shift)), s.workdays);
  // A completed night shift can still be on screen the following morning.
  // Don't show an unscheduled one in place of today's upcoming workday.
  const candidate = !scheduled(regular) && regular.plannedEndAtMs <= at
    ? buildShiftTimeline(s.startTime, s.endTime, new Date(at), s.lunch
      ? { breakStartTime: s.lunchStart, breakDurationMinutes: s.lunchMinutes } : {})
    : regular;
  if (s.manualStart && s.manualStart <= at && at - s.manualStart < 26 * 3600000) {
    const start = clockValue(s.manualStart);
    // Starting after today's clock-off uses a regular-length shift.
    const end = (start > s.endTime && s.startTime < s.endTime) || start === s.endTime
      ? clockValue(s.manualStart + regular.plannedEndAtMs - getShiftStartAtMs(regular))
      : s.endTime;
    const manual = plannedShift({ ...s, startTime: start, endTime: end }, s.manualStart);
    const sameDay = new Date(s.manualStart).toDateString() === new Date(at).toDateString();
    if ((sameDay && !scheduled(candidate)) || (at < manual.plannedEndAtMs && (!scheduled(candidate) || at < getShiftStartAtMs(candidate)))) {
      return { shift: manual, manual: true, rest: false };
    }
  }
  return { shift: candidate, manual: false, rest: !scheduled(candidate) };
}
