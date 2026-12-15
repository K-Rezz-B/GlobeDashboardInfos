import { COUNTRIES } from "./gazetteer";
import type { Hazard } from "./types";

const DAY = 86_400_000;

const DIRECTIONS: Record<string, string> = { N: "nord", S: "sud", E: "est", W: "ouest" };
/** Nom anglais → nom français des pays, plus les noms que l'USGS écrit autrement. */
const FRENCH = new Map<string, string>();
{
  const english = new Intl.DisplayNames(["en"], { type: "region" });
  for (const c of COUNTRIES) {
    try {
      FRENCH.set((english.of(c.a2) ?? "").toLowerCase(), c.name);
    } catch {
      // Code non reconnu par Intl : le nom d'origine sera gardé.
    }
  }
  const name = (a2: string) => COUNTRIES.find((c) => c.a2 === a2)?.name ?? a2;
  for (const [en, a2] of [["turkey", "TR"], ["burma (myanmar)", "MM"], ["burma", "MM"], ["myanmar", "MM"], ["timor leste", "TL"], ["east timor", "TL"], ["democratic republic of the congo", "CD"], ["micronesia", "FM"], ["czech republic", "CZ"], ["ivory coast", "CI"]] as const) FRENCH.set(en, name(a2));
  const states = "Alabama,Alaska,Arizona,Arkansas,California,Colorado,Hawaii,Idaho,Illinois,Kansas,Kentucky,Louisiana,Missouri,Montana,Nebraska,Nevada,New Mexico,Oklahoma,Oregon,South Carolina,Tennessee,Texas,Utah,Washington,Wyoming,Florida,Georgia,North Carolina,Virginia,Mississippi,Minnesota,North Dakota,South Dakota,Arkansas,CA,NV,AK".split(",");
  const own: Record<string, string> = { California: "Californie", CA: "Californie", Hawaii: "Hawaï", "New Mexico": "Nouveau-Mexique", Louisiana: "Louisiane", Florida: "Floride", "South Carolina": "Caroline du Sud", "North Carolina": "Caroline du Nord", Virginia: "Virginie", "North Dakota": "Dakota du Nord", "South Dakota": "Dakota du Sud", NV: "Nevada", AK: "Alaska" };
  // « Georgia » reste le pays pour les séismes : l'État américain n'en connaît presque pas.
  for (const s of states) if (!FRENCH.has(s.toLowerCase())) FRENCH.set(s.toLowerCase(), `${own[s] ?? s}, États-Unis`);
}
const french = (name: string) => FRENCH.get(name.trim().toLowerCase()) ?? name.trim();

/** « Ossora, Russia » → « Ossora, Russie ». */
function placeName(place: string): string {
  const cut = place.lastIndexOf(",");
  return cut < 0 ? french(place) : `${place.slice(0, cut).trim()}, ${french(place.slice(cut + 1))}`;
}

/** « ENE » → « à l'est-nord-est ». */
function direction(code: string): string {
  const words = [...code].map((c) => DIRECTIONS[c] ?? "");
  return `${/^[EW]/.test(code) ? "à l'" : "au "}${words.join("-")}`;
}

const of = (name: string) => (/^[aeiouyàâéèêîïôöûüœō]/i.test(name) ? `d'${name}` : `de ${name}`);

/** Zones maritimes fréquentes de l'USGS, sans ville de repère. */
const SEAS: Record<string, string> = {
  "mid indian ridge": "dorsale centrale indienne", "carlsberg ridge": "dorsale de Carlsberg", "western indian antarctic ridge": "dorsale antarctique indienne",
  "southeast indian ridge": "dorsale sud-est indienne", "southwest indian ridge": "dorsale sud-ouest indienne", "pacific antarctic ridge": "dorsale Pacifique-Antarctique",
  "northern mid atlantic ridge": "dorsale médio-atlantique nord", "central mid atlantic ridge": "dorsale médio-atlantique centrale", "southern mid atlantic ridge": "dorsale médio-atlantique sud",
  "reykjanes ridge": "dorsale de Reykjanes", "central east pacific rise": "dorsale est-Pacifique", "southern east pacific rise": "dorsale est-Pacifique sud",
  "kuril islands": "îles Kouriles", "mariana islands": "îles Mariannes", "fiji islands": "îles Fidji", "fiji": "îles Fidji", "south sandwich islands": "îles Sandwich du Sud", "loyalty islands": "îles Loyauté",
  "kermadec islands": "îles Kermadec", "tonga islands": "îles Tonga", "macquarie island": "île Macquarie", "mauritius reunion": "Maurice et La Réunion", "banda sea": "mer de Banda",
  "molucca sea": "mer des Moluques", "scotia sea": "mer de Scotia", "south shetland islands": "îles Shetland du Sud", "bouvet island": "île Bouvet", "easter island": "île de Pâques",
  "new zealand": "Nouvelle-Zélande", "izu islands": "îles Izu", "bonin islands": "îles Ogasawara", "volcano islands": "îles Volcano", "philippine sea": "mer des Philippines",
};
const SIDES: Record<string, string> = { north: "nord", south: "sud", east: "est", west: "ouest", northeast: "nord-est", northwest: "nord-ouest", southeast: "sud-est", southwest: "sud-ouest" };

function sea(place: string): string | null {
  const m = /^(?:(north|south|east|west|northeast|northwest|southeast|southwest) of )?(?:the )?(.+?)(?: region)?$/i.exec(place.trim());
  const name = m && SEAS[m[2]!.toLowerCase().replace(/[^a-z]+/g, " ").trim()];
  return name ? name + (m[1] ? ` (${SIDES[m[1].toLowerCase()]})` : "") : null;
}

/** Traduit la localisation de l'USGS ; une zone inconnue est gardée telle quelle. */
export function quakePlace(place: string): string {
  const m = /^(\d+)\s*km\s+([NSEW]{1,3})\s+of\s+(.+)$/.exec(place.trim());
  return !m && sea(place) ? sea(place)! : m ? `${m[1]} km ${direction(m[2]!)} ${of(placeName(m[3]!))}` : placeName(place);
}

const decimal = (n: number) => n.toLocaleString("fr-FR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const inRange = (lat: unknown, lon: unknown): boolean => typeof lat === "number" && typeof lon === "number" && Math.abs(lat) <= 90 && Math.abs(lon) <= 180;

export function parseQuakes(json: unknown): Hazard[] {
  const features = (json as { features?: { id: string; properties: { mag: number; place: string | null; time: number; url: string }; geometry: { coordinates: number[] } }[] } | null)?.features ?? [];
  return features.flatMap((f): Hazard[] => {
    const [lon, lat] = f.geometry?.coordinates ?? [];
    const { mag, place, time, url } = f.properties ?? {};
    if (!inRange(lat, lon) || typeof mag !== "number" || typeof time !== "number") return [];
    return [{
      id: f.id, kind: "seisme", title: `Séisme de magnitude ${decimal(mag)}${place ? ` · ${quakePlace(place)}` : ""}`,
      lat: lat!, lon: lon!, at: time, magnitude: mag, url,
    }];
  });
}

interface EonetEvent {
  id: string; title: string; link: string; categories: { id: string }[]; sources: { url: string }[];
  geometry: { type: string; date: string; coordinates: number[]; magnitudeValue: number | null; magnitudeUnit: string | null }[];
}

/** Cyclones, incendies et volcans actifs. Les feux dirigés (volontaires) et les glaces sont écartés. */
export function parseEonet(json: unknown, now: number): Hazard[] {
  const events = (json as { events?: EonetEvent[] } | null)?.events ?? [];
  return events.flatMap((e): Hazard[] => {
    const category = e.categories?.[0]?.id;
    const last = e.geometry?.filter((g) => g.type === "Point").at(-1);
    const at = last ? Date.parse(last.date) : NaN;
    const [lon, lat] = last?.coordinates ?? [];
    if (!last || !Number.isFinite(at) || at < now - 21 * DAY || !inRange(lat, lon) || /^prescribed fire/i.test(e.title)) return [];
    const base = { id: e.id, lat: lat!, lon: lon!, at, url: e.sources?.[0]?.url ?? e.link };
    if (category === "severeStorms") {
      // Nœuds convertis en km/h, arrondis à la dizaine : la mesure n'est pas plus fine.
      const kmh = last.magnitudeUnit === "kts" && last.magnitudeValue ? Math.round((last.magnitudeValue * 1.852) / 10) * 10 : null;
      const name = e.title.replace(/^(tropical|subtropical)?\s*(cyclone|storm|depression|super typhoon|typhoon|hurricane)\s*/i, "");
      const kind = /typhoon/i.test(e.title) ? "Typhon" : /hurricane/i.test(e.title) ? "Ouragan" : /storm/i.test(e.title) ? "Tempête tropicale" : /depression/i.test(e.title) ? "Dépression tropicale" : "Cyclone";
      return [{ ...base, kind: "cyclone", title: `${kind} ${name}${kmh ? ` · vents de ${kmh} km/h` : ""}`, magnitude: kmh }];
    }
    if (category === "wildfires") {
      const hectares = last.magnitudeUnit === "acres" && last.magnitudeValue ? Math.round(last.magnitudeValue * 0.4047) : null;
      const name = e.title.replace(/^(wildfire|wildland fire)\s+/i, "").replace(/\s+(wildfire|fire)$/i, "");
      return [{ ...base, kind: "incendie", title: `Incendie · ${placeName(name)}${hectares ? ` · ${hectares.toLocaleString("fr-FR")} ha` : ""}`, magnitude: hectares }];
    }
    if (category === "volcanoes") return [{ ...base, kind: "volcan", title: `Volcan en activité · ${placeName(e.title.replace(/\s+volcano/i, ""))}`, magnitude: null }];
    return [];
  });
}

async function read(url: string): Promise<unknown> {
  const res = await fetch(url, { signal: AbortSignal.timeout(12_000), next: { revalidate: 900 } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

/** Séismes (USGS, magnitude 4,5 et plus, 7 jours) et événements en cours (EONET de la NASA). Les deux en échec = erreur. */
export async function getHazards(): Promise<{ at: number; hazards: Hazard[] }> {
  const now = Date.now();
  const [quakes, events] = await Promise.allSettled([
    read("https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/4.5_week.geojson").then(parseQuakes),
    read("https://eonet.gsfc.nasa.gov/api/v3/events?status=open&days=21&limit=300").then((j) => parseEonet(j, now)),
  ]);
  if (quakes.status === "rejected" && events.status === "rejected") throw new Error("USGS et NASA injoignables");
  const hazards = [quakes, events].flatMap((r) => (r.status === "fulfilled" ? r.value : []));
  return { at: now, hazards: hazards.sort((a, b) => b.at - a.at) };
}
