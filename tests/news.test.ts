import { afterEach, describe, expect, it, vi } from "vitest";
import { GET } from "@/app/api/news/route";
import { FEEDS } from "@/lib/feeds";
import { getNews, parseFeed } from "@/lib/news";
import { plain } from "@/lib/text";

const NOW = Date.UTC(2026, 11, 15, 8);
const feed = { media: "Test", url: "https://exemple.fr/rss", domain: null };
const item = (o: { title?: string; link?: string; date?: string; desc?: string }) =>
  `<item><title>${o.title ?? "Sommet diplomatique à Genève"}</title><link>${o.link ?? "https://exemple.fr/monde/a"}</link><pubDate>${o.date ?? "Tue, 15 Dec 2026 07:00:00 +0000"}</pubDate><description>${o.desc ?? ""}</description></item>`;
const rss = (...items: string[]) => `<?xml version="1.0"?><rss version="2.0"><channel><title>T</title>${items.join("")}</channel></rss>`;

afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

describe("lecture d'un flux RSS", () => {
  it("lit CDATA, entités encodées deux fois et balises", () => {
    const [a] = parseFeed(rss(item({ title: "<![CDATA[L'ONU r&eacute;unie &amp; divis&#xE9;e]]>", desc: "&lt;p&gt;Un &amp;laquo; accord &amp;raquo;&lt;/p&gt;" })), feed, NOW);
    expect(a).toMatchObject({ title: "L'ONU réunie & divisée", summary: "Un « accord »", source: "Test", at: Date.UTC(2026, 11, 15, 7) });
  });

  it("écarte date illisible, article trop vieux, lien non http et titre vide", () => {
    const xml = rss(item({ date: "hier" }), item({ date: "Tue, 01 Dec 2026 07:00:00 +0000" }), item({ link: "javascript:alert(1)" }), item({ title: "" }));
    expect(parseFeed(xml, feed, NOW)).toEqual([]);
  });

  it("écarte sport, revues de presse et séquences d'antenne", () => {
    const titles = ["Ligue 1 : Lens en tête", "À la Une: le G20 en Floride", "L’actu en Israël ce lundi 14 décembre", "Un invité (VINCI) : les péages - 15/12"];
    expect(parseFeed(rss(...titles.map((title) => item({ title }))), feed, NOW)).toEqual([]);
    expect(parseFeed(rss(item({ link: "https://exemple.fr/sport/a" })), feed, NOW)).toEqual([]);
  });

  it("préfère la rubrique de l'adresse à celle du flux et retire le suivi de l'adresse", () => {
    const [a] = parseFeed(rss(item({ title: "Comprendre le sommeil", link: "https://exemple.fr/sante/b#xtor=RSS-3" })), { ...feed, domain: "economie" }, NOW);
    expect(a).toMatchObject({ domain: "sante", url: "https://exemple.fr/sante/b" });
  });

  it("supporte un flux vide ou d'un autre format", () => {
    expect(parseFeed("<html></html>", feed, NOW)).toEqual([]);
  });

  it("coupe un texte long sur un mot", () => expect(plain("un deux trois quatre", 10)).toBe("un deux…"));
});

// Délai large : chaque flux en erreur est réessayé après une courte pause.
describe("collecte", { timeout: 15_000 }, () => {
  it("garde les autres médias quand l'un tombe, et le signale", async () => {
    const date = new Date().toUTCString();
    vi.stubGlobal("fetch", vi.fn(async (url: string) => (url.includes("rfi.fr") ? new Response("", { status: 500 }) : new Response(rss(item({ date, link: url }))))));
    const news = await getNews();
    expect(news.failed).toEqual(["RFI"]);
    expect(news.mediaOk).toBe(news.mediaTotal - 1);
    expect(news.stories.length).toBeGreaterThan(0);
  });

  it("réessaie une fois un flux en erreur", async () => {
    const seen = new Set<string>();
    const date = new Date().toUTCString();
    vi.stubGlobal("fetch", vi.fn(async (url: string) => {
      if (!seen.has(url)) { seen.add(url); return new Response("", { status: 503 }); }
      return new Response(rss(item({ date, link: url })));
    }));
    expect((await getNews()).failed).toEqual([]);
  });

  it("n'ouvre jamais plus de six flux à la fois", async () => {
    let open = 0, peak = 0;
    const date = new Date().toUTCString();
    vi.stubGlobal("fetch", vi.fn(async (url: string) => {
      peak = Math.max(peak, ++open);
      await new Promise((r) => setTimeout(r, 2));
      open--;
      return new Response(rss(item({ date, link: url })));
    }));
    await getNews();
    expect(peak).toBe(6);
    expect(FEEDS.length).toBeGreaterThan(6);
  });

  it("répond 503 en français, sans détail interne, si aucun média ne répond", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("ECONNREFUSED 10.0.0.1"); }));
    const res = await GET();
    expect(res.status).toBe(503);
    expect((await res.json()).error).toMatch(/médias ne répondent pas/);
  });
});
