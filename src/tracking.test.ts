import { describe, expect, it } from "vitest";
import { PoseTracker, rotationDistance } from "./tracking";
import { deviceAttitude } from "./orientation";
import { wrap180, wrap360 } from "./compass";
import {
  alignedAttitude,
  captureIssue,
  compassStatus,
  pointing,
} from "./alignment";

const absolute = (az: number, alt = 30) => ({
  alpha: wrap360(-az),
  beta: 90 + alt,
  gamma: 0,
  absolute: true,
});
const ios = (yaw: number, heading: number, accuracy = 6) => ({
  ...absolute(yaw),
  absolute: false,
  webkitCompassHeading: heading,
  webkitCompassAccuracy: accuracy,
});
const rms = (values: number[]) =>
  Math.sqrt(values.reduce((s, n) => s + n * n, 0) / values.length);

describe("orientation tracking", () => {
  it.each([30, 60, 120])(
    "attenuates stationary jitter without dragging pans at %i Hz",
    (hz) => {
      const filter = new PoseTracker(),
        raw: number[] = [],
        smooth: number[] = [],
        lag: number[] = [];
      for (let frame = 0; frame < hz * 4; frame++) {
        const t = frame / hz;
        const noise =
          0.55 * Math.sin(t * 2 * Math.PI * 5.7) +
          0.2 * Math.cos(t * 2 * Math.PI * 9);
        const p = filter.read(
          absolute(noise, 30 + 0.25 * Math.cos(t * 2 * Math.PI * 7)),
          t * 1000,
        )!;
        if (t > 1) {
          raw.push(noise);
          smooth.push(wrap180(pointing(p.basis).azimuth));
        }
      }
      for (let i = 0; i < hz * 3; i++) {
        const t = i / hz,
          az = 60 * t;
        const p = filter.read(absolute(az), 4000 + t * 1000)!;
        if (t > 0.25)
          lag.push(Math.abs(wrap180(pointing(p.basis).azimuth - az)));
      }
      const peak = Math.max(...lag);
      if (import.meta.env.SKY_METRICS)
        console.log(hz, {
          raw: rms(raw),
          filtered: rms(smooth),
          peakPanLag: peak,
        });
      expect(rms(smooth)).toBeLessThan(0.4 * rms(raw));
      expect(peak).toBeLessThan(0.35);
    },
  );
  it("follows a slow deliberate scan, settles when stopped and handles crossing north", () => {
    const f = new PoseTracker();
    for (let n = 0; n < 241; n++) {
      const az = 350 + Math.min(20, n / 6);
      const p = f.read(absolute(az), (n * 1000) / 60)!;
      expect(Math.abs(wrap180(pointing(p.basis).azimuth - az))).toBeLessThan(
        n > 185 ? 0.01 : 1,
      );
    }
  });
  it("maintains an orthogonal basis through a pole, a roll and a sudden reversal", () => {
    const f = new PoseTracker();
    for (let i = 0; i < 240; i++) {
      const beta = 130 + i * 0.5,
        gamma = 35 * Math.sin(i * 0.04);
      const p = f.read(
        {
          alpha: i < 120 ? 20 : 200,
          beta: wrap180(beta),
          gamma,
          absolute: true,
        },
        i * 16,
      )!;
      expect(
        rotationDistance(p.basis, deviceAttitude(p.alpha, p.beta, p.gamma, 0)),
      ).toBeLessThan(2);
      for (const v of Object.values(p.basis))
        expect(Math.hypot(...v)).toBeCloseTo(1, 10);
      const { right, up } = p.basis;
      expect(right.reduce((a, v, i) => a + v * up[i], 0)).toBeCloseTo(0, 10);
    }
  });
  it("tracks iPhone turns smoothly between magnetic fixes, including north crossing", () => {
    const f = new PoseTracker();
    for (let i = 0; i <= 130; i++) {
      const p = f.read(
        ios(25 + i, wrap360(350 + Math.floor(i / 8) * 8)),
        i * 16,
      )!;
      expect(
        Math.abs(wrap180(pointing(p.basis).azimuth - (350 + i))),
      ).toBeLessThan(1.5);
    }
  });
  it("keeps a visual sighting fixed across a changing WebKit magnetic offset", () => {
    const f = new PoseTracker();
    const reference = f.read(ios(90, 85), 0)!;
    const adjustment = { yaw: 5, tilt: 0, northOffset: reference.northOffset };
    for (let i = 1; i <= 500; i++) f.read(ios(90, 91 + (i % 2)), i * 16);
    const p = f.settle(8200)!;
    expect(pointing(p.basis).azimuth).toBeGreaterThan(90);
    expect(
      pointing(alignedAttitude(p.basis, adjustment, p)).azimuth,
    ).toBeCloseTo(90, 8);
  });
  it("does not wipe out a compass warning when the filter restarts after sparse readings", () => {
    const f = new PoseTracker();
    f.read(ios(30, 80), 0);
    f.read(ios(30, 190), 300);
    f.read(ios(30, 190), 600);
    const p = f.read(ios(30, 190), 900)!;
    expect(p.unstable).toBe(true);
    expect(captureIssue(p, 920)).toMatch(/unsteady/);
    expect(f.settle(2300)?.unstable).toBe(true);
    expect(f.read(ios(30, 80), 2600)?.unstable).toBe(false);
  });
  it("rejects an isolated WebKit magnetic jump and flags sustained disagreement", () => {
    const f = new PoseTracker();
    f.read(ios(30, 80), 0);
    const p = f.read(ios(30, 190), 50)!;
    expect(pointing(p.basis).azimuth).toBeCloseTo(80, 0);
    for (let i = 2; i < 12; i++) f.read(ios(30, 190), i * 50);
    expect(f.read(ios(30, 190), 600)?.unstable).toBe(true);
  });
  it("never derives north from relative data, even after an absolute stream has stopped", () => {
    const f = new PoseTracker();
    f.read(absolute(55), 0);
    expect(f.read({ ...absolute(10), absolute: false }, 500)).toBeNull();
    expect(f.read({ ...absolute(10), absolute: false }, 1600)?.absolute).toBe(
      false,
    );
    expect(pointing(f.read(absolute(315), 1620)!.basis).azimuth).toBeCloseTo(
      315,
    );
    expect(f.read({ ...ios(30, 0, -1), absolute: true }, 1650)?.absolute).toBe(
      false,
    );
  });
  it("quarantines a single implausible jump without losing a confirmed turn", () => {
    const f = new PoseTracker();
    for (let i = 0; i < 20; i++) f.read(absolute(10), i * 16);
    const spike = f.read(absolute(180), 320)!;
    expect(spike.unstable).toBe(true);
    expect(pointing(spike.basis).azimuth).toBeCloseTo(10);
    expect(pointing(f.read(absolute(10), 336)!.basis).azimuth).toBeCloseTo(10);
    f.read(absolute(180), 352);
    expect(pointing(f.read(absolute(181), 368)!.basis).azimuth).toBeCloseTo(
      181,
    );
  });
  it("settles a small final movement on a change-only device", () => {
    const f = new PoseTracker();
    f.read(absolute(36), 0);
    const p = f.read(absolute(37), 16)!;
    expect(pointing(p.basis).azimuth).toBeLessThan(37);
    expect(pointing(f.settle(250)!.basis).azimuth).toBeCloseTo(37);
    expect(f.settle(4200)?.quiet).toBe(true);
  });
  it("does not infer continuous motion from two isolated rotations", () => {
    const f = new PoseTracker();
    f.read(absolute(30), 0);
    expect(f.rotation(90, 500)).toBe(false);
    expect(f.rotation(90, 3500)).toBe(false);
  });
  it("distinguishes a stationary pose from frozen orientation during sustained rotation", () => {
    const f = new PoseTracker();
    f.read(absolute(90), 0);
    expect(f.rotation(0, 8000)).toBe(false);
    expect(f.rotation(50, 8500)).toBe(false);
    expect(f.rotation(0, 8660)).toBe(false);
    expect(f.rotation(90, 9000)).toBe(false);
    expect(f.rotation(90, 9100)).toBe(false);
    expect(f.rotation(90, 9200)).toBe(true);
    expect(f.read(absolute(90), 9250)).toBeNull();
    expect(f.read(absolute(100), 9300)?.absolute).toBe(true);
  });
  it("blocks stale or unreliable fixes without inventing an accuracy for Android", () => {
    const filter = new PoseTracker();
    const android = filter.read(absolute(10), 0)!;
    expect(compassStatus(android)).toContain("unavailable");
    expect(captureIssue(android, 4100)).toMatch(/refresh/);
    const bad = filter.read(ios(90, 80, 35), 50)!;
    expect(captureIssue(bad, 60)).toMatch(/metal/);
    expect(compassStatus(bad)).toContain("35°");
  });
});
