import { wrap180, wrap360 } from "./compass";
import type { Frame, Point } from "./navigation";
import { skyVector, type Attitude, type Vector3 } from "./orientation";
import type { SkyObject } from "./sky";
import { QUIET_MS, type TrackedPose } from "./tracking";

const rad = Math.PI / 180;
export const DEFAULT_LENS = 65;
export interface Alignment {
  yaw: number;
  tilt: number;
  target?: string;
  lens?: number;
  northOffset?: number;
}
export const automatic: Alignment = { yaw: 0, tilt: 0 };

// After the user has supplied a visual reference, do not slowly undo it
// on WebKit by steering toward subsequent magnetic readings. The relative
// frame is only usable while the same live compass stream remains valid.
export function alignedAttitude(
  base: Attitude,
  alignment: Alignment,
  pose: TrackedPose,
) {
  const drift =
    alignment.northOffset !== undefined && pose.northOffset !== undefined
      ? wrap180(alignment.northOffset - pose.northOffset)
      : 0;
  return alignment.yaw || alignment.tilt || drift
    ? cameraAttitude(base, 0, alignment.yaw + drift, alignment.tilt)
    : base;
}

export function pointing({ forward: [e, n, u] }: Attitude) {
  return {
    azimuth: wrap360(Math.atan2(e, n) / rad),
    altitude: Math.atan2(u, Math.hypot(e, n)) / rad,
  };
}

// Apply north correction in earth space and display rotation in screen space.
// Correct elevation about the horizontal axis perpendicular to the line of
// sight, not the phone's X axis (which may be rolled into portrait/landscape).
export function cameraAttitude(
  basis: Attitude,
  screen: number,
  north: number,
  tilt: number,
): Attitude {
  const a = north * rad,
    c = Math.cos(a),
    s = Math.sin(a);
  const [e, n] = basis.forward;
  const radius = Math.hypot(e, n);
  const x = radius > 0 ? n / radius : 1,
    y = radius > 0 ? -e / radius : 0;
  // The horizon axis becomes undefined at a pole. Fade before crossing it.
  const t = tilt * rad * Math.min(1, radius / Math.sin(9 * rad)),
    ct = Math.cos(t),
    st = Math.sin(t);
  function rotate([east, north, up]: Vector3): Vector3 {
    const along = (x * east + y * north) * (1 - ct);
    const E = ct * east + st * y * up + along * x,
      N = ct * north - st * x * up + along * y;
    return [
      c * E + s * N,
      c * N - s * E,
      ct * up + st * (x * north - y * east),
    ];
  }
  const right = rotate(basis.right),
    up = rotate(basis.up),
    b = screen * rad;
  function display(angle: number): Vector3 {
    const u = Math.cos(angle),
      v = Math.sin(angle);
    return [
      u * right[0] - v * up[0],
      u * right[1] - v * up[1],
      u * right[2] - v * up[2],
    ];
  }
  return {
    right: display(b),
    up: display(b - Math.PI / 2),
    forward: rotate(basis.forward),
  };
}

function dot(a: Vector3, b: Vector3) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

export function canAlign(target: SkyObject, sun?: SkyObject) {
  if (
    target.kind === "sun" ||
    target.altitude < 8 ||
    target.altitude > 78 ||
    target.magnitude > 2.5
  )
    return false;
  if (!sun || sun.altitude < 0) return true;
  return (
    dot(
      skyVector(target.altitude, target.azimuth),
      skyVector(sun.altitude, sun.azimuth),
    ) < Math.cos(30 * rad)
  );
}

export function alignmentTargets(objects: SkyObject[], selected?: string) {
  const sun = objects.find((o) => o.kind === "sun");
  function rank(o: SkyObject) {
    return o.id === selected ? -100 : o.kind === "moon" ? -90 : o.magnitude;
  }
  return objects
    .filter((o) => canAlign(o, sun))
    .sort((a, b) => rank(a) - rank(b))
    .slice(0, 5);
}

export type Estimate<T> =
  { value: T; reason?: never } | { reason: string; value?: never };

export function solvePointing(
  base: Attitude,
  target: SkyObject,
): Estimate<Pick<Alignment, "yaw" | "tilt">> {
  const { azimuth, altitude } = pointing(base);
  const yaw = wrap180(target.azimuth - azimuth),
    tilt = target.altitude - altitude;
  if (
    target.kind === "sun" ||
    target.altitude < 8 ||
    target.altitude > 78 ||
    altitude > 81
  )
    return { reason: "Choose a lower object, clear of the horizon." };
  if (Math.abs(tilt) > 8)
    return {
      reason:
        tilt > 0
          ? "Tilt up toward the object."
          : "Tilt down toward the object.",
    };
  if (Math.abs(yaw) > 45)
    return {
      reason:
        yaw > 0
          ? "Turn right toward the object."
          : "Turn left toward the object.",
    };
  return { value: { yaw, tilt } };
}

export function lensMark(size: Frame): Point {
  return size.height >= size.width
    ? { x: size.width / 2, y: size.height * 0.21 }
    : { x: size.width * 0.21, y: size.height / 2 };
}

// Invert the same rectilinear projection and cover crop as effectiveHorizontalFov.
// Once a real object is centered, a second sighting on a known off-axis mark
// measures scale. A single centered sighting has no information about the lens.
export function solveLens(
  attitude: Attitude,
  target: SkyObject,
  size: Frame,
  video: Frame,
  zoom: number,
): Estimate<number> {
  const mark = lensMark(size),
    dx = mark.x - size.width / 2,
    dy = mark.y - size.height / 2;
  const ray = skyVector(target.altitude, target.azimuth);
  const u = dot(ray, attitude.right),
    v = -dot(ray, attitude.up),
    z = dot(ray, attitude.forward);
  const along = (dx * u + dy * v) / Math.hypot(dx, dy),
    cross = (dy * u - dx * v) / Math.hypot(dx, dy);
  const aim = { reason: "Keep turning until the object reaches the ring." };
  if (
    z <= 0 ||
    along < Math.sin(5 * rad) ||
    Math.abs(cross) > Math.min(0.032, along * 0.12)
  )
    return aim;
  const focal = (Math.hypot(dx, dy) * z) / along;
  const scale = Math.max(size.width / video.width, size.height / video.height);
  const longEdge = Math.max(video.width, video.height) * scale * zoom;
  const fov = (2 * Math.atan(longEdge / (2 * focal))) / rad;
  if (!Number.isFinite(fov) || fov < 35 || fov > 125) return aim;
  return { value: fov };
}

export function captureIssue(pose: TrackedPose, at: number) {
  if (!pose.absolute || pose.quiet || at - pose.at >= QUIET_MS)
    return "Move slightly to refresh the sensors.";
  if (pose.unstable || (pose.accuracy ?? 0) > 25)
    return "Compass unsteady. Move away from metal.";
  if (pose.moving) return "Hold still for a moment.";
  return null;
}

export function compassStatus(pose: TrackedPose) {
  if (pose.quiet) return "Last reading · move to refresh";
  if (pose.unstable) return "Unsteady compass";
  if (pose.accuracy === undefined) return "Compass · accuracy unavailable";
  if (pose.accuracy < 1) return "Compass under 1°";
  return "Compass ±" + Math.ceil(pose.accuracy) + "°";
}
