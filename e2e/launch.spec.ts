import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { locales } from "../vendor/off-work-countdown/i18n-config";

/**
 * Launch checks (plan M5): every language on every page at phone width,
 * right-to-left at three widths in both themes, and reduced motion, all on
 * the built site. Screenshots go to test-results/launch for a person to look at.
 */
const NOW = new Date("2026-12-09T10:00:00+08:00");
const HOURS = {
  startTime: "06:00",
  endTime: "15:00",
  showSalary: "true",
  salaryAmount: "48000",
  doneatSetupComplete: "true",
};

const PAGES = {
  now: { path: "", hours: true },
  setup: { path: "", hours: false },
  settings: { path: "settings/", hours: true },
  share: { path: "share/?s=0900-1800&from=share", hours: false },
} as const;

async function open(page: Page, lang: string, which: keyof typeof PAGES) {
  const { path, hours } = PAGES[which];
  await page.clock.setFixedTime(NOW);
  if (hours) {
    await page.addInitScript((values) => {
      for (const [key, value] of Object.entries(values))
        localStorage.setItem(key, value);
    }, HOURS);
  }
  await page.goto(`/${lang}/${path}`);
  await page.waitForLoadState("networkidle");
  await page.evaluate(() => document.fonts.ready);
}

/** Anything wider than the window: a word or row that runs off the side. */
function overflow(page: Page) {
  return page.evaluate(() => {
    const width = document.documentElement.clientWidth;
    const wide = [...document.querySelectorAll<HTMLElement>("body *")]
      .filter((el) => {
        if (el.closest("[aria-hidden='true'], [inert]")) return false;
        const r = el.getBoundingClientRect();
        return r.width > 0 && (r.right > width + 1 || r.left < -1);
      })
      .map((el) => `${el.tagName.toLowerCase()}.${el.className}`.slice(0, 60));
    return {
      scroll: document.documentElement.scrollWidth - width,
      wide: wide.slice(0, 5),
    };
  });
}

test.describe("every language at phone width", () => {
  test.use({ viewport: { width: 390, height: 844 } });
  for (const lang of locales) {
    for (const which of Object.keys(PAGES) as (keyof typeof PAGES)[]) {
      test(`${lang} ${which}: nothing runs off the side`, async ({ page }) => {
        await open(page, lang, which);
        await expect(page.locator("html")).toHaveAttribute("lang", lang);
        expect(await overflow(page)).toEqual({ scroll: 0, wide: [] });
      });
    }
  }
});

test.describe("right to left", () => {
  for (const [w, h] of [
    [390, 844],
    [768, 1024],
    [1440, 900],
  ]) {
    for (const scheme of ["light", "dark"] as const) {
      test(`ar at ${w}px, ${scheme}`, async ({ browser }) => {
        for (const which of Object.keys(PAGES) as (keyof typeof PAGES)[]) {
          // A fresh context per page, so one page's saved hours never reach the next.
          const context = await browser.newContext({
            viewport: { width: w, height: h },
            colorScheme: scheme,
          });
          const page = await context.newPage();
          await open(page, "ar", which);
          await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
          expect(await overflow(page), which).toEqual({ scroll: 0, wide: [] });
          const axe = await new AxeBuilder({ page })
            .withTags(["wcag2a", "wcag2aa"])
            .analyze();
          expect(
            axe.violations
              .filter((v) => v.impact === "serious" || v.impact === "critical")
              .map((v) => v.id),
            which,
          ).toEqual([]);
          await page.screenshot({
            path: `test-results/launch/ar-${which}-${w}-${scheme}.png`,
          });
          await context.close();
        }
      });
    }
  }
});

test.describe("reduced motion", () => {
  test.use({ reducedMotion: "reduce", viewport: { width: 390, height: 844 } });

  test("Now opens at its level and stays still", async ({ page }) => {
    await open(page, "en", "now");
    const level = () =>
      page.evaluate(
        () =>
          getComputedStyle(document.querySelector("main.now.fill")!).clipPath,
      );
    const first = await level();
    await page.waitForTimeout(1500);
    expect(await level()).toBe(first);
    // Nothing moves: no running CSS animation or transition longer than a frame.
    const moving = await page.evaluate(() =>
      document
        .getAnimations()
        .filter((a) => a.playState === "running")
        .map((a) => ({
          name: (a as CSSAnimation).animationName ?? a.constructor.name,
          ms: Number(a.effect?.getTiming().duration) || 0,
        }))
        .filter((a) => a.ms > 20),
    );
    expect(moving).toEqual([]);
    await page.screenshot({ path: "test-results/launch/reduced-now.png" });
  });

  test("the countdown switches digits in place", async ({ page }) => {
    await page.clock.install({ time: NOW });
    await page.addInitScript((values) => {
      for (const [key, value] of Object.entries(values))
        localStorage.setItem(key, value);
    }, HOURS);
    await page.goto("/en/");
    const countdown = page.locator("main.now.surface [data-countdown]");
    await expect(countdown).toBeVisible();
    const before = await countdown.textContent();
    await page.clock.runFor(1000);
    await expect(countdown).not.toHaveText(before ?? "");
    const moving = await page.evaluate(() =>
      document
        .getAnimations()
        // Longer than a frame: the global 0.01 ms stand-ins never show.
        .filter(
          (a) =>
            a.playState === "running" &&
            Number(a.effect?.getTiming().duration) > 20,
        )
        .map((a) => {
          const t = (a.effect as KeyframeEffect | null)
            ?.target as HTMLElement | null;
          return `${a.constructor.name} ${(a as CSSTransition).transitionProperty ?? (a as CSSAnimation).animationName ?? ""} ${a.effect?.getTiming().duration}ms ${t?.tagName}.${t?.className}`;
        }),
    );
    expect(moving).toEqual([]);
  });
});

test("dark setup after hours: the header on the water takes the water's plum ink", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, colorScheme: "dark" });
  const page = await context.newPage();
  await page.clock.setFixedTime(new Date("2026-12-09T22:58:00+08:00"));
  await page.goto("/zh-TW/");
  const plum = "rgb(43, 25, 53)";
  await expect(page.locator(".setup h1")).toHaveCSS("color", plum);
  await expect(page.locator(".setup-brand")).toHaveCSS("color", plum);
  await expect(page.locator(".setup .studio")).toBeVisible();
  await context.close();
});
