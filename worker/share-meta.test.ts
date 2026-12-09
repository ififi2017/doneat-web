import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import worker from "./index";
import { SHARE_META_STRINGS } from "./share-meta-strings";

const PAGE = `<!doctype html><html><head><title>DoneAt</title></head><body></body></html>`;
const assets = {
  fetch: async (request: Request) =>
    new URL(request.url).pathname.includes("/share")
      ? new Response(PAGE, { headers: { "Content-Type": "text/html; charset=utf-8", ETag: '"x"' } })
      : new Response("asset"),
};
const get = (path: string) => worker.fetch(new Request(`https://web.doneat.app${path}`), { ASSETS: assets });

describe("share link previews", () => {
  it("name the clock-out time and point at its image", async () => {
    const res = await get("/zh-TW/share/?s=0900-1830&from=share&utm_source=share");
    const html = await res.text();
    expect(html).toContain("<title>我 18:30 下班，你呢？</title>");
    expect(html).toContain('<meta property="og:image" content="https://web.doneat.app/og/share.png?s=0900-1830">');
    expect(html).toContain('<meta name="twitter:card" content="summary_large_image">');
    expect(res.headers.get("ETag")).toBeNull();
  });

  it("use the replier's time on a reply", async () => {
    const html = await (await get("/en/share/?s=1000-1900&vs=0900-1800&from=reply")).text();
    expect(html).toContain("<title>I'm off at 19:00. You?</title>");
  });

  it("leave pages without a valid shift alone", async () => {
    for (const path of ["/en/share/?s=2500-1800&from=share", "/en/share/?from=share-plan", "/xx/share/?s=0900-1800", "/en/?s=0900-1800"]) {
      const text = await (await get(path)).text();
      expect(text === PAGE || text === "asset").toBe(true);
    }
  });

  it("never carry anything but the shift", async () => {
    const html = await (await get("/en/share/?s=0900-1800&from=share&salary=99999&utm_source=x")).text();
    expect(html).not.toContain("99999");
    expect(html).not.toContain("utm_source");
  });

  it("stay in step with classic's seo.json", () => {
    const dir = "vendor/off-work-countdown/public/locales";
    for (const lang of readdirSync(dir)) {
      const seo = JSON.parse(readFileSync(`${dir}/${lang}/seo.json`, "utf8"));
      expect(SHARE_META_STRINGS[lang]).toEqual({ title: seo.shareOgTitle, description: seo.shareOgDescription });
    }
  });
});

describe("the preview image", () => {
  it("is a 1200×630 PNG for a valid shift", async () => {
    const res = await get("/og/share.png?s=0900-1800");
    expect(res.headers.get("Content-Type")).toBe("image/png");
    const bytes = new Uint8Array(await res.arrayBuffer());
    expect([...bytes.slice(0, 8)]).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const view = new DataView(bytes.buffer);
    expect([view.getUint32(16), view.getUint32(20)]).toEqual([1200, 630]);
  });

  it("is not found for anything else", async () => {
    expect((await get("/og/share.png?s=2500-1800")).status).toBe(404);
    expect((await get("/og/share.png")).status).toBe(404);
  });
});
