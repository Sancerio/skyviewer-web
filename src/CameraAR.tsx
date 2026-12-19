import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  ArrowUp,
  Camera,
  Crosshair,
  ScanLine,
  CircleHelp,
  Search,
  SlidersHorizontal,
  X,
  Plus,
  Minus,
  Orbit,
  Clock3,
  MapPin,
  ChevronDown,
  Compass,
  Expand,
  Shrink,
} from "lucide-react";
import { openingObject } from "./search";
import { getSky, direction, nextAboveHorizon, type SkyObject } from "./sky";
import { deviceAttitude, effectiveHorizontalFov } from "./orientation";
import { wrap360 } from "./compass";
import { magneticDeclination } from "./declination";
import { useARSession } from "./useARSession";
import type { ObserverState } from "./useObserver";
import { readPreferences, savePreferences } from "./preferences";
import { issues, type IssueCode } from "./messages";
import { contains, hitTest, targetDirection } from "./chart";
import { zoomFov } from "./navigation";
import { useSkyNavigation } from "./useSkyNavigation";
import { useSkyChart } from "./useSkyChart";
import BearingScale from "./BearingScale";
import MapBackground from "./MapBackground";
import Startup from "./Startup";
import StartupSky, { exampleTime } from "./StartupSky";
import SkySearch from "./SkySearch";
import SkyDisplay from "./SkyDisplay";
import SkyTime, { dateFormat, timeFormat, previewFormat } from "./SkyTime";
import TargetCard from "./TargetCard";
import AccessHelp from "./AccessHelp";
import ObjectInformation from "./ObjectInformation";

import CameraAlignment, {
  isCalibration,
  type CalibrationPanel,
} from "./CameraAlignment";
import {
  alignedAttitude,
  automatic,
  cameraAttitude,
  canAlign,
  compassStatus,
  DEFAULT_LENS,
  lensMark,
  pointing,
  type Alignment,
} from "./alignment";

type Panel =
  CalibrationPanel | "search" | "display" | "information" | "help" | "time";
const titles = {
  alignment: "Camera alignment",
  sight: "Align the sky",
  lens: "Measure your lens",
  result: "Camera alignment",
  search: "Find in the sky",
  display: "Sky display",
  help: "Help with access",
  time: "Observing time",
};
const closeLabels = {
  alignment: "Close alignment",
  sight: "Cancel alignment",
  lens: "Cancel lens measurement",
  result: "Close alignment result",
  search: "Close search",
  display: "Close display settings",
  information: "Close object information",
  help: "Close help",
  time: "Close observing time",
};
export default function CameraAR({
  observer,
  openExample,
  exitExample,
  onChangeLocation,
}: {
  observer: ObserverState;
  openExample: () => void;
  exitExample?: () => void;
  onChangeLocation: (after?: () => void) => void;
}) {
  const session = useARSession();
  const video = useRef<HTMLVideoElement>(null),
    canvas = useRef<HTMLCanvasElement>(null),
    startButton = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const [now, setNow] = useState(() => new Date());
  // The essay example is a fixed public sky. Never put private coordinates into links.
  const [preview, setPreview] = useState<Date | null>(() =>
    exitExample ? new Date(exampleTime) : null,
  );
  const [size, setSize] = useState({ width: 1, height: 1 }),
    [videoSize, setVideoSize] = useState({ width: 0, height: 0 });
  const [videoReady, setVideoReady] = useState(false),
    [playbackError, setPlaybackError] = useState(false);
  const [panel, setPanel] = useState<Panel | null>(null),
    [selected, setSelected] = useState<string | undefined>(
      exitExample ? "hip-24436" : undefined,
    );
  const [display, setDisplay] = useState(() => ({
    lines: true,
    galaxy: true,
    labels: true,
    night: false,
    magnitudeLimit: exitExample ? 6 : readPreferences().magnitudeLimit,
  }));
  const { lines, labels, night, magnitudeLimit } = display;
  const [returning, setReturning] = useState(() => readPreferences().onboarded);
  const [mapMode, setMapMode] = useState(!!exitExample);
  const [minimal, setMinimal] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  function openSearch(term = "") {
    setSearchTerm(term);
    setMinimal(false);
    setPanel("search");
  }
  const openSky = useRef(!!exitExample);
  const [alignment, setAlignment] = useState<Alignment>(automatic);
  const [sightId, setSightId] = useState<string>();
  const mark =
    panel === "lens"
      ? lensMark(size)
      : { x: size.width / 2, y: size.height / 2 };
  const sighting = panel === "sight" || panel === "lens";
  function beginSight(id: string) {
    setSightId(id);
    setPanel("sight");
  }
  const [screenAngle, setScreenAngle] = useState(
    () => screen.orientation?.angle ?? window.orientation ?? 0,
  );
  const { location } = observer;
  const active = session.status === "active" || mapMode;
  const date = mapMode && preview ? preview : now;
  const lastPanel = useRef<Panel | null>(null);
  const restoreStart = useRef(false);
  const focusTarget = useRef(false);
  useEffect(() => {
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = overflow;
    };
  }, []);
  useLayoutEffect(() => {
    if (panel) {
      const root = panelRef.current;
      if (root) root.scrollTop = 0;
      (root?.querySelector("input") ?? root?.querySelector("button"))?.focus({
        preventScroll: true,
      });
    } else if (lastPanel.current && active) {
      const trigger = canvas.current?.parentElement?.querySelector<HTMLElement>(
        '[data-opens="' +
          (isCalibration(lastPanel.current) ? "alignment" : lastPanel.current) +
          '"]',
      );
      (trigger ?? canvas.current)?.focus({ preventScroll: true });
    }
    lastPanel.current = panel;
  }, [panel, active]);
  useEffect(() => {
    if (session.status === "paused" || session.status === "error") {
      setPanel(null);
      setAlignment(automatic);
    }
  }, [session.status]);
  useEffect(() => {
    if (!active || preview) return;
    const tick = () => {
      if (!document.hidden) setNow(new Date());
    };
    tick();
    const clock = setInterval(tick, 5000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(clock);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [active, preview]);
  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const resize = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      if (width > 0 && height > 0) setSize({ width, height });
    });
    resize.observe(el);
    return () => resize.disconnect();
  }, []);
  useEffect(() => {
    const update = () =>
      setScreenAngle(screen.orientation?.angle ?? window.orientation ?? 0);
    screen.orientation?.addEventListener("change", update);
    window.addEventListener("orientationchange", update);
    return () => {
      screen.orientation?.removeEventListener("change", update);
      window.removeEventListener("orientationchange", update);
    };
  }, []);
  useEffect(() => {
    const el = video.current;
    if (!el) return;
    let cancelled = false;
    setVideoReady(false);
    setVideoSize({ width: 0, height: 0 });
    setPlaybackError(false);
    el.srcObject = session.stream;
    if (session.stream)
      void el.play().catch(() => {
        if (!cancelled) setPlaybackError(true);
      });
    return () => {
      cancelled = true;
      el.srcObject = null;
    };
  }, [session.stream]);
  useEffect(() => {
    if (!session.stream || videoReady || session.cameraPaused || playbackError)
      return;
    const timer = setTimeout(() => setPlaybackError(true), 8000);
    return () => clearTimeout(timer);
  }, [session.stream, videoReady, session.cameraPaused, playbackError]);

  const objects = useMemo(
    () => (active && location ? getSky(date, location) : []),
    [active, date, location],
  );
  const chosen = useMemo(
    () => objects.find((o) => o.id === selected),
    [objects, selected],
  );
  const later = useMemo(
    () =>
      chosen && location && chosen.altitude < 0
        ? nextAboveHorizon(chosen, date, location)
        : null,
    [chosen, date, location],
  );
  const declination = useMemo(
    () =>
      location
        ? magneticDeclination(location.latitude, location.longitude, date)
        : null,
    [location, date],
  );
  const o = session.orientation;
  const videoWidth = videoSize.width || session.videoSettings?.width || 0,
    videoHeight = videoSize.height || session.videoSettings?.height || 0;
  const ready =
    !!location &&
    (mapMode ||
      (session.status === "active" &&
        !!o?.absolute &&
        videoReady &&
        videoWidth > 0 &&
        !session.cameraPaused &&
        !playbackError));
  const anchorId = panel === "sight" ? sightId : alignment.target;
  const anchor = useMemo(
    () => (anchorId ? objects.find((obj) => obj.id === anchorId) : undefined),
    [anchorId, objects],
  );
  // Never carry a calibration across observing places, sensor references or streams.
  useLayoutEffect(() => {
    setAlignment(automatic);
    setSightId(undefined);
    setPanel((current) => (isCalibration(current) ? null : current));
  }, [location, session.stream, o?.referenceId]);
  useLayoutEffect(() => {
    if (isCalibration(panel) && (!ready || mapMode || (sighting && !anchor)))
      setPanel(null);
  }, [panel, ready, mapMode, sighting, anchor]);
  const nav = useSkyNavigation(canvas, ready && !panel, mapMode, size);
  const { view } = nav;
  const base = useMemo(
    () =>
      o?.absolute
        ? cameraAttitude(o.basis, screenAngle, declination ?? 0, 0)
        : null,
    [o, screenAngle, declination],
  );
  const attitude = useMemo(
    () =>
      mapMode
        ? deviceAttitude(wrap360(360 - view.az), 90 + view.alt, 0, 0)
        : base && o
          ? alignedAttitude(base, alignment, o)
          : null,
    [mapMode, view, base, alignment, o],
  );
  const baseFov = mapMode
    ? 70
    : videoWidth && videoHeight
      ? effectiveHorizontalFov(
          alignment.lens ?? DEFAULT_LENS,
          videoWidth,
          videoHeight,
          size.width,
          size.height,
        )
      : 40;
  const fov = zoomFov(baseFov, view.zoom);
  const { azimuth: heading, altitude: elevation } = mapMode
    ? { azimuth: view.az, altitude: view.alt }
    : attitude
      ? pointing(attitude)
      : { azimuth: 0, altitude: 0 };
  const { nearest, projected, hits, sun, blocked } = useSkyChart(
    canvas,
    size,
    date,
    location,
    objects,
    ready && !sighting ? attitude : null,
    fov,
    view.zoom,
    selected,
    magnitudeLimit,
    lines,
    labels,
    mapMode,
    [active, mapMode, panel, selected, ready, !!preview, minimal].join("/"),
  );
  useEffect(() => {
    if (ready && !returning && !exitExample) {
      setReturning(true);
      savePreferences({ onboarded: true });
    }
  }, [ready, returning, exitExample]);
  useLayoutEffect(() => {
    if (!openSky.current || !ready || !mapMode || size.width <= 1) return;
    openSky.current = false;
    const first = chosen ?? openingObject(objects, magnitudeLimit);
    if (first && first.altitude >= 0)
      nav.aim(
        first.azimuth,
        first.altitude,
        chosen && size.width < 760 ? 1.6 : 1,
        false,
      );
  }, [ready, mapMode, objects, size.width, chosen, magnitudeLimit]);
  useEffect(() => {
    if (mapMode && !panel && (!exitExample || minimal))
      canvas.current?.focus({ preventScroll: true });
  }, [mapMode, minimal]);

  function faceNorth() {
    nav.aim(0, 35, 1);
    canvas.current?.focus({ preventScroll: true });
  }
  useEffect(() => {
    if (!focusTarget.current || panel || !ready || !mapMode) return;
    focusTarget.current = false;
    if (chosen && chosen.altitude >= 0)
      nav.aim(chosen.azimuth, chosen.altitude, Math.max(1.6, view.zoom));
  }, [chosen, mapMode, panel, ready]);

  function stop() {
    if (exitExample) {
      exitExample();
      return;
    }
    openSky.current = false;
    setMinimal(false);
    session.stop();
    observer.cancel();
    restoreStart.current = true;
    setMapMode(false);
    setPanel(null);
    setPreview(null);
    setSelected(undefined);
    setAlignment(automatic);
    focusTarget.current = false;
  }
  function start() {
    if (exitExample) {
      exitExample();
      return;
    }
    setMinimal(false);
    restoreStart.current = true;
    setMapMode(false);
    setPanel(null);
    setPreview(null);
    setNow(new Date());
    nav.zoomTo(1);
    void session.start(observer.ensure);
  }
  function reconnect() {
    session.stop();
    start();
  }
  function browse() {
    // Release capture on the switch itself, even if the place picker is cancelled.
    session.stop();
    setAlignment(automatic);
    setPanel(null);
    const enter = () => {
      if (!mapMode)
        nav.aim(ready ? heading : 0, ready ? elevation : 35, 1, false);
      openSky.current = !ready && !selected;
      focusTarget.current = !!selected;
      setMapMode(true);
      setNow(new Date());
    };
    if (!location) onChangeLocation(enter);
    else enter();
  }
  function editPlace() {
    onChangeLocation(
      mapMode
        ? () => {
            openSky.current = true;
            setPanel(null);
          }
        : undefined,
    );
  }
  function changeTime(value: Date | null) {
    if (!mapMode) {
      session.stop();
      setAlignment(automatic);
      setMapMode(true);
    }
    setPreview(value);
    setNow(new Date());
    setPanel(null);
    focusTarget.current = !!selected;
  }
  function pick(id: string) {
    setMinimal(false);
    setSelected(id);
    focusTarget.current = mapMode;
    setPanel(null);
  }
  function inspect(object: SkyObject) {
    setMinimal(false);
    setSelected(object.id);
    setPanel("information");
  }
  function updateVideoSize() {
    const el = video.current;
    if (!el) return;
    setVideoSize({ width: el.videoWidth, height: el.videoHeight });
    if (el.readyState >= 2 && !el.paused) setVideoReady(true);
  }
  function resumePreview() {
    const el = video.current,
      stream = session.stream;
    if (!el || !stream) return;
    setPlaybackError(false);
    void el.play().catch(() => {
      if (el.srcObject === stream) setPlaybackError(true);
    });
  }
  const problem: IssueCode | null =
    (!location ? observer.issue : null) ??
    (!mapMode
      ? playbackError
        ? "playback"
        : (session.issue ?? (o && !o.absolute ? "compass-missing" : null))
      : null);
  const stage = !location
    ? "Choose a location"
    : !mapMode && session.cameraPaused
      ? "Camera paused"
      : problem
        ? issues[problem].title
        : !ready
          ? "Connecting your sky…"
          : direction(heading) +
            " " +
            (Math.round(heading) % 360) +
            "° · altitude " +
            Math.round(elevation) +
            "°";
  const waiting = !location
    ? observer.status === "loading"
      ? "Finding your location…"
      : "Choose an observing place to see the sky."
    : !mapMode && session.cameraPaused
      ? "Your phone paused the camera. It will resume when the camera is available."
      : !mapMode && !o
        ? "Connecting to your phone’s motion sensors…"
        : !ready
          ? "Starting the camera preview…"
          : "";
  function recover(code: IssueCode) {
    if (code.startsWith("location")) void observer.request();
    else if (
      code === "motion-denied" ||
      code === "motion-missing" ||
      code === "motion-frozen" ||
      code === "compass-missing"
    )
      void session.retryMotion();
    else if (code === "playback") resumePreview();
    else if (mapMode) onChangeLocation();
    else reconnect();
  }
  const target = projected.find((p) => p.object.id === selected);
  const guide =
    chosen && chosen.altitude >= 0 && ready && attitude
      ? targetDirection(chosen, attitude)
      : null;
  const inView = !!target && !blocked.some((b) => contains(b, target));
  const warning =
    !mapMode && (o?.unstable || (o?.accuracy ?? 0) > 25)
      ? "Low compass accuracy · move away from metal"
      : !mapMode && declination === null
        ? "True-north correction unavailable"
        : elevation < 0
          ? "Point above the horizon"
          : sun && sun.altitude > -6
            ? "Daylight may hide stars"
            : "";
  return (
    <section
      className={
        "ar-view" +
        (mapMode ? " ar-map-mode" : "") +
        (!active ? " setup-view" : "")
      }
      role="dialog"
      aria-modal="true"
      aria-label="SkyViewer"
      data-night={active && night}
      data-ready={ready}
      data-sighting={sighting}
      data-alignment={alignment.target ?? (alignment.yaw ? "manual" : "auto")}
      data-lens={alignment.lens ?? DEFAULT_LENS}
      data-minimal={minimal}
      data-declination={declination ?? "unavailable"}
      data-mode={mapMode ? "map" : "ar"}
      data-rendered-objects={projected.length}
      data-fov={fov}
      data-zoom={view.zoom}
      data-preview={!!preview}
      onKeyDown={(e) => {
        if (!panel && active && !e.altKey && !e.metaKey && !e.ctrlKey) {
          if (e.key === "/" && location) {
            e.preventDefault();
            openSearch();
            return;
          }
          if (mapMode && ready && e.key === "Home") {
            e.preventDefault();
            faceNorth();
            return;
          }
        }
        if (e.key === "Escape") {
          if (minimal) {
            setMinimal(false);
            return;
          }
          if (panel) setPanel(null);
          else if (active && selected) setSelected(undefined);
          else stop();
        }
        if (e.key === "Tab") {
          const root = panelRef.current ?? e.currentTarget;
          const controls = Array.from(
            root.querySelectorAll<HTMLElement>(
              "button,input,a[href],summary,canvas[tabindex='0']",
            ),
          ).filter(
            (el) =>
              !el.hasAttribute("disabled") && el.getClientRects().length > 0,
          );
          const first = controls[0],
            last = controls.at(-1);
          if (e.shiftKey && document.activeElement === first) {
            e.preventDefault();
            last?.focus();
          } else if (!e.shiftKey && document.activeElement === last) {
            e.preventDefault();
            first?.focus();
          }
        }
      }}
    >
      <video
        ref={video}
        autoPlay
        muted
        playsInline
        className="ar-video"
        aria-label="Live rear camera"
        aria-hidden={!active || mapMode}
        style={{
          transform: "scale(" + (panel === "lens" ? 1 : view.zoom) + ")",
        }}
        onPlaying={() => {
          updateVideoSize();
          setVideoReady(true);
          setPlaybackError(false);
        }}
        onLoadedData={updateVideoSize}
        onLoadedMetadata={updateVideoSize}
        onResize={updateVideoSize}
        onWaiting={() => setVideoReady(false)}
        onPause={(e) => {
          if (
            session.stream &&
            e.currentTarget.srcObject === session.stream &&
            e.currentTarget.paused
          ) {
            setVideoReady(false);
            setPlaybackError(true);
          }
        }}
        onError={() => {
          setVideoReady(false);
          if (session.stream) setPlaybackError(true);
        }}
      />
      {mapMode && location && attitude && (
        <MapBackground
          size={size}
          date={date}
          site={location}
          view={attitude}
          fov={fov}
          showGalaxy={display.galaxy}
        />
      )}
      <canvas
        ref={canvas}
        className="ar-canvas"
        aria-label={
          mapMode
            ? "Sky map: drag or use arrow keys to explore"
            : "Star and planet labels projected over the camera"
        }
        aria-hidden={!active || !!panel}
        tabIndex={mapMode && !panel ? 0 : -1}
        {...nav.events}
        // Pointer-up can open a sheet beneath the finger. Suppress the
        // follow-up touch click so it cannot activate a newly mounted row.
        onTouchEnd={(e) => {
          if (e.cancelable) e.preventDefault();
        }}
        onPointerMove={(e) => {
          nav.events.onPointerMove(e);
          if (!mapMode || e.pointerType !== "mouse") return;
          const { labels, titles } = hits.current;
          const point = { x: e.clientX, y: e.clientY };
          const overObject =
            !e.buttons &&
            (titles.some((box) => contains(box, point)) ||
              hitTest(point, projected, labels, selected));
          e.currentTarget.style.cursor = overObject ? "pointer" : "";
        }}
        onPointerUp={(e) => {
          const point = nav.up(e);
          if (!point) return;
          const { labels, titles } = hits.current;
          const figure = titles.find((box) => contains(box, point));
          if (figure) return openSearch(figure.name);
          const hit = hitTest(point, projected, labels, selected);
          if (hit) inspect(hit);
          else if (minimal) setMinimal(false);
        }}
      />
      {sighting && (
        <div
          className="sight-ring"
          aria-hidden="true"
          style={{ left: mark.x, top: mark.y }}
        />
      )}
      {!active && <StartupSky />}
      {minimal && (
        <button
          type="button"
          data-chart-control
          className="show-controls mode-change"
          onClick={() => setMinimal(false)}
        >
          <Shrink size={17} />
          Show controls
        </button>
      )}
      <header
        className="ar-header"
        hidden={minimal || sighting}
        data-chart-control
      >
        <span>
          {!active ? (
            <img src="./favicon.svg" alt="" width="30" height="30" />
          ) : mapMode ? (
            <Orbit size={21} />
          ) : (
            <Camera size={21} />
          )}
          <strong>{mapMode ? "Sky map" : "SkyViewer"}</strong>
          {active && (
            <small>
              {mapMode
                ? preview
                  ? "PREVIEW"
                  : ""
                : session.cameraPaused
                  ? "CAMERA PAUSED"
                  : videoReady && !playbackError
                    ? "LIVE"
                    : "STARTING"}
            </small>
          )}
        </span>
        {!active &&
          !panel &&
          session.status === "idle" &&
          !session.issue &&
          !observer.issue &&
          !location && (
            <button className="try-sky" onClick={openExample}>
              <Orbit size={16} /> Try Orion demo
            </button>
          )}
        {active && !panel && (
          <div className="mode-tools">
            <button
              className="mode-change"
              onClick={mapMode ? start : browse}
              title={
                exitExample
                  ? "Leave the Adelaide example"
                  : preview
                    ? "Open camera at the current time"
                    : undefined
              }
            >
              {mapMode && !exitExample ? (
                <Camera size={17} />
              ) : (
                <Orbit size={17} />
              )}
              {exitExample ? "Your sky" : mapMode ? "Camera" : "Map"}
            </button>
            <button
              className="ar-icon ar-stop"
              aria-label={mapMode ? "Close sky map" : "Stop camera"}
              onClick={stop}
            >
              <X />
            </button>
          </div>
        )}
      </header>
      {!active && !panel && (
        <Startup
          session={session}
          observer={observer}
          returning={returning}
          startButton={startButton}
          onStart={start}
          onStop={stop}
          onBrowse={browse}
          restoreFocus={restoreStart.current}
          onHelp={() => {
            restoreStart.current = true;
            setPanel("help");
          }}
          onChangeLocation={() => onChangeLocation()}
        />
      )}
      {active && !minimal && !sighting && (
        <>
          <div className="ar-status" data-chart-control>
            <span className="pointing" data-chart-control>
              {stage}
            </span>
            {mapMode && ready && <BearingScale heading={heading} />}
            <button
              disabled={!!panel}
              onClick={(e) => {
                e.currentTarget.focus({ preventScroll: true });
                editPlace();
              }}
            >
              <MapPin size={13} />
              {location?.name ?? "Location"} ·{" "}
              {preview ? dateFormat.format(date) : timeFormat.format(date)}
              {preview
                ? " · device time"
                : observer.source === "saved"
                  ? " · Saved place, not live GPS"
                  : observer.source === "manual"
                    ? " · device time"
                    : observer.fixAt
                      ? " · Fix " +
                        Math.max(
                          0,
                          Math.floor((now.getTime() - observer.fixAt) / 60000),
                        ) +
                        " min ago"
                      : ""}
              <ChevronDown size={13} />
            </button>
            {!panel && !problem && !waiting && (
              <div className="ar-accuracy">
                {mapMode ? (
                  <>
                    <span className="map-gesture">Drag to explore · </span>not
                    camera-aligned
                  </>
                ) : (
                  o && (
                    <>
                      {anchor
                        ? "Aligned to " +
                          (anchor.kind === "moon" ? "the Moon" : anchor.name)
                        : alignment.yaw
                          ? "Manual heading"
                          : "Approximate"}{" "}
                      · {compassStatus(o)}
                    </>
                  )
                )}
                {warning && <em>{warning}</em>}
              </div>
            )}
          </div>
          {mapMode && !panel && ready && (
            <button
              className="map-compass ar-icon"
              title="Face north and reset zoom (Home)"
              aria-label="Face north and reset zoom"
              data-chart-control
              onClick={faceNorth}
            >
              <Compass
                style={{ transform: "rotate(" + (-heading - 45) + "deg)" }}
              />
              <span>N</span>
            </button>
          )}
          {!panel && ready && (!mapMode || !inView) && (
            <div className="ar-reticle" aria-hidden="true">
              <Crosshair size={34} />
            </div>
          )}
          {!panel && guide && !inView && (
            <div
              className="direction-cue"
              aria-hidden="true"
              style={{
                transform:
                  "translate(-50%,-50%) rotate(" +
                  guide.angle +
                  "deg) translateY(-48px)",
              }}
            >
              <ArrowUp size={24} />
            </div>
          )}
          {!panel && (problem || waiting) && (
            <div
              className="ar-callout"
              data-chart-control
              role="status"
              aria-live="polite"
            >
              <strong>
                {problem ? issues[problem].title : "Getting your sky ready"}
              </strong>
              <p>{problem ? issues[problem].detail : waiting}</p>
              {problem && (
                <button onClick={() => recover(problem)}>
                  {issues[problem].action}
                </button>
              )}
              {!location && observer.status !== "loading" && (
                <button
                  onClick={(e) => {
                    e.currentTarget.focus({ preventScroll: true });
                    onChangeLocation();
                  }}
                >
                  Choose a location
                </button>
              )}
              {(problem || session.cameraPaused) && (
                <button onClick={() => setPanel("help")}>
                  Help with access
                </button>
              )}
              {problem && !mapMode && (
                <button onClick={browse}>Explore without camera</button>
              )}
            </div>
          )}
          {!panel && ready && !problem && (
            <div className="ar-zoom" data-chart-control>
              <button
                aria-label="Zoom in"
                disabled={view.zoom >= 8}
                onClick={() => nav.zoomTo(view.zoom * 1.5)}
              >
                <Plus size={20} />
              </button>
              <button aria-label="Reset zoom" onClick={() => nav.zoomTo(1)}>
                {Number(view.zoom.toFixed(1))}×
              </button>
              <button
                aria-label="Zoom out"
                disabled={view.zoom <= 1}
                onClick={() => nav.zoomTo(view.zoom / 1.5)}
              >
                <Minus size={20} />
              </button>
              {mapMode && (
                <button
                  className="expand-sky"
                  data-chart-control
                  aria-label="Hide controls"
                  title="Hide controls"
                  onClick={() => setMinimal(true)}
                >
                  <Expand size={17} />
                </button>
              )}
            </div>
          )}
          {!panel && (
            <div className="sky-dock" data-chart-control>
              {preview && (
                <div className="preview-steps" data-chart-control>
                  {[-1, 0, 1].map((step) => {
                    const next = new Date(preview.getTime() + step * 3600000);
                    if (!step)
                      return (
                        <button
                          key={step}
                          className="return-now"
                          onClick={() => changeTime(null)}
                        >
                          Return to now
                        </button>
                      );
                    const name = step < 0 ? "Previous hour" : "Next hour";
                    return (
                      <button
                        key={step}
                        className="ar-icon"
                        title={name}
                        aria-label={name}
                        disabled={
                          next.getFullYear() < 1900 || next.getFullYear() > 2100
                        }
                        onClick={() => changeTime(next)}
                      >
                        {step < 0 ? "−1h" : "+1h"}
                      </button>
                    );
                  })}
                </div>
              )}
              {ready && !problem && (
                <div className="ar-bottom" data-chart-control>
                  {chosen && location ? (
                    <TargetCard
                      object={chosen}
                      later={later}
                      guide={guide}
                      heading={heading}
                      map={mapMode}
                      inView={inView}
                      onAlign={
                        !mapMode && canAlign(chosen, sun)
                          ? () => beginSight(chosen.id)
                          : undefined
                      }
                      onInfo={() => setPanel("information")}
                      onClear={() => setSelected(undefined)}
                      onCenter={() => nav.aim(chosen.azimuth, chosen.altitude)}
                      onPreview={changeTime}
                    />
                  ) : (
                    <div className="ar-nearby">
                      {nearest.length ? (
                        nearest.map(({ object: s }) => (
                          <button
                            key={s.id}
                            onClick={() => inspect(s)}
                            title={s.name}
                          >
                            {s.name}
                            <small>
                              {s.kind === "star"
                                ? s.constellation || "Star"
                                : s.kind}{" "}
                              · {Math.round(s.altitude)}°
                            </small>
                          </button>
                        ))
                      ) : (
                        <p>
                          {elevation < 0
                            ? "Point above the horizon."
                            : "No objects here. Zoom out or search the sky."}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              )}
              <div className="ar-actions">
                <button
                  className="find-button"
                  data-opens="search"
                  aria-keyshortcuts="/"
                  title="Find an object (/)"
                  aria-label="Find an object"
                  disabled={!location}
                  onClick={() => openSearch()}
                >
                  <Search size={18} />
                  Find an object<kbd aria-hidden="true">/</kbd>
                </button>
                {!mapMode && ready && (
                  <button
                    className="ar-icon align-trigger"
                    data-opens="alignment"
                    aria-label="Camera alignment"
                    title="Camera alignment"
                    onClick={() => setPanel("alignment")}
                  >
                    <ScanLine />
                    <span>Align</span>
                  </button>
                )}
                {mapMode && (
                  <button
                    className="ar-icon"
                    data-opens="time"
                    aria-label="Observing time"
                    title="Observing time"
                    onClick={() => setPanel("time")}
                  >
                    <Clock3 />
                    <span>Time</span>
                  </button>
                )}
                <button
                  className="ar-icon"
                  data-opens="display"
                  aria-label="Sky display settings"
                  title="Sky display settings"
                  onClick={() => {
                    setPanel("display");
                  }}
                >
                  <SlidersHorizontal />
                  <span>Display</span>
                </button>
                {!problem && !session.cameraPaused && (
                  <button
                    className="ar-icon"
                    data-opens="help"
                    aria-label="Help with access"
                    title="Help with access"
                    onClick={() => setPanel("help")}
                  >
                    <CircleHelp />
                    <span>Help</span>
                  </button>
                )}
              </div>
            </div>
          )}
        </>
      )}
      {panel && (
        <div
          className={"sheet-backdrop" + (sighting ? " sight-backdrop" : "")}
          onClick={(e) => {
            if (!sighting && e.target === e.currentTarget) setPanel(null);
          }}
        >
          <div
            ref={panelRef}
            className={"ar-sheet sheet-" + panel}
            role="region"
            aria-label={panel === "help" ? "Access help" : "Sky controls"}
          >
            <div className="ar-sheet-title">
              <h2>{panel === "information" ? chosen?.name : titles[panel]}</h2>
              <button
                className="ar-icon"
                aria-label={closeLabels[panel]}
                onClick={() => setPanel(null)}
              >
                <X size={19} />
              </button>
            </div>
            {isCalibration(panel) && ready && o && base && attitude && (
              <CameraAlignment
                panel={panel}
                pose={o}
                objects={objects}
                selected={selected}
                alignment={alignment}
                target={anchor}
                base={base}
                attitude={attitude}
                size={size}
                video={{ width: videoWidth, height: videoHeight }}
                onChoose={beginSight}
                onMeasure={() => setPanel("lens")}
                onApply={(next) => {
                  setAlignment(next);
                  setPanel("result");
                }}
                onClose={() => setPanel(null)}
                onReset={() => setAlignment(automatic)}
                onRetry={() => {
                  setPanel(null);
                  void session.retryMotion();
                }}
              />
            )}
            {panel === "help" && (
              <>
                <p>
                  {mapMode
                    ? "Drag or use the arrow keys to explore. Pinch or use + and − to zoom. Tap a star for details or a constellation name to browse its stars. The compass or Home key resets the map to north. Press / to search. The clock previews another time."
                    : "Point your phone to explore. Tap Align to match a bright object you recognize. Pinch to zoom the camera and labels together. Switch to Map to drag the sky by hand."}
                </p>
                <AccessHelp />
                {session.status === "active" && (
                  <button className="secondary-button" onClick={reconnect}>
                    Reconnect camera
                  </button>
                )}
                {!mapMode && (
                  <button className="secondary-button" onClick={browse}>
                    Explore without camera
                  </button>
                )}
              </>
            )}
            {panel === "search" && (
              <SkySearch
                objects={objects}
                onPick={pick}
                initialQuery={searchTerm}
              />
            )}
            {panel === "time" && <SkyTime date={date} onChange={changeTime} />}
            {panel === "display" && (
              <SkyDisplay
                observer={observer}
                mapMode={mapMode}
                display={display}
                onChange={setDisplay}
                onChangeLocation={editPlace}
                example={!!exitExample}
                onSwitch={mapMode ? start : browse}
                correction={alignment.yaw}
                setCorrection={(yaw) =>
                  setAlignment({ yaw, tilt: 0, lens: alignment.lens })
                }
              />
            )}
            {panel === "information" && chosen && (
              <>
                <p className="object-context">
                  {location?.name} · {preview ? "Preview · " : ""}
                  {dateFormat.format(date)} · device time
                </p>
                {chosen.altitude >= 0 ? (
                  <button
                    className="primary-button"
                    onClick={() => pick(chosen.id)}
                  >
                    {mapMode ? "Center on map" : "Guide me"}
                  </button>
                ) : later ? (
                  <button
                    className="primary-button"
                    onClick={() => changeTime(later)}
                  >
                    {mapMode ? "Preview " : "Map preview "}
                    {previewFormat.format(later)}
                  </button>
                ) : (
                  <p>No preview above the horizon in the next 24 hours.</p>
                )}
                <ObjectInformation object={chosen} />
              </>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
