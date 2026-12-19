import { test, expect } from "./fixtures";

test("cold offline launch includes city search, star search and the story preview", async ({
  page,
  context,
}) => {
  await page.goto("/");
  const status = page.locator(".offline-button");
  await expect(status).toContainText("Ready offline", { timeout: 15000 });
  await status.click();
  await expect(page.locator(".install-sheet")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator(".install-sheet")).toBeHidden();
  const url = page.url();
  await page.close();
  await context.setOffline(true);
  const offline = await context.newPage();
  await offline.goto(url + "?trip=1");
  await expect(offline.locator(".offline-button")).toContainText(
    "Ready offline",
  );
  await offline.getByRole("button", { name: "Explore without camera" }).click();
  await offline.getByLabel("Search cities and countries").fill("Oman");
  await offline.locator(".place-results button").first().click();
  await expect(offline.locator(".ar-status")).toContainText("Muscat");
  await expect(offline.locator(".map-background canvas")).toBeVisible();
  await offline.getByRole("button", { name: "Find an object" }).click();
  await offline.getByLabel("Search sky objects").fill("Sirius");
  await expect(offline.locator(".ar-results button").first()).toContainText(
    "Sirius",
  );
  await offline.goto(url + "#adelaide");
  await expect(offline.locator(".ar-target")).toContainText("Rigel");
  await expect(offline.locator(".ar-status")).toContainText("Adelaide");
});

test("install prompt is user initiated and offline cache excludes unrelated URLs", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.locator(".offline-button")).toContainText("Ready offline", {
    timeout: 15000,
  });
  const keys = await page.evaluate(async () => {
    const event = Object.assign(
      new Event("beforeinstallprompt", { cancelable: true }),
      {
        prompt: async () => {
          document.title = "Installation requested";
        },
      },
    );
    window.dispatchEvent(event);
    const name = (await caches.keys()).find((key) =>
      key.startsWith("skyviewer:"),
    )!;
    return (await (await caches.open(name)).keys()).map(
      (req) => new URL(req.url).pathname,
    );
  });
  expect(keys).toContain("/icon-192.png");
  expect(keys).toContain("/icon-512.png");
  for (const name of ["milkyway-", "twilight-", "newsreader-"])
    expect(keys.some((k) => k.includes(name))).toBe(true);
  expect(keys.some((k) => k.includes("places-"))).toBe(true);
  expect(
    keys.every(
      (k) =>
        k.startsWith("/assets/") ||
        [
          "/index.html",
          "/favicon.svg",
          "/manifest.webmanifest",
          "/icon-192.png",
          "/icon-512.png",
          "/THIRD_PARTY_NOTICES.txt",
        ].includes(k),
    ),
  ).toBe(true);
  await page.locator(".offline-button").click();
  await expect(page).not.toHaveTitle("Installation requested");
  await page
    .getByRole("button", { name: "Install SkyViewer", exact: true })
    .click();
  await expect(page).toHaveTitle("Installation requested");
});

test("a missing city chunk is repaired without touching other caches", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.locator(".offline-button")).toContainText("Ready offline", {
    timeout: 15000,
  });
  await page.evaluate(async () => {
    const name = (await caches.keys()).find((k) => k.startsWith("skyviewer:"))!;
    const cache = await caches.open(name);
    const city = (await cache.keys()).find((r) => r.url.includes("places-"))!;
    await cache.delete(city);
    await caches.open("unrelated-site");
  });
  await page.reload();
  await expect(page.locator(".offline-button")).toContainText("Ready offline");
  expect(
    await page.evaluate(async () => {
      const keys = await caches.keys();
      const cache = await caches.open(
        keys.find((k) => k.startsWith("skyviewer:"))!,
      );
      return (
        keys.includes("unrelated-site") &&
        (await cache.keys()).some((r) => r.url.includes("places-"))
      );
    }),
  ).toBe(true);
});
