import { describe, expect, it } from "vitest";

import {
  matchesObject,
  indexCatalog,
  openingObject,
  suggestName,
  type SearchableSkyObject,
} from "./search";

const sirius: SearchableSkyObject = {
  id: "hip-32349",
  name: "Sirius",
  constellation: "Canis Major",
  aliases: ["Dog Star", "α Canis Majoris"],
};

describe("matchesObject", () => {
  it("matches names, identifiers, constellations, and aliases", () => {
    expect(matchesObject(sirius, "siri")).toBe(true);
    expect(matchesObject(sirius, "HIP32349")).toBe(true);
    expect(matchesObject(sirius, "hip 32349")).toBe(true);
    expect(matchesObject(sirius, "canis-major")).toBe(true);
    expect(matchesObject(sirius, "dog star")).toBe(true);
  });

  it("ignores Unicode diacritics", () => {
    const arcturus = {
      id: "hip-69673",
      name: "Arcturus",
      constellation: "Boötes",
    };

    expect(matchesObject(arcturus, "Bootes")).toBe(true);
    expect(
      matchesObject({ ...arcturus, constellation: "Bootes" }, "Boötes"),
    ).toBe(true);
  });

  it("treats Greek Bayer glyphs and spelled-out names as equivalent", () => {
    const alphaCentauri = {
      id: "hip-71683",
      name: "α Centauri",
      aliases: ["Rigil Kentaurus"],
    };

    expect(matchesObject(alphaCentauri, "Alpha Centauri")).toBe(true);
    expect(
      matchesObject({ ...alphaCentauri, name: "Alpha Centauri" }, "α Centauri"),
    ).toBe(true);
  });

  it("returns true for a blank query", () => {
    expect(matchesObject(sirius, "  ")).toBe(true);
  });

  it("returns false for a nonexistent object", () => {
    expect(matchesObject(sirius, "Betelgeuse")).toBe(false);
  });

  it("does not create a match by joining separate fields", () => {
    expect(
      matchesObject(
        { id: "example", name: "Alpha", constellation: "Centauri" },
        "Alpha Centauri",
      ),
    ).toBe(false);
  });
});

const stars = [
  { id: "sun", name: "Sun", kind: "sun", altitude: 38, magnitude: -26 },
  { id: "moon", name: "Moon", kind: "moon", altitude: -3, magnitude: -8 },
  { id: "venus", name: "Venus", kind: "planet", altitude: 1, magnitude: -3 },
  { ...sirius, kind: "star", altitude: 53, magnitude: -1.46 },
  { id: "hip-99", name: "HIP 99", kind: "star", altitude: 72, magnitude: 5.1 },
];
it("opens on a bright object already above the horizon without aiming at the Sun", () => {
  expect(openingObject(stars, 4)?.name).toBe("Sirius");
  expect(
    openingObject(
      stars.filter((o) => o.name !== "Sirius"),
      2,
    ),
  ).toBeUndefined();
});
it("suggests only a nearby name for a typo and never rewrites a catalog number", () => {
  const index = indexCatalog(stars);
  for (const query of [
    "Siriuss",
    "siruis",
    "Siriius",
    "sirus",
    "Siriusx",
    "Surius",
  ])
    expect(suggestName(stars, index, query)).toBe("Sirius");
  for (const query of ["HIP 98", "Mo", "Sizaus", "Orion"])
    expect(suggestName(stars, index, query)).toBeUndefined();
});
