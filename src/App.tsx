import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, LocateFixed, X } from "lucide-react";
import { adelaide } from "./places";
import PlaceSearch from "./PlaceSearch";
import CameraAR from "./CameraAR";
import { useVisibleArea } from "./useVisibleArea";
import { useObserver } from "./useObserver";
import type { Location } from "./sky";
export default function App() {
  useVisibleArea();
  const [example, setExample] = useState(
    () => window.location.hash === "#adelaide",
  );
  function leaveExample() {
    window.history.replaceState(
      null,
      "",
      window.location.pathname + window.location.search,
    );
    setExample(false);
  }
  // Remount to discard the example place, clock and target together.
  return (
    <Viewer
      openExample={() => setExample(true)}
      key={example ? "example" : "personal"}
      exitExample={example ? leaveExample : undefined}
    />
  );
}
function Viewer({
  exitExample,
  openExample,
}: {
  exitExample?: () => void;
  openExample: () => void;
}) {
  const observer = useObserver(exitExample ? adelaide : undefined);
  const [modal, setModal] = useState(false),
    [lat, setLat] = useState(""),
    [lon, setLon] = useState(""),
    [formError, setFormError] = useState("");
  const afterChoice = useRef<(() => void) | undefined>(undefined);
  const modalClose = useRef<HTMLButtonElement>(null),
    returnFocus = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (modal) modalClose.current?.focus();
    else returnFocus.current?.focus();
  }, [modal]);
  function closeModal() {
    afterChoice.current = undefined;
    observer.dismissPicker();
    setModal(false);
    setFormError("");
  }
  function finishChoice() {
    setModal(false);
    setFormError("");
    const next = afterChoice.current;
    afterChoice.current = undefined;
    next?.();
  }
  function choose(location: Location) {
    observer.choose(location);
    finishChoice();
  }
  return (
    <>
      {/* Keep the live session mounted while editing location. No restart or URL
        navigation for sheets; the background is inert to keyboard/screen readers. */}
      <div inert={modal} aria-hidden={modal || undefined}>
        <CameraAR
          openExample={openExample}
          exitExample={exitExample}
          observer={observer}
          onChangeLocation={(then) => {
            afterChoice.current = then;
            returnFocus.current = document.activeElement as HTMLElement;
            observer.cancel();
            setLat(observer.location ? String(observer.location.latitude) : "");
            setLon(
              observer.location ? String(observer.location.longitude) : "",
            );
            setModal(true);
          }}
        />
      </div>
      {modal && (
        <div
          className="modal-backdrop location-picker"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeModal();
          }}
        >
          <section
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="modal-title"
            onKeyDown={(e) => {
              if (e.key === "Escape") closeModal();
              if (e.key === "Tab") {
                const controls = Array.from(
                  e.currentTarget.querySelectorAll<HTMLElement>(
                    "button,input,a[href],summary",
                  ),
                ).filter(
                  (el) =>
                    !el.hasAttribute("disabled") &&
                    el.getClientRects().length > 0,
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
            <button
              ref={modalClose}
              className="icon-button modal-close"
              aria-label="Close dialog"
              onClick={closeModal}
            >
              <X size={20} />
            </button>
            <h2 id="modal-title">Where are you looking up?</h2>
            <p>Choose a city to skip GPS.</p>
            <button
              className="primary-button"
              disabled={observer.status === "loading"}
              onClick={() => {
                setFormError("");
                void observer.request(finishChoice);
              }}
            >
              <LocateFixed size={16} />
              {observer.status === "loading"
                ? "Finding your location…"
                : "Use my location"}
            </button>
            {observer.error && (
              <p className="error-message" role="alert">
                {observer.error}
              </p>
            )}
            <PlaceSearch current={observer.location} choose={choose} />
            <details className="place-manual">
              <summary>Enter coordinates</summary>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const latitude = Number(lat),
                    longitude = Number(lon);
                  if (
                    !lat.trim() ||
                    !lon.trim() ||
                    !Number.isFinite(latitude) ||
                    !Number.isFinite(longitude) ||
                    Math.abs(latitude) > 90 ||
                    Math.abs(longitude) > 180
                  ) {
                    setFormError(
                      "Enter latitude from −90 to 90 and longitude from −180 to 180.",
                    );
                    return;
                  }
                  choose({ name: "Custom location", latitude, longitude });
                }}
              >
                <div className="coordinate-fields">
                  <label>
                    Latitude
                    <input
                      required
                      type="number"
                      step="any"
                      min="-90"
                      max="90"
                      value={lat}
                      onChange={(e) => setLat(e.target.value)}
                    />
                  </label>
                  <label>
                    Longitude
                    <input
                      required
                      type="number"
                      step="any"
                      min="-180"
                      max="180"
                      value={lon}
                      onChange={(e) => setLon(e.target.value)}
                    />
                  </label>
                </div>
                <button className="secondary-button" type="submit">
                  Update sky <ArrowUpRight size={14} />
                </button>
              </form>
              {formError && (
                <p className="error-message" role="alert">
                  {formError}
                </p>
              )}
            </details>
            <p className="ar-small">
              Your location stays in this session unless you save it.
            </p>
          </section>
        </div>
      )}
    </>
  );
}
