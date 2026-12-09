import { describe, expect, it } from "vitest";
import worker from "./index";

const assets = { fetch: async () => new Response("asset") };

describe("worker", () => {
  it("redirects the root to the visitor's language and keeps the query", async () => {
    const res = await worker.fetch(
      new Request("https://web.doneat.app/?s=0900-1800&from=share", {
        headers: { "Accept-Language": "zh-TW,zh;q=0.9" },
      }),
      { ASSETS: assets },
    );
    expect(res.status).toBe(302);
    expect(res.headers.get("Location")).toBe("/zh-TW/?s=0900-1800&from=share");
    expect(res.headers.get("Vary")).toBe("Accept-Language");
  });

  it("falls back to English", async () => {
    const res = await worker.fetch(new Request("https://web.doneat.app/"), { ASSETS: assets });
    expect(res.headers.get("Location")).toBe("/en/");
  });

  it("serves every other path from the static files", async () => {
    const res = await worker.fetch(new Request("https://web.doneat.app/en/"), { ASSETS: assets });
    expect(await res.text()).toBe("asset");
  });
});
