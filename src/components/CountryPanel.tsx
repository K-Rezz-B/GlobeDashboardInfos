import { Crosshair } from "@phosphor-icons/react";
import { Button } from "@/components/ui";
import { DOMAIN } from "@/lib/domains";
import { ago, coords, number, plural, signed } from "@/lib/format";
import { COUNTRY } from "@/lib/gazetteer";
import { rankOf } from "@/lib/layers";
import type { IndicatorId, IndicatorsPayload, Story } from "@/lib/types";
import { Panel, PanelStory } from "./Panel";
import s from "./Panel.module.css";

export const FIGURES: { id: IndicatorId; label: string; show(v: number): string }[] = [
  { id: "pibhab", label: "PIB par habitant", show: (v) => `${number(v)} $` },
  { id: "croissance", label: "Croissance du PIB", show: (v) => `${signed(v, 1)} %` },
  { id: "inflation", label: "Inflation", show: (v) => `${number(v, 1)} %` },
  { id: "chomage", label: "Chômage", show: (v) => `${number(v, 1)} %` },
  { id: "armee", label: "Dépenses militaires", show: (v) => `${number(v, 1)} % du PIB` },
];

interface Props {
  a2: string; stories: Story[]; now: number; indicators: IndicatorsPayload | null; failed: boolean; locateLabel: string;
  onRetry(): void; onLocate(): void; onOpen(x: Story): void; onClose(): void;
}

export function CountryPanel({ a2, stories, now, indicators, failed, locateLabel, onRetry, onLocate, onOpen, onClose }: Props) {
  const c = COUNTRY.get(a2);
  if (!c) return null;
  const own = stories.filter((x) => x.place?.country === a2 || x.related.some((r) => r.country === a2)).slice(0, 20);
  const rows = FIGURES.flatMap((f) => {
    const v = indicators?.[f.id]?.[c.a3];
    return v && indicators ? [{ ...f, value: f.show(v[0]), year: v[1], rank: rankOf(f.id, c.a3, indicators) }] : [];
  });
  return (
    <Panel id={a2} label={c.name} top={<span className={s.note}>Pays</span>} onClose={onClose}>
      <h2 className={s.title}>{c.name}</h2>
      <div className={s.place}>
        <strong>{c.cap || c.name}</strong>
        <span>{coords(c.capLat, c.capLon)}</span>
        <Button onClick={onLocate} icon={<Crosshair size={16} />}>{locateLabel}</Button>
      </div>
      <section className={s.group}>
        <h3>Actualité<small>{own.length}</small></h3>
        {own.length ? (
          <ul className={s.stories}>
            {own.map((x) => <PanelStory key={x.id} title={x.title} color={DOMAIN[x.domain].color} meta={`${DOMAIN[x.domain].label} · ${plural(x.media, "média")} · ${ago(x.lastAt, now)}`} onClick={() => onOpen(x)} />)}
          </ul>
        ) : (
          <p className={s.note}>Aucun titre ne cite ce pays dans les 72 dernières heures.</p>
        )}
      </section>
      <section className={s.group}>
        <h3>Économie</h3>
        {rows.length ? (
          <>
            <dl className={s.figures}>
              {rows.map((r) => (
                <div key={r.id}>
                  <dt>{r.label}</dt>
                  <dd>{r.value}</dd>
                  <dd className={s.rank}>{r.year}{r.rank ? ` · ${r.rank.rank}${r.rank.rank === 1 ? "er" : "e"} sur ${r.rank.total} pays` : ""}</dd>
                </div>
              ))}
            </dl>
            <p className={s.note}>Banque mondiale, dernière année publiée. Rang du plus élevé au plus bas.</p>
          </>
        ) : failed ? (
          <>
            <p className={s.note}>Les chiffres de la Banque mondiale n'ont pas pu être lus.</p>
            <div><Button onClick={onRetry}>Réessayer</Button></div>
          </>
        ) : (
          <p className={s.note}>{indicators ? "La Banque mondiale ne publie pas de chiffres pour ce pays." : "Lecture des chiffres de la Banque mondiale…"}</p>
        )}
      </section>
    </Panel>
  );
}
