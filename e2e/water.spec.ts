import { expect, test, type Page } from "@playwright/test";

const fixed = (day: number, time: string) => new Date("2026-12-" + day.toString().padStart(2, "0") + "T" + time + "+08:00");
async function open(page: Page, time: string, day = 9, reduce = true) {
  await page.emulateMedia({ reducedMotion: reduce ? "reduce" : "no-preference" });
  await page.clock.setFixedTime(fixed(day, time));
  await page.addInitScript(() => {
    localStorage.setItem("doneatSetupComplete", "true");
    localStorage.setItem("doneatLunch", "true");
    localStorage.setItem("showSalary", "true");
    localStorage.setItem("salaryType", "daily");
    localStorage.setItem("salaryAmount", "800");
  });
  await page.goto("/zh-TW/");
  await expect(page.locator("main.surface")).toBeVisible();
}

test("drag and keyboard preview skip lunch without finishing the day", async ({ page }) => {
  await open(page, "15:42:00");
  const ball = page.getByRole("slider");
  const title = "2:18:00 · DoneAt";
  await expect(page).toHaveTitle(title);
  await expect(ball).toHaveAttribute("aria-valuenow", "71");
  await expect(page.locator(".timeline .next dd")).toHaveText("18:00");
  const box = (await ball.boundingBox())!;
  const x = box.x + box.width / 2;
  await page.mouse.move(x, box.y + 23);
  await page.mouse.down();
  await page.mouse.move(x, (page.viewportSize()?.height ?? 720) / 2, { steps: 6 });
  await expect(page.locator(".track strong")).toContainText("14:00");
  await expect(page.locator(".surface .figure .sr")).toHaveText("400.00");
  await expect(page).toHaveTitle(title);
  await page.mouse.up();
  await expect(page.locator(".track strong")).toHaveCount(0);
  await expect(page.locator(".surface .figure .sr")).toHaveText("570.00");
  await ball.press("End");
  await expect(ball).toHaveAttribute("aria-valuenow", "100");
  expect(await page.evaluate(() => localStorage.getItem("doneatCelebrated"))).toBeNull();
  await ball.press("Escape");
  await expect(ball).toHaveAttribute("aria-valuenow", "71");
  await expect(page.locator("aside")).toBeVisible();
  await page.locator("aside summary").click();
  await expect(page.locator("aside details h2")).toHaveText("今年");
});

test("lunch keeps work frozen and gives the share sheet a break countdown", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, "12:21:00");
  await expect(page.locator(".stripe.paused")).toBeVisible();
  await expect(page.locator(".surface .paused")).toContainText("5:00:00");
  await expect(page.locator(".surface .figure .sr")).toHaveText("300.00");
  await expect(page).toHaveTitle("0:39:00 · DoneAt");
  await page.getByRole("button", { name: "分享今天" }).click();
  await expect(page.getByRole("dialog").locator("img").first()).toBeVisible();
  await expect(page.getByRole("dialog")).not.toContainText("300.00");
  const grab = (await page.locator("dialog .grab").boundingBox())!;
  await page.mouse.move(grab.x + 40, grab.y + 12);
  await page.mouse.down();
  await page.mouse.move(grab.x + 40, grab.y + 116, { steps: 6 });
  await page.mouse.up();
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("a manual weekend run can be cancelled without changing the weekly schedule", async ({ page }) => {
  await open(page, "14:15:00", 12);
  await expect(page.locator(".surface h1")).toHaveText("今天不上班");
  await page.getByRole("button", { name: "手動計時" }).click();
  await expect(page).toHaveTitle("3:45:00 · DoneAt");
  await page.reload();
  await expect(page).toHaveTitle("3:45:00 · DoneAt");
  await page.getByRole("button", { name: "取消", exact: true }).click();
  await expect(page.locator(".surface h1")).toHaveText("今天不上班");
  expect(await page.evaluate(() => localStorage.getItem("workdays"))).toBeNull();
});

test("desktop shortcuts and return from settings keep one real timer", async ({ page }) => {
  await open(page, "15:42:00", 9, false);
  await page.keyboard.press("f");
  await expect(page.locator("aside")).toHaveCount(0);
  await expect(page.getByRole("timer")).toHaveCount(1);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("slider")).toBeVisible();
  await page.locator("aside a").click();
  await page.locator("a.back").click();
  await expect(page.locator(".screen")).toBeVisible();
  await expect(page.locator(".screen")).not.toHaveClass(/entering/);
  await expect(page.getByRole("slider")).toHaveAttribute("aria-valuenow", "71");
});

test("the last second goes to full without resetting the water", async ({ page }) => {
  await open(page, "17:59:59", 9, false);
  await expect(page.getByRole("slider")).toBeVisible();
  await page.clock.setFixedTime(fixed(9, "18:00:00"));
  await expect(page.locator(".surface .word")).toBeVisible();
  await expect(page.locator(".screen")).toHaveClass(/fresh/);
  expect(await page.locator(".screen").evaluate(el => parseFloat(getComputedStyle(el).getPropertyValue("--line")))).toBeLessThan(.01);
  await expect(page.getByRole("slider")).toHaveCount(0);
});

test.describe("prerendered setup", () => {
  test.use({ javaScriptEnabled: false });

  test("the HTML has no workday status from the build clock", async ({ page }) => {
    for (const lang of ["en", "zh-TW"]) {
      await page.goto(`/${lang}/`);
      await expect(page.locator("main.setup.prerendered")).toBeVisible();
      await expect(page.locator(".setup-tag")).toHaveCount(0);
    }
  });
});

test("setup shows the visitor's rest day after loading settings", async ({ page }) => {
  await page.clock.setFixedTime(fixed(12, "15:42:00"));
  await page.goto("/zh-TW/");
  await expect(page.locator("main.setup:not(.prerendered) .setup-tag")).toHaveText("今天不上班");
});

test("replaying a full day refills the water from the launch line", async ({ page }) => {
  await open(page, "18:04:00", 9, false);
  const word = page.locator(".surface .word button");
  const water = page.locator(".screen .layer.under");
  const edge = () => water.evaluate(el => el.getBoundingClientRect().top);
  const fill = page.locator("main.now.fill");
  await expect(page.locator(".screen.spin-hands")).toBeVisible();
  const fullClip = await fill.evaluate(el => getComputedStyle(el).clipPath);
  expect(await edge()).toBeLessThan(1);

  await word.click();
  await expect.poll(edge, { intervals: [30, 60, 100], timeout: 2000 }).toBeGreaterThan(page.viewportSize()!.height * .75);
  await expect(fill).not.toHaveCSS("clip-path", fullClip);
  await expect.poll(edge).toBeLessThan(1);
  await expect(fill).toHaveCSS("clip-path", fullClip);
  await expect(word).toHaveText("滿格");
});

test("the full-day replay control follows motion preferences without a reload", async ({ page }) => {
  await open(page, "18:04:00");
  const word = page.locator(".surface .word");
  await expect(word).toHaveText("滿格");
  await expect(word.getByRole("button")).toHaveCount(0);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await expect(word.getByRole("button")).toBeVisible();
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(word.getByRole("button")).toHaveCount(0);
  await expect(word.locator(".stop")).toBeVisible();
});

test("setup previews the same lunch-adjusted level and hands it to the timer", async ({ page }) => {
  await page.clock.setFixedTime(fixed(9, "15:42:00"));
  await page.goto("/zh-TW/");
  const lunch = page.getByRole("switch", { name: "午休" });
  await expect(lunch).not.toBeChecked();
  await lunch.check();
  await expect(page.locator(".setup-tag")).toContainText("71%");
  await page.locator(".setup button.primary").click();
  await expect(page.getByRole("slider")).toHaveAttribute("aria-valuenow", "71");
  await expect(page.locator(".screen")).not.toHaveClass(/entering/);
  await expect(page).toHaveTitle("2:18:00 · DoneAt");
});

test("an active timer pauses at noon, holds the level and resumes at one", async ({ page }) => {
  await open(page, "11:59:59");
  await page.clock.setFixedTime(fixed(9, "12:00:00"));
  await expect(page.locator(".stripe.paused")).toBeVisible();
  await expect(page).toHaveTitle("1:00:00 · DoneAt");
  const line = () => page.locator(".screen").evaluate(el => getComputedStyle(el).getPropertyValue("--line"));
  const held = await line();
  await page.clock.setFixedTime(fixed(9, "12:59:59"));
  await expect(page).toHaveTitle("0:00:01 · DoneAt");
  expect(await line()).toBe(held);
  await page.clock.setFixedTime(fixed(9, "13:00:00"));
  await expect(page).toHaveTitle("5:00:00 · DoneAt");
  expect(await line()).toBe(held);
  await expect(page.locator(".stripe.paused")).toHaveCount(0);
});

test("settings animates in and out, including browser back", async ({ page }) => {
  await open(page, "15:42:00", 9, false);
  await page.evaluate(() => {
    document.addEventListener("animationstart", (event) => {
      if (event.pseudoElement === "::view-transition-new(root)") {
        const root = document.documentElement;
        root.dataset.observed = (root.dataset.observed ?? "") + root.dataset.settingsMotion;
      }
    });
  });
  await page.locator("aside a").click();
  await expect(page.locator("html")).toHaveAttribute("data-observed", "in");
  await expect(page.locator("html")).not.toHaveAttribute("data-settings-motion");
  await page.goBack();
  await expect(page.locator("html")).toHaveAttribute("data-observed", "inout");
  await expect(page.getByRole("timer")).toBeVisible();
});

test("the mini timer opens a real PiP document and keeps ticking over another tab and settings", async ({ page, context }) => {
  await open(page, "15:42:00");
  test.skip(!await page.evaluate(() => "documentPictureInPicture" in window), "Document PiP is unavailable");
  const nextWindow = context.waitForEvent("page", { timeout: 5000 });
  await page.locator("aside").getByRole("button", { name: /迷你計時器/ }).click();
  const pip = await nextWindow;
  await pip.setViewportSize({ width: 324, height: 112 });
  await expect(pip.getByRole("timer")).toHaveText("2:18:00");
  await expect(pip.locator("body")).toContainText("71%");
  await expect(pip.locator("body")).not.toContainText("570.00");
  await expect(page.getByRole("timer")).toBeVisible();
  const other = await context.newPage();
  await other.bringToFront();
  await page.clock.setFixedTime(fixed(9, "15:42:04"));
  await expect(pip.getByRole("timer")).toHaveText("2:17:56");
  await other.close();
  await page.locator("aside a").click();
  await page.clock.setFixedTime(fixed(9, "15:42:08"));
  await expect(pip.getByRole("timer")).toHaveText("2:17:52");
  await page.locator("a.back").click();
  await expect(page.locator(".compact").first()).toHaveAttribute("aria-pressed", "true");
  await pip.close();
  await expect(page.locator(".compact").first()).toHaveAttribute("aria-pressed", "false");
});

test("video PiP uses a silent timer stream, opens on the first press and M again closes it", async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(window, "documentPictureInPicture", { value: undefined }));
  await open(page, "12:21:00");
  test.skip(!await page.evaluate(() => document.pictureInPictureEnabled), "Video PiP is unavailable");
  await expect(page.locator(".surface .compact")).toBeVisible();
  await page.keyboard.press("m");
  await expect.poll(() => page.evaluate(() => document.pictureInPictureElement?.tagName)).toBe("VIDEO");
  expect(await page.locator("video").evaluate(v => (v.srcObject as MediaStream).getAudioTracks())).toEqual([]);
  await expect(page.getByRole("timer")).toBeVisible();
  await page.keyboard.press("m");
  await expect.poll(() => page.evaluate(() => !!document.pictureInPictureElement)).toBe(false);
  // The silent video stays ready, so Safari can open it straight from the next click.
  await expect(page.locator("video")).toHaveCount(1);
  await page.keyboard.press("m");
  await expect.poll(() => page.evaluate(() => document.pictureInPictureElement?.tagName)).toBe("VIDEO");
});

test("no floating window support means no mini controls, shortcut or replacement screen", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, "documentPictureInPicture", { value: undefined });
    Object.defineProperty(document, "pictureInPictureEnabled", { value: false });
  });
  await open(page, "15:42:00");
  await expect(page.locator("aside")).toBeVisible();
  await page.keyboard.press("m");
  await expect(page.getByRole("button", { name: /迷你計時器/ })).toHaveCount(0);
  await expect(page.locator(".screen")).toBeVisible();
  await expect(page.getByRole("timer")).toHaveCount(1);
  await page.locator("aside a").click();
  await expect(page.locator("a.back")).toBeVisible();
  await expect(page.locator("html")).not.toHaveAttribute("data-settings-motion");
});

test("an embedded browser that refuses PiP leaves the countdown intact and remembers that failure in this tab", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(document, "pictureInPictureEnabled", { value: true });
    Object.defineProperty(window, "documentPictureInPicture", { value: {
      requestWindow: () => Promise.reject(new DOMException("Unavailable", "NotSupportedError")),
    } });
  });
  await open(page, "15:42:00");
  await page.locator(".surface .compact").click();
  await expect(page.getByRole("status")).toContainText("無法開啟懸浮倒數");
  await expect(page.locator(".screen")).toBeVisible();
  await expect(page.getByRole("button", { name: /迷你計時器/ })).toHaveCount(0);
  await page.reload();
  await expect(page.locator("aside")).toBeVisible();
  await expect(page.getByRole("button", { name: /迷你計時器/ })).toHaveCount(0);
});

test.describe("mobile timer details", () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });

  test("the date opens the same shift and seven-day progress as the desktop sidebar", async ({ page }) => {
    await open(page, "15:42:00");
    await page.locator(".surface button.brand").tap();
    const sheet = page.getByRole("dialog");
    await expect(sheet.locator(".timeline dd")).toHaveText(["09:00", "12:00", "13:00", "18:00"]);
    await expect(sheet.locator(".timeline .next dd")).toHaveText("18:00");
    await expect(sheet.locator(".days .block")).toHaveCount(7);
    await expect(sheet.locator(".block.off")).toHaveCount(2);
    const today = sheet.locator(".days .today i");
    expect(await today.evaluate((el) => (el as HTMLElement).style.height)).toBe("71.25%");
    await page.setViewportSize({ width: 1190, height: 780 });
    await expect(sheet).toHaveCount(0);
    await expect(page.locator(".screen > .timeline .next dd")).toHaveText("18:00");
    await expect(page.locator("aside .days .block")).toHaveCount(7);
  });

  test("short screens still have weekly and annual totals, respecting hidden earnings", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await open(page, "15:42:00");
    await expect(page.locator(".surface dl.summary")).toBeHidden();
    const sheet = page.getByRole("dialog");
    await page.locator(".surface .progress").tap();
    await expect(sheet.locator(".period")).toHaveCount(2);
    await expect(sheet.locator(".period dd")).toHaveCount(6);
    await expect(sheet.locator(".period").first().locator("dd").last()).toHaveText("2,170");
    await sheet.locator(".dismiss").tap();
    await page.locator(".surface .tools button.round").first().tap();
    await page.locator(".surface .progress").tap();
    await expect(sheet.locator(".period dl div:last-child dd")).toHaveText(["****", "****"]);
    await expect(sheet).not.toContainText("2,170");
  });

  test("lunch time and the waterline percentage open the correct panels", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 667 });
    await page.emulateMedia({ colorScheme: "dark" });
    await open(page, "12:17:00");
    await page.locator(".surface .brand").tap();
    const sheet = page.getByRole("dialog");
    await expect(sheet.locator(".timeline .next dd")).toHaveText("13:00");
    await sheet.locator(".dismiss").tap();
    await page.locator(".layer.over button.tag").tap();
    await expect(sheet.locator(".period")).toHaveCount(2);
  });

  test("rest days show the next start and mark today as a day off", async ({ page }) => {
    await open(page, "10:00:00", 12);
    await page.locator(".surface .brand").tap();
    const sheet = page.getByRole("dialog");
    await expect(sheet.locator(".timeline p")).toContainText("9:00");
    await expect(sheet.locator(".timeline dl")).toHaveCount(0);
    await expect(sheet.locator(".days .today .off")).toBeVisible();
  });

  test("a rising waterline leaves the focus hint clear and tappable", async ({ page }) => {
    await open(page, "17:22:00");
    const focus = page.locator(".surface .focus-trigger");
    await expect(focus).toHaveClass(/explain/);
    const box = (await focus.boundingBox())!;
    const handle = (await page.getByRole("slider").boundingBox())!;
    expect(box.x + box.width).toBeLessThanOrEqual(handle.x);
    await focus.tap();
    await expect(page.locator(".screen.immersive")).toBeVisible();
    await page.locator(".surface .exit").tap();
    await expect(focus).not.toHaveClass(/explain/);
  });

  test("full mode keeps focus and stats available with reduced motion in landscape", async ({ page }) => {
    await page.setViewportSize({ width: 667, height: 320 });
    await open(page, "18:04:00");
    const focus = page.locator(".surface .focus-trigger");
    await expect(focus).toHaveClass(/explain/);
    await expect(page.locator(".surface .word")).toHaveText("滿格");
    await expect(page.locator(".surface .word button")).toHaveCount(0);
    await focus.tap();
    await expect(page.locator(".screen.immersive")).toBeVisible();
    const box = (await page.locator(".surface .full").boundingBox())!;
    expect(Math.abs(box.y + box.height / 2 - 160)).toBeLessThan(24);
    await page.locator(".surface .exit").tap();
    await expect(page.locator(".screen.immersive")).toHaveCount(0);
    await expect(focus).not.toHaveClass(/explain/);
    await page.locator(".surface button.pill").tap();
    await expect(page.getByRole("dialog").locator(".period")).toHaveCount(2);
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
  });
});
