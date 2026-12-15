import { expect, it } from "vitest";
import { parseEonet, parseQuakes, quakePlace } from "@/lib/hazards";

it.each([
  ["52 km ENE of Ossora, Russia", "52 km à l'est-nord-est d'Ossora, Russie"],
  ["54 km S of Shikotan, Japan", "54 km au sud de Shikotan, Japon"],
  ["131 km WSW of Nikolski, Alaska", "131 km à l'ouest-sud-ouest de Nikolski, Alaska, États-Unis"],
  ["Mid-Indian Ridge", "dorsale centrale indienne"],
  ["east of the Kuril Islands", "îles Kouriles (est)"],
  ["Unknown Deep", "Unknown Deep"],
])("traduit « %s »", (en, fr) => expect(quakePlace(en)).toBe(fr));

it("lit un séisme et ignore une position absente", () => {
  const f = (coordinates: number[]) => ({ id: "a", properties: { mag: 5, place: "10 km N of Lata, Chile", time: 1, url: "u" }, geometry: { coordinates } });
  expect(parseQuakes({ features: [f([-70, -30, 10]), f([])] })).toEqual([
    { id: "a", kind: "seisme", title: "Séisme de magnitude 5,0 · 10 km au nord de Lata, Chili", lat: -30, lon: -70, at: 1, magnitude: 5, url: "u" },
  ]);
});

it("garde la dernière position d'un cyclone, sans les glaces ni les feux dirigés", () => {
  const now = Date.parse("2026-12-15T00:00:00Z");
  const ev = (cat: string, title: string, geometry: object[]) => ({ id: title, title, link: "l", categories: [{ id: cat }], sources: [{ url: "s" }], geometry });
  const pt = (date: string, coordinates: number[], magnitudeValue: number | null, magnitudeUnit: string | null) => ({ type: "Point", date, coordinates, magnitudeValue, magnitudeUnit });
  const out = parseEonet({ events: [
    ev("severeStorms", "Tropical Cyclone Yani", [pt("2026-12-11T18:00:00Z", [-171, -7], 35, "kts"), pt("2026-12-14T18:00:00Z", [-165, -11], 75, "kts")]),
    ev("wildfires", "Prescribed Fire RX, Pend Oreille, Washington", [pt("2026-12-10T00:00:00Z", [-117, 48], 515, "acres")]),
    ev("seaLakeIce", "Iceberg A85", [pt("2026-12-11T00:00:00Z", [-44, -53], 24, "NM^2")]),
    ev("volcanoes", "Karangtang Volcano, Indonesia", [pt("2026-12-08T00:00:00Z", [125, 2.7], null, null)]),
    ev("volcanoes", "Old Volcano, Chile", [pt("2026-10-08T00:00:00Z", [-70, -30], null, null)]),
  ] }, now);
  expect(out.map((h) => [h.title, h.lat])).toEqual([["Cyclone Yani · vents de 140 km/h", -11], ["Volcan en activité · Karangtang, Indonésie", 2.7]]);
});
