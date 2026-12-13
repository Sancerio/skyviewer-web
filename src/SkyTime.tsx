import { useState } from "react";
import { ChevronLeft, ChevronRight, Clock3 } from "lucide-react";

const two = (value: number) => String(value).padStart(2, "0");
function localInput(date: Date) {
  return (
    date.getFullYear() +
    "-" +
    two(date.getMonth() + 1) +
    "-" +
    two(date.getDate()) +
    "T" +
    two(date.getHours()) +
    ":" +
    two(date.getMinutes())
  );
}
export const timeFormat = new Intl.DateTimeFormat(undefined, {
  hour: "2-digit",
  minute: "2-digit",
});
export const dateFormat = new Intl.DateTimeFormat(undefined, {
  year: "numeric",
  month: "short",
  day: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});
export const previewFormat = new Intl.DateTimeFormat(undefined, {
  month: "short",
  day: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

export default function SkyTime({
  date,
  onChange,
}: {
  date: Date;
  onChange: (date: Date | null) => void;
}) {
  const [value, setValue] = useState(localInput(date));
  const chosen = new Date(value);
  const valid =
    Number.isFinite(chosen.getTime()) &&
    chosen.getFullYear() >= 1900 &&
    chosen.getFullYear() <= 2100 &&
    localInput(chosen) === value;
  function shift(hours: number) {
    setValue(
      localInput(new Date((valid ? chosen : date).getTime() + hours * 3600000)),
    );
  }
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (valid) onChange(chosen);
      }}
    >
      <p>
        Explore the sky at another time. Times use your device’s time zone (
        {Intl.DateTimeFormat().resolvedOptions().timeZone}).
      </p>
      <input
        type="datetime-local"
        className="sky-date"
        aria-label="Observing date and time"
        value={value}
        required
        min="1900-01-01T00:00"
        max="2100-12-31T23:59"
        onChange={(e) => setValue(e.target.value)}
      />
      <div className="time-steps">
        {[-6, -1, 1, 6].map((h) => (
          <button
            type="button"
            aria-label={(h < 0 ? "Back " : "Forward ") + Math.abs(h) + " hours"}
            key={h}
            onClick={() => shift(h)}
          >
            {h < 0 && <ChevronLeft size={15} />}
            {Math.abs(h)}h{h > 0 && <ChevronRight size={15} />}
          </button>
        ))}
      </div>
      {!valid && (
        <p role="alert">Choose a valid device time from 1900 to 2100.</p>
      )}
      <button className="primary-button" disabled={!valid}>
        Preview sky
      </button>
      <button
        type="button"
        className="secondary-button"
        onClick={() => onChange(null)}
      >
        <Clock3 size={17} />
        Return to now
      </button>
    </form>
  );
}
