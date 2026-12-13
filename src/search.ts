export interface SearchableSkyObject {
  id: string;
  name: string;
  constellation?: string;
  aliases?: string[];
}

const greekNames: Record<string, string> = {
  α: "alpha",
  β: "beta",
  γ: "gamma",
  δ: "delta",
  ε: "epsilon",
  ϵ: "epsilon",
  ζ: "zeta",
  η: "eta",
  θ: "theta",
  ϑ: "theta",
  ι: "iota",
  κ: "kappa",
  ϰ: "kappa",
  λ: "lambda",
  μ: "mu",
  µ: "mu",
  ν: "nu",
  ξ: "xi",
  ο: "omicron",
  π: "pi",
  ϖ: "pi",
  ρ: "rho",
  ϱ: "rho",
  σ: "sigma",
  ς: "sigma",
  τ: "tau",
  υ: "upsilon",
  φ: "phi",
  ϕ: "phi",
  χ: "chi",
  ψ: "psi",
  ω: "omega",
};

/**
 * Matches one normalized query against each searchable field independently.
 * Separators are ignored, so `HIP32349`, `HIP 32349`, and `hip-32349` agree.
 */
export function matchesObject(
  object: SearchableSkyObject,
  query: string,
): boolean {
  const needle = normalizeSearchText(query);
  if (!needle) return true;

  const fields = [
    object.id,
    object.name,
    object.constellation,
    ...(object.aliases ?? []),
  ];
  return fields.some(
    (field) =>
      field !== undefined && normalizeSearchText(field).includes(needle),
  );
}

function normalizeSearchText(value: string): string {
  return value
    .normalize("NFKD")
    .toLocaleLowerCase("en")
    .replace(
      /[αβγδεϵζηθϑικϰλμµνξοπϖρϱσςτυφϕχψω]/gu,
      (letter) => greekNames[letter],
    )
    .replace(/\p{M}/gu, "")
    .replace(/[\p{P}\p{S}\s]+/gu, "");
}

// Catalog fields are stable across five-second position refreshes. Cache only
// text, never positions, and normalize the query once per keystroke.
export function indexCatalog(objects: SearchableSkyObject[]) {
  return new Map(
    objects.map((o) => [
      o.id,
      [o.name, o.id, ...(o.aliases ?? []), o.constellation ?? ""].map(
        normalizeSearchText,
      ),
    ]),
  );
}

type Result = SearchableSkyObject & {
  altitude: number;
  magnitude: number;
  kind: string;
};
export function searchCatalog<T extends Result>(
  objects: T[],
  index: ReturnType<typeof indexCatalog>,
  query: string,
  aboveOnly: boolean,
) {
  const text = normalizeSearchText(query);
  const matches: { object: T; score: number }[] = [];
  for (const object of objects) {
    if (aboveOnly && object.altitude < 0) continue;
    if (!text) {
      if (
        object.kind !== "star" ||
        (object.magnitude <= 2 && object.altitude >= 0)
      )
        matches.push({
          object,
          score:
            object.altitude < 0
              ? 3
              : object.kind === "sun"
                ? 2
                : object.altitude < 10
                  ? 1
                  : 0,
        });
      continue;
    }
    const fields = index.get(object.id);
    if (!fields) continue;
    const score = fields.includes(text)
      ? 0
      : fields.some((f) => f.startsWith(text))
        ? 1
        : fields.some((f) => f.includes(text))
          ? 2
          : 3;
    if (score < 3) matches.push({ object, score });
  }
  return matches
    .sort(
      (a, b) =>
        a.score - b.score ||
        Number(a.object.altitude < 0) - Number(b.object.altitude < 0) ||
        a.object.magnitude - b.object.magnitude,
    )
    .map((m) => m.object);
}

// A clear opening view with something recognizable near the center. Avoid
// centering the Sun or sending people to objects very low on the horizon.
export function openingObject<T extends Result>(objects: T[], limit: number) {
  return objects.find(
    (o) =>
      o.kind !== "sun" &&
      o.altitude >= 15 &&
      o.altitude <= 78 &&
      (o.kind !== "star" || o.magnitude <= limit),
  );
}

// Offer one spelling correction, never silently change the selected target.
function oneEdit(a: string, b: string) {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  if (a.length !== b.length)
    return a.length > b.length
      ? a.slice(i + 1) === b.slice(i)
      : b.slice(i + 1) === a.slice(i);
  return (
    a.slice(i + 1) === b.slice(i + 1) ||
    (a[i] === b[i + 1] &&
      a[i + 1] === b[i] &&
      a.slice(i + 2) === b.slice(i + 2))
  );
}
export function suggestName<T extends Result>(
  objects: T[],
  index: ReturnType<typeof indexCatalog>,
  query: string,
) {
  const key = normalizeSearchText(query);
  if (key.length < 4 || key.length > 32 || /\d/.test(key)) return;
  return objects.find((o) => {
    const name = index.get(o.id)?.[0];
    return name && !/\d/.test(name) && oneEdit(key, name);
  })?.name;
}
