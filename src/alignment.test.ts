import { describe, expect, it } from "vitest";
import {
  alignmentTargets,
  cameraAttitude,
  canAlign,
  lensMark,
  pointing,
  solveLens,
  solvePointing,
} from "./alignment";
import {
  deviceAttitude,
  effectiveHorizontalFov,
  projectAR,
} from "./orientation";
import { type SkyObject } from "./sky";
import { zoomFov } from "./navigation";
import { rotationDistance } from "./tracking";

const moon: SkyObject = {
  id: "moon",
  kind: "moon",
  name: "Moon",
  altitude: 34,
  azimuth: 2,
  magnitude: -11,
  ra: 0,
  dec: 0,
};
describe("reference selection and pointing", () => {
  it("prioritizes a suitable selected target then the Moon and bright stars, excluding the Sun and nearby objects", () => {
    const sun: SkyObject = {
      ...moon,
      id: "sun",
      kind: "sun",
      altitude: 30,
      azimuth: 90,
    };
    const star: SkyObject = {
      ...moon,
      id: "star",
      kind: "star",
      magnitude: -1,
    };
    const targets = [
      star,
      sun,
      { ...star, azimuth: 70, id: "near-sun" },
      { ...star, altitude: 86, id: "zenith" },
      { ...star, altitude: 3, id: "horizon" },
      { ...star, magnitude: 4, id: "faint" },
      moon,
    ];
    expect(alignmentTargets(targets).map((t) => t.id)).toEqual([
      "moon",
      "star",
    ]);
    expect(alignmentTargets(targets, "star")[0]).toBe(star);
    expect(canAlign(sun)).toBe(false);
  });
  it.each([0, 90, 180, 270])(
    "applies true north and screen angle once for a %i degree display",
    (screen) => {
      const base = deviceAttitude(81, 133, 15, 0);
      const actual = cameraAttitude(base, screen, -8.5, 0);
      const expected = deviceAttitude(81, 133, 15, screen, -8.5);
      expect(rotationDistance(actual, expected)).toBeLessThan(0.00001);
    },
  );
  it.each([0, 90, 270])(
    "centers the reference across north with roll at screen angle %i",
    (screen) => {
      const raw = cameraAttitude(deviceAttitude(8, 121, 3, 0), screen, 2, 0);
      const { yaw, tilt } = solvePointing(raw, moon).value!;
      expect(yaw).toBeGreaterThan(0);
      expect(tilt).toBeGreaterThan(0);
      const result = cameraAttitude(raw, 0, yaw, tilt);
      const center = projectAR(
        moon.altitude,
        moon.azimuth,
        result,
        40,
        390,
        800,
      );
      expect(center.x).toBeCloseTo(195, 8);
      expect(center.y).toBeCloseTo(400, 8);
      const another = cameraAttitude(
        deviceAttitude(230, 116, -12, screen),
        0,
        yaw,
        tilt,
      );
      const before = pointing(deviceAttitude(230, 116, -12, screen));
      expect(pointing(another).altitude).toBeCloseTo(before.altitude + tilt, 8);
      expect(pointing(another).azimuth).toBeCloseTo(before.azimuth + yaw, 8);
    },
  );
  it("rejects incompatible observations rather than making a large correction", () => {
    expect(
      solvePointing(deviceAttitude(185, 124, 0, 0), moon).value,
    ).toBeUndefined();
    expect(
      solvePointing(deviceAttitude(0, 90, 0, 0), moon).value,
    ).toBeUndefined();
    expect(
      solvePointing(deviceAttitude(0, 170, 0, 0), { ...moon, altitude: 85 })
        .value,
    ).toBeUndefined();
    expect(
      solvePointing(deviceAttitude(0, 124, 0, 0), { ...moon, kind: "sun" })
        .value,
    ).toBeUndefined();
  });
  it("stays finite at the zenith without rotating through the pole", () => {
    const a = cameraAttitude(deviceAttitude(0, 180, 0, 90), 0, 3, 7);
    expect(pointing(a).altitude).toBeCloseTo(90);
    expect(a.right.every(Number.isFinite)).toBe(true);
  });
});
describe("field of view measurement", () => {
  it.each([
    [390, 844, 720, 1280, 72, 1],
    [844, 390, 1280, 720, 84, 1],
    [390, 844, 1920, 1080, 57, 1],
    [768, 1024, 720, 1280, 90, 1.5],
    [1024, 768, 1920, 1080, 107, 2],
  ])(
    "recovers the horizontal field of view from a sighting in a %i×%i viewport",
    (width, height, vw, vh, lens, zoom) => {
      const frame = { width, height },
        video = { width: vw, height: vh },
        mark = lensMark(frame);
      const fov = zoomFov(
        effectiveHorizontalFov(lens, vw, vh, width, height),
        zoom,
      );
      const focal = width / 2 / Math.tan((fov * Math.PI) / 360);
      const base = deviceAttitude(18, 119, 28, 90);
      const ray = base.forward.map(
        (v, i) =>
          v +
          (base.right[i] * (mark.x - width / 2) -
            base.up[i] * (mark.y - height / 2)) /
            focal,
      );
      const target = {
        ...moon,
        azimuth: (Math.atan2(ray[0], ray[1]) * 180) / Math.PI,
        altitude:
          (Math.atan2(ray[2], Math.hypot(ray[0], ray[1])) * 180) / Math.PI,
      };
      const p = projectAR(
        target.altitude,
        target.azimuth,
        base,
        fov,
        width,
        height,
      );
      expect(p.x).toBeCloseTo(mark.x);
      expect(p.y).toBeCloseTo(mark.y);
      expect(solveLens(base, target, frame, video, zoom).value).toBeCloseTo(
        lens,
        7,
      );
    },
  );
  it("rejects a target at the center, wrong edge, opposite hemisphere or outside lens bounds", () => {
    const size = { width: 400, height: 800 };
    for (const [alt, az] of [
      [34, 2],
      [40, 2],
      [5, 45],
      [5, 200],
      [-50, 2],
    ]) {
      expect(
        solveLens(deviceAttitude(-az, 90 + alt, 0, 0), moon, size, size, 1)
          .value,
      ).toBeUndefined();
    }
  });
});
