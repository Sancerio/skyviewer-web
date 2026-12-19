import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { mock, openApp } from "./mocks";

// Use the text drawn in the current frame, independent of font metrics.
// Clear the recorded position on redraw so a hidden label cannot pass a test.
async function trackLabel(page: Page, label: string) {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.addInitScript((wanted) => {
    const prototype = CanvasRenderingContext2D.prototype;
    const clear = prototype.clearRect;
    const draw = prototype.fillText;
    prototype.clearRect = function (...args) {
      if (this.canvas.classList.contains("ar-canvas"))
        delete this.canvas.dataset.label;
      return clear.apply(this, args);
    };
    prototype.fillText = function (text, x, y, ...args) {
      if (this.canvas.classList.contains("ar-canvas") && text === wanted)
        this.canvas.dataset.label = JSON.stringify({ x, y: y - 4 });
      return draw.call(this, text, x, y, ...args);
    };
  }, label);
  return async (offset = 0) => {
    const chart = page.locator(".ar-canvas");
    await expect(chart).toHaveAttribute("data-label", /./);
    const { x, y } = JSON.parse((await chart.getAttribute("data-label"))!);
    await chart.click({ position: { x: x + offset, y } });
  };
}

test("a rendered constellation title opens its stars without changing the target", async ({
  page,
}) => {
  const tapOrion = await trackLabel(page, "ORION");
  await openApp(page);
  await page.getByRole("button", { name: "Try Orion demo" }).click();
  await tapOrion();
  const field = page.getByLabel("Search sky objects");
  await expect(field).toHaveValue("Orion");
  await expect(page.locator(".ar-results button").first()).toContainText(
    "Orion",
  );
  await page.getByRole("button", { name: "Close search" }).click();
  await expect(page.locator(".ar-target strong")).toHaveText("Rigel");
  await page.keyboard.press("/");
  await expect(field).toHaveValue("");
  expect(await mock(page, "order")).toEqual([]);
});

test("the unselected Moon keeps a tappable label at maximum zoom", async ({
  page,
}) => {
  const tapMoon = await trackLabel(page, "Moon");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openApp(page);
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await button("Explore without camera").click();
  await button("Singapore").click();
  await button("Find an object").click();
  await page.getByLabel("Search sky objects").fill("Moon");
  await page.locator(".ar-results button").first().click();
  await page.clock.runFor(500);
  for (let i = 0; i < 4; i++) await button("Zoom in").click();
  await expect(page.locator(".ar-view")).toHaveAttribute("data-zoom", "8");
  await button("Clear target").click();
  await expect(page.locator(".ar-target")).toHaveCount(0);
  await tapMoon(15);
  await expect(page.locator(".ar-sheet-title h2")).toHaveText("Moon");
});
