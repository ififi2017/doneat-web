import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

/** A Wednesday morning, 06:00–15:00 shift: the water is 44% up. */
const NOW = new Date("2026-12-09T10:00:00+08:00");
const HOURS = { startTime: "06:00", endTime: "15:00", showSalary: "true", salaryAmount: "48000", doneatSetupComplete: "true" };

type WithClip = Window & { clipTop: () => number };

async function openNow(page: Page) {
  await page.clock.setFixedTime(NOW);
  await page.addInitScript(`window.clipTop = ${clipTop}`);
  await page.addInitScript((values) => {
    for (const [key, value] of Object.entries(values)) localStorage.setItem(key, value);
  }, HOURS);
  await page.goto("/zh-TW/");
  await expect(page.locator("main.now.surface [data-countdown]")).toBeVisible();
}

/**
 * The fill copy's clip top in px. The edge is `inset(round(N%, 1px) …)`, or,
 * mid-transition, `calc((w1 * round(A%, 1px)) + (w2 * round(B%, 1px)))`.
 * Parsed, not evaluated: the page's CSP rules out eval.
 */
function clipTop() {
  const el = document.querySelector("main.now.fill");
  if (!el) return null;
  const value = getComputedStyle(el).clipPath;
  const h = el.getBoundingClientRect().height;
  const px = (percent: string) => Math.round((Number(percent) / 100) * h);
  const mixed = [...value.matchAll(/([\d.]+) \* round\(([\d.]+)%, 1px\)/g)];
  if (mixed.length) return mixed.reduce((sum, [, weight, percent]) => sum + Number(weight) * px(percent), 0);
  const single = value.match(/round\(([\d.]+)%, 1px\)/);
  return single ? px(single[1]) : null;
}

/** Where the water and its marks sit, against where the level says they should. */
function waterGeometry(page: Page) {
  return page.evaluate(() => {
    const screen = document.querySelector<HTMLElement>(".screen")!;
    const line = parseFloat(screen.style.getPropertyValue("--line")) / 100;
    const swellTop = new DOMMatrix(getComputedStyle(document.querySelector(".layer.under")!).transform).f;
    const clipTop = (window as unknown as WithClip).clipTop();
    const digits = document.querySelector("main.now.surface .big .digits")!.getBoundingClientRect();
    return {
      expected: line * innerHeight,
      swellTop,
      clipTop,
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
  await page.addInitScript(`window.clipTop = ${clipTop}`);
  await page.addInitScript(() => {
    const frames: [number, number, number][] = [];
    (window as unknown as { frames_: typeof frames }).frames_ = frames;
    const sample = () => {
      const hero = document.querySelector("main.now.surface .hero");
      const fill = document.querySelector("main.now.fill");
      if (hero && fill) {
        frames.push([performance.now(), Number(getComputedStyle(hero).opacity), (window as unknown as WithClip).clipTop()]);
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
  const landed = frames.find(([, , clip]) => Math.abs(clip - landedClip) < 2)![0];
  // The countdown is fully there within 0.5 s of the page starting, before the water lands.
  expect(shown - mounted).toBeLessThan(500);
  expect(shown).toBeLessThan(landed);
  // No frame where the page had appeared and then hid again.
  const firstShown = frames.findIndex(([, opacity]) => opacity > 0.95);
  expect(frames.slice(firstShown).every(([, opacity]) => opacity > 0.9)).toBe(true);
});

/** WCAG contrast of two `rgb(…)` colours. */
function contrast(a: string, b: string) {
  const luminance = (rgb: string) => {
    const [r, g, bl] = rgb.match(/[\d.]+/g)!.slice(0, 3).map((v) => {
      const c = Number(v) / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** The mark's parts as drawn in one layer, against that layer's background. */
function markColours(page: Page, layer: "fill" | "overflow") {
  return page.evaluate((layer) => {
    const root = document.querySelector(`main.now.${layer}`)!;
    const style = (selector: string) => getComputedStyle(root.querySelector(`.mark ${selector}`)!);
    return {
      background: getComputedStyle(root).backgroundColor,
      ring: style(".ring").stroke,
      hands: style(".hands").stroke,
      dotEdge: style(".dot").stroke,
    };
  }, layer);
}

for (const theme of ["light", "dark"] as const) {
  test(`the mark keeps 3:1 on a full day and in overtime (${theme})`, async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.addInitScript((theme) => {
      localStorage.setItem("theme", theme);
      localStorage.setItem("doneatCelebrated", "seen");
    }, theme);
    await page.clock.setFixedTime(new Date("2026-12-09T15:00:05+08:00"));
    await page.addInitScript((values) => {
      for (const [key, value] of Object.entries(values)) localStorage.setItem(key, value);
    }, HOURS);
    await page.goto("/zh-TW/");
    await expect(page.locator("main.now.surface h1")).toBeVisible();

    // A full day: the whole mark sits on the water. No part may be orange on orange;
    // the dot reads by its outline, drawn in the ring's colour.
    const full = await markColours(page, "fill");
    for (const part of [full.ring, full.hands, full.dotEdge]) expect(contrast(part, full.background)).toBeGreaterThanOrEqual(3);

    // Overtime: plum (dusk at night) presses down over the mark.
    await page.getByRole("button", { name: "加班" }).click();
    await page.getByRole("button", { name: "開始加班" }).click();
    await expect(page.locator("main.now.surface h1")).toHaveCount(0);
    const over = await markColours(page, "overflow");
    for (const part of [over.ring, over.hands, over.dotEdge]) expect(contrast(part, over.background)).toBeGreaterThanOrEqual(3);
  });
}
