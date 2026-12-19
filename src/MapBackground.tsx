import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { celestialFrame, loadGalaxy, paintGalaxy } from "./galaxy";
import { focalLength, type Frame } from "./navigation";
import type { Attitude } from "./orientation";
import type { Location } from "./sky";

// Map only. Never put synthetic sky or terrain over the live camera.
export default function MapBackground({
  size,
  date,
  site,
  view,
  fov,
  showGalaxy,
}: {
  size: Frame;
  date: Date;
  site: Location;
  view: Attitude;
  fov: number;
  showGalaxy: boolean;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const lastPaint = useRef(-Infinity);
  const [plate, setPlate] = useState<ImageData>();
  useEffect(() => {
    if (!showGalaxy) return;
    let current = true;
    loadGalaxy()
      .then((data) => {
        if (current) setPlate(data);
      })
      .catch(() => {});
    return () => {
      current = false;
    };
  }, [showGalaxy]);
  const { width, height } = size;
  const focal = focalLength(width, fov);
  // Unlike camera mode the map is always upright, so the horizon is level.
  const horizon =
    height / 2 + (focal * view.forward[2]) / Math.max(0.0001, view.up[2]);
  useLayoutEffect(() => {
    const canvas = ref.current;
    if (!showGalaxy || !plate || !canvas) return;
    const frame = celestialFrame(date, site, view);
    const draw = (maxPixels?: number) =>
      paintGalaxy(
        canvas,
        plate,
        frame,
        width,
        height,
        width / 2,
        height / 2,
        focal,
        maxPixels,
      );
    // While panning, spend the frame budget on the crisp catalog overlay.
    // Restore the diffuse layer once motion or resizing has settled.
    const now = performance.now();
    const moving = now - lastPaint.current < 120;
    lastPaint.current = now;
    if (!moving) return draw();
    draw(72000);
    const timer = window.setTimeout(draw, 120);
    return () => clearTimeout(timer);
  }, [date, site, view, width, height, focal, plate, showGalaxy]);
  return (
    <div className="map-background" aria-hidden="true">
      {showGalaxy && plate && <canvas ref={ref} />}
      <div
        className="horizon-haze"
        style={{ top: Math.min(horizon, height * 2) }}
      />
    </div>
  );
}
