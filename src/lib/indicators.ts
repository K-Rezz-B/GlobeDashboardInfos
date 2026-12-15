import { COUNTRIES } from "./gazetteer";
import type { IndicatorId, IndicatorsPayload, IndicatorValues } from "./types";

/** Séries de la Banque mondiale (CC BY 4.0). */
export const SERIES: Record<IndicatorId, string> = {
  croissance: "NY.GDP.MKTP.KD.ZG",
  inflation: "FP.CPI.TOTL.ZG",
  chomage: "SL.UEM.TOTL.ZS",
  armee: "MS.MIL.XPND.GD.ZS",
  pibhab: "NY.GDP.PCAP.CD",
};

/** Une valeur plus ancienne ne dit plus rien de la situation actuelle : elle est écartée. */
const MAX_AGE_YEARS = 6;
const KNOWN = new Set(COUNTRIES.map((c) => c.a3));
/** La Banque mondiale écrit XKX pour le Kosovo, notre liste de pays UNK. */
const toA3 = (code: string) => (code === "XKX" ? "UNK" : code);

/** Garde les pays (les agrégats régionaux ne sont pas dans notre liste), par code ISO à trois lettres. */
export function parseIndicator(json: unknown, currentYear: number): IndicatorValues {
  const rows = Array.isArray(json) && Array.isArray(json[1]) ? (json[1] as { countryiso3code?: string; date?: string; value?: number | null }[]) : [];
  const out: IndicatorValues = {};
  for (const row of rows) {
    const a3 = toA3(row.countryiso3code ?? "");
    const year = Number(row.date);
    if (KNOWN.has(a3) && typeof row.value === "number" && year >= currentYear - MAX_AGE_YEARS) out[a3] = [Math.round(row.value * 100) / 100, year];
  }
  return out;
}

async function readIndicator(code: string): Promise<IndicatorValues> {
  const res = await fetch(`https://api.worldbank.org/v2/country/all/indicator/${code}?format=json&mrnev=1&per_page=400`, {
    signal: AbortSignal.timeout(15_000),
    next: { revalidate: 86_400 },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const values = parseIndicator(await res.json(), new Date().getFullYear());
  if (!Object.keys(values).length) throw new Error("Réponse inattendue");
  return values;
}

/** Une série en échec est absente ; aucune série = erreur. */
export async function getIndicators(): Promise<IndicatorsPayload> {
  const ids = Object.keys(SERIES) as IndicatorId[];
  const results = await Promise.allSettled(ids.map((id) => readIndicator(SERIES[id])));
  const out: IndicatorsPayload = {};
  results.forEach((r, i) => {
    if (r.status === "fulfilled") out[ids[i]!] = r.value;
  });
  if (!Object.keys(out).length) throw new Error("Banque mondiale injoignable");
  return out;
}
