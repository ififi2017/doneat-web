import { describe, expect, it } from "vitest";
import { pickLocale } from "./locale";

describe("pickLocale", () => {
  it.each([
    [null, "en"],
    ["", "en"],
    ["*", "en"],
    ["en-US,en;q=0.9", "en"],
    ["zh-TW,zh;q=0.9", "zh-TW"],
    ["zh-tw", "zh-TW"],
    ["zh-MO", "zh-HK"],
    ["zh-Hant-HK", "zh-HK"],
    ["zh-HK", "zh-HK"],
    ["zh-Hans-CN", "zh-CN"],
    ["zh", "zh-CN"],
    ["pt-BR,pt;q=0.8", "pt"],
    ["hi", "hi-IN"],
    ["mr-IN", "mr-IN"],
    ["ar-EG", "ar"],
    ["nl-NL,de;q=0.7", "de"],
    ["fr;q=0.3,ja;q=0.9", "ja"],
    ["ko;q=0,es", "es"],
    ["xx-YY", "en"],
  ])("%s → %s", (header, expected) => {
    expect(pickLocale(header)).toBe(expected);
  });
});
