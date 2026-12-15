import { XMLParser } from "fast-xml-parser";
import { buildStories } from "./cluster";
import { classify } from "./domains";
import { FEEDS, type Feed } from "./feeds";
import { findPlaces } from "./gazetteer";
import { normalize, plain } from "./text";
import type { Article, Domain, NewsPayload } from "./types";

const HOUR = 3_600_000;
const WINDOW = 72 * HOUR;
const parser = new XMLParser({ ignoreAttributes: true, processEntities: false, parseTagValue: false, isArray: (name) => name === "item" });

/** Sujets hors du périmètre de Vigie : sport, jeux, rubriques pratiques et commerciales. */
const OFF_TOPIC =
  /\b(wow|world of warcraft|films?|teaser|trailer|bande annonce|remake|james bond|dragon ball|avengers|thunderbolts|lord of the rings|star wars|nouvel episode|marvel|disney|gaming|meilleures offres|leasing|boxe|jeux olympiques|formule 1|cyclisme|marathon|coupe du monde|mondial 20\d\d|handball|basket|gta|fire tv|iptv|streaming|meilleure?s? (?:vpn|smartphones?|pc|casques?|tv)|idees? cadeaux?|foot|football|ligue 1|ligue des champions|psg|rugby|tennis|nba|mercato|biathlon|ski alpin|jeux video|horoscope|bon plan|bons plans|promo|soldes|black friday|netflix|playstation|ps5|xbox|nintendo|loto|euromillions|recette|test du|prix casse|quiz|mots croises|newsletter|semaine en images|vpn|abonnement)\b/;

/** Revues de presse, directs d'antenne et sommaires : plusieurs sujets en un titre, donc jamais une histoire. */
const DIGEST =
  /^(a la une|l integrale d[eu]|l integrale des|le supplement du|revue de presse|le journal|journal de|l essentiel de|l info du jour|les informes)\b|\b(ca dit quoi|les informations de la nuit|les informes d[ue]|onvousrepond|matinale du)\b|\bl actu (en|du|de|a|au) .*\b(lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche)\b/;
/** Séquences d’antenne remises en ligne : « Invité (société) : sujet - 15/12 ». */
const REPLAY = / - \d{1,2}\/\d{2}$/;

/** Rubrique lue dans l'adresse de l'article : plus sûre que celle du flux, qui mélange souvent plusieurs rubriques. */
const SECTIONS: [RegExp, Domain | "hors-sujet"][] = [
  [/\/(sports?|football|people|jeux-video|cinema|musique|series?|tele|bons?-plans?|shopping|cuisine|gastronomie|voyages?|horoscope|mode|livres?|culture)\//, "hors-sujet"],
  [/\/(sante|health|cancer)\//, "sante"],
  [/\/(environnement|climat|planete|ecologie|meteo|biodiversite|seisme)\//, "climat"],
  [/\/(energies?|nucleaire)\//, "energie"],
  [/\/(tech|internet|pixels|high-tech|intelligence-artificielle|cybersecurite|technologies)\//, "technologie"],
  [/\/(economie|entreprises?|business|bourse|conso|immobilier|argent|industrie)\//, "economie"],
];

function section(url: string): Domain | "hors-sujet" | null {
  const path = new URL(url).pathname.toLowerCase();
  return SECTIONS.find(([re]) => re.test(path))?.[1] ?? null;
}

export function parseFeed(xml: string, feed: Feed, now: number): Article[] {
  const doc = parser.parse(xml) as { rss?: { channel?: { item?: Record<string, unknown>[] } } };
  const out: Article[] = [];
  for (const item of doc.rss?.channel?.item ?? []) {
    const title = plain(item.title, 220);
    const url = (plain(item.link, 2000) || plain(item.guid, 2000)).replace(/#.*$/, "");
    const at = Date.parse(plain(item.pubDate) || plain(item["dc:date"]));
    if (!title || !URL.canParse(url) || !/^https?:\/\//.test(url) || !Number.isFinite(at) || at < now - WINDOW || at > now + HOUR) continue;
    const norm = normalize(title);
    const from = section(url);
    if (from === "hors-sujet" || OFF_TOPIC.test(norm) || DIGEST.test(norm) || REPLAY.test(title)) continue;
    const summary = plain(item.description, 320);
    const abroad = findPlaces(title).some((m) => m.place.country !== "FR");
    out.push({ title, url, source: feed.media, at: Math.min(at, now), summary, domain: classify(norm, normalize(summary), from ?? feed.domain, abroad) });
  }
  return out;
}

/**
 * Flux lus en même temps. Ouvrir 30 connexions d'un coup bloque Node plusieurs secondes sous Windows
 * (fermeture synchrone des sockets) et faisait expirer TOUS les flux : six à la fois suffisent, en ~2 s.
 */
const PARALLEL = 6;
const FEED_TIMEOUT = 8_000;
/** Passé ce délai, on n'ouvre plus de flux : la page se contente de ceux déjà lus. */
const DEADLINE = 25_000;

async function readFeed(feed: Feed, now: number): Promise<Article[]> {
  const res = await fetch(feed.url, {
    headers: { "User-Agent": "Mozilla/5.0 (compatible; Vigie/1.0; lecteur RSS)", Accept: "application/rss+xml, application/xml, text/xml, */*" },
    signal: AbortSignal.timeout(FEED_TIMEOUT),
    next: { revalidate: 600 },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return parseFeed(await res.text(), feed, now);
}

/** Lit chaque flux, avec un second essai si le premier échoue vite (erreur passagère du serveur). */
async function readAll(feeds: Feed[], now: number): Promise<(Article[] | null)[]> {
  const out: (Article[] | null)[] = feeds.map(() => null);
  const start = Date.now();
  let next = 0;
  const worker = async () => {
    while (next < feeds.length && Date.now() - start < DEADLINE) {
      const i = next++;
      for (let attempt = 0; attempt < 2 && !out[i]; attempt++) {
        const t = Date.now();
        out[i] = await readFeed(feeds[i]!, now).catch((e: unknown) => {
          console.warn(`Flux en échec : ${feeds[i]!.media}, essai ${attempt + 1}, ${e instanceof Error ? e.message : String(e)}`);
          return null;
        });
        if (Date.now() - t > 3_000) break;
        // Laisse passer une panne brève avant le second essai.
        if (!out[i] && !attempt) await new Promise((r) => setTimeout(r, 700));
      }
    }
  };
  await Promise.all(Array.from({ length: PARALLEL }, worker));
  return out;
}

/** Lit tous les flux et en tire les histoires. Un média en panne n'arrête pas les autres ; aucun article = erreur. */
export async function getNews(): Promise<NewsPayload> {
  const now = Date.now();
  const results = await readAll(FEEDS, now);
  const ok = new Set<string>();
  const articles = new Map<string, Article>();
  results.forEach((r, i) => {
    if (!r) return;
    ok.add(FEEDS[i]!.media);
    for (const a of r) if (!articles.has(a.url) || articles.get(a.url)!.domain === "societe") articles.set(a.url, a);
  });
  if (!articles.size) throw new Error("Aucun flux d'actualité n'a répondu");
  const all = [...new Set(FEEDS.map((f) => f.media))];
  return {
    at: now,
    stories: buildStories([...articles.values()], now).slice(0, 300),
    articles: articles.size,
    mediaOk: ok.size,
    mediaTotal: all.length,
    failed: all.filter((m) => !ok.has(m)),
  };
}
