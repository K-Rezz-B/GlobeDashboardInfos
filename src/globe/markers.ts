import { DOMAIN } from "@/lib/domains";
import type { Story } from "@/lib/types";
import type { Arc, Marker } from "./contract";

/** Un pays est posé sur sa capitale : « États-Unis » et « Washington » partagent donc le même repère. */
export const placeId = (s: Story) => (s.place ? `${s.place.country}:${s.place.lat.toFixed(1)}:${s.place.lon.toFixed(1)}` : null);

/** Nom le plus cité parmi les histoires d'un même repère. */
const commonName = (stories: Story[]) => {
  const count = new Map<string, number>();
  for (const s of stories) count.set(s.place!.name, (count.get(s.place!.name) ?? 0) + 1);
  return [...count].sort((a, b) => b[1] - a[1])[0]![0];
};

/** Un repère par lieu. Couleur : le domaine de son histoire la plus chaude. `stories` est trié par chaleur. */
export function toMarkers(stories: Story[]): Marker[] {
  const groups = new Map<string, Story[]>();
  for (const s of stories) {
    const id = placeId(s);
    if (!id) continue;
    const g = groups.get(id);
    if (g) g.push(s);
    else groups.set(id, [s]);
  }
  const totals = [...groups.values()].map((g) => g.reduce((sum, s) => sum + s.heat, 0));
  const max = Math.max(1, ...totals);
  return [...groups.entries()].map(([id, g], i) => {
    const lead = g[0]!;
    return {
      id, lat: lead.place!.lat, lon: lead.place!.lon, label: commonName(g), color: DOMAIN[lead.domain].color,
      weight: Math.sqrt(totals[i]! / max), note: g.length > 1 ? `${g.length} sujets` : "1 sujet",
    };
  }).sort((a, b) => b.weight - a.weight);
}

/** Liens entre le pays d'une histoire et les autres pays cités dans ses titres, les plus chauds d'abord. */
export function toArcs(stories: Story[], limit = 24): Arc[] {
  const seen = new Map<string, Arc>();
  for (const s of stories) {
    if (!s.place) continue;
    for (const r of s.related) {
      const key = [s.place.country, r.country].sort().join("-");
      if (r.country !== s.place.country && !seen.has(key)) seen.set(key, { id: key, from: s.place, to: r, color: DOMAIN[s.domain].color });
      if (seen.size >= limit) return [...seen.values()];
    }
  }
  return [...seen.values()];
}
