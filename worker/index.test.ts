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
    expect(res.headers.get("Location")).toBe("/zh-TW/share/?s=0900-1800&from=share");
    expect(res.headers.get("Vary")).toBe("Accept-Language");
  });

  it("sends /share to the share page in the visitor's language", async () => {
    for (const path of ["/share", "/share/"]) {
      const res = await worker.fetch(
        new Request(`https://web.doneat.app${path}?s=0900-1800&vs=1000-1900&from=reply&utm_source=share`, {
          headers: { "Accept-Language": "ja" },
        }),
        { ASSETS: assets },
      );
      expect(res.headers.get("Location")).toBe("/ja/share/?s=0900-1800&vs=1000-1900&from=reply&utm_source=share");
    }
  });

  it("sends only real share links on / to the share page", async () => {
    const at = async (q: string) =>
      (await worker.fetch(new Request(`https://web.doneat.app/${q}`), { ASSETS: assets })).headers.get("Location");
    expect(await at("?from=share-plan")).toBe("/en/share/?from=share-plan");
    expect(await at("?g=0900-1800,1000-1900&from=share")).toBe("/en/share/?g=0900-1800,1000-1900&from=share");
    expect(await at("?s=2500-1800&from=share")).toBe("/en/?s=2500-1800&from=share");
    expect(await at("?s=0900-1800")).toBe("/en/?s=0900-1800");
    expect(await at("?utm_source=x")).toBe("/en/?utm_source=x");
  });

  it("falls back to English", async () => {
    const res = await worker.fetch(new Request("https://web.doneat.app/"), { ASSETS: assets });
    expect(res.headers.get("Location")).toBe("/en/");
  });

  it("serves Apple's association file for share links only, as JSON with no redirect", async () => {
    const res = await worker.fetch(new Request("https://web.doneat.app/.well-known/apple-app-site-association"), {
      ASSETS: assets,
    });
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toBe("application/json");
    expect(res.headers.get("Location")).toBeNull();
    const body = await res.json();
    expect(body.applinks.details).toEqual([
      {
        appIDs: ["3GSK5B9S3T.com.rainif.offworkcountdown.macappstore"],
        components: [
          { "/": "/share", comment: "A share link, before the language redirect" },
          { "/": "/share/" },
          { "/": "/*/share", comment: "The share landing in one language" },
          { "/": "/*/share/" },
        ],
      },
    ]);
    expect(body.appclips).toEqual({ apps: ["3GSK5B9S3T.com.rainif.offworkcountdown.macappstore.Clip"] });
  });

  it("serves every other path from the static files", async () => {
    const res = await worker.fetch(new Request("https://web.doneat.app/en/"), { ASSETS: assets });
    expect(await res.text()).toBe("asset");
  });
});
