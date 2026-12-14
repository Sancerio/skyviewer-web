import {
  ChevronRight,
  Compass,
  Focus,
  Moon,
  Orbit,
  Star,
  Check,
} from "lucide-react";
import {
  alignmentTargets,
  canAlign,
  captureIssue,
  compassStatus,
  DEFAULT_LENS,
  solveLens,
  solvePointing,
  type Alignment,
} from "./alignment";
import { useMemo } from "react";
import { targetDirection } from "./chart";
import { direction, type SkyObject } from "./sky";
import type { TrackedPose } from "./tracking";
import type { Attitude } from "./orientation";
import type { Frame } from "./navigation";

export type CalibrationPanel = "alignment" | "sight" | "lens" | "result";
export function isCalibration(panel: string | null): panel is CalibrationPanel {
  return (
    panel === "alignment" ||
    panel === "sight" ||
    panel === "lens" ||
    panel === "result"
  );
}

function signed(value: number) {
  return (value > 0 ? "+" : "") + Number(value.toFixed(1)) + "°";
}

export default function CameraAlignment({
  panel,
  pose,
  objects,
  selected,
  alignment,
  target,
  base,
  attitude,
  size,
  video,
  onChoose,
  onMeasure,
  onApply,
  onClose,
  onReset,
  onRetry,
}: {
  panel: CalibrationPanel;
  pose: TrackedPose;
  objects: SkyObject[];
  selected?: string;
  alignment: Alignment;
  target?: SkyObject;
  base: Attitude;
  attitude: Attitude;
  size: Frame;
  video: Frame;
  onChoose: (target: string) => void;
  onMeasure: () => void;
  onApply: (next: Alignment) => void;
  onClose: () => void;
  onReset: () => void;
  onRetry: () => void;
}) {
  const targets = useMemo(
    () => alignmentTargets(objects, selected),
    [objects, selected],
  );
  const sun = useMemo(() => objects.find((o) => o.kind === "sun"), [objects]);
  const valid = target && canAlign(target, sun);
  const lens = panel === "lens";
  const name = target?.kind === "moon" ? "the Moon" : target?.name;
  const portrait = size.height >= size.width;
  if (panel === "sight" || lens) {
    if (!valid)
      return (
        <p role="status">
          This object is no longer a good reference. Choose another bright
          object.
        </p>
      );
    const estimate = lens
      ? solveLens(attitude, target, size, video, 1)
      : solvePointing(base, target);
    const unreliable = captureIssue(pose, performance.now());
    const issue = unreliable ?? estimate.reason;
    const checking = !lens && !!alignment.target;
    return (
      <div className="sight-instructions">
        <strong>
          {lens
            ? (portrait ? "Tilt down" : "Pan right") +
              " to place " +
              name +
              " in the ring"
            : "Center " + name + " in the ring"}
        </strong>
        {checking ? (
          <div className="sight-check">
            <span>Label to center</span>
            <strong aria-live="off">
              {unreliable
                ? "—"
                : targetDirection(target, attitude).distance.toFixed(1) + "°"}
            </strong>
          </div>
        ) : (
          <p>
            {lens
              ? "Use the same object to match the edges of your camera view."
              : "Look for the real object. We’ve hidden the labels."}
          </p>
        )}
        <div className="sight-hint" role="status">
          {issue ??
            (checking
              ? "Close to keep your current alignment."
              : "Hold steady and tap when centered.")}
        </div>
        <button
          className="primary-button"
          disabled={!!issue}
          onClick={() => {
            if (
              captureIssue(pose, performance.now()) ||
              estimate.value === undefined
            )
              return;
            onApply(
              typeof estimate.value === "number"
                ? { ...alignment, lens: estimate.value }
                : {
                    ...alignment,
                    ...estimate.value,
                    target: target.id,
                    northOffset: pose.northOffset,
                  },
            );
          }}
        >
          {lens ? "Set lens width" : "Align with " + name}
        </button>
      </div>
    );
  }
  const anchored = target && alignment.target === target.id;
  const measure = anchored && valid && (
    <button className="measure-lens" onClick={onMeasure}>
      <Focus size={19} />
      <span>
        Measure lens width
        <small>Optional · Match the edges too.</small>
      </span>
      <ChevronRight size={17} />
    </button>
  );
  if (panel === "result")
    return (
      <>
        <div className="alignment-result">
          <Check size={20} />
          <strong>Aligned with {name}</strong>
        </div>
        <p>
          Heading {signed(alignment.yaw)} · tilt {signed(alignment.tilt)}
          {alignment.lens ? " · lens " + alignment.lens.toFixed(1) + "°" : ""}.
          For this session.
        </p>
        {!alignment.lens && measure}
        <button className="primary-button" onClick={onClose}>
          Done
        </button>
      </>
    );
  return (
    <>
      <div className="sensor-readout">
        <div>
          <Compass size={18} />
          <strong>{compassStatus(pose)}</strong>
        </div>
        <div>
          <Focus size={18} />
          <strong>
            {Number((alignment.lens ?? DEFAULT_LENS).toFixed(1))}° lens ·{" "}
            {alignment.lens ? "measured" : "estimated"}
          </strong>
        </div>
      </div>
      {pose.quiet ? (
        <p>
          Move your phone gently. If the direction stays stuck, retry motion.
        </p>
      ) : pose.unstable || (pose.accuracy ?? 0) > 25 ? (
        <p className="sun-note">
          Move away from metal and magnetic accessories.
        </p>
      ) : null}
      {(pose.quiet || pose.unstable) && (
        <button className="secondary-button" onClick={onRetry}>
          Retry motion
        </button>
      )}
      {anchored && (
        <p>
          Aligned with {name} · heading {signed(alignment.yaw)} · tilt{" "}
          {signed(alignment.tilt)}
        </p>
      )}
      {measure}
      <h3>Choose an object you recognize</h3>
      <p>
        {anchored
          ? "Center another object to check the offset before changing your alignment."
          : "Center it to correct the direction and tilt."}
      </p>
      {sun && sun.altitude >= 0 && (
        <p className="sun-note">Keep the camera away from the Sun.</p>
      )}
      <div className="alignment-targets">
        {targets.map((o) => {
          const Icon =
            o.kind === "moon" ? Moon : o.kind === "planet" ? Orbit : Star;
          return (
            <button key={o.id} onClick={() => onChoose(o.id)}>
              <Icon size={19} />
              <span>
                {o.name}
                <small>
                  {direction(o.azimuth)} {Math.round(o.azimuth) % 360}° ·{" "}
                  {Math.round(o.altitude)}° up
                </small>
              </span>
              <ChevronRight size={17} />
            </button>
          );
        })}
      </div>
      {!targets.length && (
        <p>No suitable bright objects here right now. Try again later.</p>
      )}
      {(alignment.target || alignment.yaw !== 0 || alignment.lens) && (
        <button className="secondary-button" onClick={onReset}>
          Reset alignment and lens
        </button>
      )}
    </>
  );
}
