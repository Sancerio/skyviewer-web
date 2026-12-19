import {
  AstroTime,
  Observer,
  RotateVector,
  Rotation_HOR_EQJ,
  Vector,
} from "astronomy-engine";
import type { Attitude, Vector3 } from "./orientation";
import type { Location } from "./sky";
import atlas from "./data/milkyway.jpg";

let plate: Promise<ImageData> | undefined;

// Decode once, locally. A missing texture must never block the star chart.
export function loadGalaxy() {
  if (!plate) {
    const image = new Image();
    image.src = atlas;
    plate = image
      .decode()
      .then(() => {
        const canvas = document.createElement("canvas");
        canvas.width = image.naturalWidth;
        canvas.height = image.naturalHeight;
        const ctx = canvas.getContext("2d")!;
        ctx.drawImage(image, 0, 0);
        return ctx.getImageData(0, 0, canvas.width, canvas.height);
      })
      .catch((error) => {
        plate = undefined;
        throw error;
      });
  }
  return plate;
}

// Our horizon basis is east, north, up. Astronomy Engine uses north, west,
// up. Rotate the three axes just once, then back-project rays in J2000.
export function celestialFrame(date: Date, site: Location, view: Attitude) {
  const time = new AstroTime(date);
  const rotation = Rotation_HOR_EQJ(
    time,
    new Observer(site.latitude, site.longitude, 0),
  );
  const convert = ([east, north, up]: Vector3) =>
    RotateVector(rotation, new Vector(north, -east, up, time));
  return {
    forward: convert(view.forward),
    right: convert(view.right),
    up: convert(view.up),
  };
}

export function samplePlate(plate: ImageData, x: number, y: number, z: number) {
  // NASA's plate is centered on RA 0h, with RA increasing to the left.
  const u = 0.5 - Math.atan2(y, x) / (2 * Math.PI);
  const v = 0.5 - Math.atan2(z, Math.sqrt(x * x + y * y)) / Math.PI;
  // Interpolate across the RA seam as well. Nearest-neighbor sampling
  // produces crawling bright pixels during an otherwise smooth pan.
  const { width, height, data } = plate;
  const px = u * width - 0.5,
    py = Math.max(0, Math.min(height - 1, v * height - 0.5));
  const x0 = Math.floor(px),
    y0 = Math.floor(py);
  const left = x0 < 0 ? width - 1 : x0,
    right = (x0 + 1) % width;
  const top = y0 * width,
    bottom = Math.min(y0 + 1, height - 1) * width;
  const fx = px - x0,
    fy = py - y0;
  return (
    (1 - fy) *
      ((1 - fx) * data[4 * (left + top)] + fx * data[4 * (right + top)]) +
    fy *
      ((1 - fx) * data[4 * (left + bottom)] + fx * data[4 * (right + bottom)])
  );
}

// Render at the angular resolution of the data. The browser interpolates
// the diffuse light, while the interactive foreground stays at device DPI.
export function paintGalaxy(
  canvas: HTMLCanvasElement,
  plate: ImageData,
  frame: ReturnType<typeof celestialFrame>,
  width: number,
  height: number,
  cx: number,
  cy: number,
  focal: number,
  maxPixels = 320000,
) {
  const scale = Math.min(
    1,
    plate.width / (2 * Math.PI * focal),
    Math.sqrt(maxPixels / (width * height)),
  );
  const w = Math.max(1, Math.round(width * scale)),
    h = Math.max(1, Math.round(height * scale));
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  const ctx = canvas.getContext("2d")!;
  const pixels = ctx.createImageData(w, h);
  const { forward, right, up } = frame;
  let offset = 0;
  for (let row = 0; row < h; row++) {
    const dy = (cy - ((row + 0.5) * height) / h) / focal;
    const x = forward.x + dy * up.x,
      y = forward.y + dy * up.y,
      z = forward.z + dy * up.z;
    for (let col = 0; col < w; col++) {
      const dx = (((col + 0.5) * width) / w - cx) / focal;
      const light = samplePlate(
        plate,
        x + dx * right.x,
        y + dx * right.y,
        z + dx * right.z,
      );
      pixels.data[offset++] = light * 0.38;
      pixels.data[offset++] = light * 0.46;
      pixels.data[offset++] = light * 0.62;
      pixels.data[offset++] = 255;
    }
  }
  ctx.putImageData(pixels, 0, 0);
}
