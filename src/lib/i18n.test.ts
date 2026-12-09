import { describe, expect, it } from "vitest";
import { format } from "./i18n";

describe("format", () => {
  it("fills placeholders and keeps unknown ones", () => {
    expect(format("{{a}} and {{ b }} but {{c}}", { a: 1, b: "two" })).toBe("1 and two but {{c}}");
  });
});
