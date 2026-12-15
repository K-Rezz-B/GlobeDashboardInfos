import { expect, it } from "vitest";
import { parseQuote, SYMBOLS } from "@/lib/markets";

const body = (meta: object) => ({ chart: { result: [{ meta }] } });

it("calcule la variation contre la clôture précédente", () => {
  const q = parseQuote(body({ regularMarketPrice: 102, chartPreviousClose: 100 }), SYMBOLS[0]!);
  expect(q).toMatchObject({ id: "^FCHI", label: "CAC 40", price: 102 });
  expect(q!.change).toBeCloseTo(2);
});

it("ne rend rien plutôt qu'un cours inventé", () => {
  for (const bad of [null, {}, { chart: { result: null } }, body({ regularMarketPrice: 102 }), body({ regularMarketPrice: 0, chartPreviousClose: 100 })])
    expect(parseQuote(bad, SYMBOLS[0]!)).toBeNull();
});
