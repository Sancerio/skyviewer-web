import { useState } from "react";
import { savePreferences } from "./preferences";
import type { ObserverState } from "./useObserver";

type Settings = {
  lines: boolean;
  labels: boolean;
  night: boolean;
  magnitudeLimit: number;
};
export default function SkyDisplay({
  observer,
  mapMode,
  onChangeLocation,
  onSwitch,
  display,
  onChange,
  correction,
  setCorrection,
}: {
  observer: ObserverState;
  mapMode: boolean;
  onChangeLocation: () => void;
  onSwitch: () => void;
  display: Settings;
  onChange: (value: Settings) => void;
  correction: number;
  setCorrection: (value: number) => void;
}) {
  const [notice, setNotice] = useState("");
  const { lines, labels, night, magnitudeLimit } = display;
  return (
    <>
      <label className="switch-line">
        Constellation lines
        <input
          type="checkbox"
          checked={lines}
          onChange={(e) => onChange({ ...display, lines: e.target.checked })}
        />
      </label>
      <label className="switch-line">
        Object names
        <input
          type="checkbox"
          checked={labels}
          onChange={(e) => onChange({ ...display, labels: e.target.checked })}
        />
      </label>
      <label className="switch-line">
        Red night mode
        <input
          type="checkbox"
          checked={night}
          onChange={(e) => onChange({ ...display, night: e.target.checked })}
        />
      </label>
      <label>
        Show fainter stars <strong>magnitude {magnitudeLimit}</strong>
        <input
          aria-label="Faintest AR stars"
          type="range"
          min="0"
          max="6"
          step="0.5"
          value={magnitudeLimit}
          onChange={(e) => {
            const value = Number(e.target.value);
            onChange({ ...display, magnitudeLimit: value });
            if (!savePreferences({ magnitudeLimit: value }))
              setNotice(
                "This browser could not save your preference. It still works for this visit.",
              );
          }}
        />
      </label>
      {!mapMode && (
        <>
          <label>
            Heading adjustment <strong>{correction}°</strong>
            <input
              aria-label="Heading adjustment"
              type="range"
              min="-45"
              max="45"
              value={correction}
              onChange={(e) => setCorrection(Number(e.target.value))}
            />
          </label>
          <p className="ar-small">
            If a known object appears off to one side, adjust the compass
            heading for this session. Positive angles turn the view clockwise.
          </p>
          <button className="secondary-button" onClick={() => setCorrection(0)}>
            Reset heading
          </button>
        </>
      )}
      <h3>Your observing place</h3>
      <p>
        {observer.source === "saved"
          ? "Using your saved place, not a new GPS fix. Somewhere new? Update your location below."
          : "Save this fixed place to skip GPS requests on future visits. This stores rounded coordinates on this device only."}
      </p>
      <button
        className="secondary-button"
        disabled={!observer.location}
        onClick={() =>
          setNotice(
            observer.remember()
              ? "Observing place saved on this device. Future visits use this fixed place until you change it."
              : "This browser could not save the place. You can still use it for this visit.",
          )
        }
      >
        Save observing place
      </button>
      {observer.savedPlace && (
        <button
          className="secondary-button"
          onClick={() =>
            setNotice(
              observer.forgetPlace()
                ? "Saved place removed from this device."
                : "The saved place could not be removed. Check browser storage settings.",
            )
          }
        >
          Forget saved place
        </button>
      )}
      <button
        className="secondary-button"
        disabled={observer.status === "loading"}
        onClick={() => {
          void observer.request();
        }}
      >
        {observer.status === "loading"
          ? "Updating location…"
          : "Use current location"}
      </button>
      <button
        className="secondary-button"
        onClick={(e) => {
          e.currentTarget.focus({ preventScroll: true });
          onChangeLocation();
        }}
      >
        Change observing location
      </button>
      {observer.error && (
        <p role="alert" className="ar-error">
          {observer.error}
        </p>
      )}
      {notice && <p role="status">{notice}</p>}
      <button className="secondary-button" onClick={onSwitch}>
        {mapMode ? "Open camera" : "Explore without camera"}
      </button>
    </>
  );
}
