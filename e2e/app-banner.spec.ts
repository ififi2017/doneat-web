import { expect, test } from "@playwright/test";

const BANNER = 'meta[name="apple-itunes-app"]';

test("Safari's app banner shows on the share landing, with the App Clip", async ({ page }) => {
  await page.goto("/en/share/?s=0900-1800&from=share");
  await expect(page.locator(BANNER)).toHaveAttribute(
    "content",
    "app-id=6802803318, app-clip-bundle-id=com.rainif.offworkcountdown.macappstore.Clip, app-clip-display=card",
  );
});

for (const path of ["/en/", "/zh-TW/", "/en/settings/"]) {
  test(`no app banner on ${path}`, async ({ page }) => {
    await page.goto(path);
    await expect(page.locator(BANNER)).toHaveCount(0);
  });
}
