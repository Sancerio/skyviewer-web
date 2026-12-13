import { ArrowUp, Crosshair, X, Clock3 } from "lucide-react";
import { useMemo } from "react";
import {
  direction,
  nextAboveHorizon,
  type SkyObject,
  type Location,
} from "./sky";
import type { targetDirection } from "./chart";
import { wrap180 } from "./compass";
import { previewFormat } from "./SkyTime";

export default function TargetCard({
  object,
  place,
  date,
  guide,
  heading,
  inView,
  map,
  onClear,
  onInfo,
  onCenter,
  onPreview,
}: {
  object: SkyObject;
  place: Location;
  date: Date;
  guide: ReturnType<typeof targetDirection> | null;
  heading: number;
  inView: boolean;
  map: boolean;
  onClear: () => void;
  onInfo: () => void;
  onCenter: () => void;
  onPreview: (date: Date) => void;
}) {
  const below = object.altitude < 0;
  const later = useMemo(
    () => (below ? nextAboveHorizon(object, date, place) : null),
    [object, date, place, below],
  );
  const { distance, angle } = guide ?? { distance: 0, angle: 0 };
  const turn = wrap180(object.azimuth - heading);

  return (
    <div className="target-card">
      <div className="ar-target">
        {!below && guide && inView && (
          <span className="target-icon" aria-hidden="true">
            {distance < 1 ? (
              <Crosshair size={22} />
            ) : (
              <ArrowUp
                size={24}
                style={{ transform: "rotate(" + angle + "deg)" }}
              />
            )}
          </span>
        )}
        <span>
          <strong>{object.name}</strong>
          <small>
            {object.constellation || object.kind} · {direction(object.azimuth)}{" "}
            {Math.round(object.azimuth) % 360}° · {object.altitude.toFixed(1)}°
            alt
          </small>
        </span>
        <button
          className="ar-icon"
          aria-label="Clear AR target"
          onClick={onClear}
        >
          <X size={19} />
        </button>
      </div>
      <p>
        {below
          ? object.name +
            " is below your horizon." +
            (later ? "" : " No preview above the horizon in the next 24 hours.")
          : !guide
            ? "Waiting for a direction."
            : inView
              ? object.name + " is in your view."
              : map
                ? "Follow the arrow or tap Center."
                : Math.round(distance) +
                  "° away · " +
                  (Math.abs(turn) > 5
                    ? "turn " +
                      (turn > 0 ? "right" : "left") +
                      " " +
                      Math.round(Math.abs(turn)) +
                      "°"
                    : "follow the arrow")}
      </p>
      <div className="target-buttons">
        {later && (
          <button
            title="Preview on map in device time"
            onClick={() => onPreview(later)}
          >
            <Clock3 size={15} />
            {map ? "Preview " : "Map · "}
            {previewFormat.format(later)}
          </button>
        )}
        {!below && map && (
          <button onClick={onCenter}>
            <Crosshair size={16} />
            Center
          </button>
        )}
        <button data-opens="information" onClick={onInfo}>
          Information ↗
        </button>
      </div>
    </div>
  );
}
