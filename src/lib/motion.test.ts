import { describe, expect, it } from "vitest";
import { pourDuration, pourTimeAt } from "./motion";

describe("the Fill motion table", () => {
  it("pours faster for a short rise, never past a second", () => {
    expect(pourDuration(0)).toBeCloseTo(0.45);
    expect(pourDuration(0.5)).toBeCloseTo(0.725);
    expect(pourDuration(1)).toBe(1);
  });

  it("finds when the pour passes a height", () => {
    expect(pourTimeAt(0)).toBe(0);
    expect(pourTimeAt(1)).toBe(1);
    // The pour eases in: halfway up comes after a third of the time, before two thirds.
    const half = pourTimeAt(0.5);
    expect(half).toBeGreaterThan(0.33);
    expect(half).toBeLessThan(0.66);
  });
});
