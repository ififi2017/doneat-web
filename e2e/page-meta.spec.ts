import { expect, test } from "@playwright/test";
import { locales } from "../vendor/off-work-countdown/i18n-config";

/** The built HTML as a crawler reads it, before any script runs. */
const JSON_LD = /<script type="application\/ld\+json">(.*?)<\/script>/gs;
const content = (html: string, key: string) =>
  [...html.matchAll(new RegExp(`<meta (?:property|name)="${key}" content="([^"]*)"`, "g"))].map((m) => m[1]);

for (const lang of locales) {
  test(`${lang}: one preview image and one web app description`, async ({ request }) => {
    const html = await (await request.get(`/${lang}/`)).text();
    expect(content(html, "og:image")).toEqual(["https://web.doneat.app/og-1200x630.png"]);
    expect(content(html, "twitter:card")).toEqual(["summary_large_image"]);
    expect(content(html, "og:title")).toHaveLength(1);

    const blocks = [...html.matchAll(JSON_LD)];
    expect(blocks).toHaveLength(1);
    const app = JSON.parse(blocks[0][1])["@graph"][0];
    expect(app.url).toBe(`https://web.doneat.app/${lang}/`);
    expect(/<link rel="canonical" href="([^"]+)"/.exec(html)![1]).toBe(app.url);
    expect(app.inLanguage).toBe(lang);
    // The same sentence search engines see in the description tag.
    const description = content(html, "description")[0].replaceAll("&quot;", '"').replaceAll("&lt;", "<").replaceAll("&amp;", "&");
    expect(app.description).toBe(description);
  });
}

test("the preview image is a PNG", async ({ request }) => {
  const response = await request.get("/og-1200x630.png");
  expect(response.status()).toBe(200);
  expect(response.headers()["content-type"]).toBe("image/png");
});

test("share and settings pages carry neither", async ({ request }) => {
  // The Worker gives share links their own image.
  for (const path of ["/en/share/", "/en/settings/"]) {
    const html = await (await request.get(path)).text();
    expect(html).not.toContain("og:image");
    expect(html).not.toContain("application/ld+json");
    expect(html).not.toContain("%page-meta%");
  }
});

test("the head stays valid once the app starts, with no policy or hydration errors", async ({ page }) => {
  const errors: string[] = [];
  page.on("console", (message) => {
    if (/content security policy|hydrat/i.test(message.text())) errors.push(message.text());
  });
  page.on("pageerror", (error) => errors.push(String(error)));
  await page.goto("/en/");
  await expect(page.locator("main.setup:not(.prerendered)")).toBeVisible();
  await expect(page.locator('head meta[property="og:image"]')).toHaveCount(1);
  await expect(page.locator('head script[type="application/ld+json"]')).toHaveCount(1);
  expect(errors).toEqual([]);
});
