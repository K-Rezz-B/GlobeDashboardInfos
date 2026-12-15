import raw from "@/data/countries.json";
import { normalize } from "./text";
import type { Place } from "./types";

export interface Country {
  id: string; a2: string; a3: string; name: string; region: string; cap: string;
  lat: number; lon: number; capLat: number; capLon: number; dem: string[];
}
export const COUNTRIES = raw as Country[];
export const COUNTRY = new Map(COUNTRIES.map((c) => [c.a2, c]));
export const COUNTRY_BY_ID = new Map(COUNTRIES.map((c) => [c.id, c]));

/** Noms trop ambigus en français (prénoms, objets, mots courants, gentilés partagés) : jamais reconnus seuls. */
const AMBIGUOUS = new Set([
  "dominique", "maurice", "grenade", "sucre", "victoria", "jersey", "kingston", "hamilton", "georgetown", "stanley", "salvador", "male",
  "douglas", "roseau", "saint georges", "samoa", "saint martin", "castries", "congolais", "congolaise", "guineen", "guineenne",
  "dominicain", "dominicaine", "dominiquais", "dominiquaise", "plymouth", "the valley", "lome s", "road town", "gibraltarien",
]);

/** Dirigeants, institutions, entreprises et autres noms qui désignent un pays. */
const ALIASES: Record<string, string> = {
  US: "usa|americain|americaine|americains|americaines|maison blanche|donald trump|trump|jd vance|marco rubio|pentagone|wall street|fed|reserve federale|fbi|cia|openai|nvidia|tesla|elon musk|musk|microsoft|apple|google|amazon|boeing|anthropic|spacex|nasa|facebook|instagram|whatsapp|dollar americain",
  GB: "royaume uni|grande bretagne|angleterre|britannique|britanniques|londonien|downing street|keir starmer|starmer|charles iii",
  RU: "kremlin|vladimir poutine|poutine|lavrov|gazprom|siberie",
  UA: "kyiv|volodymyr zelensky|zelensky|donbass",
  CN: "xi jinping|chinois|chinoise|chinoises|huawei|bytedance|alibaba|byd|xinjiang|tibet",
  FR: "emmanuel macron|macron|matignon|elysee|assemblee nationale|bercy|sncf|edf|totalenergies|airbus|lvmh|francais|francaise|francaises|rassemblement national|marine le pen|jordan bardella|bardella|jean luc melenchon|banque de france|renault|vinci|stellantis|engie|orano|carrefour|sanofi|danone|bnp paribas|credit agricole|assurance maladie|securite sociale|que choisir|insee|cour des comptes|conseil constitutionnel|livret a|melenchon|lfi|thales|dassault aviation|guadeloupe|martinique|corse",
  DE: "bundestag|friedrich merz|merz|volkswagen|afd|siemens|allemand|allemande|allemands|allemandes",
  IL: "benyamin netanyahou|benjamin netanyahu|netanyahou|netanyahu|tsahal|mossad|israelien|israelienne|israeliens|israeliennes",
  PS: "hamas|palestinien|palestinienne|palestiniens|palestiniennes|palestine",
  LB: "hezbollah", YE: "houthis|houthi|houthistes", IR: "khamenei|pasdaran|gardiens de la revolution|iranien|iranienne|iraniens",
  TR: "turquie|recep tayyip erdogan|erdogan", IN: "narendra modi|modi", AR: "javier milei|milei", BR: "lula|bolsonaro|petrobras",
  VE: "nicolas maduro|maduro", HU: "viktor orban|orban", IT: "giorgia meloni|meloni|sicile|fiat", ES: "pedro sanchez|catalogne", SA: "ben salmane|mbs|aramco",
  KP: "coree du nord|nord coreen|nord coreenne|nord coreens|kim jong un", KR: "coree du sud|sud coreen|sud coreenne|sud coreens|samsung",
  TW: "taiwan|taiwanais|taiwanaise|tsmc", JP: "toyota|sony|nikkei", CA: "mark carney|quebecois|ontario",
  CD: "rdc|republique democratique du congo|m23|kinshasa", CG: "congo brazzaville",
  CF: "centrafrique|republique centrafricaine", CI: "cote d ivoire|ivoirien|ivoirienne|ivoiriens|abidjan", SY: "ahmed al charaa|al charaa",
  AE: "emirats|emirats arabes unis|emirati", CZ: "republique tcheque|tchequie|tcheque", SZ: "eswatini",
  MM: "birmanie|myanmar|birman|birmane|aung san suu kyi|rohingya|rohingyas", BY: "bielorussie|loukachenko",
  MU: "ile maurice|mauricien", DM: "la dominique", SV: "nayib bukele|bukele|salvadorien|salvadoriens", GL: "groenlandais|groenlandaise",
  VA: "saint siege|leon xiv|le pape", NL: "pays bas|neerlandais|neerlandaise|asml", CH: "suisse|suisses", MD: "moldavie|maia sandu", RS: "vucic",
  CU: "cubain|cubaine|cubains", NE: "nigerien|nigerienne|nigeriens", NG: "nigerian|nigeriane|nigerians|boko haram",
  SD: "fsr", SS: "soudan du sud", BA: "bosnie", MK: "macedoine du nord", ZA: "afrique du sud|sud africain|sud africaine|ramaphosa",
  NZ: "nouvelle zelande", PG: "papouasie", ST: "sao tome", BE: "belge|belges", SO: "shebab|shebabs|somaliland", XK: "kosovo|kosovar",
};

/** Grandes villes et lieux d'actualité : nom affiché, pays, latitude, longitude. */
const CITIES = `
New York US 40.71 -74.01|Los Angeles US 34.05 -118.24|Chicago US 41.88 -87.63|Miami US 25.76 -80.19|Californie US 36.8 -119.4|Texas US 31 -99
Floride US 28 -82|Minneapolis US 44.98 -93.27|San Francisco US 37.77 -122.42|Silicon Valley US 37.39 -122.06|Hawaï US 20.8 -156.3|Alaska US 64 -152
Boston US 42.36 -71.06|Hong Kong HK 22.32 114.17|Shanghai CN 31.23 121.47|Shenzhen CN 22.54 114.06|Wuhan CN 30.59 114.3|Istanbul TR 41.01 28.98
Dubaï AE 25.2 55.27|Doha QA 25.29 51.53|Mumbai IN 19.08 72.88|Bombay IN 19.08 72.88|Cachemire IN 34.1 74.8|Karachi PK 24.86 67|Tel-Aviv IL 32.08 34.78
Bande de Gaza PS 31.5 34.47|Gaza PS 31.5 34.47|Cisjordanie PS 32 35.25|Rafah PS 31.29 34.25|Kharkiv UA 49.99 36.23|Odessa UA 46.48 30.73
Donetsk UA 48 37.8|Zaporijjia UA 47.84 35.14|Zaporizhzhia UA 47.84 35.14|Crimée UA 45.2 34.3|Kherson UA 46.64 32.62|Saint-Pétersbourg RU 59.94 30.31|Koursk RU 51.73 36.19
Belgorod RU 50.6 36.59|Alep SY 36.2 37.13|Mossoul IQ 36.34 43.13|Détroit d'Ormuz IR 26.57 56.25|Ormuz IR 26.57 56.25|Ispahan IR 32.65 51.67
Barcelone ES 41.39 2.17|Milan IT 45.46 9.19|Naples IT 40.85 14.27|Venise IT 45.44 12.32|Francfort DE 50.11 8.68|Munich DE 48.14 11.58
Hambourg DE 53.55 9.99|Genève CH 46.2 6.14|Zurich CH 47.37 8.54|Davos CH 46.8 9.84|Crans-Montana CH 46.31 7.48|La Haye NL 52.07 4.3|Anvers BE 51.22 4.4
Marseille FR 43.3 5.37|Lyon FR 45.76 4.84|Toulouse FR 43.6 1.44|Strasbourg FR 48.57 7.75|Lille FR 50.63 3.06|Bordeaux FR 44.84 -0.58|Nantes FR 47.22 -1.55
Mayotte YT -12.83 45.15|Nouvelle-Calédonie NC -21.3 165.5|La Réunion RE -21.12 55.53|Manchester GB 53.48 -2.24|Belfast GB 54.6 -5.93
Édimbourg GB 55.95 -3.19|Écosse GB 56.8 -4.2|Pays de Galles GB 52.3 -3.6|Montréal CA 45.5 -73.57|Toronto CA 43.65 -79.38|Vancouver CA 49.28 -123.12
Québec CA 46.81 -71.21|Alberta CA 54 -115|Rio de Janeiro BR -22.91 -43.17|São Paulo BR -23.55 -46.63|Belem BR -1.46 -48.49|Amazonie BR -4 -62
Sydney AU -33.87 151.21|Melbourne AU -37.81 144.96|Osaka JP 34.69 135.5|Hiroshima JP 34.39 132.46|Fukushima JP 37.75 140.47|Busan KR 35.18 129.08
Johannesburg ZA -26.2 28.05|Le Cap ZA -33.92 18.42|Lagos NG 6.52 3.38|Casablanca MA 33.57 -7.59|Benghazi LY 32.12 20.09|Goma CD -1.68 29.23
Kivu CD -2.5 28.8|Darfour SD 13.5 25|El-Fasher SD 13.63 25.35|Port-Soudan SD 19.62 37.22|Tigré ET 14 38.5|Canal de Panama PA 9.08 -79.68
Canal de Suez EG 30.5 32.35|Sinaï EG 29.5 34|Groenland GL 64.18 -51.72|Davao PH 7.07 125.6|Bali ID -8.4 115.2`;

interface Entry { place: Place; weight: number; proper: boolean }
const ENTRIES = new Map<string, Entry>();

function add(name: string, place: Place, weight: number, proper: boolean) {
  const key = normalize(name);
  if (key.length >= 3 && !AMBIGUOUS.has(key) && !ENTRIES.has(key)) ENTRIES.set(key, { place, weight, proper });
}

export const countryPlace = (c: Country): Place => ({ name: c.name, country: c.a2, lat: c.capLat, lon: c.capLon });

for (const line of CITIES.split(/[|\n]/)) {
  const m = /^(.+) ([A-Z]{2}) (-?[\d.]+) (-?[\d.]+)$/.exec(line.trim());
  if (m) add(m[1]!, { name: m[1]!, country: m[2]!, lat: Number(m[3]), lon: Number(m[4]) }, 3.2, true);
}
for (const c of COUNTRIES) {
  if (c.a2 === "AQ") {
    add(c.name, { name: c.name, country: "AQ", lat: -80, lon: 0 }, 3, true);
    continue;
  }
  add(c.name, countryPlace(c), 3, true);
  if (c.cap) add(c.cap, { name: c.cap, country: c.a2, lat: c.capLat, lon: c.capLon }, 2.8, true);
}
for (const [a2, list] of Object.entries(ALIASES)) {
  const c = COUNTRY.get(a2);
  if (c) for (const alias of list.split("|")) add(alias, countryPlace(c), 2.2, false);
}
for (const c of COUNTRIES) for (const d of c.dem) for (const form of [d, `${d}s`]) add(form, countryPlace(c), 2, false);

/** Expressions qui contiennent un nom de lieu sans parler de ce lieu. */
const NOT_PLACES = new Set(["muraille de chine", "accord de paris", "accords de paris", "roulette russe", "montagnes russes", "convention de geneve", "conventions de geneve"]);
const MAX_WORDS = 5;

export interface Mention { place: Place; weight: number }

/** Lieux cités, dans l'ordre du texte ; l'expression la plus longue gagne (« Corée du Sud » avant « Corée »). */
export function findPlaces(text: string): Mention[] {
  const words = [...text.matchAll(/[\p{L}\p{M}\d]+/gu)].map((m) => ({ norm: normalize(m[0]), upper: /^\p{Lu}/u.test(m[0]) }));
  const found: Mention[] = [];
  for (let i = 0; i < words.length; i++) {
    for (let n = Math.min(MAX_WORDS, words.length - i); n > 0; n--) {
      const slice = words.slice(i, i + n);
      const phrase = slice.map((w) => w.norm).join(" ");
      if (NOT_PLACES.has(phrase)) {
        i += n - 1;
        break;
      }
      const entry = ENTRIES.get(phrase);
      if (!entry || (entry.proper && !slice.some((w) => w.upper))) continue;
      found.push({ place: entry.place, weight: entry.weight });
      i += n - 1;
      break;
    }
  }
  return found;
}

/** Lieu principal et autres pays cités. Le titre pèse plus que le chapô, le premier cité plus que les suivants. */
export function locate(texts: { title: string; summary: string }[]): { place: Place | null; related: Place[] } {
  const score = new Map<string, { total: number; titled: boolean; names: Map<string, { place: Place; w: number }> }>();
  const push = (mentions: Mention[], factor: number, titled: boolean) =>
    mentions.forEach((m, i) => {
      const w = (m.weight * factor) / (1 + i * 0.35);
      const s = score.get(m.place.country) ?? { total: 0, titled: false, names: new Map() };
      s.total += w;
      s.titled ||= titled;
      const n = s.names.get(m.place.name) ?? { place: m.place, w: 0 };
      n.w += w;
      s.names.set(m.place.name, n);
      score.set(m.place.country, s);
    });
  for (const t of texts) {
    push(findPlaces(t.title), 1, true);
    push(findPlaces(t.summary).slice(0, 4), 0.25, false);
  }
  const ranked = [...score.entries()].sort((a, b) => b[1].total - a[1].total);
  const first = ranked[0];
  if (!first) return { place: null, related: [] };
  const place = [...first[1].names.values()].sort((a, b) => b.w - a.w)[0]!.place;
  const related = ranked.slice(1).filter(([, s]) => s.titled && s.total >= first[1].total * 0.3).slice(0, 3).map(([a2, s]) => {
    const c = COUNTRY.get(a2);
    return c ? countryPlace(c) : [...s.names.values()][0]!.place;
  });
  return { place, related };
}
