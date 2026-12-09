import { describe, expect, it } from "vitest";
import { nowView, startShift } from "./countdown-view";
import { confirmOvertime, openOvertimeDraft, overtimeCandidateEnd, removeOvertime, switchEntry } from "./overtime";
import { DEFAULT_SETTINGS, type Settings } from "./settings";

/** Hand-worked overtime scenarios (Asia/Taipei), as in countdown-view.test.ts. */
const at = (iso: string) => new Date(iso).getTime();
const s: Settings = { ...DEFAULT_SETTINGS, setupComplete: true, showSalary: true, salaryAmount: "30000" };
const DAILY = 30000 / 21.75;
const WED_1700 = at("2026-12-09T17:00:00+08:00");
const WED_1930 = at("2026-12-09T19:30:00+08:00");

function shiftAt(nowMs: number) {
  const r = startShift(s, nowMs);
  if (r.kind !== "running") throw new Error(r.kind);
  return r.shift;
}

function add(draft: Partial<ReturnType<typeof openOvertimeDraft>>, nowMs = WED_1700) {
  const shift = shiftAt(nowMs);
  const base = openOvertimeDraft(shift, nowMs, s.overtimePayMultiplier);
  const done = confirmOvertime(shift, { ...base, ...draft }, nowMs);
  if (!done) throw new Error("overtime refused");
  return done;
}

describe("opening the drawer", () => {
  it("suggests an hour after the planned end, on the quarter hour", () => {
    const d = openOvertimeDraft(shiftAt(WED_1700), WED_1700, 1);
    expect(d).toMatchObject({ entry: "until", endTime: "19:00", restMinutes: 0, payChoice: "1", adjusts: false });
  });

  it("reopens with the overtime's own end, rest and pay", () => {
    const { shift, multiplier } = add({ endTime: "20:00", restMinutes: 30, payChoice: "1.5" });
    const d = openOvertimeDraft(shift, WED_1700, multiplier);
    expect(d).toMatchObject({ endTime: "20:00", restMinutes: 30, payChoice: "1.5", adjusts: true });
  });
});

describe("until 20:00 at 1.5×, seen at 19:30", () => {
  const { shift, multiplier } = add({ endTime: "20:00", payChoice: "1.5" });
  const v = nowView(s, shift, WED_1930, multiplier);

  it("counts down to the overtime's end over an 11-hour day", () => {
    expect([v.hours, v.minutes, v.seconds]).toEqual([0, 30, 0]);
    expect(v.hoursText).toBe("00");
    expect(v.progress).toBeCloseTo((10.5 / 11) * 100, 9);
    expect(v.progressText).toBe("95.4");
  });

  it("pays overtime at 1.5×", () => {
    expect(v.overtimeMultiplier).toBe(1.5);
    expect(v.earned).toBeCloseTo(DAILY * (11.25 / 9), 6);
    expect(v.week.days).toBeCloseTo(2 + 10.5 / 11, 9);
    expect(v.week.hours).toBeCloseTo(28.5, 9);
    expect(v.week.earnings).toBeCloseTo(DAILY * (2 + 1.25), 6);
  });

  it("fills the water and pours overtime from the top, at least 30%", () => {
    expect(v.fill).toBe(1);
    expect(v.overflow).toBe(0.3);
    expect(v.overtime?.elapsedMs).toBe(1.5 * 3_600_000);
  });
});

describe("unpaid overtime", () => {
  const { shift, multiplier } = add({ endTime: "20:00", payChoice: "unpaid" });
  const v = nowView(s, shift, WED_1930, multiplier);

  it("keeps today's pay at one day and shows the lower hourly rate", () => {
    expect(multiplier).toBe(0);
    expect(v.earned).toBeCloseTo(DAILY, 6);
    expect(v.overtime?.unpaidHourlyRate).toBeCloseTo(DAILY / 10.5, 6);
    expect(v.overtime?.unpaidRateDecreasePercent).toBeCloseTo((1 - 9 / 10.5) * 100, 6);
  });
});

describe("a 30-minute break first", () => {
  it("leaves the break out of the time worked", () => {
    const { shift, multiplier } = add({ endTime: "20:00", restMinutes: 30 });
    expect(shift.segments).toHaveLength(2);
    const v = nowView(s, shift, WED_1930, multiplier);
    expect([v.hours, v.minutes]).toEqual([0, 30]);
    expect(v.workedMs).toBe(10 * 3_600_000);
  });
});

describe("choices that are refused", () => {
  const shift = shiftAt(WED_1930);
  const base = openOvertimeDraft(shift, WED_1930, 1);

  it("an end already past", () => {
    expect(overtimeCandidateEnd(shift, { ...base, endTime: "19:00" }, WED_1930)).toBeNull();
  });

  it("an earlier clock time means the next day, as classic", () => {
    expect(overtimeCandidateEnd(shift, { ...base, endTime: "01:00" }, WED_1930)).toBe(at("2026-12-10T01:00:00+08:00"));
  });

  it("switching to a length keeps the nearest one", () => {
    const d = switchEntry(shift, { ...base, endTime: "21:00" }, "duration", WED_1930);
    expect(d.durationMinutes).toBe(180);
    expect(overtimeCandidateEnd(shift, d, WED_1930)).toBe(at("2026-12-09T21:00:00+08:00"));
  });
});

describe("removing overtime", () => {
  it("returns the planned shift", () => {
    const { shift } = add({ endTime: "20:00", restMinutes: 30 });
    expect(removeOvertime(shift)).toEqual(shiftAt(WED_1700));
  });
});
