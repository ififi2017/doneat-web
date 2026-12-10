import { describe, expect, it } from "vitest";
import { classicShift, workdayList } from "./bridge";

describe("a shift from the classic site", () => {
  it("is read only from a classic link", () => {
    expect(classicShift("?s=0900-1830&from=classic")).toEqual({ start: "09:00", end: "18:30" });
    expect(classicShift("?s=0900-1830&from=share")).toBeNull();
    expect(classicShift("?s=0900-1830")).toBeNull();
    expect(classicShift("?s=2500-1800&from=classic")).toBeNull();
    expect(classicShift("?from=classic")).toBeNull();
  });

  it("ignores anything but the hours", () => {
    expect(classicShift("?s=0900-1800&from=classic&salary=50000")).toEqual({ start: "09:00", end: "18:00" });
  });
});

describe("workday names", () => {
  it("start on Monday", () => {
    expect(workdayList("en", [0, 1, 6])).toBe("Mon, Sat, Sun");
    expect(workdayList("en", [1, 2, 3, 4, 5])).toBe("Mon, Tue, Wed, Thu, Fri");
  });
});
