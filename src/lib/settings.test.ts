import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS, readSettings, settingForKey } from "./settings";

const storage = (values: Record<string, string>) => ({ getItem: (k: string) => values[k] ?? null });

describe("readSettings", () => {
  it("uses classic defaults for an empty browser", () => {
    expect(readSettings(storage({}))).toEqual(DEFAULT_SETTINGS);
  });

  it("parses stored values like classic", () => {
    const s = readSettings(
      storage({
        startTime: "22:00",
        endTime: "06:00",
        workdays: "6,0,1",
        reminder: "true",
        showSalary: "true",
        salaryType: "daily",
        salaryAmount: "800",
        monthlyWorkingDays: "22",
        dailySalaryBasis: "scheduledMonth",
        overtimePayMultiplier: "1.5",
        hideEarnings: "true",
        theme: "dark",
      }),
    );
    expect(s).toMatchObject({
      startTime: "22:00",
      endTime: "06:00",
      workdays: [0, 1, 6],
      reminder: true,
      showSalary: true,
      salaryType: "daily",
      salaryAmount: "800",
      monthlyWorkingDays: "22",
      dailySalaryBasis: "scheduledMonth",
      overtimePayMultiplier: 1.5,
      hideEarnings: true,
      theme: "dark",
    });
  });

  it("falls back on invalid values", () => {
    const s = readSettings(
      storage({ monthlyWorkingDays: "40", overtimePayMultiplier: "9", theme: "cyberpunk", workdays: "", startTime: "9" }),
    );
    expect(s.monthlyWorkingDays).toBe("21.75");
    expect(s.overtimePayMultiplier).toBe(1);
    expect(s.theme).toBe("auto");
    expect(s.workdays).toEqual([]);
    expect(s.startTime).toBe("09:00");
  });

  it("maps storage keys back to settings", () => {
    expect(settingForKey("doneatSetupComplete")).toBe("setupComplete");
    expect(settingForKey("salaryAmount")).toBe("salaryAmount");
    expect(settingForKey("other")).toBeNull();
  });
});
