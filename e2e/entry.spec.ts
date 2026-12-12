import { expect, test } from "@playwright/test";

test.use({ locale: "zh-CN" });

test("the offline cache stores language pages, never the root redirect", async ({ page }) => {
  await page.goto("/zh-CN/");
  await page.waitForFunction(() => navigator.serviceWorker.controller?.state === "activated");
  const entries = await page.evaluate(async () => ({
    root: !!(await caches.match("/")),
    localized: !!(await caches.match("/zh-CN/")),
  }));
  expect(entries).toEqual({ root: false, localized: true });

  await page.goto("/");
  await expect(page).toHaveURL(/\/zh-CN\/$/);
  await expect(page.locator("main.setup:not(.prerendered)")).toBeVisible();
});

test("a stale redirected response under / cannot break a return visit", async ({ page, context }) => {
  // Vite serves a static index at /, while the production Worker issues a 302.
  await context.route(url => url.pathname === "/", route =>
    route.fulfill({ status: 302, headers: { Location: "/zh-CN/" } }),
  );
  await page.goto("/zh-CN/");
  await page.waitForFunction(() => navigator.serviceWorker.controller?.state === "activated");
  const redirected = await page.evaluate(async () => {
    const key = (await caches.keys()).find(name => name.startsWith("doneat-web-"))!;
    const cache = await caches.open(key);
    await cache.add("/");
    return (await cache.match("/"))?.redirected;
  });
  expect(redirected).toBe(true);

  await page.goto("/");
  await expect(page).toHaveURL(/\/zh-CN\/$/);
  await expect(page.locator("main.setup:not(.prerendered)")).toBeVisible();
});

test("an offline app launch redirects to the cached language page and keeps share parameters", async ({ page, context }) => {
  await page.goto("/zh-CN/");
  await page.waitForFunction(() => navigator.serviceWorker.controller?.state === "activated");
  // Disable the browser's HTTP cache so only the installed app can serve assets.
  await context.route("**/*", route => route.continue());
  await context.setOffline(true);

  await page.goto("/");
  await expect(page).toHaveURL(/\/zh-CN\/$/);
  await expect(page.locator("main.setup:not(.prerendered)")).toBeVisible();

  const query = "?s=0900-1800&from=share";
  await page.goto("/" + query);
  expect(new URL(page.url()).pathname).toBe("/zh-CN/share/");
  expect(new URL(page.url()).search).toBe(query);
  await expect(page.locator(".tile.big")).toContainText("09:00–18:00");
});
