import { describe, expect, it } from "vitest";
import { navigate, initialView, zoomFov, midpoint } from "./navigation";
import { deviceAttitude, projectAR } from "./orientation";
const frame = { width: 390, height: 844 };
const point = (az: number, alt: number, view = initialView) =>
  projectAR(
    alt,
    az,
    deviceAttitude(-view.az, 90 + view.alt, 0, 0),
    zoomFov(70, view.zoom),
    390,
    844,
  );
describe("manual sky navigation", () => {
  it.each([
    [1, 110, 500],
    [3, 195, 422],
    [6, 270, 390],
  ])("keeps the anchor under a moving pinch at %sx", (zoom, x, y) => {
    const from = point(12, 40);
    const next = navigate(initialView, frame, from, { x, y }, zoom);
    const p = point(12, 40, next);
    expect(p.x).toBeCloseTo(x, 6);
    expect(p.y).toBeCloseTo(y, 6);
  });
  it("wraps north, scales the drag by magnification, and clamps the horizon and zenith", () => {
    const from = { x: 195, y: 422 },
      to = { x: 220, y: 422 };
    const normal = navigate(initialView, frame, from, to, 1);
    const fine = navigate({ ...initialView, zoom: 4 }, frame, from, to, 4);
    expect(normal.az).toBeGreaterThan(350);
    expect(fine.az).toBeGreaterThan(normal.az);
    expect(
      navigate(initialView, frame, from, { ...from, y: -300 }, 0),
    ).toMatchObject({ alt: 0, zoom: 1 });
    expect(
      navigate(
        { ...initialView, alt: 88 },
        frame,
        from,
        { ...from, y: 1200 },
        20,
      ),
    ).toMatchObject({ alt: 90, zoom: 8 });
  });
  it("keeps pinch distance finite when touches coincide", () => {
    expect(
      midpoint([
        { x: 5, y: 5 },
        { x: 5, y: 5 },
      ]).span,
    ).toBeGreaterThan(0);
  });
  it("camera zoom multiplies projected offsets by the same factor as the video", () => {
    const pose = deviceAttitude(347, 112, 7, 90);
    const a = projectAR(22, 13, pose, 41, 390, 844);
    const b = projectAR(22, 13, pose, zoomFov(41, 3.1), 390, 844);
    expect(b.x - 195).toBeCloseTo(3.1 * (a.x - 195), 8);
    expect(b.y - 422).toBeCloseTo(3.1 * (a.y - 422), 8);
  });
});
