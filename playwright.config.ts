import { defineConfig, devices } from "@playwright/test";

const mobileSuites = ["**/alignment.spec.ts", "**/ar.spec.ts", "**/resume.spec.ts", "**/navigation.spec.ts"];
export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: process.env.CI
    ? [["github"], ["html", { open: "never", outputFolder: "playwright-report" }]]
    : "list",
  use: {
    baseURL: "http://127.0.0.1:4173",
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
  },
  projects: [
    { name: "chromium", testIgnore: mobileSuites, use: { ...devices["Desktop Chrome"] } },
    { name: "ar-android", testMatch: mobileSuites, use: { ...devices["Pixel 5"], browserName: "chromium" } },
    { name: "ar-ios", testMatch: mobileSuites, use: { ...devices["iPhone 13"], browserName: "webkit" } },
  ],
  webServer: {
    command: "npm run build && npm run preview -- --host 127.0.0.1 --port 4173",
    url: "http://127.0.0.1:4173",
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
