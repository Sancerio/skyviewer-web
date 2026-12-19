import {
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type RefObject,
} from "react";
import { Body, Illumination } from "astronomy-engine";
import type { Attitude } from "./orientation";
import type { Frame } from "./navigation";
import { getConstellationLines, type Location, type SkyObject } from "./sky";
import { drawAR } from "./drawAR";
import {
  prepareLines,
  prepareStars,
  projectStars,
  nearestStars,
  type Box,
} from "./chart";

export function useSkyChart(
  canvas: RefObject<HTMLCanvasElement | null>,
  size: Frame,
  date: Date,
  location: Location | null,
  objects: SkyObject[],
  attitude: Attitude | null,
  fov: number,
  zoom: number,
  selected: string | undefined,
  limit: number,
  lines: boolean,
  showLabels: boolean,
  map: boolean,
  layout: string,
) {
  const hits = useRef<ReturnType<typeof drawAR>>({ labels: [], titles: [] });
  const [blocked, setBlocked] = useState<Box[]>([]);
  useLayoutEffect(() => {
    const root = canvas.current?.parentElement;
    if (!root) return;
    const controls = root.querySelectorAll<HTMLElement>("[data-chart-control]");
    function measure() {
      const boxes = Array.from(controls)
        .filter((el) => el.getClientRects().length)
        .map((el) => {
          const r = el.getBoundingClientRect();
          return { x: r.x - 4, y: r.y - 4, w: r.width + 8, h: r.height + 8 };
        });
      setBlocked((old) =>
        JSON.stringify(old) === JSON.stringify(boxes) ? old : boxes,
      );
    }
    measure();
    const observer = new ResizeObserver(measure);
    controls.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [canvas, size, layout]);
  const moonFraction = useMemo(
    () => Illumination(Body.Moon, date).phase_fraction,
    [date],
  );
  const sun = useMemo(() => objects.find((s) => s.kind === "sun"), [objects]);
  const candidates = useMemo(
    () => prepareStars(objects, limit, selected),
    [objects, limit, selected],
  );
  const paths = useMemo(
    () =>
      lines && location && objects.length
        ? prepareLines(getConstellationLines(date, location))
        : [],
    [lines, date, location, objects],
  );
  const projected = useMemo(
    () => (attitude ? projectStars(candidates, attitude, fov, size) : []),
    [candidates, attitude, fov, size],
  );
  const nearest = useMemo(
    () => (selected ? [] : nearestStars(projected, size, blocked)),
    [projected, size, blocked, selected],
  );
  useLayoutEffect(() => {
    const el = canvas.current,
      ctx = el?.getContext("2d");
    if (!el || !ctx) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2),
      width = Math.round(size.width * dpr),
      height = Math.round(size.height * dpr);
    if (el.width !== width || el.height !== height) {
      el.width = width;
      el.height = height;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size.width, size.height);
    hits.current = attitude
      ? drawAR(
          ctx,
          projected,
          attitude,
          size.width,
          size.height,
          fov,
          selected,
          moonFraction,
          sun,
          paths,
          blocked,
          showLabels,
          zoom,
          map,
        )
      : { labels: [], titles: [] };
  }, [
    canvas,
    attitude,
    projected,
    size,
    fov,
    selected,
    moonFraction,
    sun,
    paths,
    blocked,
    showLabels,
    zoom,
    map,
  ]);
  return { nearest, projected, hits, sun, blocked };
}
