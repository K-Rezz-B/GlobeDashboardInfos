import { describe, expect, it } from "vitest";
import { buildStories, heatOf } from "@/lib/cluster";
import { classify } from "@/lib/domains";
import { COUNTRIES, findPlaces, locate } from "@/lib/gazetteer";
import { normalize } from "@/lib/text";
import type { Article } from "@/lib/types";

const HOUR = 3_600_000;
const NOW = Date.UTC(2026, 11, 15, 8);
const names = (t: string) => findPlaces(t).map((m) => m.place.name);
const codes = (t: string) => findPlaces(t).map((m) => m.place.country);
const art = (title: string, source: string, hours = 1, more: Partial<Article> = {}): Article =>
  ({ title, source, url: `https://x.fr/${encodeURIComponent(source + title)}`, at: NOW - hours * HOUR, summary: "", domain: "geopolitique", ...more });

describe("lieux", () => {
  it("prend l'expression la plus longue", () => {
    expect(codes("La Corée du Sud et la Corée du Nord dialoguent")).toEqual(["KR", "KP"]);
    expect(codes("Au Soudan du Sud, la trêve tient")).toEqual(["SS"]);
  });
  it("distingue Niger et Nigeria, gentilés compris", () => {
    expect(codes("Le Niger et le Nigeria rouvrent leur frontière")).toEqual(["NE", "NG"]);
    expect(codes("un soldat nigérien et un soldat nigérian")).toEqual(["NE", "NG"]);
  });
  it("ignore les mots courants et les prénoms", () => {
    expect(names("Une grenade explose, Dominique et Maurice blessés, le sucre en hausse")).toEqual([]);
  });
  it("reconnaît capitales, villes et dirigeants", () => {
    expect(findPlaces("Washington hausse le ton")[0]!.place).toMatchObject({ name: "Washington", country: "US" });
    expect(codes("Frappes sur Kharkiv")).toEqual(["UA"]);
    expect(codes("Erdogan reçoit Poutine")).toEqual(["TR", "RU"]);
  });
  it("retient le premier pays du titre et relie les autres", () => {
    const { place, related } = locate([{ title: "La Chine sanctionne le Japon", summary: "" }]);
    expect(place?.country).toBe("CN");
    expect(related.map((r) => r.country)).toEqual(["JP"]);
  });
  it("rend null sans lieu cité", () => expect(locate([{ title: "Les prix montent", summary: "" }])).toEqual({ place: null, related: [] }));
  it("situe chaque pays dans les bornes du globe", () => {
    for (const c of COUNTRIES) expect(Math.abs(c.capLat) <= 90 && Math.abs(c.capLon) <= 180, c.name).toBe(true);
  });
});

describe("domaines", () => {
  const of = (t: string, prior: Parameters<typeof classify>[2] = null) => classify(normalize(t), "", prior);
  it("classe d'après le titre", () => {
    expect(of("Des frappes de drones sur la ville")).toBe("conflits");
    expect(of("L'inflation ralentit, la BCE baisse ses taux")).toBe("economie");
    expect(of("Séisme et inondations dans le nord")).toBe("climat");
    expect(of("La Corée du Nord accélère son programme nucléaire")).toBe("conflits");
    expect(of("Un réacteur nucléaire redémarre chez EDF")).toBe("energie");
    expect(of("Le village le plus haut d'Europe")).toBe("societe");
  });
  it("suit la rubrique du flux si le titre ne dit rien, et le titre s'il est clair", () => {
    expect(of("Ce qui change en janvier", "sante")).toBe("sante");
    expect(of("Missiles et drones : la nouvelle guerre", "economie")).toBe("conflits");
  });
});

describe("expressions", () => {
  it("ignore un pays cité dans une expression figée", () => {
    expect(locate([{ title: "Plus haut que la Grande Muraille de Chine, le mur de SpaceX", summary: "" }]).place?.country).toBe("US");
  });
});

describe("histoires", () => {
  it("regroupe le même fait et compte les médias, pas les articles", () => {
    const stories = buildStories([
      art("Un séisme de magnitude 5,8 frappe le Gansu en Chine", "A"),
      art("Chine : au moins 60 morts dans un séisme au Gansu", "B", 2),
      art("Séisme en Chine : le Gansu compte ses morts", "B", 3),
      art("La banque centrale du Brésil relève son taux directeur", "C"),
      art("Le parlement polonais vote la réforme de la justice", "D"),
    ], NOW);
    expect(stories).toHaveLength(3);
    expect(stories[0]).toMatchObject({ media: 2, place: { country: "CN" }, lastAt: NOW - HOUR });
    expect(stories[0]!.links).toHaveLength(3);
  });
  it("divise la chaleur par deux toutes les douze heures", () => {
    expect(heatOf(4, NOW, NOW)).toBe(4);
    expect(heatOf(4, NOW - 12 * HOUR, NOW)).toBeCloseTo(2);
    expect(heatOf(4, NOW + HOUR, NOW)).toBe(4);
  });
});
