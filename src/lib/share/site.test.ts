import { describe, expect, it } from "vitest";
import { buildShareUrl, parseShareLanding } from "@/lib/share";
import { SHARE_BASE_URL } from "./site";

describe("4.0 share links", () => {
  const url = new URL(buildShareUrl(SHARE_BASE_URL, "image", { start: "09:00", end: "18:00" }));

  it("open the one landing page and carry the shift only", () => {
    expect(url.origin + url.pathname).toBe("https://web.doneat.app/share");
    expect([...url.searchParams.keys()].sort()).toEqual(["from", "s", "utm_campaign", "utm_medium", "utm_source"]);
    expect(url.searchParams.get("s")).toBe("0900-1800");
  });

  it("read back as a share of that shift", () => {
    expect(parseShareLanding(url.search)).toEqual({ source: "share", shift: { start: "09:00", end: "18:00" } });
  });
});
