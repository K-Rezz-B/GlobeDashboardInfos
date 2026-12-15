import { expect, it } from "vitest";
import { parseIndicator } from "@/lib/indicators";

const row = (countryiso3code: string, date: string, value: number | null) => ({ countryiso3code, date, value });

it("garde les pays, écarte les agrégats, les vides et les valeurs trop anciennes", () => {
  const out = parseIndicator([{}, [row("FRA", "2025", 0.8409), row("WLD", "2025", 2.9), row("DEU", "2025", null), row("ERI", "2011", 8)]], 2026);
  expect(out).toEqual({ FRA: [0.84, 2025] });
});

it("rattache le Kosovo à son code dans notre liste", () => {
  expect(parseIndicator([{}, [row("XKX", "2025", 3.6)]], 2026)).toEqual({ UNK: [3.6, 2025] });
});

it("accepte une réponse d'erreur sans planter", () => {
  expect(parseIndicator([{ message: [] }], 2026)).toEqual({});
});
