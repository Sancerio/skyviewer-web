import { expect, it } from "vitest";
import rows from "./data/places.json";
import { adelaide, findPlaces, indexPlaces, presets } from "./places";
import { validPlace } from "./preferences";

const places = indexPlaces(rows);
it("loads a usable on-device index and keeps quick picks consistent", () => {
  expect(places).toHaveLength(7342);
  expect(places.every(({ place }) => validPlace(place))).toBe(true);
  for (const preset of presets)
    expect(findPlaces(places, preset.name)[0].place).toEqual(preset);
  expect(findPlaces(places, "adelaide australia")[0].place).toEqual(adelaide);
});
it("ranks exact countries before city name fragments, and disambiguates cities", () => {
  expect(findPlaces(places, "oman")[0].place.name).toBe("Muscat");
  expect(findPlaces(places, "Sydney, Canada")[0].context).toContain("Canada");
  expect(findPlaces(places, "reykjavik")[0].place.name).toBe("Reykjavík");
  expect(findPlaces(places, "...")).toEqual([]);
  expect(findPlaces(places, "neverland123")).toEqual([]);
});
