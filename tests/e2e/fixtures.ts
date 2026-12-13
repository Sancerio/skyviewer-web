import { test as base } from "@playwright/test";

// Each worker launches with Playwright's disposable profile. Never connect
// to a user's browser or keep a camera/browser running after a failed check.
export const test = base.extend({
  browser: [
    async ({ playwright, browserName }, use) => {
      const browser = await playwright[browserName].launch({ headless: true });
      try {
        await use(browser);
      } finally {
        await browser.close();
      }
    },
    { scope: "worker" },
  ],
});
export { expect } from "@playwright/test";
