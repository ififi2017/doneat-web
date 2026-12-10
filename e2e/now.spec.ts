import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

/** A Wednesday morning, 06:00–15:00 shift: the water is 44% up. */
const NOW = new Date("2026-12-09T10:00:00+08:00");
const HOURS = { startTime: "06:00", endTime: "15:00", showSalary: "true", salaryAmount: "48000", doneatSetupComplete: "true" };

async function openNow(page: Page) {
  await page.clock.setFixedTime(NOW);
  await page.addInitScript((values) => {
    for (const [key, value] of Object.entries(values)) localStorage.setItem(key, value);
  }, HOURS);
  await page.goto("/zh-TW/");
  await expect(page.locator("main.now.surface [data-countdown]")).toBeVisible();
}

/** Where the water and its marks sit, against where the level says they should. */
function waterGeometry(page: Page) {
  return page.evaluate(() => {
    const screen = document.querySelector<HTMLElement>(".screen")!;
    const line = parseFloat(screen.style.getPropertyValue("--line")) / 100;
    const swellTop = new DOMMatrix(getComputedStyle(document.querySelector(".layer.under")!).transform).f;
    const clipTop = parseFloat(getComputedStyle(document.querySelector("main.now.fill")!).clipPath.match(/inset\(([\d.]+)%/)![1]) / 100;
    const digits = document.querySelector("main.now.surface .big .digits")!.getBoundingClientRect();
    return {
      expected: line * innerHeight,
      swellTop,
      clipTop: clipTop * innerHeight,
      screenWidth: screen.getBoundingClientRect().width,
      width: innerWidth,
      digitsRight: digits.right,
    };
  });
}

test("the water, its split and the countdown follow a resize without a reload", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await openNow(page);
  await expect(page.locator(".screen")).not.toHaveClass(/entering/, { timeout: 5000 });

  for (const size of [
    { width: 1440, height: 900 }, // phone → desktop
    { width: 844, height: 390 }, // phone turned sideways
    { width: 390, height: 664 }, // the address bar coming back
  ]) {
    await page.setViewportSize(size);
    await page.waitForTimeout(450); // the 0.28 s settle plus a frame
    const at = await waterGeometry(page);
    expect(at.screenWidth).toBe(at.width);
    expect(Math.abs(at.swellTop - at.expected)).toBeLessThan(2);
    expect(Math.abs(at.clipTop - at.expected)).toBeLessThan(2);
    expect(at.digitsRight).toBeLessThanOrEqual(at.width);
  }
});

test("only the top layer is read, clicked and reached by Tab", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await openNow(page);
  await expect(page.getByRole("button", { name: "加班" })).toHaveCount(1);
  await expect(page.getByRole("button", { name: "分享今天" })).toHaveCount(1);
  await expect(page.getByRole("timer")).toHaveCount(1);

  const axe = await new AxeBuilder({ page }).analyze();
  expect(axe.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);

  const reached: string[] = [];
  for (let i = 0; i < 6; i++) {
    await page.keyboard.press("Tab");
    reached.push(
      await page.evaluate(() => {
        const el = document.activeElement!;
        if (el === document.body) return "page";
        const layer = el.closest("main")?.classList[1] ?? "page";
        return `${layer}:${el.getAttribute("aria-label") ?? el.textContent?.trim()}`;
      }),
    );
  }
  const controls = reached.filter((name) => name !== "page");
  expect(controls.every((name) => name.startsWith("surface:"))).toBe(true);
  expect(new Set(controls.slice(0, 4)).size).toBe(4);
});

test("the page is there while the water pours, with nothing blank in between", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.addInitScript(() => {
    const frames: [number, number, number][] = [];
    (window as unknown as { frames_: typeof frames }).frames_ = frames;
    const sample = () => {
      const hero = document.querySelector("main.now.surface .hero");
      const fill = document.querySelector("main.now.fill");
      if (hero && fill) {
        const clip = parseFloat(getComputedStyle(fill).clipPath.match(/inset\(([\d.]+)%/)?.[1] ?? "100");
        frames.push([performance.now(), Number(getComputedStyle(hero).opacity), clip]);
      }
      if (performance.now() < 3000) requestAnimationFrame(sample);
    };
    requestAnimationFrame(sample);
  });
  await openNow(page);
  await page.waitForTimeout(2500);
  const frames = await page.evaluate(() => (window as unknown as { frames_: [number, number, number][] }).frames_);
  const [mounted] = frames[0];
  const landedClip = frames.at(-1)![2];
  const shown = frames.find(([, opacity]) => opacity > 0.95)![0];
  const landed = frames.find(([, , clip]) => Math.abs(clip - landedClip) < 0.3)![0];
  // The countdown is fully there within 0.5 s of the page starting, before the water lands.
  expect(shown - mounted).toBeLessThan(500);
  expect(shown).toBeLessThan(landed);
  // No frame where the page had appeared and then hid again.
  const firstShown = frames.findIndex(([, opacity]) => opacity > 0.95);
  expect(frames.slice(firstShown).every(([, opacity]) => opacity > 0.9)).toBe(true);
});
