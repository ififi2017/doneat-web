import { describe, expect, it } from "vitest";
import { getShiftStartAtMs } from "@/lib/countdown";
import { nowView } from "./countdown-view";
import { atLevel, clockValue, hourTicks, nextWorkday, previewAt, scheduleAt } from "./day";
import { DEFAULT_SETTINGS as settings } from "./settings";

function at(day: number, time: string) {
  const [hour, minute] = time.split(":").map(Number);
  return new Date(2026, 11, day, hour, minute).getTime();
}
const paid = { ...settings, lunch: true, showSalary: true, salaryAmount: "800", salaryType: "daily" as const };

describe("water level with a 12:00–13:00 break", () => {
  const { shift } = scheduleAt(paid, at(9, "15:42"));

  it("freezes work, income and remaining work while lunch counts down", () => {
    for (const t of ["12:00", "12:12", "12:59"]) {
      expect(nowView(paid, shift, at(9, t))).toMatchObject({
        earned: 300, workedMs: 10800000, remainingMs: 18000000, fill: .375, breakEnd: at(9, "13:00"),
      });
    }
    const after = nowView(paid, shift, at(9, "13:01"));
    expect(after.breakEnd).toBeNull();
    expect(after.earned).toBeGreaterThan(300);
  });

  it("maps the level to effective minutes without double hour marks", () => {
    expect([-.1, .375, .5, .7125, 1.2].map(value => clockValue(atLevel(shift, value))))
      .toEqual(["09:00", "12:00", "14:00", "15:42", "18:00"]);
    const ticks = hourTicks(shift);
    expect(new Set(ticks.map(tick => tick.level)).size).toBe(ticks.length);
  });

  it("previews the live result, respecting the privacy switch", () => {
    const time = at(9, "15:42");
    const now = nowView(paid, shift, time);
    expect(previewAt(shift, paid, time)).toMatchObject({ remaining: now.remainingMs, earned: now.earned, fill: now.fill });
    expect(previewAt(shift, { ...paid, hideEarnings: true }, time).earned).toBeNull();
  });

  it("ignores an out-of-range break", () => {
    expect(scheduleAt({ ...paid, lunchStart: "17:30" }, at(9, "15:42")).shift.segments).toHaveLength(1);
  });
});

describe("weekends and manual runs", () => {
  const saturday = at(12, "14:15");
  it("finds Monday or no shift when all weekdays are off", () => {
    expect(scheduleAt(settings, saturday).rest).toBe(true);
    expect(nextWorkday(settings, saturday)).toBe(at(14, "09:00"));
    expect(nextWorkday({ ...settings, workdays: [] }, saturday)).toBeNull();
  });

  it("runs from now once, without changing the weekly schedule", () => {
    const s = { ...settings, manualStart: saturday };
    const run = scheduleAt(s, saturday);
    expect(run.manual).toBe(true);
    expect(getShiftStartAtMs(run.shift)).toBe(saturday);
    expect(run.shift.plannedEndAtMs).toBe(at(12, "18:00"));
    expect(scheduleAt(s, at(13, "10:00")).rest).toBe(true);
    expect(scheduleAt(s, at(14, "09:00")).manual).toBe(false);
  });

  it("keeps Friday's overnight shift on Saturday and skips Sunday night's absent shift", () => {
    const nights = { ...settings, startTime: "22:00", endTime: "06:00" };
    expect(scheduleAt(nights, at(12, "02:00")).rest).toBe(false);
    expect(scheduleAt(nights, at(12, "23:00")).rest).toBe(true);
    expect(getShiftStartAtMs(scheduleAt(nights, at(14, "12:00")).shift)).toBe(at(14, "22:00"));
  });
});
