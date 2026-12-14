import type { OrientationReading } from "./compass";
import { PoseTracker, QUIET_MS, type TrackedPose } from "./tracking";

// Keep the most recent complete pose per paint. Avoid a continuous RAF loop on
// phones that only deliver changes. Timer updates never count as new samples.
export function watchOrientation(
  onSample: () => void,
  onPose: (pose: TrackedPose | null) => void,
) {
  let tracker = new PoseTracker();
  let granted = false;
  let pending: TrackedPose | null = null,
    frame = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  function paint() {
    if (!granted || frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      onPose(pending);
    });
  }
  function checkAge() {
    timer = undefined;
    if (!pending || !pending.absolute) return;
    const now = performance.now();
    const age = now - pending.at;
    if (age >= 180) {
      pending = tracker.settle(now);
      paint();
      if (!pending || pending.quiet) return;
    }
    const next =
      age < 180 ? 180 : pending.unstable && age < 1250 ? 1250 : QUIET_MS;
    timer = setTimeout(checkAge, Math.ceil(next - age));
  }
  function receive(event: Event) {
    const pose = tracker.read(
      event as unknown as OrientationReading,
      performance.now(),
    );
    if (!pose) return;
    onSample();
    // At most one short timer per burst. While readings continue, checkAge
    // reschedules against the newest timestamp instead of polling at 60 Hz.
    if (timer === undefined || !pending || pose.at - pending.at >= 180) {
      clearTimeout(timer);
      timer = setTimeout(checkAge, 180);
    }
    pending = pose;
    paint();
  }
  function motion(event: DeviceMotionEvent) {
    const r = event.rotationRate;
    if (
      !r ||
      !tracker.rotation(
        Math.hypot(r.alpha ?? 0, r.beta ?? 0, r.gamma ?? 0),
        performance.now(),
      )
    )
      return;
    pending = null;
    paint();
  }
  function reset() {
    granted = false;
    window.removeEventListener("devicemotion", motion);
    cancelAnimationFrame(frame);
    frame = 0;
    clearTimeout(timer);
    timer = undefined;
    pending = null;
    tracker = new PoseTracker();
  }
  window.addEventListener("deviceorientation", receive);
  window.addEventListener("deviceorientationabsolute", receive);
  return {
    // An event can precede the browser's permission result. Keep it pending
    // until the request actually succeeds, including on motion-only retries.
    grant() {
      granted = true;
      window.addEventListener("devicemotion", motion);
      if (pending) paint();
    },
    reset,
    stop() {
      reset();
      window.removeEventListener("deviceorientation", receive);
      window.removeEventListener("deviceorientationabsolute", receive);
    },
  };
}
