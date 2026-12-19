import { direction } from "./sky";
import { wrap360 } from "./compass";

// A fixed bearing scale, not a projected grid. Wrap through north without
// scrolling an entire turn when the azimuth crosses 0°.
export default function BearingScale({ heading }: { heading: number }) {
  const tick = Math.floor(heading / 5);
  return (
    <div className="bearing-scale" aria-hidden="true" data-chart-control>
      {Array.from({ length: 25 }, (_, i) => {
        const value = (tick + i - 12) * 5;
        const angle = wrap360(value);
        return (
          <i
            key={angle}
            style={{ left: `calc(50% + ${(value - heading) * 3}px)` }}
          >
            {angle % 15 === 0 && (
              <b>{angle % 45 === 0 ? direction(angle) : angle + "°"}</b>
            )}
          </i>
        );
      })}
    </div>
  );
}
