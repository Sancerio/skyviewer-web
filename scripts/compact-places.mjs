// node scripts/compact-places.mjs /path/to/ne_10m_populated_places_simple.geojson
// Natural Earth v5.1.2, public domain. See docs/DATA.md for provenance.
import { readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
const source = readFileSync(process.argv[2]);
if (
  createHash("sha256").update(source).digest("hex") !==
  "fd3fa867a320cbd5c5b6bb5bc550afeec2939fb2cef688e508007282a55ac42f"
)
  throw Error(
    "Unexpected Natural Earth version. Check the source before updating.",
  );
const places = JSON.parse(source).features.sort(
  (a, b) => b.properties.pop_max - a.properties.pop_max,
);
const rows = places.map(
  ({
    properties: p,
    geometry: {
      coordinates: [lon, lat],
    },
  }) => {
    const { name, adm0name: country, adm1name: region } = p;
    if (
      !name ||
      !country ||
      !Number.isFinite(lon) ||
      !Number.isFinite(lat) ||
      Math.abs(lat) > 90 ||
      Math.abs(lon) > 180
    )
      throw Error("Invalid place " + name);
    return [
      name,
      region && region !== name && region !== country ? region : "",
      country,
      Number(lat.toFixed(3)),
      Number(lon.toFixed(3)),
    ];
  },
);
writeFileSync(
  new URL("../src/data/places.json", import.meta.url),
  JSON.stringify(rows) + "\n",
);
console.log("Bundled", rows.length, "locations");
