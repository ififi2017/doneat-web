import { sveltekit } from "@sveltejs/kit/vite";
import { defineConfig } from "vitest/config";

/** Upstream rule tests this app relies on; they run here on every change. */
const upstreamRuleTests = [
  "countdown",
  "summary",
  "share",
  "second-tick",
  "extended-schedule",
  "web-countdown-start",
  "web-overtime-session",
  "web-overtime-presentation",
  "web-reminder",
  "overtime-sheet-plan",
  "share-compare",
].map((name) => `vendor/off-work-countdown/lib/${name}.test.ts`);

export default defineConfig({
  plugins: [sveltekit()],
  test: {
    include: ["src/**/*.test.ts", "worker/**/*.test.ts", ...upstreamRuleTests],
    environment: "node",
    // Parity scenarios use wall-clock times; pin the zone so they run the same anywhere.
    env: { TZ: "Asia/Taipei" },
  },
});
