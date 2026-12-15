import { locate } from "./gazetteer";
import { keywords } from "./text";
import type { Article, Domain, Story } from "./types";

const HOUR = 3_600_000;
/** Similarité à partir de laquelle deux articles racontent la même histoire. */
const THRESHOLD = 0.27;

/** Chaleur : nombre de médias, divisé par deux toutes les 12 heures depuis le dernier article. */
export const heatOf = (media: number, lastAt: number, now: number) => media * 2 ** (-Math.max(0, now - lastAt) / (12 * HOUR));

function hash(s: string): string {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
  return h.toString(36);
}

function dot(a: Map<string, number>, b: Map<string, number>): number {
  const [small, large] = a.size < b.size ? [a, b] : [b, a];
  let sum = 0;
  for (const [w, x] of small) sum += x * (large.get(w) ?? 0);
  return sum;
}

/** Vecteurs TF-IDF normés : un mot rare et partagé rapproche plus qu'un mot courant. */
function vectorize(articles: Article[]) {
  const docs = articles.map((a) => {
    const tf = new Map<string, number>();
    for (const w of keywords(a.title)) tf.set(w, 1);
    for (const w of keywords(a.summary).slice(0, 24)) if (!tf.has(w)) tf.set(w, 0.35);
    return { a, tf };
  });
  const df = new Map<string, number>();
  for (const d of docs) for (const w of d.tf.keys()) df.set(w, (df.get(w) ?? 0) + 1);
  return docs.map(({ a, tf }) => {
    const v = new Map<string, number>();
    let norm = 0;
    for (const [w, f] of tf) {
      const x = f * Math.log(1 + docs.length / df.get(w)!);
      v.set(w, x);
      norm += x * x;
    }
    norm = Math.sqrt(norm) || 1;
    for (const [w, x] of v) v.set(w, x / norm);
    return { a, v };
  });
}

/** Regroupe les articles qui parlent du même fait, puis situe et classe chaque groupe. */
export function buildStories(articles: Article[], now: number): Story[] {
  const docs = vectorize(articles).sort((x, y) => y.a.at - x.a.at);
  const groups: (typeof docs)[] = [];
  for (const doc of docs) {
    let best: typeof docs | null = null;
    let bestSim = THRESHOLD;
    for (const g of groups) {
      // Moyenne des liens : évite qu'une chaîne d'articles voisins avale toute l'actualité.
      const sim = g.reduce((s, it) => s + (Math.abs(it.a.at - doc.a.at) < 48 * HOUR ? dot(doc.v, it.v) : 0), 0) / g.length;
      if (sim > bestSim) {
        bestSim = sim;
        best = g;
      }
    }
    if (best) best.push(doc);
    else groups.push([doc]);
  }
  return mergeGroups(groups).map((g) => toStory(g, now)).sort((a, b) => b.heat - a.heat);
}

/** Au-delà, deux groupes formés séparément racontent la même histoire (comparaison de leurs vocabulaires moyens). */
const MERGE = 0.42;

function mergeGroups<T extends { a: Article; v: Map<string, number> }>(groups: T[][]): T[][] {
  const centroid = (g: T[]) => {
    const c = new Map<string, number>();
    for (const { v } of g) for (const [w, x] of v) c.set(w, (c.get(w) ?? 0) + x);
    const norm = Math.sqrt([...c.values()].reduce((s, x) => s + x * x, 0)) || 1;
    for (const [w, x] of c) c.set(w, x / norm);
    return c;
  };
  const out: { g: T[]; c: Map<string, number> }[] = [];
  for (const g of [...groups].sort((a, b) => b.length - a.length)) {
    const c = centroid(g);
    const host = out.find((o) => o.g.length > 1 && dot(o.c, c) > MERGE);
    if (host) {
      host.g = [...host.g, ...g].sort((x, y) => y.a.at - x.a.at);
      host.c = centroid(host.g);
    } else out.push({ g, c });
  }
  return out.map((o) => o.g);
}

function toStory(items: ReturnType<typeof vectorize>, now: number): Story {
  // Titre retenu : l'article le plus central du groupe, donc le plus représentatif.
  const lead = items
    .map((i) => ({ a: i.a, c: items.reduce((s, o) => s + dot(i.v, o.v), 0) }))
    .sort((x, y) => y.c - x.c || y.a.at - x.a.at)[0]!.a;
  const votes = new Map<Domain, number>();
  for (const { a } of items) votes.set(a.domain, (votes.get(a.domain) ?? 0) + (a === lead ? 1.5 : 1) * (a.domain === "societe" ? 0.4 : 1));
  const seen = new Set<string>();
  const links = items.map((i) => i.a).filter((a) => !seen.has(a.source + a.title) && seen.add(a.source + a.title));
  const media = new Set(items.map((i) => i.a.source)).size;
  const lastAt = items[0]!.a.at;
  return {
    id: hash(lead.url),
    title: lead.title,
    summary: lead.summary || (items.find((i) => i.a.summary)?.a.summary ?? ""),
    domain: [...votes.entries()].sort((a, b) => b[1] - a[1])[0]![0],
    ...locate([lead, lead, ...items.map((i) => i.a)]),
    media,
    lastAt,
    heat: heatOf(media, lastAt, now),
    links: links.slice(0, 20).map(({ title, url, source, at }) => ({ title, url, source, at })),
  };
}
