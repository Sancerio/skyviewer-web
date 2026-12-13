import {
  useEffect,
  useRef,
  useState,
  type PointerEvent,
  type KeyboardEvent,
  type RefObject,
} from "react";
import { wrap180, wrap360 } from "./compass";
import {
  initialView,
  clampAltitude,
  clampZoom,
  navigate,
  midpoint,
  type View,
  type Frame,
  type Point,
} from "./navigation";

const reducedMotion = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export function useSkyNavigation(
  canvas: RefObject<HTMLCanvasElement | null>,
  enabled: boolean,
  map: boolean,
  size: Frame,
) {
  const [view, setView] = useState(initialView);
  const current = useRef(view);
  const points = useRef(new Map<number, Point>());
  const origin = useRef(midpoint([{ x: 0, y: 0 }]));
  const dragged = useRef(false);
  const motion = useRef({ x: 0, y: 0, time: 0 });
  const frame = useRef(0);
  const center = { x: size.width / 2, y: size.height / 2 };
  function cancel() {
    cancelAnimationFrame(frame.current);
    frame.current = 0;
  }
  function stop() {
    cancel();
    points.current.clear();
  }
  function apply(next: View) {
    current.current = next;
    setView(next);
  }
  useEffect(() => {
    window.addEventListener("blur", stop);
    document.addEventListener("visibilitychange", stop);
    return () => {
      stop();
      window.removeEventListener("blur", stop);
      document.removeEventListener("visibilitychange", stop);
    };
  }, [enabled, map]);
  // A keyboard dismissal can resize the map during a search flight. The
  // destination is angular, so only discard contacts in old pixel coordinates.
  useEffect(() => {
    points.current.clear();
  }, [size]);

  function aim(
    az: number,
    alt: number,
    zoom = current.current.zoom,
    animate = true,
  ) {
    stop();
    const start = current.current,
      end = { az: wrap360(az), alt: clampAltitude(alt), zoom: clampZoom(zoom) };
    if (!animate || reducedMotion()) {
      apply(end);
      return;
    }
    const began = performance.now(),
      delta = wrap180(az - start.az);
    function step(now: number) {
      const t = Math.min(1, Math.max(0, (now - began) / 340));
      if (t >= 1) {
        frame.current = 0;
        apply(end);
        return;
      }
      const k = 1 - (1 - t) ** 3;
      apply({
        az: wrap360(start.az + delta * k),
        alt: start.alt + (end.alt - start.alt) * k,
        zoom: start.zoom + (end.zoom - start.zoom) * k,
      });
      frame.current = requestAnimationFrame(step);
    }
    frame.current = requestAnimationFrame(step);
  }
  function zoomTo(value: number, focus = center) {
    cancel();
    const v = current.current;
    apply(
      map
        ? navigate(v, size, focus, focus, value)
        : { ...v, zoom: clampZoom(value) },
    );
  }
  useEffect(() => {
    const el = canvas.current;
    if (!el || !enabled) return;
    function wheel(e: WheelEvent) {
      if (!e.deltaY) return;
      e.preventDefault();
      const rect = el!.getBoundingClientRect();
      const delta =
        e.deltaY *
        (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? size.height : 1);
      zoomTo(
        current.current.zoom * Math.exp(-delta * (e.ctrlKey ? 0.01 : 0.002)),
        { x: e.clientX - rect.left, y: e.clientY - rect.top },
      );
    }
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, [canvas, enabled, map, size]);

  function local(e: PointerEvent<HTMLCanvasElement>) {
    const bounds = e.currentTarget.getBoundingClientRect();
    return { x: e.clientX - bounds.left, y: e.clientY - bounds.top };
  }
  function rebase() {
    origin.current = midpoint([...points.current.values()]);
    motion.current = { x: 0, y: 0, time: performance.now() };
  }
  function down(e: PointerEvent<HTMLCanvasElement>) {
    if (!enabled || e.button !== 0 || points.current.size >= 2) return;
    const moving = !!frame.current;
    cancel();
    points.current.set(e.pointerId, local(e));
    dragged.current = moving || points.current.size > 1;
    e.currentTarget.setPointerCapture(e.pointerId);
    rebase();
  }
  function move(e: PointerEvent<HTMLCanvasElement>) {
    if (!enabled || !points.current.has(e.pointerId)) return;
    points.current.set(e.pointerId, local(e));
    const next = midpoint([...points.current.values()]),
      prev = origin.current;
    const dx = next.x - prev.x,
      dy = next.y - prev.y;
    if (!dragged.current && Math.hypot(dx, dy) < 6) return;
    dragged.current = true;
    const v = current.current,
      zoom = clampZoom(v.zoom * (prev.span ? next.span / prev.span : 1));
    if (map) apply(navigate(v, size, prev, next, zoom));
    else if (prev.span) apply({ ...v, zoom });
    const now = performance.now(),
      velocity = motion.current,
      elapsed = Math.max(8, now - velocity.time);
    motion.current = {
      x: (0.55 * dx) / elapsed + 0.45 * velocity.x,
      y: (0.55 * dy) / elapsed + 0.45 * velocity.y,
      time: now,
    };
    origin.current = next;
  }
  function coast() {
    const v = motion.current;
    if (
      !map ||
      reducedMotion() ||
      performance.now() - v.time > 65 ||
      Math.hypot(v.x, v.y) < 0.18
    )
      return;
    let last = performance.now();
    const step = (now: number) => {
      const dt = Math.max(0, Math.min(40, now - last));
      last = now;
      const scale = Math.min(1, 1.5 / Math.hypot(v.x, v.y));
      apply(
        navigate(
          current.current,
          size,
          center,
          { x: center.x + v.x * dt * scale, y: center.y + v.y * dt * scale },
          current.current.zoom,
        ),
      );
      v.x *= Math.exp(-dt / 115);
      v.y *= Math.exp(-dt / 115);
      if (Math.hypot(v.x, v.y) > 0.025)
        frame.current = requestAnimationFrame(step);
      else frame.current = 0;
    };
    frame.current = requestAnimationFrame(step);
  }
  function up(e: PointerEvent<HTMLCanvasElement>): Point | undefined {
    if (!points.current.has(e.pointerId)) return;
    const p = local(e),
      start = origin.current;
    points.current.delete(e.pointerId);
    if (points.current.size) {
      rebase();
      return;
    }
    if (dragged.current) {
      coast();
      return;
    }
    if (enabled && Math.hypot(p.x - start.x, p.y - start.y) < 6) return p;
  }
  function key(e: KeyboardEvent<HTMLCanvasElement>) {
    if (!enabled || e.altKey || e.ctrlKey || e.metaKey) return;
    const v = current.current,
      step = 5 / v.zoom;
    if (e.key === "+" || e.key === "=") zoomTo(v.zoom * 1.5);
    else if (e.key === "-") zoomTo(v.zoom / 1.5);
    else if (e.key === "0") zoomTo(1);
    else if (
      map &&
      ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key)
    ) {
      cancel();
      apply({
        ...v,
        az: wrap360(
          v.az +
            (e.key === "ArrowRight" ? step : e.key === "ArrowLeft" ? -step : 0),
        ),
        alt: clampAltitude(
          v.alt +
            (e.key === "ArrowUp" ? step : e.key === "ArrowDown" ? -step : 0),
        ),
      });
    } else return;
    e.preventDefault();
  }
  function lost(e: PointerEvent<HTMLCanvasElement>) {
    if (points.current.has(e.pointerId)) stop();
  }
  return {
    view,
    aim,
    zoomTo,
    up,
    events: {
      onPointerDown: down,
      onPointerMove: move,
      onPointerCancel: lost,
      onLostPointerCapture: lost,
      onKeyDown: key,
    },
  };
}
