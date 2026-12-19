import { expect, it } from "vitest";
import { celestialFrame, samplePlate } from "./galaxy";
import { deviceAttitude } from "./orientation";
import { adelaide, presets } from "./places";
import { getSky } from "./sky";

it("keeps the background on Rigel's J2000 position across sites and dates", () => {
  // Independent coordinates from the HIP 24436 catalog entry.
  for (const [site, when] of [
    [adelaide, "2026-12-13T11:30Z"],
    [presets[1], "2037-02-17T14:00Z"],
  ] as const) {
    const date = new Date(when);
    const rigel = getSky(date, site).find((s) => s.id === "hip-24436")!;
    const frame = celestialFrame(
      date,
      site,
      deviceAttitude(360 - rigel.azimuth, 90 + rigel.altitude, 0, 0),
    );
    const { x, y, z } = frame.forward;
    expect((Math.atan2(y, x) * 180) / Math.PI).toBeCloseTo(78.6345, 4);
    expect((Math.asin(z) * 180) / Math.PI).toBeCloseTo(-8.2016, 4);
  }
});

it("reads RA to the left, interpolates across 12h and clamps the poles", () => {
  const data = new Uint8ClampedArray(8 * 4);
  for (let i = 0; i < 8; i++) data[i * 4] = i * 10;
  const plate = { data, width: 4, height: 2 } as ImageData;
  expect(samplePlate(plate, 1, 0, 0)).toBeCloseTo(35);
  expect(samplePlate(plate, 0, 1, 0)).toBeCloseTo(25);
  expect(samplePlate(plate, 0, -1, 0)).toBeCloseTo(45);
  expect(samplePlate(plate, -1, 1e-10, 0)).toBeCloseTo(35);
  expect(samplePlate(plate, -1, -1e-10, 0)).toBeCloseTo(35);
  expect(samplePlate(plate, 0, 0, 1)).toBeCloseTo(15);
  expect(samplePlate(plate, 0, 0, -1)).toBeCloseTo(55);
});
