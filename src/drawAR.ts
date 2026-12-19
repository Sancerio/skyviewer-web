import { createProjector, skyVector, type Attitude } from "./orientation";
import type { SkyObject } from "./sky";
import { clipLineToViewport } from "./clip";
import type { ProjectedObject, Box, Label, prepareLines } from "./chart";
const RAD = Math.PI / 180;
const bodyColors: Record<string, string> = {
  mercury: "#dfcbb4",
  venus: "#fff3cb",
  mars: "#ffa486",
  jupiter: "#f7d4af",
  saturn: "#ead299",
  uranus: "#a9efec",
  neptune: "#94b6ff",
  sun: "#ffe386",
};
function vector(o: SkyObject) {
  return [
    Math.cos(o.altitude * RAD) * Math.sin(o.azimuth * RAD),
    Math.cos(o.altitude * RAD) * Math.cos(o.azimuth * RAD),
    Math.sin(o.altitude * RAD),
  ];
}
const dot = (a: number[], b: number[]) =>
  a.reduce((sum, n, i) => sum + n * b[i], 0);
/** The illuminated limb faces the Sun, including when the Sun is off-screen. */
export function lunarLimbAngle(
  moon: SkyObject,
  sun: SkyObject | undefined,
  attitude: Attitude,
): number {
  if (!sun) return 0;
  const m = vector(moon),
    s = vector(sun),
    along = dot(s, m);
  const tangent = s.map((n, i) => n - along * m[i]);
  const z = dot(m, attitude.forward),
    dz = dot(tangent, attitude.forward);
  const x = dot(tangent, attitude.right) * z - dot(m, attitude.right) * dz;
  const y = -(dot(tangent, attitude.up) * z - dot(m, attitude.up) * dz);
  return Math.atan2(y, x);
}
export function drawAR(
  ctx: CanvasRenderingContext2D,
  objects: ProjectedObject[],
  attitude: Attitude,
  width: number,
  height: number,
  fov: number,
  selected: string | undefined,
  moonFraction: number,
  sun: SkyObject | undefined,
  lines: ReturnType<typeof prepareLines>,
  blocked: Box[],
  showLabels: boolean,
  zoom: number,
  map: boolean,
) {
  const project = createProjector(attitude, fov, width, height);
  const labels: Label[] = [];
  const titles: (Box & { name: string })[] = [];
  const focus = objects.find((p) => p.object.id === selected)?.object
    .constellation;
  const figures: { name: string; x: number; y: number }[] = [];
  const boxes: Box[] = [...blocked];
  const occupied = (box: Box, pad = 0, obstacles = boxes) =>
    obstacles.some(
      (b) =>
        box.x < b.x + b.w + pad &&
        box.x + box.w + pad > b.x &&
        box.y < b.y + b.h + pad &&
        box.y + box.h + pad > b.y,
    );
  ctx.save();
  for (const { name, paths, center } of lines) {
    if (map && showLabels && center[2] >= 0) {
      const p = project(center);
      if (p.visible) figures.push({ name, x: p.x, y: p.y });
    }
    ctx.beginPath();
    for (const path of paths) {
      let prev: ReturnType<typeof project> | undefined;
      for (const v of path) {
        if (v[2] < 0) {
          prev = undefined;
          continue;
        }
        const p = project(v);
        if (prev) {
          const segment = clipLineToViewport(prev, p, width, height);
          if (segment) {
            ctx.moveTo(segment[0].x, segment[0].y);
            ctx.lineTo(segment[1].x, segment[1].y);
          }
        }
        prev = p;
      }
    }
    ctx.strokeStyle =
      focus === name ? "#fed696cf" : map ? "#adceff72" : "#97bdea55";
    ctx.lineWidth = focus === name ? 1.45 : 1;
    ctx.stroke();
  }
  // The horizon is a straight line in a rectilinear projection.
  ctx.strokeStyle = map ? "#f6ccad91" : "#a3e6db80";
  ctx.lineWidth = 1;
  if (!map) ctx.setLineDash([4, 6]);
  ctx.beginPath();
  const up = attitude.up[2],
    right = attitude.right[2],
    h = (attitude.forward[2] * width) / 2 / Math.tan((fov * RAD) / 2);
  if (Math.abs(up) > 0.0001) {
    ctx.moveTo(0, height / 2 + (h - (right * width) / 2) / up);
    ctx.lineTo(width, height / 2 + (h + (right * width) / 2) / up);
  } else if (Math.abs(right) > 0.0001) {
    ctx.moveTo(width / 2 - h / right, 0);
    ctx.lineTo(width / 2 - h / right, height);
  }
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.font = "600 13px 'DM Sans', sans-serif";
  ctx.textAlign = "center";
  for (const [az, label] of [
    [0, "N"],
    [45, "NE"],
    [90, "E"],
    [135, "SE"],
    [180, "S"],
    [225, "SW"],
    [270, "W"],
    [315, "NW"],
  ] as const) {
    const p = project(skyVector(0, az));
    if (!p.visible || (!map && az % 90)) continue;
    const box = { x: p.x - 14, y: p.y + 3, w: 28, h: 21 };
    if (
      occupied(box) ||
      box.y + box.h > height ||
      box.x < 0 ||
      box.x + box.w > width
    )
      continue;
    boxes.push(box);
    ctx.strokeStyle = "#030b1b";
    ctx.lineWidth = 4;
    ctx.strokeText(label, p.x, p.y + 19);
    ctx.fillStyle = map ? "#ffdfb9" : "#acf0d9";
    ctx.fillText(label, p.x, p.y + 19);
  }
  let selectedGap = 16;
  let moonLabelGap = 0;
  // The input is magnitude sorted. Draw the faint background first.
  for (let i = objects.length - 1; i >= 0; i--) {
    const { object: o, x, y } = objects[i];
    const isSelected = o.id === selected;
    let r =
      o.kind === "star"
        ? Math.max(
            0.7,
            Math.min(3.6, 2.9 - o.magnitude * 0.4) + Math.log2(zoom) * 0.18,
          )
        : o.kind === "moon"
          ? 13
          : o.kind === "sun"
            ? 11
            : 5.5;
    if (o.kind === "moon" && o.distanceAu)
      r = Math.max(
        r,
        ((width / 2 / Math.tan((fov * RAD) / 2)) * 1737.4) /
          (o.distanceAu * 149597870.7),
      );
    const color =
      o.kind === "star"
        ? o.colorIndex !== undefined && o.colorIndex > 1
          ? "#ffcf9c"
          : (o.colorIndex ?? 0.5) > 0.55
            ? "#fff1d8"
            : "#e1edff"
        : (bodyColors[o.id] ?? "#fff5df");
    if (o.kind !== "star" || o.magnitude < 2.4 || isSelected) {
      const radius = r * (map && o.kind === "star" ? (isSelected ? 14 : 9) : 5);
      const tint = map && color === "#e1edff" ? "#92bcff" : color;
      const halo = ctx.createRadialGradient(x, y, 0, x, y, radius);
      halo.addColorStop(0, tint + "ca");
      halo.addColorStop(0.24, tint + "3a");
      halo.addColorStop(1, tint + "00");
      ctx.fillStyle = halo;
      ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
    }
    ctx.globalAlpha =
      o.kind === "star" && !isSelected
        ? Math.max(
            0.44,
            Math.min(1, 1.55 - o.magnitude * 0.18 + Math.log2(zoom) * 0.09),
          )
        : 1;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    if (o.kind === "moon") {
      moonLabelGap = r + 8;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(lunarLimbAngle(o, sun, attitude));
      ctx.fillStyle = "#323944";
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      const fraction = Math.max(0, Math.min(1, moonFraction));
      ctx.fillStyle = "#fff5d9";
      ctx.beginPath();
      for (let i = 0; i <= 40; i++) {
        const sy = -r + (i * r) / 20,
          sx = Math.sqrt(Math.max(0, r * r - sy * sy));
        if (i === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      }
      for (let i = 40; i >= 0; i--) {
        const sy = -r + (i * r) / 20;
        ctx.lineTo(
          (1 - 2 * fraction) * Math.sqrt(Math.max(0, r * r - sy * sy)),
          sy,
        );
      }
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    if (o.id === "saturn") {
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(x, y, r * 1.9, r * 0.55, -0.4, 0, Math.PI * 2);
      ctx.stroke();
    }
    if (isSelected) {
      const ring = r + (map ? 12 : 7);
      selectedGap = ring + 4;
      boxes.push({
        x: x - selectedGap,
        y: y - selectedGap,
        w: selectedGap * 2,
        h: selectedGap * 2,
      });
      ctx.strokeStyle = "#ffdc95";
      ctx.lineWidth = 1.7;
      ctx.beginPath();
      if (map) {
        for (let i = 0; i < 4; i++) {
          const angle = (i * Math.PI) / 2;
          ctx.moveTo(
            x + ring * Math.cos(angle + 0.16),
            y + ring * Math.sin(angle + 0.16),
          );
          ctx.arc(x, y, ring, angle + 0.16, angle + Math.PI / 2 - 0.16);
        }
      } else ctx.arc(x, y, ring, 0, Math.PI * 2);
      ctx.stroke();
    } else if (map && (o.kind !== "star" || o.magnitude <= 3)) {
      const pad = r + 3;
      boxes.push({ x: x - pad, y: y - pad, w: pad * 2, h: pad * 2 });
    }
  }
  // Reserve the actual rendered label bounds for hit testing. A label can be
  // much farther than a finger radius from its marker in a dense field.
  const target = objects.find((p) => p.object.id === selected);
  const priority = target
    ? [target, ...objects.filter((p) => p !== target)]
    : objects;
  // At wide angles keep the brightest names and leave space for the figures.
  const cutoff = (map && width < 600 ? 2 : 2.7) + Math.log2(zoom) * 0.7;
  for (const { object: o, x, y } of priority) {
    const isSelected = o.id === selected;
    if (
      !isSelected &&
      (!showLabels || (o.kind === "star" && o.magnitude > cutoff))
    )
      continue;
    const gap = isSelected
      ? selectedGap + 1
      : o.kind === "moon"
        ? moonLabelGap
        : o.kind === "sun"
          ? 17
          : 10;
    ctx.font =
      (isSelected
        ? "600 16px"
        : map && width >= 760
          ? "500 14px"
          : "500 13px") + " 'DM Sans', sans-serif";
    const w = ctx.measureText(o.name).width + 8;
    for (const tx of [x + gap, x - gap - w]) {
      const box = { x: tx, y: y - 22, w, h: 22 };
      if (
        tx < 4 ||
        tx + w > width - 4 ||
        box.y < 3 ||
        box.y + box.h > height ||
        occupied(box, 0, isSelected ? blocked : boxes)
      )
        continue;
      boxes.push(box);
      labels.push({ ...box, object: o });
      ctx.textAlign = "left";
      ctx.lineJoin = "round";
      ctx.lineWidth = 3;
      ctx.strokeStyle = "#030914d9";
      ctx.strokeText(o.name, tx + 4, y - 6);
      ctx.fillStyle = isSelected
        ? "#ffdb94"
        : o.kind === "star"
          ? "#dce9f9"
          : "#fae2ba";
      ctx.fillText(o.name, tx + 4, y - 6);
      break;
    }
  }
  // Keep the separate hit areas in sync with the constellation titles.
  // Give the selected figure first choice of the available space.
  figures.sort((a, b) => Number(b.name === focus) - Number(a.name === focus));
  ctx.textAlign = "center";
  ctx.font =
    width < 600
      ? "500 10px 'DM Sans', sans-serif"
      : "500 12px 'DM Sans', sans-serif";
  ctx.letterSpacing = width < 600 ? "1.8px" : "3px";
  for (const { name, x, y } of figures) {
    const title = name.toUpperCase();
    const w = ctx.measureText(title).width + 12;
    for (const [dx, offset] of [
      [0, -24],
      [0, 24],
      [0, -48],
      [0, 48],
      [-45, -32],
      [45, 32],
      [45, -32],
      [-45, 32],
    ]) {
      const box = { x: x + dx - w / 2, y: y + offset - 15, w, h: 23 };
      if (
        box.x < 8 ||
        box.x + w > width - 8 ||
        box.y < 8 ||
        box.y + box.h > height - 8 ||
        occupied(box, name === focus ? 2 : 6) ||
        (Math.abs(x + dx - width / 2) < w / 2 + 20 &&
          Math.abs(y + offset - height / 2) < 32)
      )
        continue;
      ctx.lineWidth = 3;
      ctx.strokeStyle = "#070e21a8";
      ctx.strokeText(title, x + dx, y + offset);
      ctx.fillStyle = focus === name ? "#ffdb98" : "#a2c3ef";
      ctx.fillText(title, x + dx, y + offset);
      titles.push({ ...box, name });
      boxes.push(box);
      break;
    }
  }
  ctx.restore();
  return { labels, titles };
}
