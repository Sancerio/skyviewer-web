import { useMemo, useState, useRef } from "react";
import { Search, X } from "lucide-react";
import type { SkyObject } from "./sky";
import { direction } from "./sky";
import { indexCatalog, searchCatalog } from "./search";

export default function SkySearch({
  objects,
  onPick,
}: {
  objects: SkyObject[];
  onPick: (id: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [above, setAbove] = useState(false);
  const [limit, setLimit] = useState(40);
  const input = useRef<HTMLInputElement>(null),
    list = useRef<HTMLDivElement>(null);
  // The bundled set of objects is identical at every time and location.
  const index = useMemo(() => indexCatalog(objects), [objects.length]);
  const results = useMemo(
    () => searchCatalog(objects, index, query, above),
    [objects, index, query, above],
  );
  function reset() {
    setLimit(40);
    list.current?.scrollTo(0, 0);
  }
  return (
    <>
      <form
        className="search-entry"
        onSubmit={(e) => {
          e.preventDefault();
          if (results.length) onPick(results[0].id);
        }}
      >
        <Search size={18} />
        <input
          ref={input}
          className="ar-search"
          aria-label="Search AR objects"
          value={query}
          autoComplete="off"
          autoCapitalize="none"
          enterKeyHint="search"
          spellCheck={false}
          onChange={(e) => {
            setQuery(e.target.value);
            reset();
          }}
          placeholder="Moon, Orion, HIP number…"
        />
        {query && (
          <button
            type="button"
            aria-label="Clear search"
            onClick={() => {
              setQuery("");
              reset();
              input.current?.focus();
            }}
          >
            <X size={17} />
          </button>
        )}
      </form>
      <div className="result-options">
        <span role="status">
          {query.trim()
            ? results.length + " match" + (results.length === 1 ? "" : "es")
            : "Solar system & bright stars"}
        </span>
        <button
          aria-pressed={above}
          onClick={() => {
            setAbove(!above);
            reset();
          }}
        >
          Above horizon
        </button>
      </div>
      <div ref={list} className="ar-results">
        {results.slice(0, limit).map((s) => (
          <button key={s.id} onClick={() => onPick(s.id)}>
            <span>
              {s.name}
              <small>{s.constellation || s.kind}</small>
            </span>
            <span data-up={s.altitude >= 0}>
              {direction(s.azimuth)} · {Math.round(s.altitude)}°{" "}
              {s.altitude >= 0 ? "↑" : "↓"}
              <small>
                {s.altitude >= 0 ? "Above horizon" : "Below horizon"}
              </small>
            </span>
          </button>
        ))}
        {results.length > limit && (
          <button className="more-results" onClick={() => setLimit(limit + 40)}>
            Show more results
          </button>
        )}
        {!results.length && (
          <p>
            {above
              ? "No matches above the horizon. Turn off the filter to search the whole sky."
              : "No matches. Try a name, constellation or HIP number."}
          </p>
        )}
      </div>
    </>
  );
}
