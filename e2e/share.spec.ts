import { expect, test, type Page } from "@playwright/test";

/**
 * Every link the share landing reads (`s`, `vs`, `g`, `from`), on the built
 * site at a fixed Wednesday 10:00. The Worker's `/share` and `/` redirects
 * are covered in worker/index.test.ts.
 */
const NOW = new Date("2026-12-09T10:00:00+08:00");

async function open(page: Page, query: string) {
  await page.clock.setFixedTime(NOW);
  await page.goto(`/en/share/${query}`);
  await expect(page.locator("main a.quiet, main a.primary").first()).toBeVisible();
}

const group = (n: number) => Array.from({ length: n }, (_, i) => `${String(6 + (i % 12)).padStart(2, "0")}00-${String(15 + (i % 8)).padStart(2, "0")}00`).join(",");

test("s with from=share: their countdown, end-time chips, and a comparison once one is picked", async ({ page }) => {
  await open(page, "?s=0900-1800&from=share&utm_source=x");
  await expect(page.locator(".tile.big")).toContainText("09:00–18:00");
  const chips = page.getByRole("group").getByRole("button");
  expect(await chips.count()).toBeGreaterThan(1);
  await chips.first().click();
  await expect(page.locator(".result h2")).toBeVisible();
  await expect(page.locator(".result .pair .tile")).toHaveCount(2);
});

test("from=reply with vs: the reply's result, the visitor first", async ({ page }) => {
  await open(page, "?s=1000-1900&vs=0900-1800&from=reply");
  await expect(page.locator("h1")).toContainText("1 hr");
  await expect(page.locator(".pair .tile")).toHaveCount(2);
  await expect(page.locator(".pair .tile").first()).toContainText("18:00");
});

test("from=reply with an invalid vs opens as an ordinary share of s", async ({ page }) => {
  await open(page, "?s=1000-1900&vs=9999&from=reply");
  await expect(page.locator(".tile.big")).toContainText("10:00–19:00");
});

test("g lists every shift, first off first, up to 24", async ({ page }) => {
  await open(page, "?g=1000-1900,0900-1800,0800-1700&from=share");
  const rows = page.locator("ol.group li .who");
  await expect(rows).toHaveText(["08:00–17:00", "09:00–18:00", "10:00–19:00"]);

  await open(page, `?g=${group(24)}&from=share`);
  await expect(page.locator("ol.group li")).toHaveCount(24);
});

test("g past 24, or with any bad item, is not a group", async ({ page }) => {
  await open(page, `?g=${group(25)}&from=share`);
  await expect(page.locator("ol.group")).toHaveCount(0);
  await open(page, "?g=0900-1800,nope&from=share");
  await expect(page.locator("ol.group")).toHaveCount(0);
});

test("a group of one is that person's share", async ({ page }) => {
  await open(page, "?g=0900-1800&from=share");
  await expect(page.locator(".tile.big")).toContainText("09:00–18:00");
});

test("from=share-plan needs no shift", async ({ page }) => {
  await open(page, "?from=share-plan");
  await expect(page.locator(".days")).toBeVisible();
});

for (const query of ["?s=2500-1800&from=share", "?s=0900-1800", "?s=0900-1800&from=Share", ""]) {
  test(`an unreadable link (${query || "no query"}) offers the visitor's own countdown`, async ({ page }) => {
    await open(page, query);
    await expect(page.locator("p.from")).toHaveCount(0);
    await expect(page.locator("main > a.primary")).toBeVisible();
  });
}
