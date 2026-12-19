import { expect, test } from "./fixtures";
import type { Page } from "@playwright/test";
import { mock, openApp, ready } from "./mocks";

const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const zoom = (page: Page) =>
  page
    .locator(".ar-view")
    .evaluate((el) => Number(el.getAttribute("data-zoom")));
async function enterMap(page: Page) {
  await openApp(page);
  await button(page, "Explore without camera").click();
  await button(page, "Singapore").click();
  await expect(page.locator(".ar-view")).toHaveAttribute("data-ready", "true");
  expect(await mock(page, "order")).toEqual([]);
}
async function find(page: Page, name: string) {
  await button(page, "Find an object").click();
  const field = page.getByLabel("Search sky objects");
  await expect(field).toBeFocused();
  await field.fill(name);
  await page.locator(".ar-results button").first().click();
  await page.clock.runFor(500);
}
test("camera-free setup, drag, zoom, reset, and keyboard pan use no hardware", async ({
  page,
}, info) => {
  await enterMap(page);
  await info.attach("map", {
    body: await page.screenshot(),
    contentType: "image/png",
  });
  const canvas = page.locator(".ar-canvas");
  await button(page, "Zoom in").click();
  expect(await zoom(page)).toBeCloseTo(1.5);
  await canvas.press("+");
  expect(await zoom(page)).toBeCloseTo(2.25);
  await canvas.press("0");
  expect(await zoom(page)).toBe(1);
  const stage = page.locator(".ar-status span").first();
  await button(page, "Face north and reset zoom").click();
  await page.clock.runFor(500);
  await canvas.press("ArrowLeft");
  await expect(stage).toContainText("355°");
  const box = (await canvas.boundingBox())!;
  await page.mouse.move(box.width / 2, box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.width / 2 - 90, box.height / 2 + 25, { steps: 8 });
  await page.mouse.up();
  await page.clock.runFor(850);
  await expect(stage).not.toContainText("355°");
  await expect(page.locator(".ar-sheet")).toHaveCount(0);
  expect(await mock(page, "order")).toEqual([]);
});

for (const action of ["Map", "Explore without camera"]) {
  test(`${action} stops the camera before asking for a missing location`, async ({
    page,
  }) => {
    await openApp(page, { permission: "granted" });
    await ready(page);
    await button(page, "Sky display settings").click();
    await mock(page, "locationMode = 'denied'");
    await button(page, "Use current location").click();
    await expect(page.getByRole("alert")).toContainText(
      "Location access is off",
    );
    await button(page, "Close display settings").click();
    await button(page, action).click();
    await expect(
      page.getByRole("dialog", { name: "Where are you looking up?" }),
    ).toBeVisible();
    expect(await mock(page, "trackStops")).toBe(1);
    if (action === "Map") {
      await button(page, "Close dialog").click();
      await expect(button(page, "Open camera")).toBeVisible();
      await expect(page.getByRole("alert")).toHaveCount(0);
    } else {
      await button(page, "Singapore").click();
      await expect(button(page, "Close sky map")).toBeVisible();
      await expect(page.locator(".ar-view")).toHaveAttribute(
        "data-ready",
        "true",
      );
    }
    expect(await mock(page, "trackStops")).toBe(1);
    expect(await mock(page, "cameraRequests")).toBe(1);
    expect(await mock(page, "permissionCalls")).toEqual([true]);
  });
}

test("cancelling a map GPS timeout never offers a location retry that opens the camera", async ({
  page,
}) => {
  await openApp(page, { permission: "granted", location: "timeout" });
  await button(page, "Explore without camera").click();
  await button(page, "Use my location").click();
  await expect(page.getByRole("alert")).toContainText(
    "taking longer than usual",
  );
  await button(page, "Close dialog").click();
  await expect(page.getByRole("alert")).toHaveCount(0);
  await expect(button(page, "Try location again")).toHaveCount(0);
  await expect(button(page, "Start stargazing")).toBeVisible();
  await mock(page, "locationMode = 'success'");
  await button(page, "Explore without camera").click();
  await button(page, "Use my location").click();
  await expect(button(page, "Close sky map")).toBeVisible();
  await expect(page.locator(".ar-view")).toHaveAttribute("data-ready", "true");
  expect(await mock(page, "order")).toEqual(["location", "location"]);
  expect(await mock(page, "cameraRequests")).toBe(0);
  expect(await mock(page, "permissionCalls")).toEqual([]);
});

test("a pinch can continue as a one-finger pan without selecting a star", async ({
  page,
  browserName,
}) => {
  await enterMap(page);
  if (browserName === "webkit") {
    // WebKit's Playwright transport can tap but cannot inject native pinches.
    // Exercise the same React handlers with two synthetic PointerEvent IDs.
    // Synthetic contacts aren't registered with the browser capture service.
    const canvas = page.locator(".ar-canvas");
    await canvas.evaluate((el) => {
      el.setPointerCapture = () => {};
    });
    const sendPointer = (type: string, pointerId: number, clientX: number) =>
      canvas.dispatchEvent(type, {
        pointerId,
        pointerType: "touch",
        clientX,
        clientY: 380,
        bubbles: true,
        button: 0,
      });
    await sendPointer("pointerdown", 1, 150);
    await sendPointer("pointerdown", 2, 230);
    await sendPointer("pointermove", 1, 80);
    await sendPointer("pointermove", 2, 300);
    await expect.poll(() => zoom(page)).toBeCloseTo(2.75, 1);
    await sendPointer("pointerup", 2, 300);
    const stage = page.locator(".ar-status span").first();
    const before = await stage.innerText();
    await sendPointer("pointermove", 1, 130);
    await sendPointer("pointerup", 1, 130);
    await expect(stage).not.toHaveText(before);
    expect(await zoom(page)).toBeCloseTo(2.75, 1);
    await expect(page.locator(".ar-sheet")).toHaveCount(0);
    await sendPointer("pointerdown", 1, 140);
    await sendPointer("pointerdown", 2, 240);
    await sendPointer("pointercancel", 2, 240);
    await button(page, "Reset zoom").click();
    expect(await zoom(page)).toBe(1);
    return;
  }
  const client = await page.context().newCDPSession(page);
  const send = (
    type: "touchStart" | "touchMove" | "touchEnd" | "touchCancel",
    xs: number[],
  ) =>
    client.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: xs.map((x, id) => ({ x, id, y: 380 })),
    });
  try {
    await send("touchStart", [150, 230]);
    await send("touchMove", [110, 270]);
    await send("touchMove", [80, 300]);
    await expect.poll(() => zoom(page)).toBeCloseTo(2.75, 1);
    // CDP touchEnd lists released contacts. Leave the first finger down.
    await client.send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [{ x: 300, id: 1, y: 380 }],
    });
    const before = await page.locator(".ar-status span").first().innerText();
    await send("touchMove", [130]);
    await send("touchEnd", []);
    await expect(page.locator(".ar-status span").first()).not.toHaveText(
      before,
    );
    expect(await zoom(page)).toBeCloseTo(2.75, 1);
    await expect(page.locator(".ar-sheet")).toHaveCount(0);
    await send("touchStart", [140, 240]);
    await send("touchCancel", []);
    await button(page, "Reset zoom").click();
    expect(await zoom(page)).toBe(1);
  } finally {
    await client.detach();
  }
});

test("search centers a faint target, taps the label, recenters and clears", async ({
  page,
}, info) => {
  await enterMap(page);
  await button(page, "Sky display settings").click();
  await page.getByLabel("Faintest stars").fill("0");
  await button(page, "Close display settings").click();
  await find(page, "HIP");
  await expect(page.locator(".ar-bottom")).toContainText("is in your view");
  const name = await page.locator(".ar-target strong").innerText();
  const box = (await page.locator(".ar-canvas").boundingBox())!;
  await page.touchscreen.tap(box.width / 2 + 39, box.height / 2 - 10);
  await expect(page.locator(".ar-sheet-title h2")).toHaveText(name);
  await button(page, "Close object information").click();
  const canvas = page.locator(".ar-canvas");
  const centered = await page.locator(".ar-status span").first().innerText();
  await canvas.press("ArrowRight");
  await button(page, "Center").click();
  await page.clock.runFor(500);
  await expect(page.locator(".ar-status span").first()).toHaveText(centered);
  await info.attach("centered", {
    body: await page.screenshot(),
    contentType: "image/png",
  });
  await button(page, "Clear target").click();
  await expect(page.locator(".ar-target")).toHaveCount(0);
});

test("below-horizon target offers a real sky preview, then returns to live time", async ({
  page,
}) => {
  await enterMap(page);
  await button(page, "Find an object").click();
  await button(page, "Above horizon").click();
  await expect(
    page.locator(".ar-results button").filter({ hasText: "Below horizon" }),
  ).toHaveCount(0);
  await button(page, "Above horizon").click();
  await page
    .locator(".ar-results button")
    .filter({ hasText: "Below horizon" })
    .first()
    .click();
  await expect(page.locator(".ar-bottom")).toContainText("below your horizon");
  await page.getByRole("button", { name: /Preview / }).click();
  await page.clock.runFor(500);
  await expect(page.locator(".ar-view")).toHaveAttribute(
    "data-preview",
    "true",
  );
  await expect(page.locator(".ar-bottom")).toContainText("in your view");
  await button(page, "Return to now").click();
  await expect(page.locator(".ar-bottom")).toContainText("below your horizon");
  await button(page, "Observing time").click();
  await page.getByLabel("Observing date and time").fill("2026-12-12T09:45");
  await button(page, "Preview sky").click();
  await expect(page.locator(".ar-view")).toHaveAttribute(
    "data-preview",
    "true",
  );
  await button(page, "Camera").click();
  await expect(page.locator(".ar-view")).toHaveAttribute(
    "data-preview",
    "false",
  );
  await expect(page.locator(".ar-header small")).toHaveText("LIVE");
  expect(await mock(page, "order")).toEqual(["camera"]);
});

test("camera digital zoom, heading reset and switching to map keep one stream", async ({
  page,
}) => {
  await openApp(page);
  await ready(page);
  const status = page.locator(".ar-status span").first();
  const before = await status.innerText();
  await button(page, "Zoom in").click();
  await expect(page.locator("video")).toHaveCSS(
    "transform",
    "matrix(1.5, 0, 0, 1.5, 0, 0)",
  );
  await button(page, "Sky display settings").click();
  await page.getByLabel("Heading adjustment").fill("10");
  await expect(status).not.toHaveText(before);
  await button(page, "Reset heading").click();
  await expect(status).toHaveText(before);
  await button(page, "Close display settings").click();
  await button(page, "Map").click();
  expect(await mock(page, "trackStops")).toBe(1);
  expect(await mock(page, "cameraRequests")).toBe(1);
  await expect(status).toHaveText(before);
});

test("a stalled preview clears overlays and resumes without reopening the camera", async ({
  page,
}) => {
  await openApp(page);
  await ready(page);
  await page.locator("video").dispatchEvent("waiting");
  await expect(page.locator(".ar-view")).toHaveAttribute("data-ready", "false");
  await page.clock.runFor(8200);
  await button(page, "Resume preview").click();
  await expect(page.locator(".ar-view")).toHaveAttribute("data-ready", "true");
  expect(await mock(page, "cameraRequests")).toBe(1);
});

test("controls stay tappable in portrait and short landscape", async ({
  page,
}, info) => {
  await enterMap(page);
  await find(page, "Moon");
  for (const [width, height] of [
    [320, 568],
    [568, 320],
    [844, 390],
    [390, 844],
  ]) {
    await page.setViewportSize({ width, height });
    await page.clock.runFor(120);
    const blocked = await page
      .locator(".ar-view button:visible:not([disabled])")
      .evaluateAll((buttons) =>
        buttons
          .filter((b) => {
            const { x, y, width, height } = b.getBoundingClientRect();
            return (
              !b.contains(
                document.elementFromPoint(x + width / 2, y + height / 2),
              ) ||
              x < 0 ||
              x + width > innerWidth + 1 ||
              y < 0 ||
              y + height > innerHeight + 1
            );
          })
          .map((b) => b.getAttribute("aria-label") || b.textContent),
      );
    expect(blocked, width + "x" + height).toEqual([]);
    await info.attach("moon-" + width, {
      body: await page.screenshot(),
      contentType: "image/png",
    });
  }
});

test("offscreen guidance and sky display options respond to the selected direction", async ({
  page,
}) => {
  await enterMap(page);
  await find(page, "Moon");
  const canvas = page.locator(".ar-canvas");
  for (let i = 0; i < 24; i++) await canvas.press("ArrowRight");
  await expect(page.locator(".direction-cue")).toBeVisible();
  await button(page, "Center").click();
  await page.clock.runFor(500);
  await expect(page.locator(".direction-cue")).toHaveCount(0);
  await button(page, "Sky display settings").click();
  await page.getByLabel("Red night mode").check();
  await page.getByLabel("Object names").uncheck();
  await page.getByLabel("Constellation lines").uncheck();
  await button(page, "Close display settings").click();
  await expect(page.locator(".ar-view")).toHaveAttribute("data-night", "true");
  await expect(page.locator(".ar-bottom")).toContainText(
    "Moon is in your view",
  );
});

test("the search field and first result stay in the visual viewport with a keyboard", async ({
  page,
}) => {
  await enterMap(page);
  await button(page, "Find an object").click();
  await page.getByLabel("Search sky objects").fill("Sirius");
  await page.evaluate(() => {
    const viewport = window.visualViewport!;
    Object.defineProperties(viewport, {
      height: { configurable: true, value: 332 },
      offsetTop: { configurable: true, value: 40 },
    });
    viewport.dispatchEvent(new Event("resize"));
  });
  for (const selector of [".ar-search", ".ar-results button"]) {
    const bounds = (await page.locator(selector).first().boundingBox())!;
    expect(bounds.y).toBeGreaterThanOrEqual(40);
    expect(bounds.y + bounds.height).toBeLessThanOrEqual(372);
  }
});

test("a lone marker at the dock edge cannot toggle nearby results on every frame", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await enterMap(page);
  await button(page, "Sky display settings").click();
  await page.getByLabel("Faintest stars").fill("0");
  await button(page, "Close display settings").click();
  await find(page, "Moon");
  for (let click = 0; click < 4; click++) await button(page, "Zoom in").click();
  expect(await zoom(page)).toBe(8);
  await button(page, "Clear target").click();
  const row = page.locator(".ar-nearby");
  await expect(row.locator("button")).toHaveCount(1);
  await expect(row).toContainText("Moon");
  const dock = page.locator(".sky-dock");
  const top = (await dock.boundingBox())!.y;
  const { width, height } = (await page.locator(".ar-canvas").boundingBox())!;
  await page.mouse.move(width / 2, height / 2);
  await page.mouse.down();
  // The chart reserves four pixels above the panel. Previously the smaller
  // empty message would expose this same marker and bring the button back.
  await page.mouse.move(width / 2, top - 1);
  await page.mouse.up();
  await expect(page.locator(".ar-view")).toHaveAttribute(
    "data-rendered-objects",
    "1",
  );
  await expect(row).toContainText("No objects here");
  for (let i = 0; i < 5; i++) {
    await page.clock.runFor(35);
    expect((await dock.boundingBox())!.y).toBeCloseTo(top, 1);
    expect(await row.locator("button").count()).toBe(0);
  }
});

test("country search works over a small keyboard, Enter selects Muscat without a location prompt", async ({
  page,
}) => {
  await openApp(page, { permission: "granted" });
  await button(page, "Explore without camera").click();
  const field = page.getByLabel("Search cities and countries");
  await field.fill("Oman");
  const first = page.locator(".place-results button").first();
  await expect(first).toContainText("Muscat");
  await page.evaluate(() => {
    const vp = window.visualViewport!;
    Object.defineProperties(vp, {
      height: { configurable: true, value: 261 },
      offsetTop: { configurable: true, value: 25 },
    });
    vp.dispatchEvent(new Event("resize"));
  });
  await page.clock.runFor(40);
  for (const el of [field, first]) {
    const box = (await el.boundingBox())!;
    expect(box.y).toBeGreaterThanOrEqual(25);
    expect(box.y + box.height).toBeLessThanOrEqual(286);
  }
  await field.press("Enter");
  await expect(page.locator(".ar-status")).toContainText("Muscat");
  expect(await mock(page, "order")).toEqual([]);
});

test("the Adelaide article opens on Rigel, then gives back the saved place", async ({
  page,
}) => {
  await enterMap(page);
  await button(page, "Sky display settings").click();
  await button(page, "Save observing place").click();
  const before = await page.evaluate(() =>
    localStorage.getItem("skyviewer-web.preferences.v1"),
  );
  await page.goto("about:blank");
  await page.goto("/#adelaide");
  await expect(page.locator(".ar-view")).toHaveAttribute(
    "data-preview",
    "true",
  );
  await expect(page.locator(".ar-target")).toContainText("Rigel");
  await expect(page.locator(".ar-bottom")).toContainText(
    "Rigel is in your view",
  );
  await expect(page.locator(".ar-status")).toContainText("Adelaide");
  await expect(page.locator(".ar-status")).toContainText("68°");
  await button(page, "Sky display settings").click();
  await button(page, "Suburbs").click();
  await button(page, "Close display settings").click();
  await button(page, "Your sky").click();
  await expect(page.locator(".ar-location")).toContainText("Singapore");
  expect(await page.evaluate(() => location.hash)).toBe("");
  expect(
    await page.evaluate(() =>
      localStorage.getItem("skyviewer-web.preferences.v1"),
    ),
  ).toBe(before);
  expect(await mock(page, "order")).toEqual([]);
});

test("correct a misspelling and recover a star hidden by the planet filter", async ({
  page,
}) => {
  await enterMap(page);
  await button(page, "Find an object").click();
  const field = page.getByLabel("Search sky objects");
  await field.fill("Siruis");
  await button(page, "Did you mean Sirius?").click();
  await expect(field).toHaveValue("Sirius");
  await button(page, "Planets").click();
  await button(page, "Clear filters").click();
  await field.press("ArrowDown");
  await expect(page.locator(".ar-results button").first()).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator(".ar-target strong")).toHaveText("Sirius");
  expect(await mock(page, "order")).toEqual([]);
});

test("hide controls, keep zoom, restore and adjust star density", async ({
  page,
}) => {
  await enterMap(page);
  const view = page.locator(".ar-view");
  await button(page, "Zoom in").click();
  await button(page, "Hide controls").click();
  await expect(button(page, "Find an object")).toBeHidden();
  await expect(button(page, "Close sky map")).toBeHidden();
  await button(page, "Show controls").click();
  expect(await zoom(page)).toBe(1.5);
  const count = Number(await view.getAttribute("data-rendered-objects"));
  await button(page, "Sky display settings").click();
  await button(page, "City").click();
  await expect(page.getByLabel("Faintest stars")).toHaveValue("2");
  await button(page, "Close display settings").click();
  expect(Number(await view.getAttribute("data-rendered-objects"))).toBeLessThan(
    count,
  );
  await page.keyboard.press("/");
  await expect(page.getByLabel("Search sky objects")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(button(page, "Find an object")).toBeFocused();
  expect(await mock(page, "order")).toEqual([]);
});

test("a short landscape launch keeps both observing modes immediately accessible", async ({
  page,
}) => {
  await page.setViewportSize({ width: 568, height: 320 });
  await openApp(page);
  for (const label of ["Start stargazing", "Explore without camera"]) {
    const el = button(page, label);
    await expect(el).toBeInViewport({ ratio: 0.99 });
    expect(
      await el.evaluate((button) => {
        const b = button.getBoundingClientRect();
        return button.contains(
          document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2),
        );
      }),
    ).toBe(true);
  }
});

test("information previews a hidden object directly and returns to the present", async ({
  page,
}) => {
  await enterMap(page);
  await button(page, "Find an object").click();
  await page
    .locator(".ar-results button")
    .filter({ hasText: "Below horizon" })
    .first()
    .click();
  await button(page, "Information ↗").click();
  const sheet = page.locator(".sheet-information");
  await expect(sheet).toContainText("Below the horizon at this time");
  await sheet.getByRole("button", { name: /^Preview / }).click();
  await page.clock.runFor(500);
  await expect(page.locator(".ar-view")).toHaveAttribute(
    "data-preview",
    "true",
  );
  await expect(page.locator(".ar-bottom")).toContainText("is in your view");
  await button(page, "Return to now").click();
  await expect(page.locator(".ar-bottom")).toContainText("below your horizon");
  expect(await mock(page, "order")).toEqual([]);
});
test("a failed city list download still offers presets and manual coordinates", async ({
  page,
}) => {
  // Simulate a first visit with neither cache access nor a working city download.
  await page.addInitScript(() =>
    Object.defineProperty(navigator, "serviceWorker", { value: undefined }),
  );
  await page.route("**/assets/places-*.js", (route) => route.abort());
  await openApp(page);
  await button(page, "Explore without camera").click();
  await page.getByLabel("Search cities and countries").fill("Tokyo");
  await expect(page.getByRole("status")).toContainText(
    "City search couldn’t load",
  );
  await button(page, "Clear place search").click();
  await button(page, "Tokyo").click();
  await expect(page.locator(".ar-status")).toContainText("Tokyo");
  expect(await mock(page, "order")).toEqual([]);
});

test("Orion demo needs no location, camera or motion request", async ({
  page,
}) => {
  await openApp(page);
  await button(page, "Try Orion demo").click();
  await expect(page.locator(".ar-target")).toContainText("Rigel");
  await expect(page.locator(".ar-status")).toContainText("Adelaide");
  expect(await mock(page, "order")).toEqual([]);
  await button(page, "Your sky").click();
  await expect(button(page, "Try Orion demo")).toBeVisible();
  expect(await mock(page, "order")).toEqual([]);
});

test("a touch on Orion opens its list without choosing the star under the tap", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openApp(page);
  await button(page, "Try Orion demo").tap();
  await expect(page.locator(".ar-target strong")).toHaveText("Rigel");
  await page.evaluate(() => document.fonts.ready);
  // In the fixed example this is the Orion title. The results sheet puts
  // Betelgeuse at the same location when it opens.
  await page.touchscreen.tap(120, 535);
  await expect(page.getByLabel("Search sky objects")).toHaveValue("Orion");
  const star = page
    .locator(".ar-results button")
    .filter({ hasText: "Betelgeuse" });
  await expect(star).toBeVisible();
  await star.tap();
  await expect(page.locator(".ar-target strong")).toHaveText("Betelgeuse");
  await expect(page.getByLabel("Search sky objects")).toHaveCount(0);
  expect(await mock(page, "order")).toEqual([]);
});

test("step through a preview, hide the galaxy and switch to an unobscured camera", async ({
  page,
}) => {
  await enterMap(page);
  const background = page.locator(".map-background canvas");
  await expect(background).toBeVisible();
  await button(page, "Observing time").click();
  await page.getByLabel("Observing date and time").fill("2026-12-13T23:30");
  await button(page, "Preview sky").click();
  const place = page.locator(".ar-status button");
  const before = await place.innerText();
  await button(page, "Next hour").click();
  await expect(place).not.toHaveText(before);
  await button(page, "Observing time").click();
  await expect(page.getByLabel("Observing date and time")).toHaveValue(
    "2026-12-14T00:30",
  );
  await button(page, "Close observing time").click();
  await button(page, "Previous hour").click();
  await expect(place).toHaveText(before);
  await button(page, "Sky display settings").click();
  await page.getByLabel("Milky Way background").uncheck();
  await expect(background).toHaveCount(0);
  await page.getByLabel("Milky Way background").check();
  await expect(background).toBeVisible();
  await button(page, "Close display settings").click();
  await button(page, "Return to now").click();
  await expect(button(page, "Next hour")).toHaveCount(0);
  expect(await mock(page, "order")).toEqual([]);
  await button(page, "Camera").click();
  await expect(page.locator(".map-background")).toHaveCount(0);
  await expect(page.locator(".ar-header small")).toHaveText("LIVE");
});

test("an unavailable background never blocks the chart or search", async ({
  page,
}) => {
  await page.addInitScript(() =>
    Object.defineProperty(navigator, "serviceWorker", { value: undefined }),
  );
  await page.route("**/assets/milkyway-*.jpg", (route) => route.abort());
  await enterMap(page);
  await expect(page.locator(".map-background canvas")).toHaveCount(0);
  await find(page, "Moon");
  await expect(page.locator(".ar-target strong")).toHaveText("Moon");
});
