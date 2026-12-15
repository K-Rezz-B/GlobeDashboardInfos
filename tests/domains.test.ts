import { describe, expect, it } from "vitest";
import { parseFeed } from "@/lib/news";
import type { Domain } from "@/lib/types";

/** Vrais titres du 15/12/2026, rangés à la main : [titre, domaine attendu, rubrique du flux]. */
const CASES: [string, Domain, Domain?][] = [
  // Mots à double sens
  ["États-Unis: l'ensemble des policiers d'une ville de l'Oklahoma démissionne après l'arrestation violente d'une femme de 70 ans", "societe"],
  ["La saga du “Watergate grec” rebondit à nouveau : “Un véritable séisme”", "geopolitique"],
  ["«Ce chemin de fer, c’était comme Suez ou Ormuz» : Le Hedjaz, un train de légende à l’épreuve de la reconstruction syrienne", "societe"],
  ["Après la hausse d’une taxe, Vinci se lance dans un bras de fer avec l’État sur les autoroutes", "economie", "economie"],
  ["Les centres commerciaux n’échappent pas au coup de froid qui balaie la consommation", "economie", "economie"],
  ["Vers une révolution de la voiture autonome en Europe ? Tesla attend le feu vert de l’UE", "technologie", "economie"],
  ["Le président brésilien affirme qu'appliquer des droits de douane équivaut à \"utiliser le commerce comme arme\"", "economie"],
  // L'expression l'emporte sur ses mots
  ["La Corée du Nord veut réviser sa stratégie de défense nucléaire et accélérer son programme", "conflits"],
  ["Uranium : Orano intensifie ses explorations pour répondre à la relance du nucléaire", "energie", "economie"],
  ["Les Etats-Unis signent un accord commercial avec l’Inde et le Vietnam au G20", "economie"],
  ["Catastrophes naturelles : la loi introduisant la « réparation résiliente » a été promulguée", "climat", "climat"],
  ["Un tremblement de terre fait au moins une soixantaine de morts en Chine", "climat"],
  ["Burundi : El Niño menace plus de deux millions d’enfants", "climat"],
  // Accident industriel, pas fait de guerre
  ["Serbie: violentes explosions dans une usine de munitions", "societe"],
  ["Explosion à l’usine de Baric : les différents scénarios expliqués par le journal serbe “Vreme”", "societe"],
  // Politique française ou politique d'un autre pays
  ["Présidentielle 2027 : David Lisnard, le trouble-fête ?", "societe"],
  ["Les Ecologistes se rallient à Jean-Luc Mélenchon, Marine Tondelier renonce à sa candidature", "societe"],
  ["En Gambie, le président Adama Barrow, symbole d’une démocratie fragile", "geopolitique"],
  ["Israël : Eisenkot approuve une commission d'enquête indépendante sur le 7-Octobre", "geopolitique"],
  ["Chute du gouvernement belge, faute d’accord sur le budget", "geopolitique"],
  ["G20 à Miami: Trump en scène, Poutine dans l'ombre", "geopolitique"],
  // La rubrique du flux ne suffit pas toujours
  ["Courses au supermarché, double plafond… Ce que la réforme des tickets-restaurants va changer pour vous", "economie", "economie"],
  ["Hélicoptère de combat : le Tigre Mark III sort enfin de l'ombre", "conflits", "economie"],
  ["Bilan des lancements orbitaux de novembre 2026", "technologie", "economie"],
  ["Encore une collision dans un aéroport américain: deux avions d'American Airlines et d'une filiale de Delta se touchent", "societe", "economie"],
  ["OPINION. « Antibiotiques : le pari du PLFSS 2027 pour relancer l’innovation »", "sante", "economie"],
  ["VIDEO. Peut-on se débarasser des aliments ultra-transformés ?", "sante", "climat"],
  ["Les États-Unis, leaders mondiaux incontestés de la pistache", "economie", "economie"],
  // Cas simples
  ["Une frappe attribuée aux Houthis fait quatre morts dans le sud du Yémen", "conflits"],
  ["Grippe, Covid et bronchiolite: la crainte d'une triple épidémie dans les hôpitaux pendant les fêtes", "sante"],
  ["Meta: une panne touche Instagram, Facebook et WhatsApp", "technologie"],
  ["Grève à la SNCF : le trafic des trains régionaux toujours perturbé mardi dans l’Ouest parisien", "societe", "economie"],
];

const NOW = Date.UTC(2026, 11, 15, 8);
const read = (title: string, prior?: Domain) =>
  parseFeed(`<rss><channel><item><title><![CDATA[${title}]]></title><link>https://exemple.fr/a</link><pubDate>Tue, 15 Dec 2026 07:00:00 +0000</pubDate></item></channel></rss>`, { media: "Test", url: "", domain: prior ?? null }, NOW)[0];

describe("classement de vrais titres", () => {
  it.each(CASES)("%s → %s", (title, expected, prior) => expect(read(title, prior)?.domain).toBe(expected));

  it("écarte la fiction et les sommaires d'antenne", () => {
    for (const t of ["Voici le tout premier teaser de The Lord of the Rings", "Dragon Ball Super : le nouvel épisode fait déjà rêver", "L'intégrale de Good Morning Market du mardi 15 décembre", "Euro, Venezuela, Colombie et cyberattaque : les informations de la nuit"])
      expect(read(t, "technologie"), t).toBeUndefined();
  });
});
