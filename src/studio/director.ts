import type { GlobeEngineApi, View } from "@/globe/contract";
import { toArcs, toMarkers, placeId } from "@/globe/markers";
import { DOMAIN } from "@/lib/domains";
import type { Story } from "@/lib/types";
import type { Segment } from "./timeline";

/** Durée du vol vers un lieu, en secondes : jamais plus de 45 % du plan. */
export const flightOf = (seconds: number) => Math.min(2.4, seconds * 0.45);

/**
 * Met en scène un plan. `fly` = la caméra y vole ; `cut` = reprise nette, lecture depuis le début ;
 * `still` = image posée, quand on parcourt les plans à l'arrêt.
 */
export function direct(engine: GlobeEngineApi, segment: Segment, chosen: Story[], world: Story[], mode: "fly" | "cut" | "still") {
  const move = (view: Partial<View>, ms: number) => (mode === "fly" ? engine.flyTo(view, ms) : engine.setView(view));
  const first = chosen[0]?.place;
  if (segment.kind === "intro") {
    engine.setMarkers(toMarkers(world));
    engine.setArcs([]);
    engine.setOutline(null);
    engine.setProjection("globe", mode === "fly");
    const view = { lat: 18, lon: (first?.lon ?? 10) - 55, distance: engine.homeDistance("globe"), pitch: 0 };
    move(view, 1200);
    engine.setAutoRotate(mode === "still" ? 0 : 12);
    return;
  }
  if (segment.kind === "outro") {
    // Tous les points restent, mais seuls les lieux de la vidéo sont grands et nommés.
    const told = new Set(chosen.map(placeId));
    engine.setMarkers(
      toMarkers(world)
        .map((m) => ({ ...m, note: undefined, weight: told.has(m.id) ? Math.max(0.8, m.weight) : m.weight * 0.35 }))
        .sort((x, y) => y.weight - x.weight),
    );
    engine.setArcs(toArcs(chosen));
    engine.setOutline(null);
    engine.setAutoRotate(0);
    engine.setProjection("planisphere", mode === "fly");
    move({ lat: 12, lon: 12, distance: engine.homeDistance("planisphere"), pitch: 0 }, 2200);
    return;
  }
  const story = segment.story!;
  const place = story.place!;
  const id = placeId(story);
  // Le lieu du sujet est toujours bien visible, même s'il est peu traité ailleurs.
  engine.setMarkers(toMarkers(world).map((m) => (m.id === id ? { ...m, color: DOMAIN[story.domain].color, weight: Math.max(0.7, m.weight) } : m)));
  engine.setArcs(story.related.map((r) => ({ id: `${story.id}-${r.country}`, from: place, to: r, color: DOMAIN[story.domain].color })));
  engine.setOutline(place.country);
  engine.setProjection("globe", mode === "fly");
  engine.setAutoRotate(mode === "still" ? 0 : 0.5);
  move({ lat: place.lat, lon: place.lon, distance: engine.homeDistance("globe") * 0.3, pitch: 35 }, flightOf(segment.duration) * 1000);
}
