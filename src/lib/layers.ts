import { COUNTRIES } from "./gazetteer";
import type { IndicatorId, IndicatorsPayload, Story } from "./types";

export type LayerId = "aucune" | "actualite" | IndicatorId;

export const LAYERS: { id: LayerId; label: string; unit: string; source: string }[] = [
  { id: "aucune", label: "Aucune", unit: "", source: "" },
  { id: "actualite", label: "Volume d'actualité", unit: "sujets", source: "Flux des médias suivis" },
  { id: "croissance", label: "Croissance du PIB", unit: "%", source: "Banque mondiale" },
  { id: "inflation", label: "Inflation", unit: "%", source: "Banque mondiale" },
  { id: "chomage", label: "Chômage", unit: "%", source: "Banque mondiale" },
  { id: "armee", label: "Dépenses militaires", unit: "% du PIB", source: "Banque mondiale" },
  { id: "pibhab", label: "PIB par habitant", unit: "$", source: "Banque mondiale" },
];
export const isLayer = (v: string | null): v is LayerId => LAYERS.some((l) => l.id === v);

/** Une teinte par rampe : sur la carte sombre, plus c'est clair, plus la valeur est forte. */
const BLUE = ["#1757ac", "#2370cd", "#519ced", "#9dc8f7", "#cce3fd"];
const ORANGE = ["#6b371d", "#96481f", "#c75620", "#ef8a4f", "#fbc7a5"];
/** Recul en rouge, hausse en bleu, gris neutre autour de zéro. */
const DIVERGING = ["#f5a9aa", "#dc5557", "#8f3336", "#54565b", "#1757ac", "#338ced", "#9dc8f7"];

interface Scale { colors: string[]; /** Bornes hautes exclues, de la plus basse à la plus haute ; une de moins que les couleurs. */ stops: number[]; labels: string[] }
const SCALES: Record<Exclude<LayerId, "aucune">, Scale> = {
  actualite: { colors: ORANGE, stops: [2, 4, 8, 16], labels: ["1", "2 à 3", "4 à 7", "8 à 15", "16 et plus"] },
  croissance: {
    colors: DIVERGING, stops: [-4, -2, -0.5, 0.5, 2, 4],
    labels: ["moins de -4", "-4 à -2", "-2 à -0,5", "-0,5 à 0,5", "0,5 à 2", "2 à 4", "plus de 4"],
  },
  inflation: { colors: BLUE, stops: [2, 4, 8, 20], labels: ["moins de 2", "2 à 4", "4 à 8", "8 à 20", "plus de 20"] },
  chomage: { colors: BLUE, stops: [3, 6, 10, 15], labels: ["moins de 3", "3 à 6", "6 à 10", "10 à 15", "plus de 15"] },
  armee: { colors: BLUE, stops: [1, 2, 3, 5], labels: ["moins de 1", "1 à 2", "2 à 3", "3 à 5", "plus de 5"] },
  pibhab: { colors: BLUE, stops: [2_000, 8_000, 20_000, 45_000], labels: ["moins de 2 000", "2 000 à 8 000", "8 000 à 20 000", "20 000 à 45 000", "plus de 45 000"] },
};

const bin = (value: number, stops: number[]) => {
  const i = stops.findIndex((s) => value < s);
  return i < 0 ? stops.length : i;
};

export interface Layer { colors: Map<string, string>; legend: { color: string; label: string }[]; note: string }

/** Couleur par pays (code ISO à deux lettres), légende et source. `null` : pas de couche, ou données pas encore là. */
export function buildLayer(id: LayerId, data: { indicators: IndicatorsPayload | null; stories: Story[] }): Layer | null {
  if (id === "aucune") return null;
  const scale = SCALES[id];
  const legend = scale.colors.map((color, i) => ({ color, label: scale.labels[i]! }));
  const colors = new Map<string, string>();

  if (id === "actualite") {
    const counts = new Map<string, number>();
    for (const s of data.stories) if (s.place) counts.set(s.place.country, (counts.get(s.place.country) ?? 0) + 1);
    for (const [a2, n] of counts) colors.set(a2, scale.colors[bin(n, scale.stops)]!);
    return { colors, legend, note: "Sujets situés dans chaque pays, 72 dernières heures" };
  }

  const values = data.indicators?.[id];
  if (!values) return null;
  const years: number[] = [];
  for (const c of COUNTRIES) {
    const v = values[c.a3];
    if (!v) continue;
    colors.set(c.a2, scale.colors[bin(v[0], scale.stops)]!);
    years.push(v[1]);
  }
  const [from, to] = [Math.min(...years), Math.max(...years)];
  return { colors, legend, note: `Banque mondiale, ${from === to ? `année ${to}` : `dernière année connue (${from} à ${to})`}` };
}

/** Rang du pays, de la valeur la plus haute à la plus basse, parmi les pays renseignés. */
export function rankOf(id: IndicatorId, a3: string, indicators: IndicatorsPayload | null): { rank: number; total: number } | null {
  const values = indicators?.[id];
  const own = values?.[a3];
  if (!values || !own) return null;
  const all = Object.values(values);
  return { rank: 1 + all.filter((v) => v[0] > own[0]).length, total: all.length };
}
