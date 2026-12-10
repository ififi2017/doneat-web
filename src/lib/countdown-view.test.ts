import { describe, expect, it } from "vitest";
import { nowView, reminderDue, startShift } from "./countdown-view";
import { DEFAULT_SETTINGS, type Settings } from "./settings";

/**
 * M2 parity scenarios. Expected values are worked out by hand (plain
 * arithmetic over the calendar), not with the shared rules, and match what
 * the classic Web app shows for the same settings and moment. Times are
 * Asia/Taipei (set in vite.config.ts).
 */
const at = (iso: string) => new Date(iso).getTime();
const WED_1542 = at("2026-12-09T15:42:02+08:00");
const RATIO = (6 * 3600 + 42 * 60 + 2) / (9 * 3600);

const base: Settings = { ...DEFAULT_SETTINGS, setupComplete: true };
const monthly: Settings = { ...base, showSalary: true, salaryType: "monthly", salaryAmount: "30000" };

function running(s: Settings, nowMs: number) {
  const r = startShift(s, nowMs);
  if (r.kind !== "running") throw new Error(`expected running, got ${r.kind}`);
  return r;
}

describe("day shift, monthly pay (9:00–18:00, Mon–Fri, 30000 ÷ 21.75)", () => {
  const { shift } = running(monthly, WED_1542);
  const v = nowView(monthly, shift, WED_1542);

  it("remaining time and progress", () => {
    expect([v.hours, v.minutes, v.seconds]).toEqual([2, 17, 58]);
    expect(v.hoursText).toBe("2");
    expect(v.progress).toBeCloseTo(74.45061728395062, 9);
    expect(v.progressText).toBe("74.4");
    expect(v.done).toBe(false);
  });

  it("earned today", () => {
    expect(v.earned).toBeCloseTo(1026.9050659855259, 6);
    expect(v.earned!.toFixed(2)).toBe("1026.91");
  });

  it("this week and this year", () => {
    expect(v.week.days).toBeCloseTo(2.744506172839506, 9);
    expect(v.week.hours).toBeCloseTo(24.700555555555553, 9);
    expect(v.week.earnings).toBeCloseTo(3785.525755640698, 6);
    expect(v.year.days).toBeCloseTo(244.7445061728395, 9);
    expect(v.year.hours).toBeCloseTo(2202.7005555555556, 9);
    expect(v.year.earnings).toBeCloseTo(337578.6292039166, 4);
  });
});

describe("monthly pay by monthly schedule (December has 23 weekdays)", () => {
  const s: Settings = { ...monthly, dailySalaryBasis: "scheduledMonth" };
  const { shift } = running(s, WED_1542);
  const v = nowView(s, shift, WED_1542);

  it("divides by the month's own workdays", () => {
    expect(v.earned).toBeCloseTo((30000 / 23) * RATIO, 6);
    expect(v.week.earnings).toBeCloseTo(3579.7906602254425, 6);
    expect(v.year.earnings).toBeCloseTo(338797.1819645733, 4);
  });
});

describe("daily pay (800)", () => {
  const s: Settings = { ...base, showSalary: true, salaryType: "daily", salaryAmount: "800" };
  const { shift } = running(s, WED_1542);
  const v = nowView(s, shift, WED_1542);

  it("earns the day's ratio", () => {
    expect(v.earned).toBeCloseTo(595.604938271605, 6);
    expect(v.week.earnings).toBeCloseTo(2195.604938271605, 6);
  });
});

describe("pay off", () => {
  it("shows no amounts", () => {
    const { shift } = running(base, WED_1542);
    const v = nowView(base, shift, WED_1542);
    expect(v.earned).toBeNull();
    expect(v.week.earnings).toBeNull();
    expect(v.year.earnings).toBeNull();
  });
});

describe("overnight shift (22:00–06:00), Thursday 02:00", () => {
  const s: Settings = { ...base, startTime: "22:00", endTime: "06:00" };
  const now = at("2026-12-10T02:00:00+08:00");
  const { shift } = running(s, now);
  const v = nowView(s, shift, now);

  it("belongs to Wednesday and is half done", () => {
    expect([v.hours, v.minutes, v.seconds]).toEqual([4, 0, 0]);
    expect(v.progress).toBe(50);
    expect(v.week.days).toBeCloseTo(2.5, 9);
    expect(v.week.hours).toBeCloseTo(2 * 8 + 4, 9);
  });

  it("is shown as done after 06:00 the same morning", () => {
    const later = at("2026-12-10T07:00:00+08:00");
    const r = running(s, later);
    expect(nowView(s, r.shift, later).done).toBe(true);
  });
});

describe("start checks", () => {
  it("refuses the same start and end", () => {
    expect(startShift({ startTime: "09:00", endTime: "09:00" }, WED_1542).kind).toBe("sameTime");
  });

  it("waits when work has not started", () => {
    const r = startShift(base, at("2026-12-09T07:30:00+08:00"));
    expect(r).toEqual({ kind: "before", startAtMs: at("2026-12-09T09:00:00+08:00") });
  });

  it("is done, with the whole day earned, after the end", () => {
    const now = at("2026-12-09T19:00:00+08:00");
    const v = nowView(monthly, running(monthly, now).shift, now);
    expect(v.done).toBe(true);
    expect(v.progress).toBe(100);
    expect(v.progressText).toBe("100.0");
    expect(v.earned).toBeCloseTo(30000 / 21.75, 6);
  });
});

describe("15-minute reminder", () => {
  const s: Settings = { ...base, reminder: true };

  it("counts a run started inside the last 15 minutes as reminded", () => {
    expect(running(s, at("2026-12-09T17:50:00+08:00")).reminderAlreadyDue).toBe(true);
    expect(running(s, WED_1542).reminderAlreadyDue).toBe(false);
  });

  it("fires once 15 minutes remain", () => {
    const { shift } = running(s, WED_1542);
    expect(reminderDue(s, shift, at("2026-12-09T17:44:59+08:00"), false)).toBe(false);
    expect(reminderDue(s, shift, at("2026-12-09T17:45:00+08:00"), false)).toBe(true);
    expect(reminderDue(s, shift, at("2026-12-09T17:46:00+08:00"), true)).toBe(false);
    expect(reminderDue({ ...s, reminder: false }, shift, at("2026-12-09T17:46:00+08:00"), false)).toBe(false);
  });
});

describe("long shifts", () => {
  it("pad hours to two digits", () => {
    const s: Settings = { ...base, startTime: "08:00", endTime: "20:00" };
    const v = nowView(s, running(s, WED_1542).shift, WED_1542);
    expect(v.hoursText).toBe("04");
  });
});

describe("the last second rounds up, as DoneAt 4.0 on iPhone shows it", () => {
  const start = at("2026-12-09T09:00:00+08:00");
  const { shift } = running(base, start);
  const view = (iso: string) => nowView(base, shift, at(iso));

  it("reads 0:00:01 until the end, and 0:00:00 only when the day is full", () => {
    const last = view("2026-12-09T17:59:59.020+08:00");
    expect([last.hours, last.minutes, last.seconds, last.done]).toEqual([0, 0, 1, false]);
    const mid = view("2026-12-09T17:59:58.500+08:00");
    expect([mid.minutes, mid.seconds]).toEqual([0, 2]);
    const end = view("2026-12-09T18:00:00.000+08:00");
    expect([end.hours, end.minutes, end.seconds, end.done]).toEqual([0, 0, 0, true]);
  });
});
