import { useEffect, useRef } from "react";
import { getSky, getConstellationLines } from "./sky";
import { deviceAttitude } from "./orientation";
import { drawAR } from "./drawAR";
import { prepareLines, prepareStars, projectStars } from "./chart";

// Decorative fixed star chart behind setup. No inferred location, live
// sensor access or observer state. Omit moving bodies and all labels.
export default function StartupSky() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = ref.current,
      ctx = el?.getContext("2d");
    if (!el || !ctx) return;
    const date = new Date("2026-01-01T00:00:00Z"),
      origin = { latitude: 0, longitude: 0, name: "" };
    const stars = prepareStars(
      getSky(date, origin).filter((o) => o.kind === "star"),
      6,
    );
    const paths = prepareLines(getConstellationLines(date, origin));
    const resize = new ResizeObserver(() => {
      const width = el.clientWidth,
        height = el.clientHeight;
      if (!width || !height) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      el.width = width * dpr;
      el.height = height * dpr;
      ctx.scale(dpr, dpr);
      const attitude = deviceAttitude(
        width > 760 ? 160 : 92,
        width > 760 ? 150 : 140,
        0,
        0,
      );
      const fov = width > 760 ? 92 : 58;
      const objects = projectStars(stars, attitude, fov, { width, height });
      drawAR(
        ctx,
        objects,
        attitude,
        width,
        height,
        fov,
        undefined,
        0,
        undefined,
        paths,
        [],
        false,
        1,
      );
    });
    resize.observe(el);
    return () => resize.disconnect();
  }, []);
  return <canvas ref={ref} className="startup-sky" aria-hidden="true" />;
}
