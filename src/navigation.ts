import { wrap180, wrap360 } from "./compass";

export type Point = { x: number; y: number };
export type View = { az: number; alt: number; zoom: number };
export type Frame = { width: number; height: number };

const rad = Math.PI / 180;
export const initialView: View = { az: 0, alt: 35, zoom: 1 };
export const clampZoom = (zoom: number) => Math.max(1, Math.min(8, zoom));
export const clampAltitude = (alt: number) => Math.max(0, Math.min(90, alt));
export const focalLength = (width: number, fov: number) =>
  width / (2 * Math.tan((fov * rad) / 2));
export const zoomFov = (base: number, zoom: number) =>
  (2 * Math.atan(Math.tan((base * rad) / 2) / zoom)) / rad;

// Invert the perspective projection at the gesture midpoint. Keep the same
// sky direction under the fingers as their separation and midpoint change.
export function navigate(
  view: View,
  frame: Frame,
  from: Point,
  to: Point,
  zoom: number,
): View {
  zoom = clampZoom(zoom);
  const f = focalLength(frame.width, 70);
  const x = (from.x - frame.width / 2) / (f * view.zoom);
  const y = (frame.height / 2 - from.y) / (f * view.zoom);
  const u = (to.x - frame.width / 2) / (f * zoom);
  const v = (frame.height / 2 - to.y) / (f * zoom);
  const a = view.alt * rad;
  const sinAlt = (Math.sin(a) + y * Math.cos(a)) / Math.hypot(1, x, y);
  const b =
    Math.asin(
      Math.min(
        1,
        Math.max(-1, (sinAlt * Math.hypot(1, u, v)) / Math.hypot(1, v)),
      ),
    ) - Math.atan(v);
  const oldNorth = Math.cos(a) - y * Math.sin(a);
  const newNorth = Math.cos(b) - v * Math.sin(b);
  const turn = wrap180(
    (Math.atan2(x, oldNorth) - Math.atan2(u, newNorth)) / rad,
  );
  // Near the zenith the inverse has two solutions or none. Stay upright
  // instead of spinning 180 degrees when the anchor crosses the pole.
  if (Math.min(oldNorth, newNorth) < 0.18 || Math.abs(turn) > 85) {
    return {
      az: wrap360(
        view.az +
          (Math.atan(x) - Math.atan(u)) / rad / Math.max(0.35, Math.cos(a)),
      ),
      alt: clampAltitude(view.alt + (Math.atan(y) - Math.atan(v)) / rad),
      zoom,
    };
  }
  return { az: wrap360(view.az + turn), alt: clampAltitude(b / rad), zoom };
}

export function midpoint(points: Point[]) {
  if (points.length < 2) return { ...points[0], span: 0 };
  const [a, b] = points;
  return {
    x: (a.x + b.x) / 2,
    y: (a.y + b.y) / 2,
    span: Math.max(8, Math.hypot(a.x - b.x, a.y - b.y)),
  };
}
