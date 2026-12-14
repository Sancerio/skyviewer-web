import { test, expect } from "./fixtures";
import type { Page, TestInfo } from "@playwright/test";
import { openApp, emit, mock, start } from "./mocks";

const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const shot = async (page: Page, info: TestInfo, name: string) => {
  const body = await page.screenshot({ scale: "css" });
  await info.attach(name, { body, contentType: "image/png" });
  if (process.env.SKY_SHOTS)
    await page.screenshot({
      path:
        process.env.SKY_SHOTS + "/" + info.project.name + "-" + name + ".png",
      scale: "css",
    });
};

// At the fixed Singapore test instant the Moon is near 194.7°, altitude
// 59.4°. Simulate an 11° heading bias and a 2° tilt bias.
async function pose(page: Page, az = 183.7, alt = 57.4) {
  const dec = Number(
    await page.locator(".ar-view").getAttribute("data-declination"),
  );
  await emit(page, {
    alpha: (((360 - az + dec) % 360) + 360) % 360,
    beta: 90 + alt,
    gamma: 0,
    absolute: true,
  });
}
async function begin(page: Page) {
  await openApp(page, { permission: "granted" });
  await start(page);
  await expect(page.locator(".ar-header small")).toHaveText("LIVE");
  await pose(page);
  await expect(page.locator(".ar-view")).toHaveAttribute("data-ready", "true");
}

async function chooseMoon(page: Page) {
  await button(page, "Camera alignment").click();
  await page
    .locator(".alignment-targets button")
    .filter({ hasText: "Moon" })
    .click();
  await expect(page.locator(".sight-ring")).toBeVisible();
  await pose(page);
}
test("a real-object sighting corrects heading and tilt, then measures lens width with no camera restart", async ({
  page,
}, info) => {
  await begin(page);
  const view = page.locator(".ar-view");
  await button(page, "Camera alignment").click();
  await expect(page.locator(".sensor-readout")).toContainText(
    "Compass · accuracy unavailable",
  );
  await expect(page.locator(".alignment-targets button").first()).toContainText(
    "Moon",
  );
  await expect(page.locator(".alignment-targets")).not.toContainText("Sun");
  await shot(page, info, "alignment");
  await page.locator(".alignment-targets button").first().click();
  await pose(page);
  await expect(view).toHaveAttribute("data-rendered-objects", "0");
  const { width, height } = page.viewportSize()!;
  const ring = await page.locator(".sight-ring").boundingBox();
  expect(ring!.x + ring!.width / 2).toBeCloseTo(width / 2, 0);
  expect(ring!.y + ring!.height / 2).toBeCloseTo(height / 2, 0);
  await shot(page, info, "sight");
  await button(page, "Align with the Moon").click();
  await expect(view).toHaveAttribute("data-alignment", "moon");
  await expect(page.locator(".sheet-result")).toContainText(
    "Aligned with the Moon",
  );
  await expect(page.locator(".ar-status span").first()).toContainText(
    "195° · altitude 59°",
  );
  const result = await page.locator(".sheet-result").boundingBox();
  expect(result!.y).toBeGreaterThan(height / 2 + 15);
  await shot(page, info, "corrected");
  await page.getByRole("button", { name: /Measure lens width/ }).click();
  await expect(button(page, "Set lens width")).toBeDisabled();
  // A 720×1280 source fills the viewport. WebKit’s shorter viewport
  // crops the top and bottom, so the mark spans less of the source.
  const fullHeight = Math.max(height, (width * 1280) / 720);
  const delta =
    (Math.atan(
      ((0.58 * height) / fullHeight) * Math.tan((76 * Math.PI) / 360),
    ) *
      180) /
    Math.PI;
  await page.clock.runFor(350);
  await pose(page, 183.7, 57.4 - delta);
  await expect(button(page, "Set lens width")).toBeEnabled();
  await shot(page, info, "measure");
  await button(page, "Set lens width").click();
  await button(page, "Done").click();
  expect(
    Math.abs(Number(await view.getAttribute("data-lens")) - 76),
  ).toBeLessThan(0.15);
  await expect(page.locator(".ar-accuracy")).toContainText(
    "Aligned to the Moon",
  );
  const measured = Number(await view.getAttribute("data-fov"));
  await button(page, "Camera alignment").click();
  await button(page, "Reset alignment and lens").click();
  await expect(view).toHaveAttribute("data-alignment", "auto");
  expect(Number(await view.getAttribute("data-fov"))).toBeLessThan(measured);
  await button(page, "Close alignment").click();
  expect(await mock(page, "cameraRequests")).toBe(1);
  expect(await mock(page, "permissionCalls")).toEqual([true]);
  expect(await mock(page, "locationRequests")).toBe(1);
});

test("camera guidance and the alignment reset respect the observing place and camera lifecycle", async ({
  page,
}) => {
  await begin(page);
  await button(page, "Find an object").click();
  await page.getByLabel("Search sky objects").fill("Moon");
  await page.locator(".ar-results button").first().click();
  await button(page, "Align").click();
  await pose(page);
  await button(page, "Align with the Moon").click();
  await button(page, "Done").click();
  await expect(page.locator(".ar-view")).toHaveAttribute(
    "data-alignment",
    "moon",
  );
  await button(page, "Sky display settings").click();
  await button(page, "Change observing location").click();
  await button(page, "Sydney").click();
  await expect(page.locator(".ar-view")).toHaveAttribute(
    "data-alignment",
    "auto",
  );
  await button(page, "Close display settings").click();
  await button(page, "Map").click();
  await expect(button(page, "Camera alignment")).toHaveCount(0);
  expect(await mock(page, "trackStops")).toBe(1);
});

test("unreliable, quiet and interrupted readings cannot be used for a sighting", async ({
  page,
}) => {
  await begin(page);
  await chooseMoon(page);
  await page.clock.runFor(4400);
  await expect(button(page, "Align with the Moon")).toBeDisabled();
  await expect(page.locator(".sight-hint")).toContainText("refresh");
  await pose(page, 5, 0);
  await expect(button(page, "Align with the Moon")).toBeDisabled();
  await button(page, "Cancel alignment").click();
  await emit(page, {
    alpha: 19,
    beta: 147,
    gamma: 0,
    absolute: false,
    heading: 184,
    accuracy: 40,
  });
  await expect(page.locator(".ar-accuracy")).toContainText("±40°");
  await button(page, "Camera alignment").click();
  await page.locator(".alignment-targets button").first().click();
  await expect(button(page, "Align with the Moon")).toBeDisabled();
  await expect(page.locator(".sight-hint")).toContainText("metal");
  await mock(page, "muteCamera()");
  await expect(page.locator(".sight-ring")).toHaveCount(0);
  await expect(page.locator(".ar-view")).toHaveAttribute("data-ready", "false");
  await mock(page, "unmuteCamera()");
  await expect(page.locator(".ar-view")).toHaveAttribute(
    "data-alignment",
    "auto",
  );
});

test("independent rotation evidence suppresses a frozen overlay and fresh readings recover it", async ({
  page,
}) => {
  await begin(page);
  await page.clock.runFor(4200);
  await expect(page.locator(".ar-accuracy")).toContainText("Last reading");
  await expect(page.locator(".ar-view")).toHaveAttribute("data-ready", "true");
  for (let n = 0; n < 5; n++) {
    await page.evaluate(() =>
      window.dispatchEvent(
        Object.assign(new Event("devicemotion"), {
          rotationRate: { alpha: 40, beta: 0, gamma: 0 },
        }),
      ),
    );
    await page.clock.runFor(60);
  }
  await expect(page.locator(".ar-view")).toHaveAttribute("data-ready", "false");
  await expect(page.locator(".ar-callout")).toContainText("Tracking stopped");
  await pose(page, 165);
  await expect(page.locator(".ar-view")).toHaveAttribute("data-ready", "true");
  expect(await mock(page, "cameraRequests")).toBe(1);
});

test("alignment controls stay reachable across portrait, compact landscape and desktop widths", async ({
  page,
}, info) => {
  await begin(page);
  for (const [width, height] of [
    [320, 568],
    [667, 375],
    [1280, 800],
  ]) {
    await page.setViewportSize({ width, height });
    await chooseMoon(page);
    const ring = page.locator(".sight-ring");
    await expect(ring).toBeInViewport();
    await expect(button(page, "Align with the Moon")).toBeInViewport();
    const center = await ring.boundingBox(),
      sheet = await page.locator(".ar-sheet").boundingBox();
    expect(
      center!.y + center!.height < sheet!.y ||
        center!.x + center!.width < sheet!.x,
    ).toBe(true);
    expect(
      await page
        .locator(".ar-sheet")
        .evaluate((e) => e.scrollWidth <= e.clientWidth),
    ).toBe(true);
    await shot(page, info, "sight-" + width);
    await button(page, "Cancel alignment").click();
  }
  await button(page, "Camera alignment").click();
  await shot(page, info, "alignment-desktop");
});

test("a denied motion retry cannot present a cached or late orientation as live", async ({
  page,
}) => {
  await begin(page);
  await page.clock.runFor(4200);
  await button(page, "Camera alignment").click();
  await mock(page, "permissionMode = 'pending'");
  await button(page, "Retry motion").click();
  await pose(page);
  await expect(page.locator(".ar-view")).toHaveAttribute("data-ready", "false");
  await mock(page, "resolveMotion('denied')");
  await pose(page, 133);
  await expect(page.locator(".ar-callout")).toContainText(
    "Motion access is off",
  );
  await expect(page.locator(".ar-view")).toHaveAttribute("data-ready", "false");
  await mock(page, "permissionMode = 'granted'");
  await button(page, "Enable motion").click();
  await pose(page, 123);
  await expect(page.locator(".ar-view")).toHaveAttribute("data-ready", "true");
  expect(await mock(page, "cameraRequests")).toBe(1);
});
test("WebKit heading fixes can lag phone motion and an invalid compass cannot keep an alignment", async ({
  page,
}, info) => {
  await openApp(page, { permission: "granted" });
  await start(page);
  await expect(page.locator(".ar-header small")).toHaveText("LIVE");
  const frame = page.locator(".ar-view");
  const ios = (alpha: number, accuracy = 7) =>
    emit(page, {
      alpha,
      beta: 147.4,
      gamma: 0,
      absolute: false,
      heading: 183.7,
      accuracy,
    });
  await ios(123);
  await expect(page.locator(".ar-accuracy")).toContainText("±7°");
  await shot(page, info, "compass");
  await button(page, "Camera alignment").click();
  await page.locator(".alignment-targets button").first().click();
  await ios(123);
  await button(page, "Align with the Moon").click();
  await button(page, "Done").click();
  await expect(frame).toHaveAttribute("data-alignment", "moon");
  await ios(117);
  await expect(page.locator(".ar-status span").first()).toContainText("201°");
  await ios(117, -1);
  await expect(frame).toHaveAttribute("data-ready", "false");
  await expect(frame).toHaveAttribute("data-alignment", "auto");
  await expect(page.locator(".ar-callout")).toContainText("cannot find north");
});

test("a second, separated star checks the correction without overwriting it", async ({
  page,
}, info) => {
  await begin(page);
  await chooseMoon(page);
  await button(page, "Align with the Moon").click();
  await button(page, "Done").click();
  await button(page, "Camera alignment").click();
  await page
    .locator(".alignment-targets button")
    .filter({ hasText: "Vega" })
    .click();
  // Vega is at 356.5° / 52.5°. Apply the same biased sensor frame used to
  // calibrate with the Moon, now pointing over 160° away in azimuth.
  await page.clock.runFor(350);
  await pose(page, 345.5, 50.5);
  const offset = page.locator(".sight-check strong");
  await expect(offset).toHaveText(/^0\.[01]°$/);
  await shot(page, info, "verify");
  await page.clock.runFor(350);
  await pose(page, 345.5, 53.5);
  await expect(offset).toHaveText(/^3\.0°$/);
  await button(page, "Cancel alignment").click();
  await expect(page.locator(".ar-view")).toHaveAttribute(
    "data-alignment",
    "moon",
  );
  await button(page, "Stop camera").click();
  await expect(page.locator(".ar-view")).toHaveAttribute(
    "data-alignment",
    "auto",
  );
});

test("loss and recovery of north within one paint invalidates the previous sighting", async ({
  page,
}) => {
  await openApp(page);
  await start(page);
  await expect(page.locator(".ar-header small")).toHaveText("LIVE");
  const view = page.locator(".ar-view");
  await emit(page, {
    alpha: 123,
    beta: 147.4,
    gamma: 0,
    absolute: false,
    heading: 183.7,
    accuracy: 8,
  });
  await button(page, "Camera alignment").click();
  await page.locator(".alignment-targets button").first().click();
  await button(page, "Align with the Moon").click();
  await expect(view).toHaveAttribute("data-alignment", "moon");
  await expect(page.locator(".sheet-result")).toBeVisible();
  await page.evaluate(() => {
    for (const accuracy of [-1, 6])
      window.dispatchEvent(
        Object.assign(new Event("deviceorientation"), {
          alpha: 15,
          beta: 147.4,
          gamma: 0,
          absolute: false,
          webkitCompassHeading: 200,
          webkitCompassAccuracy: accuracy,
        }),
      );
  });
  await page.clock.runFor(25);
  await expect(view).toHaveAttribute("data-ready", "true");
  await expect(view).toHaveAttribute("data-alignment", "auto");
  await expect(page.locator(".sheet-result")).toHaveCount(0);
  await expect(page.locator(".ar-status span").first()).toContainText("200°");
});
