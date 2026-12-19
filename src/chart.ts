import type { SkyObject, ConstellationLine } from "./sky";
import {
  createProjector,
  skyVector,
  type Attitude,
  type Vector3,
} from "./orientation";
import type { Frame, Point } from "./navigation";

export type ProjectedObject = Point & { object: SkyObject };
export type Box = Point & { w: number; h: number };
export type Label = Box & { object: SkyObject };
export function prepareLines(lines: ConstellationLine[]) {
  return lines.map(({ name, points }) => {
    const paths = points.map((line) =>
      line.map((p) => skyVector(p.altitude, p.azimuth)),
    );
    // Anchor the title to the whole figure. Re-centering on the currently
    // visible vertices would make names jump as stars cross the screen edge.
    const center: Vector3 = [0, 0, 0];
    for (const path of paths)
      for (const v of path) {
        center[0] += v[0];
        center[1] += v[1];
        center[2] += v[2];
      }
    return { name, paths, center };
  });
}
export function prepareStars(
  objects: SkyObject[],
  limit: number,
  selected?: string,
) {
  return objects
    .filter(
      (s) =>
        s.altitude >= 0 &&
        (s.kind !== "star" || s.magnitude <= limit || s.id === selected),
    )
    .map((object) => ({
      object,
      vector: skyVector(object.altitude, object.azimuth),
    }));
}
export function projectStars(
  stars: ReturnType<typeof prepareStars>,
  attitude: Attitude,
  fov: number,
  { width, height }: Frame,
) {
  const project = createProjector(attitude, fov, width, height);
  const visible: ProjectedObject[] = [];
  for (const star of stars) {
    const p = project(star.vector);
    if (p.visible) visible.push({ object: star.object, x: p.x, y: p.y });
  }
  return visible;
}
export function contains(b: Box, p: Point) {
  return p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h;
}
export function hitTest(
  point: Point,
  objects: ProjectedObject[],
  labels: Label[],
  selected?: string,
) {
  const label = labels.find((l) => contains(l, point));
  if (label) return label.object;
  let best = Infinity,
    hit: SkyObject | undefined;
  for (const { object, x, y } of objects) {
    const distance = Math.hypot(point.x - x, point.y - y);
    const priority =
      object.id === selected || object.kind !== "star"
        ? 0
        : object.magnitude <= 3
          ? 1
          : 2;
    if (distance > [24, 19, 12][priority]) continue;
    const score = distance + (distance <= 3 ? 0 : priority * 4);
    if (score < best) {
      hit = object;
      best = score;
    }
  }
  return hit;
}
export function nearestStars(
  objects: ProjectedObject[],
  frame: Frame,
  obstacles: Box[],
) {
  const nearest: { object: SkyObject; score: number }[] = [];
  for (const p of objects) {
    const score =
      Math.hypot(p.x - frame.width / 2, p.y - frame.height / 2) +
      (p.object.kind === "star" ? Math.max(0, p.object.magnitude) * 7 : 0);
    if (nearest.length === 3 && score >= nearest[2].score) continue;
    if (obstacles.some((b) => contains(b, p))) continue;
    nearest.push({ object: p.object, score });
    nearest.sort((a, b) => a.score - b.score);
    if (nearest.length > 3) nearest.pop();
  }
  return nearest;
}

/** Great-circle separation and screen-relative bearing, including device roll. */
export function targetDirection(object: SkyObject, attitude: Attitude) {
  const vector = skyVector(object.altitude, object.azimuth);
  const dot = (v: number[]) =>
    v[0] * vector[0] + v[1] * vector[1] + v[2] * vector[2];
  const distance =
    (Math.acos(Math.max(-1, Math.min(1, dot(attitude.forward)))) * 180) /
    Math.PI;
  const angle =
    (Math.atan2(dot(attitude.right), dot(attitude.up)) * 180) / Math.PI;
  return { distance, angle };
}
