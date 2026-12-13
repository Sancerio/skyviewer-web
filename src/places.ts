import type { Location } from "./sky";

export const adelaide: Location = {
  name: "Adelaide",
  latitude: -34.9285,
  longitude: 138.6007,
};
export const presets: Location[] = [
  adelaide,
  { name: "Singapore", latitude: 1.3521, longitude: 103.8198 },
  { name: "Muscat", latitude: 23.585, longitude: 58.378 },
  { name: "London", latitude: 51.5074, longitude: -0.1278 },
  { name: "New York", latitude: 40.7128, longitude: -74.006 },
  { name: "Sydney", latitude: -33.8688, longitude: 151.2093 },
  { name: "Tokyo", latitude: 35.6762, longitude: 139.6503 },
  { name: "Cape Town", latitude: -33.9249, longitude: 18.4241 },
];

// The original Reykjavík shortcut remains available by name.
const fixedPlaces = [
  ...presets,
  { name: "Reykjavík", latitude: 64.1466, longitude: -21.9426 },
];
const normalize = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

export function indexPlaces(rows: (string | number)[][]) {
  return rows.map((row) => {
    const [name, region, country, latitude, longitude] = row as [
      string,
      string,
      string,
      number,
      number,
    ];
    // Keep quick picks and search results at the same observing point.
    const place = fixedPlaces.find(
      (p) =>
        p.name === name &&
        Math.abs(p.latitude - latitude) < 0.2 &&
        Math.abs(p.longitude - longitude) < 0.2,
    ) ?? { name, latitude, longitude };
    const context = [region, country].filter(Boolean).join(", ");
    return {
      place,
      context,
      city: normalize(name),
      area: normalize(context),
      country: normalize(country),
    };
  });
}
export function findPlaces(
  entries: ReturnType<typeof indexPlaces>,
  query: string,
) {
  const key = normalize(query);
  if (!key) return [];
  const words = key.split(" ");
  return entries
    .filter(({ city, area }) =>
      words.every((w) => city.includes(w) || area.includes(w)),
    )
    .map((entry) => {
      const { city, area, country } = entry;
      const score =
        city === key
          ? 0
          : country === key
            ? 1
            : city.startsWith(key)
              ? 2
              : area.startsWith(key) || country.startsWith(key)
                ? 3
                : city.includes(key)
                  ? 4
                  : 5;
      return { ...entry, score };
    })
    .sort((a, b) => a.score - b.score)
    .slice(0, 12);
}
