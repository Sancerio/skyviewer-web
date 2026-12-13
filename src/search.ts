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
          score: object.altitude < 0 ? 2 : object.kind === "star" ? 1 : 0,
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
