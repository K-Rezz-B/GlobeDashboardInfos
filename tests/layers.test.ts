import { expect, it } from "vitest";
import { buildLayer, LAYERS, rankOf } from "@/lib/layers";
import type { Story } from "@/lib/types";

const indicators = { croissance: { FRA: [0.84, 2025], DEU: [-3, 2024], UNK: [0, 2025] }, inflation: { FRA: [2, 2025] } } as const;
const data = { indicators: structuredClone(indicators) as never, stories: [] as Story[] };

it("colorie la croissance en divergent autour d'un gris neutre", () => {
  const layer = buildLayer("croissance", data)!;
  expect(layer.legend).toHaveLength(7);
  expect(layer.colors.get("XK")).toBe(layer.legend[3]!.color);
  expect(layer.colors.get("DE")).toBe(layer.legend[1]!.color);
  expect(layer.note).toContain("2024 à 2025");
});

it("range une valeur posée sur une borne dans le palier du dessus", () => {
  const layer = buildLayer("inflation", data)!;
  expect(layer.colors.get("FR")).toBe(layer.legend[1]!.color);
});

it("compte les sujets par pays et laisse les autres sans couleur", () => {
  const story = { place: { name: "Paris", country: "FR", lat: 0, lon: 0 } } as Story;
  const layer = buildLayer("actualite", { indicators: null, stories: [story, story, { place: null } as Story] })!;
  expect([...layer.colors]).toEqual([["FR", layer.legend[1]!.color]]);
});

it("ne rend rien sans couche ou sans données", () => {
  expect(buildLayer("aucune", data)).toBeNull();
  expect(buildLayer("armee", data)).toBeNull();
  for (const l of LAYERS) if (l.id !== "aucune" && l.id !== "actualite") expect(buildLayer(l.id, { indicators: null, stories: [] })).toBeNull();
});

it("classe un pays du plus haut au plus bas", () => {
  expect(rankOf("croissance", "UNK", data.indicators)).toEqual({ rank: 2, total: 3 });
  expect(rankOf("croissance", "USA", data.indicators)).toBeNull();
});
