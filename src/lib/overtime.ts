import { extendShiftWithOvertime, getShiftEndAtMs, resolveOvertimeEndAtMs, suggestOvertimeEndAtMs, type ShiftTimeline } from "@/lib/countdown";
import {
  existingOvertimeRestMinutes,
  nearestOvertimeDuration,
  overtimeDurationChoices,
  overtimeMinimumEndMs,
  overtimePayChoice,
  overtimePayChoiceMultiplier,
  overtimeStartForSession,
  overtimeStartMs,
  withoutOvertime,
} from "@/lib/overtime-sheet-plan";

/**
 * The overtime drawer's state and its two rules, as classic's overtime
 * dialog (`openOvertimeDialog`, `overtimeCandidateEndAtMs`,
 * `confirmOvertime` in classic `components/off-work-countdown.tsx`).
 */
export interface OvertimeDraft {
  entry: "until" | "duration";
  /** "HH:mm", for "until". */
  endTime: string;
  durationMinutes: number;
  restMinutes: number;
  /** "1", "1.5", "2", "3", "custom" or "unpaid". */
  payChoice: string;
  payCustom: string;
  /** Whether the shift already had overtime (Save instead of Start). */
  adjusts: boolean;
}

const pad2 = (n: number) => String(n).padStart(2, "0");
const clockOf = (ms: number) => {
  const d = new Date(ms);
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
};

/** Opens with the overtime the shift already has, or a suggestion. */
export function openOvertimeDraft(shift: ShiftTimeline, nowMs: number, multiplier: number): OvertimeDraft {
  const rest = existingOvertimeRestMinutes(shift);
  const choices = overtimeDurationChoices(shift.plannedEndAtMs, rest, nowMs);
  const payChoice = overtimePayChoice(multiplier);
  return {
    entry: "until",
    endTime: clockOf(suggestOvertimeEndAtMs(shift, nowMs)),
    durationMinutes: nearestOvertimeDuration(choices, overtimeStartMs(shift.plannedEndAtMs, rest), getShiftEndAtMs(shift)),
    restMinutes: rest,
    payChoice,
    payCustom: String(multiplier > 0 && payChoice === "custom" ? multiplier : 1.2),
    adjusts: Boolean(shift.overtimeEndAtMs),
  };
}

/** The end the draft names, or null while it is not valid. */
export function overtimeCandidateEnd(shift: ShiftTimeline, draft: OvertimeDraft, nowMs: number): number | null {
  const minimum = overtimeMinimumEndMs(shift.plannedEndAtMs, draft.restMinutes, nowMs);
  const end =
    draft.entry === "duration"
      ? overtimeStartMs(shift.plannedEndAtMs, draft.restMinutes) + draft.durationMinutes * 60_000
      : resolveOvertimeEndAtMs(shift, draft.endTime, nowMs);
  return end !== null && end >= minimum && end > shift.plannedEndAtMs ? end : null;
}

/** Switching to "duration" keeps the length nearest the current end. */
export function switchEntry(shift: ShiftTimeline, draft: OvertimeDraft, entry: OvertimeDraft["entry"], nowMs: number): OvertimeDraft {
  if (entry === draft.entry) return draft;
  if (entry === "until") return { ...draft, entry };
  const current = overtimeCandidateEnd(shift, draft, nowMs) ?? getShiftEndAtMs(shift);
  const choices = overtimeDurationChoices(shift.plannedEndAtMs, draft.restMinutes, nowMs);
  return {
    ...draft,
    entry,
    durationMinutes: nearestOvertimeDuration(choices, overtimeStartMs(shift.plannedEndAtMs, draft.restMinutes), current),
  };
}

/** The shift with the draft's overtime and its pay multiple, or null. */
export function confirmOvertime(
  shift: ShiftTimeline,
  draft: OvertimeDraft,
  nowMs: number,
): { shift: ShiftTimeline; multiplier: number } | null {
  const end = overtimeCandidateEnd(shift, draft, nowMs);
  if (end === null) return null;
  const extended = extendShiftWithOvertime(withoutOvertime(shift), end, overtimeStartForSession(shift.plannedEndAtMs, draft.restMinutes));
  if (extended.overtimeEndAtMs === null) return null;
  return { shift: extended, multiplier: overtimePayChoiceMultiplier(draft.payChoice, draft.payCustom) };
}

/** The shift with its overtime taken off again. */
export function removeOvertime(shift: ShiftTimeline): ShiftTimeline {
  return withoutOvertime(shift);
}

