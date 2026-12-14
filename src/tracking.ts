import {
  normalizeOrientation,
  wrap180,
  type OrientationReading,
  type OrientationSample,
} from "./compass";
import { deviceAttitude, type Attitude, type Vector3 } from "./orientation";

export type TrackedPose = OrientationSample & {
  basis: Attitude;
  referenceId: symbol;
  at: number;
  moving: boolean;
  unstable: boolean;
  quiet: boolean;
  // WebKit gyro-to-magnetic offset. A sighting can pin this reference.
  northOffset?: number;
};

export const QUIET_MS = 4000;
const rad = Math.PI / 180;

function dot(a: Vector3, b: Vector3) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}
function mix(a: Vector3, b: Vector3, weight: number): Vector3 {
  return [
    a[0] + (b[0] - a[0]) * weight,
    a[1] + (b[1] - a[1]) * weight,
    a[2] + (b[2] - a[2]) * weight,
  ];
}
function unit(v: Vector3): Vector3 {
  const n = Math.hypot(...v);
  return [v[0] / n, v[1] / n, v[2] / n];
}
function cross(a: Vector3, b: Vector3): Vector3 {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

/** Rotation angle from the trace of AᵀB, independent of Euler angle wrap and roll. */
export function rotationDistance(a: Attitude, b: Attitude) {
  const trace =
    dot(a.forward, b.forward) + dot(a.up, b.up) + dot(a.right, b.right);
  return Math.acos(Math.min(1, Math.max(-1, (trace - 1) / 2))) / rad;
}

// Interpolate nearby frames, then restore the orthonormal rear-camera basis.
// Large moves are passed through directly, including a half-turn.
function blend(a: Attitude, b: Attitude, w: number): Attitude {
  if (w >= 0.999) return b;
  const forward = unit(mix(a.forward, b.forward, w));
  const right = unit(cross(forward, mix(a.up, b.up, w)));
  return { forward, right, up: cross(right, forward) };
}

/** One filter per camera session. Times are monotonic milliseconds. */
export class PoseTracker {
  private last?: TrackedPose;
  // An invalid compass can recover before a single frame gets painted.
  // Keep reference identity independent of the last visible source name.
  private referenceId = Symbol();
  private raw?: Attitude;
  private slow?: Attitude;
  private lastNorth = -Infinity;
  private lastChange = -Infinity;
  private turningSince?: number;
  private previousTurn = -Infinity;
  private consecutive = 0;
  private suspect = false;
  private unstableUntil = -Infinity;
  private movingUntil = -Infinity;
  private offset?: number;
  private lastCompass?: number;
  private lastCompassAt = -Infinity;
  private disagreeSince?: number;
  private frozen = false;

  // WebKit reports relative orientation at motion cadence, but its magnetic
  // bearing can repeat across many frames. Track turns with the relative yaw.
  // Only a valid compass can initialise or gently correct its north reference.
  private north(
    sample: OrientationSample,
    alpha: number,
    at: number,
    restart: boolean,
  ) {
    const bearing = sample.alpha; // converted to counterclockwise
    const observed = wrap180(alpha - bearing);
    if (restart || this.offset === undefined) {
      this.offset = observed;
      this.lastCompassAt = at;
      this.disagreeSince = undefined;
    } else {
      const error = wrap180(observed - this.offset);
      if (Math.abs(error) > 15) {
        this.disagreeSince ??= at;
        if (at - this.disagreeSince > 500) this.unstableUntil = at + 1200;
      } else this.disagreeSince = undefined;
      if (bearing !== this.lastCompass && Math.abs(error) <= 15) {
        const dt = Math.min(250, at - this.lastCompassAt);
        const rate = (sample.accuracy ?? 10) > 20 ? 0.001 : 0.004;
        // Bound the influence of a delayed fix or magnetic disturbance.
        this.offset = wrap180(
          this.offset +
            Math.sign(error) *
              Math.min(Math.abs(error) * (1 - Math.exp(-dt / 2200)), dt * rate),
        );
        this.lastCompassAt = at;
      }
    }
    this.lastCompass = bearing;
    return this.offset;
  }

  read(event: OrientationReading, at: number): TrackedPose | null {
    const s = normalizeOrientation(event);
    if (!s) return null;
    if (
      !s.absolute &&
      at - this.lastNorth < 1500 &&
      event.webkitCompassHeading === undefined &&
      event.webkitCompassAccuracy === undefined
    )
      return null;
    if (s.absolute) this.lastNorth = at;
    const last = this.last;
    const dt = last ? Math.max(1, at - last.at) : Infinity;
    const changedSource = !last || last.reference !== s.reference;
    if (changedSource) {
      this.referenceId = Symbol();
      this.unstableUntil = -Infinity;
      this.disagreeSince = undefined;
    }
    const offset =
      s.reference === "webkit"
        ? this.north(s, event.alpha!, at, changedSource)
        : 0;
    const raw = deviceAttitude(
      s.reference === "webkit" ? event.alpha! : s.alpha,
      s.beta,
      s.gamma,
      0,
      offset,
    );
    const step = this.raw ? rotationDistance(this.raw, raw) : 0;
    this.consecutive = changedSource || dt > 80 ? 1 : this.consecutive + 1;
    // Quarantine one implausible sample in a continuous stream. A real
    // rapid turn is confirmed by the next reading. An isolated spike never
    // throws labels across the screen. Sparse change-only streams may have
    // just one event for a real move, so bypass this gate for those.
    if (
      last &&
      !this.suspect &&
      !this.frozen &&
      this.consecutive > 3 &&
      step > Math.max(15, dt * 0.65)
    ) {
      this.suspect = true;
      this.unstableUntil = at + 650;
      return { ...last, unstable: true };
    }
    this.suspect = false;
    if (changedSource || step > 0.001) {
      if (this.frozen) this.referenceId = Symbol();
      this.lastChange = at;
      this.turningSince = undefined;
      this.frozen = false;
    }
    if (this.frozen) return null;
    this.raw = raw;
    let basis = raw;
    if (!changedSource && dt < 250 && this.slow) {
      // A short-term direction trend lets sustained pans through quickly.
      // A smaller response to uncorrelated noise keeps a resting phone steady.
      const gap = rotationDistance(last.basis, raw);
      const speed = rotationDistance(this.slow, last.basis) / 0.1;
      if (step > Math.max(14, 0.65 * dt)) this.unstableUntil = at + 650;
      if (gap > 2 || speed > 12) this.movingUntil = at + 140;
      if (gap < 6) {
        const tau = 95 / (1 + (speed / 8) ** 3 + (gap / 1.45) ** 4);
        basis = blend(last.basis, raw, 1 - Math.exp(-dt / tau));
      }
      this.slow =
        gap > 15 ? raw : blend(this.slow, basis, 1 - Math.exp(-dt / 100));
    } else {
      this.slow = raw;
      this.movingUntil = -Infinity;
    }
    return (this.last = {
      ...s,
      referenceId: this.referenceId,
      northOffset: s.reference === "webkit" ? offset : undefined,
      basis,
      at,
      quiet: false,
      moving: at < this.movingUntil,
      unstable: at < this.unstableUntil,
    });
  }

  // A change-only browser may go quiet after a small final adjustment.
  // Finish the movement instead of keeping a partially interpolated pose.
  settle(at: number) {
    const last = this.last;
    if (!last?.absolute || this.frozen || !this.raw) return null;
    return (this.last = {
      ...last,
      basis: this.raw,
      moving: false,
      unstable:
        this.suspect ||
        at < this.unstableUntil ||
        (this.disagreeSince !== undefined && at - this.disagreeSince > 500),
      quiet: at - last.at >= QUIET_MS,
    });
  }

  // Browsers may stop producing orientation events when stationary. Silence
  // alone is not proof of a broken sensor. Only flag a freeze on independent
  // rotation evidence, if already provided under the existing motion grant.
  rotation(rate: number, at: number): boolean {
    if (!this.last?.absolute || this.frozen) return false;
    if (!(rate > 12) || !Number.isFinite(rate) || at - this.lastChange < 350) {
      this.turningSince = undefined;
      return false;
    }
    if (at - this.previousTurn > 140) this.turningSince = undefined;
    this.previousTurn = at;
    this.turningSince ??= at;
    if (at - this.turningSince < 180) return false;
    this.frozen = true;
    return true;
  }
}
