import { defineConfig, devices } from "@playwright/test";

/**
 * Playwright E2E configuration.
 *
 * Requires a running Next.js dev server OR a staging deployment.
 * Set PLAYWRIGHT_BASE_URL to override the default localhost target.
 *
 * Run: npx playwright test
 * UI:  npx playwright test --ui
 */
const baseURL = process.env.PLAYWRIGHT_BASE_URL || "http://localhost:3000";

export default defineConfig({
  testDir: "./tests/e2e",
  // These require dedicated credentials and run via test:e2e:features.
  testIgnore: ["**/notification-realtime.spec.ts", "**/docx-preview.spec.ts", "**/roadmap-workflows.spec.ts", "**/nestai-chat.spec.ts", "**/reminder-cross-tab.spec.ts"],
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: [
    ["list"],
    ["html", { outputFolder: "playwright-report", open: "never" }],
  ],
  use: {
    baseURL,
    trace: "on-first-retry",
    screenshot: "only-on-failure",
    video: "retain-on-failure",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
    {
      name: "Mobile Chrome",
      use: { ...devices["Pixel 5"] },
    },
  ],
  // Spin up Next.js dev server automatically when not targeting a remote URL
  ...(process.env.PLAYWRIGHT_BASE_URL
    ? {}
    : {
        webServer: {
          command: "npm run dev",
          url: baseURL,
          reuseExistingServer: !process.env.CI,
          timeout: 120_000,
        },
      }),
});
