import type { Quote } from "./types";

/** Symboles Yahoo Finance (interface publique non officielle : elle peut changer sans prévenir). */
export const SYMBOLS: { id: string; label: string; digits: number }[] = [
  { id: "^FCHI", label: "CAC 40", digits: 0 },
  { id: "^GSPC", label: "S&P 500", digits: 0 },
  { id: "^IXIC", label: "Nasdaq", digits: 0 },
  { id: "^N225", label: "Nikkei", digits: 0 },
  { id: "000001.SS", label: "Shanghai", digits: 0 },
  { id: "BZ=F", label: "Pétrole Brent", digits: 2 },
  { id: "GC=F", label: "Or", digits: 0 },
  { id: "NG=F", label: "Gaz naturel", digits: 2 },
  { id: "EURUSD=X", label: "EUR/USD", digits: 4 },
  { id: "BTC-USD", label: "Bitcoin", digits: 0 },
];

/** Dernier cours et variation en % contre la clôture précédente ; `null` si la réponse est inexploitable. */
export function parseQuote(json: unknown, symbol: (typeof SYMBOLS)[number]): Quote | null {
  const meta = (json as { chart?: { result?: { meta?: Record<string, unknown> }[] } } | null)?.chart?.result?.[0]?.meta;
  const price = meta?.regularMarketPrice;
  const previous = meta?.chartPreviousClose ?? meta?.previousClose;
  if (typeof price !== "number" || typeof previous !== "number" || !(price > 0) || !(previous > 0)) return null;
  return { ...symbol, price, change: (price / previous - 1) * 100 };
}

async function readQuote(symbol: (typeof SYMBOLS)[number]): Promise<Quote> {
  const res = await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol.id)}?range=1d&interval=1d`, {
    headers: { "User-Agent": "Mozilla/5.0 (compatible; Vigie/1.0)" },
    signal: AbortSignal.timeout(6_000),
    next: { revalidate: 120 },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const quote = parseQuote(await res.json(), symbol);
  if (!quote) throw new Error("Réponse inattendue");
  return quote;
}

/** Un symbole en échec est absent de la liste, jamais remplacé. Aucun cours = erreur. */
export async function getMarkets(): Promise<{ at: number; quotes: Quote[] }> {
  const results = await Promise.allSettled(SYMBOLS.map(readQuote));
  const quotes = results.flatMap((r) => (r.status === "fulfilled" ? [r.value] : []));
  if (!quotes.length) throw new Error("Aucun cours disponible");
  return { at: Date.now(), quotes };
}
