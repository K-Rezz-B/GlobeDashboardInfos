export type Domain = "geopolitique" | "conflits" | "economie" | "energie" | "sante" | "climat" | "technologie" | "societe";

export interface Article {
  title: string;
  url: string;
  source: string;
  /** Date de publication, en millisecondes. */
  at: number;
  summary: string;
  domain: Domain;
}

export interface Place {
  /** Nom affiché : ville ou pays. */
  name: string;
  /** Code ISO à deux lettres du pays. */
  country: string;
  lat: number;
  lon: number;
}

export interface Story {
  id: string;
  title: string;
  summary: string;
  domain: Domain;
  place: Place | null;
  /** Autres pays cités dans les titres. */
  related: Place[];
  /** Nombre de médias différents qui en parlent. */
  media: number;
  lastAt: number;
  heat: number;
  links: { title: string; url: string; source: string; at: number }[];
}

export interface NewsPayload {
  at: number;
  stories: Story[];
  articles: number;
  mediaOk: number;
  mediaTotal: number;
  failed: string[];
}

export interface Quote { id: string; label: string; price: number; change: number; digits: number }

export type IndicatorId = "croissance" | "inflation" | "chomage" | "armee" | "pibhab";
/** Par code ISO à trois lettres. */
export type IndicatorValues = Record<string, [value: number, year: number]>;
export type IndicatorsPayload = Partial<Record<IndicatorId, IndicatorValues>>;

export interface Hazard {
  id: string;
  kind: "seisme" | "cyclone" | "incendie" | "volcan";
  title: string;
  lat: number;
  lon: number;
  at: number;
  magnitude: number | null;
  url: string;
}
