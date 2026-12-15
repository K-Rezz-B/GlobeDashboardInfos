"use client";
import { number, signed } from "@/lib/format";
import type { Quote } from "@/lib/types";
import { useJson } from "@/lib/use-json";
import s from "./MarketTicker.module.css";

/** Cours et variation depuis la clôture précédente. Absent si la source ne répond pas : rien d'autre n'en dépend. */
export function MarketTicker() {
  const { data } = useJson<{ at: number; quotes: Quote[] }>("/api/markets", { every: 120_000 });
  if (!data?.quotes.length) return null;
  return (
    <footer className={s.ticker} aria-label="Marchés, variation depuis la clôture précédente" tabIndex={0}>
      <dl>
        {data.quotes.map((q) => (
          <div key={q.id}>
            <dt>{q.label}</dt>
            <dd>
              {number(q.price, q.digits)} <span data-way={q.change > 0 ? "up" : q.change < 0 ? "down" : undefined}>{signed(q.change)} %</span>
            </dd>
          </div>
        ))}
      </dl>
    </footer>
  );
}
