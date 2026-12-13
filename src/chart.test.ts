import { expect, it } from "vitest";
import { getSky, nextAboveHorizon } from "./sky";
import {
  targetDirection,
  prepareStars,
  projectStars,
  hitTest,
  nearestStars,
} from "./chart";
import { deviceAttitude, projectAR } from "./orientation";
import { indexCatalog, searchCatalog } from "./search";
const site = { name: "Singapore", latitude: 1.3521, longitude: 103.8198 };
const date = new Date("2026-12-13T12:00:00Z");
const objects = getSky(date, site);
const sirius = objects.find((o) => o.name === "Sirius")!;
const moon = objects.find((o) => o.name === "Moon")!;
it("finds an actual above-horizon sky for an unavailable star and planet", () => {
  const planet = objects.find((o) => o.kind === "planet" && o.altitude < 0)!;
  expect(sirius.altitude).toBeLessThan(0);
  for (const o of [sirius, planet]) {
    const preview = nextAboveHorizon(o, date, site)!;
    expect(preview.getTime()).toBeGreaterThan(date.getTime());
    expect(
      getSky(preview, site).find((s) => s.id === o.id)!.altitude,
    ).toBeGreaterThanOrEqual(0);
  }
  expect(nextAboveHorizon(sirius, date, { ...site, latitude: 89 })).toBeNull();
});
it("maps label hits to the right object even over a crowded field and limits stray taps", () => {
  const faint = { ...sirius, magnitude: 5.9 };
  const field = [
    { object: faint, x: 100, y: 55 },
    { object: moon, x: 137, y: 63 },
  ];
  expect(
    hitTest({ x: 100, y: 55 }, field, [
      { object: moon, x: 80, y: 43, w: 50, h: 19 },
    ]),
  ).toBe(moon);
  expect(hitTest({ x: 100, y: 55 }, field, [])).toBe(faint);
  expect(hitTest({ x: 90, y: 70 }, field, [])).toBeUndefined();
  expect(
    nearestStars(field, { width: 200, height: 110 }, [
      { x: 90, y: 45, w: 20, h: 20 },
    ]).map((p) => p.object),
  ).toEqual([moon]);
});
it("indexes aliases and puts exact matches before partial matches even below the horizon", () => {
  const index = indexCatalog(objects);
  expect(searchCatalog(objects, index, "hip 32349", false)[0]).toBe(sirius);
  expect(searchCatalog(objects, index, "Sirius", true)).toHaveLength(0);
  expect(
    searchCatalog(objects, index, "", true).every((o) => o.altitude >= 0),
  ).toBe(true);
  const long = objects.filter((o) => o.id.startsWith("hip-1"));
  expect(searchCatalog(objects, index, "hip1", false)).toHaveLength(
    long.length,
  );
  expect(searchCatalog(objects, index, "hip1", false).length).toBeGreaterThan(
    40,
  );
  const match = long.find((o) =>
    long.some((other) => other.id !== o.id && other.id.startsWith(o.id)),
  )!;
  expect(searchCatalog(objects, index, match.id, false)[0]).toBe(match);
});
it("matches the per-object projection across an entire rotated field", () => {
  const pose = deviceAttitude(75, 128, -20, 90),
    frame = { width: 844, height: 390 };
  const stars = prepareStars(objects, 6);
  const projected = projectStars(stars, pose, 65, frame);
  const expected = stars
    .map(({ object }) => ({
      object,
      ...projectAR(object.altitude, object.azimuth, pose, 65, 844, 390),
    }))
    .filter((p) => p.visible);
  expect(projected.length).toBeGreaterThan(10);
  expect(projected.map(({ object, x, y }) => [object.id, x, y])).toEqual(
    expected.map(({ object, x, y }) => [object.id, x, y]),
  );
});
it("points the finder in screen coordinates as the phone rolls", () => {
  const east = { ...sirius, altitude: 0, azimuth: 30 };
  const upright = targetDirection(east, deviceAttitude(0, 90, 0, 0));
  expect(upright.distance).toBeCloseTo(30, 6);
  expect(upright.angle).toBeCloseTo(90, 6);
  expect(targetDirection(east, deviceAttitude(0, 90, 0, 90)).angle).toBeCloseTo(
    0,
    6,
  );
});
