import type { Domain } from "./types";

export interface Feed { media: string; url: string; domain: Domain | null }

/*
 * Euronews n'est pas dans la liste : son hébergeur refuse la lecture automatique de ses flux (HTTP 406), depuis Vercel
 * comme depuis un poste (constaté le 15/12/2026). On respecte ce refus plutôt que de le contourner.
 */

/** Flux RSS publics des médias, en français. `domain` = rubrique du flux, qui pèse dans le classement. */
export const FEEDS: Feed[] = [
  { media: "France 24", url: "https://www.france24.com/fr/rss", domain: null },
  { media: "France 24", url: "https://www.france24.com/fr/%C3%A9co-tech/rss", domain: "economie" },
  { media: "RFI", url: "https://www.rfi.fr/fr/monde/rss", domain: null },
  { media: "RFI", url: "https://www.rfi.fr/fr/%C3%A9conomie/rss", domain: "economie" },
  { media: "RFI", url: "https://www.rfi.fr/fr/environnement/rss", domain: "climat" },
  { media: "Le Monde", url: "https://www.lemonde.fr/international/rss_full.xml", domain: null },
  { media: "Le Monde", url: "https://www.lemonde.fr/economie/rss_full.xml", domain: "economie" },
  { media: "Le Monde", url: "https://www.lemonde.fr/energies/rss_full.xml", domain: "energie" },
  { media: "Le Monde", url: "https://www.lemonde.fr/planete/rss_full.xml", domain: "climat" },
  { media: "Le Monde", url: "https://www.lemonde.fr/sante/rss_full.xml", domain: "sante" },
  { media: "Le Monde", url: "https://www.lemonde.fr/pixels/rss_full.xml", domain: "technologie" },
  { media: "TV5Monde", url: "https://information.tv5monde.com/rss.xml", domain: null },
  { media: "Le Temps", url: "https://www.letemps.ch/articles.rss", domain: null },
  { media: "Franceinfo", url: "https://www.francetvinfo.fr/monde.rss", domain: null },
  { media: "Franceinfo", url: "https://www.francetvinfo.fr/economie.rss", domain: "economie" },
  { media: "Franceinfo", url: "https://www.francetvinfo.fr/sante.rss", domain: "sante" },
  { media: "BFM", url: "https://www.bfmtv.com/rss/international/", domain: null },
  { media: "BFM", url: "https://www.bfmtv.com/rss/economie/", domain: "economie" },
  { media: "BFM", url: "https://www.bfmtv.com/rss/tech/", domain: "technologie" },
  { media: "BFM", url: "https://www.bfmtv.com/rss/sante/", domain: "sante" },
  { media: "BFM", url: "https://www.bfmtv.com/rss/environnement/", domain: "climat" },
  { media: "Le Figaro", url: "https://www.lefigaro.fr/rss/figaro_international.xml", domain: null },
  { media: "Le Figaro", url: "https://www.lefigaro.fr/rss/figaro_economie.xml", domain: "economie" },
  { media: "Le Figaro", url: "https://www.lefigaro.fr/rss/figaro_sante.xml", domain: "sante" },
  { media: "Libération", url: "https://www.liberation.fr/arc/outboundfeeds/rss/category/international/?outputType=xml", domain: null },
  { media: "L'Express", url: "https://www.lexpress.fr/arc/outboundfeeds/rss/monde.xml", domain: null },
  { media: "Courrier international", url: "https://www.courrierinternational.com/feed/all/rss.xml", domain: null },
  { media: "La Tribune", url: "https://www.latribune.fr/feed.xml", domain: "economie" },
  { media: "ONU Info", url: "https://news.un.org/feed/subscribe/fr/news/all/rss.xml", domain: null },
  { media: "RTS", url: "https://www.rts.ch/info/monde?format=rss/news", domain: null },
  { media: "Radio-Canada", url: "https://ici.radio-canada.ca/rss/96", domain: null },
  { media: "Connaissance des énergies", url: "https://www.connaissancedesenergies.org/rss.xml", domain: "energie" },
  { media: "Reporterre", url: "https://reporterre.net/spip.php?page=backend-simple", domain: "climat" },
  { media: "01net", url: "https://www.01net.com/feed/", domain: "technologie" },
  { media: "Numerama", url: "https://www.numerama.com/feed/", domain: "technologie" },
  { media: "Zone Militaire", url: "https://opex360.com/feed/", domain: "conflits" },
];
