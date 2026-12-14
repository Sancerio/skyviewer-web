import { useEffect, useRef } from "react";
import { getSky, getConstellationLines, project } from "./sky";
import { adelaide } from "./places";

export const exampleTime = "2026-12-13T22:00:00+10:30";

// A fixed illustration of the story's sky. Only the launch screen has a
// landscape. Keep it separate from the calibrated, live chart.
export default function StartupSky() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current,
      ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const date = new Date(exampleTime);
    const stars = getSky(date, adelaide).filter(
      (o) => o.kind === "star" && o.altitude > 0,
    );
    const lines = getConstellationLines(date, adelaide);
    const rigel = stars.find((o) => o.id === "hip-24436")!;
    const resize = new ResizeObserver(() => {
      const w = canvas.clientWidth,
        h = canvas.clientHeight;
      if (!w || !h) return;
      const dpr = Math.min(2, devicePixelRatio || 1);
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      ctx.scale(dpr, dpr);
      const wide = w >= 820 && h >= 550;
      const x0 = w * (wide ? 0.73 : 0.52),
        y0 = h * (wide ? 0.32 : 0.14);
      const scale = Math.min(
        w * (wide ? 0.52 : 0.92),
        h * (wide ? 0.85 : 0.46),
      );
      const position = (o: { altitude: number; azimuth: number }) => {
        const { x, y, inFront } = project(
          o.altitude,
          o.azimuth,
          rigel.azimuth,
          rigel.altitude,
          45,
          scale,
          scale,
        );
        return { x: x + x0 - scale / 2, y: y + y0 - scale / 2, inFront };
      };
      const horizon = h * (wide ? 0.84 : 0.43);
      const sky = ctx.createLinearGradient(0, 0, 0, horizon);
      for (const [stop, color] of [
        [0, "#030919"],
        [0.43, "#0b2445"],
        [0.76, "#26516c"],
        [0.93, "#ac786d"],
        [1, "#f8b478"],
      ] as const)
        sky.addColorStop(stop, color);
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);
      let seed = 47;
      const random = () =>
        (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
      // Fine atmospheric texture, drawn only when the viewport changes.
      for (let i = 0; i < Math.min(6000, (w * horizon) / 130); i++) {
        const x = random() * w,
          y = random() * horizon;
        ctx.fillStyle =
          "rgba(205,224,255," + random() * 0.45 * (1 - y / horizon) + ")";
        ctx.fillRect(x, y, 1, 1);
      }
      for (const line of lines) {
        const featured = line.name === "Orion";
        ctx.strokeStyle = featured ? "#a6eff1a3" : "#c9e7fe28";
        ctx.lineWidth = featured ? 1.25 : 0.8;
        for (const path of line.points) {
          ctx.beginPath();
          let start = true;
          for (const o of path) {
            const { x, y, inFront } = position(o);
            if (!inFront || o.altitude < 0) {
              start = true;
              continue;
            }
            if (start) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
            start = false;
          }
          ctx.stroke();
        }
      }
      for (const star of stars) {
        const { x, y, inFront } = position(star);
        if (!inFront || x < 0 || x > w || y < 0 || y > horizon) continue;
        const size = Math.max(0.52, 2.6 - star.magnitude * 0.44);
        const warm = (star.colorIndex ?? 0) > 1;
        if (size > 1.1) {
          const radius = size * (star === rigel ? 13 : 7);
          const glow = ctx.createRadialGradient(x, y, 0, x, y, radius);
          glow.addColorStop(0, warm ? "#ffbf7ddd" : "#a2d9ffdd");
          glow.addColorStop(0.3, warm ? "#ffb97938" : "#84c2ff42");
          glow.addColorStop(1, "#83b6ff00");
          ctx.fillStyle = glow;
          ctx.fillRect(x - radius, y - radius, 2 * radius, 2 * radius);
        }
        ctx.fillStyle = warm ? "#ffdea7" : "#f5faff";
        ctx.beginPath();
        ctx.arc(x, y, size, 0, Math.PI * 2);
        ctx.fill();
        if (
          wide &&
          ["Rigel", "Betelgeuse", "Bellatrix", "Saiph"].includes(star.name)
        ) {
          ctx.font = "500 13px 'DM Sans', sans-serif";
          ctx.fillStyle = "#d2e7fc";
          ctx.fillText(star.name, x + 11, y - 7);
        }
      }
      // Overlapping ridgelines with a warm rim of twilight.
      for (const [layer, color] of [
        "#6d5260",
        "#40384f",
        "#20263d",
        "#10192b",
        "#050e1c",
      ].entries()) {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(0, h);
        for (let x = 0; x <= w + 2; x += 2) {
          const a = (x / w) * 9 + layer * 3.1;
          const y =
            horizon +
            h *
              (0.042 * layer -
                0.07 +
                0.04 * Math.sin(a) +
                0.012 * Math.sin(2.6 * a) +
                0.004 * Math.sin(7 * a) +
                random() * 0.002);
          ctx.lineTo(x, y);
        }
        ctx.lineTo(w, h);
        ctx.closePath();
        ctx.fill();
      }
    });
    resize.observe(canvas);
    return () => resize.disconnect();
  }, []);
  return <canvas ref={ref} className="startup-sky" aria-hidden="true" />;
}
