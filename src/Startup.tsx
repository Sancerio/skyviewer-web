import { Offline } from "./Offline";
import { useEffect, useRef, type RefObject } from "react";
import { Camera, MapPin, Orbit } from "lucide-react";
import type { ARSession } from "./useARSession";
import type { ObserverState } from "./useObserver";
import { isHomeScreen, isIOS } from "./permissions";
import { issues } from "./messages";
export default function Startup({
  session,
  observer,
  returning,
  startButton,
  restoreFocus,
  onStart,
  onStop,
  onBrowse,
  onHelp,
  onChangeLocation,
}: {
  session: ARSession;
  observer: ObserverState;
  returning: boolean;
  startButton: RefObject<HTMLButtonElement | null>;
  restoreFocus: boolean;
  onStart: () => void;
  onStop: () => void;
  onBrowse: () => void;
  onHelp: () => void;
  onChangeLocation: () => void;
}) {
  const mapButton = useRef<HTMLButtonElement>(null);
  const mapFirst =
    window.matchMedia("(pointer: fine)").matches &&
    session.status === "idle" &&
    !session.issue &&
    !observer.issue;
  // The setup subtree remounts after closing Help. Its old trigger no longer
  // exists, so restore focus to the new primary action without scrolling it.
  useEffect(() => {
    if (restoreFocus && session.status !== "starting")
      (mapFirst ? mapButton : startButton).current?.focus({
        preventScroll: true,
      });
  }, [startButton, session.status, mapFirst, restoreFocus]);
  const starting = session.status === "starting",
    paused = session.status === "paused";
  const issue = session.issue ?? (observer.location ? null : observer.issue);
  const phaseText = {
    idle: "Ready when you are",
    motion: "Enabling motion…",
    location: "Finding your location…",
    camera: "Opening camera…",
  };
  const location = observer.location;
  const browseButton = (
    <button
      ref={mapButton}
      className={mapFirst ? "primary-button" : "secondary-button"}
      onClick={onBrowse}
    >
      <Orbit size={19} /> Explore without camera
    </button>
  );
  return (
    <div className="ar-setup">
      <span className="eyebrow">
        {paused
          ? "YOUR SESSION IS PAUSED"
          : returning
            ? "WELCOME BACK"
            : mapFirst
              ? "INTERACTIVE STAR MAP"
              : "EXPLORE THE NIGHT SKY"}
      </span>
      <h2>
        {paused ? (
          "Ready to look up again?"
        ) : mapFirst ? (
          <>
            Explore the sky
            <br />
            <span>from anywhere.</span>
          </>
        ) : returning ? (
          "Your sky is waiting."
        ) : (
          <>
            Point your phone.
            <br />
            <span>Discover your sky.</span>
          </>
        )}
      </h2>
      <p>
        {paused
          ? "We turned the camera off while you were away. Your place and display choices are still here. Tap once to resume."
          : mapFirst
            ? "Pick a city and click any star to learn its name."
            : "Identify stars with your camera or explore a city’s sky on the map."}
      </p>
      <div className="ar-location">
        <MapPin size={18} />
        <span>
          <strong>{location?.name ?? "Use your current location"}</strong>
          <small>
            {location
              ? `${location.latitude.toFixed(3)}°, ${location.longitude.toFixed(3)}° · ${observer.source === "saved" ? "Saved place, not live GPS" : observer.source === "manual" ? "Chosen place" : "Latest location fix"}`
              : "Choose a city to skip GPS"}
          </small>
        </span>
        <button
          onClick={(e) => {
            e.currentTarget.focus({ preventScroll: true });
            onChangeLocation();
          }}
          disabled={starting}
        >
          Change
        </button>
      </div>
      {!mapFirst && !paused && !starting && (
        <p className="ar-small">
          Camera view uses your rear camera and motion sensors.
        </p>
      )}
      {starting && (
        <div className="startup-progress" role="status" aria-live="polite">
          <strong>{phaseText[session.phase]}</strong>
          <p>
            {session.phase === "motion"
              ? "Allow Motion & Orientation if your phone asks."
              : session.phase === "location"
                ? "Allow location if asked. A city or saved place works too."
                : "Allow the rear camera if asked. Nothing is recorded."}
          </p>
          <ol aria-label="Setup progress">
            {(["motion", "location", "camera"] as const).map((phase, i) => {
              const step = ["motion", "location", "camera"].indexOf(
                session.phase,
              );
              return (
                <li
                  key={phase}
                  aria-current={phase === session.phase ? "step" : undefined}
                  data-complete={i < step}
                >
                  {["Motion", "Location", "Camera"][i]}
                  {i < step ? " ✓" : ""}
                </li>
              );
            })}
          </ol>
        </div>
      )}
      {issue && !starting && (
        <div className="access-issue" role="alert">
          <strong>{issues[issue].title}</strong>
          <p>{issues[issue].detail}</p>
        </div>
      )}
      {mapFirst && browseButton}
      <button
        ref={startButton}
        className={mapFirst ? "secondary-button" : "primary-button"}
        disabled={starting}
        onClick={onStart}
      >
        <Camera size={19} />
        {starting
          ? phaseText[session.phase]
          : issue?.startsWith("location-")
            ? "Try location and open camera"
            : issue
              ? issues[issue].action
              : paused
                ? "Resume stargazing"
                : returning
                  ? "Open camera"
                  : "Start stargazing"}
      </button>
      {starting ? (
        <button className="secondary-button" onClick={onStop}>
          Cancel setup
        </button>
      ) : (
        <>
          {!mapFirst && browseButton}
          {mapFirst && (
            <p className="ar-small desktop-camera-note">
              Camera mode needs a phone with motion sensors.
            </p>
          )}
          <div className="setup-links">
            <Offline />
            <button className="text-button access-help-button" onClick={onHelp}>
              Help with access
            </button>
          </div>
          {isIOS() && isHomeScreen() && (
            <p className="ar-small">
              iOS may ask again after a new launch. Your display settings are
              remembered; system permissions are controlled by iOS.
            </p>
          )}
        </>
      )}
      <p className="ar-small">Your camera and location stay on this device.</p>
      <p className="ar-small">
        <a
          href="https://github.com/Sancerio/skyviewer-web"
          target="_blank"
          rel="noreferrer"
        >
          Open source
        </a>
        {" · "}
        <a href="./THIRD_PARTY_NOTICES.txt" target="_blank" rel="noreferrer">
          Data &amp; licenses
        </a>
      </p>
    </div>
  );
}
