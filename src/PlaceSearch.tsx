import { useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronRight, Search, X } from "lucide-react";
import type { Location } from "./sky";
import { indexPlaces, findPlaces, presets } from "./places";

let places: ReturnType<typeof indexPlaces> | undefined;
async function loadPlaces() {
  if (!places)
    places = indexPlaces((await import("./data/places.json")).default);
  return places;
}

export default function PlaceSearch({
  current,
  choose,
}: {
  current: Location | null;
  choose: (place: Location) => void;
}) {
  const [entries, setEntries] = useState(places);
  const [error, setError] = useState(false);
  const [query, setQuery] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let cancelled = false;
    loadPlaces().then(
      (data) => {
        if (!cancelled) setEntries(data);
      },
      () => {
        if (!cancelled) setError(true);
      },
    );
    return () => {
      cancelled = true;
    };
  }, []);
  const matches = useMemo(
    () => findPlaces(entries ?? [], query),
    [entries, query],
  );
  const searching = !!query.trim();
  return (
    <div className="place-search">
      <div className="place-field">
        <Search size={18} aria-hidden="true" />
        <input
          ref={input}
          type="text"
          autoComplete="off"
          spellCheck={false}
          enterKeyHint="search"
          aria-label="Search cities and countries"
          placeholder="Search cities or countries"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            if (list.current) list.current.scrollTop = 0;
          }}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing) return;
            if (e.key === "Enter" && matches.length) {
              e.preventDefault();
              choose(matches[0].place);
            }
            if (e.key === "ArrowDown") {
              e.preventDefault();
              list.current?.querySelector("button")?.focus();
            }
            if (e.key === "Escape" && query) {
              e.stopPropagation();
              setQuery("");
            }
          }}
        />
        {query && (
          <button
            type="button"
            aria-label="Clear place search"
            onClick={() => {
              setQuery("");
              input.current?.focus();
            }}
          >
            <X size={18} />
          </button>
        )}
      </div>
      <div
        ref={list}
        className={searching ? "place-results" : "city-list"}
        onKeyDown={(e) => {
          if (!["ArrowUp", "ArrowDown"].includes(e.key)) return;
          e.preventDefault();
          const el = e.target as HTMLElement;
          if (e.key === "ArrowUp")
            (
              (el.previousElementSibling as HTMLElement | null) ?? input.current
            )?.focus();
          else (el.nextElementSibling as HTMLElement | null)?.focus();
        }}
      >
        {searching
          ? matches.map(({ place, context }) => (
              <button
                key={[place.name, place.latitude, place.longitude].join("/")}
                type="button"
                onClick={() => choose(place)}
              >
                <span>
                  {place.name}
                  <small>{context}</small>
                </span>
                <ChevronRight size={16} />
              </button>
            ))
          : presets.map((city) => (
              <button
                key={city.name}
                type="button"
                onClick={() => choose(city)}
              >
                {city.name}
                {current?.latitude === city.latitude &&
                current.longitude === city.longitude ? (
                  <Check size={16} />
                ) : (
                  <ChevronRight size={16} />
                )}
              </button>
            ))}
        {searching && matches.length === 0 && (
          <p role="status">
            {error
              ? "City search couldn’t load. Clear the search for quick picks, or enter coordinates."
              : !entries
                ? "Loading cities…"
                : "No cities found. Try a nearby city or enter coordinates below."}
          </p>
        )}
      </div>
    </div>
  );
}
