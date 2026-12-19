import { useMemo, useState, useRef } from "react";
import { Search, X, Moon, Star, Orbit, Sun } from "lucide-react";
import { direction, type SkyObject } from "./sky";
import { indexCatalog, searchCatalog, suggestName } from "./search";

const icons = { moon: Moon, planet: Orbit, star: Star, sun: Sun };
const filters = ["All", "Planets", "Stars"] as const;
type Filter = (typeof filters)[number];
export default function SkySearch({
  objects,
  onPick,
  initialQuery,
}: {
  objects: SkyObject[];
  initialQuery: string;
  onPick: (id: string) => void;
}) {
  const [query, setQuery] = useState(initialQuery);
  const [above, setAbove] = useState(false);
  const [filter, setFilter] = useState<Filter>("All");
  const [limit, setLimit] = useState(40);
  const input = useRef<HTMLInputElement>(null),
    list = useRef<HTMLDivElement>(null);
  const index = useMemo(() => indexCatalog(objects), [objects.length]);
  const matches = useMemo(
    () => searchCatalog(objects, index, query, false),
    [objects, index, query],
  );
  const results = matches.filter(
    (o) =>
      (!above || o.altitude >= 0) &&
      (filter === "All" || o.kind === (filter === "Stars" ? "star" : "planet")),
  );
  const suggestion = matches.length
    ? undefined
    : suggestName(objects, index, query);
  function reset() {
    setLimit(40);
    if (list.current) list.current.scrollTop = 0;
  }
  function clearFilters() {
    setFilter("All");
    setAbove(false);
    reset();
  }
  function change(value: string) {
    setQuery(value);
    reset();
  }
  return (
    <>
      <form
        className="search-entry"
        onSubmit={(e) => {
          e.preventDefault();
          if (results[0]) onPick(results[0].id);
        }}
      >
        <Search size={18} />
        <input
          ref={input}
          className="ar-search"
          aria-label="Search sky objects"
          value={query}
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          enterKeyHint="search"
          placeholder="Moon, Orion, HIP number…"
          onChange={(e) => change(e.target.value)}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing) return;
            if (e.key === "ArrowDown") {
              e.preventDefault();
              list.current?.querySelector("button")?.focus();
            }
            if (e.key === "Escape" && query) {
              e.stopPropagation();
              change("");
            }
          }}
        />
        {query && (
          <button
            type="button"
            aria-label="Clear search"
            onClick={() => {
              change("");
              input.current?.focus();
            }}
          >
            <X size={18} />
          </button>
        )}
      </form>
      <div className="result-options" role="group" aria-label="Filter objects">
        {filters.map((f) => (
          <button
            key={f}
            aria-pressed={f === filter}
            onClick={() => {
              setFilter(f);
              reset();
            }}
          >
            {f}
          </button>
        ))}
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
      <div
        className="ar-results"
        ref={list}
        onKeyDown={(e) => {
          if (!["ArrowDown", "ArrowUp"].includes(e.key)) return;
          e.preventDefault();
          const el = e.target as HTMLElement;
          if (e.key === "ArrowUp")
            (
              (el.previousElementSibling as HTMLElement | null)?.closest(
                "button",
              ) ?? input.current
            )?.focus();
          else (el.nextElementSibling as HTMLElement | null)?.focus();
        }}
      >
        <div className="results-caption" role="status">
          {query.trim()
            ? results.length + (results.length === 1 ? " match" : " matches")
            : filter === "Stars"
              ? "Bright stars above the horizon"
              : filter === "Planets"
                ? "Planets · above the horizon first"
                : "Highlights for this sky"}
        </div>
        {results.length === 0 && (
          <div className="search-empty">
            {matches.length > 0 ? (
              <>
                <p>
                  {above && matches.every((o) => o.altitude < 0)
                    ? "Below the horizon at this time. Clear filters to see when to look."
                    : "Your filters hide these results."}
                </p>
                <button onClick={clearFilters}>Clear filters</button>
              </>
            ) : suggestion ? (
              <button
                onClick={() => {
                  clearFilters();
                  change(suggestion);
                }}
              >
                Did you mean {suggestion}?
              </button>
            ) : (
              <>
                <p>Try a star, planet or constellation name.</p>
                <button
                  onClick={() => {
                    clearFilters();
                    change("");
                    input.current?.focus();
                  }}
                >
                  Browse highlights
                </button>
              </>
            )}
          </div>
        )}
        {results.slice(0, limit).map((s) => {
          const Icon = icons[s.kind];
          return (
            <button key={s.id} onClick={() => onPick(s.id)}>
              <span>
                <Icon size={16} className={"result-" + s.kind} />
                {s.name}
                <small>
                  {s.constellation ||
                    (s.kind === "moon"
                      ? "Earth’s moon"
                      : s.kind === "sun"
                        ? "Our star"
                        : s.kind)}
                </small>
              </span>
              <span data-up={s.altitude >= 0}>
                {direction(s.azimuth)} · {Math.round(Math.abs(s.altitude))}°{" "}
                {s.altitude >= 0 ? "↑" : "↓"}
                <small>
                  {s.altitude >= 0 ? "Above horizon" : "Below horizon"}
                </small>
              </span>
            </button>
          );
        })}
        {results.length > limit && (
          <button
            className="more-results"
            onClick={() => setLimit((n) => n + 40)}
          >
            Show more results
          </button>
        )}
      </div>
    </>
  );
}
