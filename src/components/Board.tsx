"use client";

import { useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { DOMAIN, DOMAINS } from "@/lib/domains";
import { ago, number, plural } from "@/lib/format";
import type { Domain, Story } from "@/lib/types";
import s from "./Board.module.css";
import { EmptyState } from "./states";
import { DomainTag } from "./ui";

const RANKS = [0, 1, 2, 3];
const LIST_SIZE = 20;

interface BoardProps { stories: Story[]; now: number; domain: Domain | null; onOpen(s: Story): void }

/** Part de la chaleur maximale affichée, adoucie pour que les sujets moyens restent distincts. */
const share = (heat: number, max: number) => Math.min(1, heat / max) ** 0.75;
const heatStyle = (heat: number, max: number) => ({ "--heat": share(heat, max).toFixed(3) }) as CSSProperties;
const mediaCount = (n: number) => plural(n, "média");

export function Board({ stories, now, domain, onOpen }: BoardProps) {
  const ranked = [...stories].sort((a, b) => b.heat - a.heat);
  return (
    <section className={s.board} aria-labelledby="board-title">
      <header className={s.head}>
        <h1 id="board-title" className={s.title}>
          {domain ? `Les sujets les plus chauds : ${DOMAIN[domain].label}` : "Les sujets les plus chauds par domaine"}
        </h1>
        {!domain && (
          <p className={s.legend} aria-hidden>
            Moins chaud
            <span className={s.scale}>{[0.1, 0.35, 0.6, 0.8, 1].map((h) => <i key={h} style={{ "--heat": h } as CSSProperties} />)}</span>
            Plus chaud
          </p>
        )}
        <details className={s.how}>
          <summary>Comment c&apos;est calculé</summary>
          <p>
            La chaleur part du nombre de médias différents qui traitent le sujet, puis elle est divisée par deux toutes les 12 heures depuis le dernier article.
            Un sujet repris par 8 médias et sans nouvel article depuis 12 heures vaut donc 4.
          </p>
        </details>
      </header>
      {domain ? <Ranking stories={ranked.filter((x) => x.domain === domain)} now={now} onOpen={onOpen} /> : <Matrix stories={ranked} now={now} onOpen={onOpen} />}
    </section>
  );
}

function Matrix({ stories, now, onOpen }: Omit<BoardProps, "domain">) {
  const rows = DOMAINS.map((d) => ({ ...d, all: stories.filter((x) => x.domain === d.id) }));
  const max = Math.max(0.01, stories[0]?.heat ?? 0);
  const { tab, onKeyDown, onFocus } = useCellKeys(rows.map((r) => Math.min(RANKS.length, r.all.length)));

  // Rôles explicites : sur téléphone le tableau passe en blocs, ce qui effacerait sa sémantique.
  return (
    <table className={s.matrix} role="table" onKeyDown={onKeyDown}>
      <thead role="rowgroup">
        <tr role="row">
          <th role="columnheader" scope="col">Domaine</th>
          {RANKS.map((r) => <th key={r} role="columnheader" scope="col">{r === 0 ? "1er" : `${r + 1}e`}</th>)}
        </tr>
      </thead>
      <tbody role="rowgroup">
        {rows.map((row, y) => (
          <tr key={row.id} role="row">
            <th role="rowheader" scope="row" className={s.domain}>
              <DomainTag domain={row.id} />
              <span className={s.count}>{row.all.length ? plural(row.all.length, "sujet") : "Aucun sujet"}</span>
            </th>
            {row.all.length === 0 && (
              <td role="cell" colSpan={RANKS.length} className={s.none}>Aucun article de ce domaine ces deux derniers jours</td>
            )}
            {row.all.length > 0 && RANKS.map((x) => {
              const story = row.all[x];
              if (!story) return <td key={x} role="cell" className={s.blank} />;
              return (
                <td key={x} role="cell">
                  <button
                    type="button" className={s.cell} style={heatStyle(story.heat, max)} data-cell={`${y}:${x}`}
                    tabIndex={tab === `${y}:${x}` ? 0 : -1} onFocus={() => onFocus(y, x)} onClick={() => onOpen(story)}
                  >
                    <span className={s.storyTitle}>{story.title}</span>
                    <span className={s.meta}>
                      <span className={s.place}>{story.place?.name ?? "Sans lieu précis"}</span>
                      <span className={s.facts}><b>{mediaCount(story.media)}</b> · {ago(story.lastAt, now)}</span>
                    </span>
                  </button>
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Ranking({ stories, now, onOpen }: Omit<BoardProps, "domain">) {
  const top = stories.slice(0, LIST_SIZE);
  const max = Math.max(0.01, top[0]?.heat ?? 0);
  const { tab, onKeyDown, onFocus } = useCellKeys(top.map(() => 1));
  if (!top.length) {
    return <EmptyState mood="dort" title="Rien dans ce domaine pour l'instant" text="Aucun article de ce domaine n'est paru ces deux derniers jours. Choisissez un autre domaine, ou revenez un peu plus tard." />;
  }
  return (
    <table className={s.list} role="table" onKeyDown={onKeyDown}>
      <thead role="rowgroup">
        <tr role="row">
          <th role="columnheader" scope="col" className={s.num}>Rang</th>
          <th role="columnheader" scope="col">Sujet</th>
          <th role="columnheader" scope="col">Lieu</th>
          <th role="columnheader" scope="col" className={s.num}>Médias</th>
          <th role="columnheader" scope="col" className={s.num}>Dernier article</th>
          <th role="columnheader" scope="col">Chaleur</th>
        </tr>
      </thead>
      <tbody role="rowgroup">
        {top.map((story, y) => (
          <tr key={story.id} role="row">
            <td role="cell" className={`${s.num} ${s.rank}`}>{y + 1}</td>
            <td role="cell" className={s.subject}>
              <button type="button" data-cell={`${y}:0`} tabIndex={tab === `${y}:0` ? 0 : -1} onFocus={() => onFocus(y, 0)} onClick={() => onOpen(story)}>
                {story.title}
              </button>
            </td>
            <td role="cell" className={s.where}>{story.place?.name ?? "Sans lieu précis"}</td>
            <td role="cell" className={`${s.num} ${s.mediaCell}`}>{story.media}<span className={s.unit}> {story.media > 1 ? "médias" : "média"}</span></td>
            <td role="cell" className={`${s.num} ${s.age}`}>{ago(story.lastAt, now)}</td>
            <td role="cell" className={s.heatCell}>
              <span className={s.heat}>
                <span className={s.track}><i style={{ transform: `scaleX(${Math.max(0.02, story.heat / max)})` }} /></span>
                <span>{number(story.heat, 1)}</span>
              </span>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Un seul arrêt de tabulation, puis les flèches, Début et Fin. `widths` = nombre de cellules par ligne. */
function useCellKeys(widths: number[]) {
  const [at, setAt] = useState<[number, number]>([0, 0]);
  const pending = useRef(at);
  const exists = (y: number, x: number) => x < (widths[y] ?? 0);
  const current = exists(...at) ? at : ([Math.max(0, widths.findIndex((w) => w > 0)), 0] as [number, number]);

  const onKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    if (e.ctrlKey || e.metaKey || e.altKey || !(e.target as HTMLElement).dataset.cell) return;
    let [y, x] = pending.current;
    const step = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
    if (step) {
      do y += step; while (widths[y] === 0);
      if (widths[y] === undefined) return e.preventDefault();
      x = Math.min(x, widths[y]! - 1);
    } else if (e.key === "ArrowRight") x = Math.min(x + 1, widths[y]! - 1);
    else if (e.key === "ArrowLeft") x = Math.max(0, x - 1);
    else if (e.key === "Home") x = 0;
    else if (e.key === "End") x = widths[y]! - 1;
    else return;
    e.preventDefault();
    e.stopPropagation();
    const cell = e.currentTarget.querySelector<HTMLElement>(`[data-cell="${y}:${x}"]`);
    cell?.focus();
    cell?.scrollIntoView({ block: "nearest" });
  };
  const onFocus = (y: number, x: number) => {
    pending.current = [y, x];
    setAt([y, x]);
  };
  return { tab: current.join(":"), onKeyDown, onFocus };
}
