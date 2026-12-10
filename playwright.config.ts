import { defineConfig } from "@playwright/test";

/** Browser checks against the built site (`npm run build` first). */
export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  reporter: process.env.CI ? "github" : "list",
  use: { baseURL: "http://localhost:4173", timezoneId: "Asia/Taipei", locale: "zh-TW" },
  webServer: { command: "npm run preview -- --port 4173 --strictPort", port: 4173, reuseExistingServer: !process.env.CI },
});
