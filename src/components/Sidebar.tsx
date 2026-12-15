import { useState, type RefObject } from "react";
import { Button } from "@/components/ui";
import { EmptyState } from "@/components/states";
import { DOMAIN, DOMAINS } from "@/lib/domains";
import { ago, number, plural } from "@/lib/format";
import type { Domain, Story } from "@/lib/types";
import s from "./Sidebar.module.css";

const PAGE = 40;

/** Choix du domaine : colonne de lignes dans la barre latérale, rangée de puces au-dessus du tableau et au téléphone. */
export function DomainNav({ stories, domain, onDomain, layout }: { stories: Story[]; domain: Domain | null; onDomain(d: Domain | null): void; layout: "column" | "row" }) {
  const count = (d: Domain) => stories.reduce((n, x) => n + (x.domain === d ? 1 : 0), 0);
  const entries: { id: Domain | null; label: string; color?: string; n: number }[] = [
    { id: null, label: "Tous les domaines", n: stories.length },
    ...DOMAINS.map((d) => ({ id: d.id, label: d.label, color: d.color, n: count(d.id) })),
  ];
  return (
    <nav className={layout === "column" ? s.column : s.row} aria-label="Domaines">
      {entries.map((e) => (
        <button key={e.id ?? "tous"} type="button" aria-pressed={e.id === domain} className={s.domain} onClick={() => onDomain(e.id)}>
          <i style={{ background: e.color ?? "var(--text)" }} data-all={e.id === null || undefined} />
          <span>{layout === "row" && !e.id ? "Tous" : e.label}</span>
          <b>{number(e.n)}</b>
        </button>
      ))}
    </nav>
  );
}

interface Props { stories: Story[]; domain: Domain | null; now: number; activeId: string | null; listRef: RefObject<HTMLOListElement | null>; onOpen(x: Story): void; onReset(): void }

export function StoryList({ stories, domain, now, activeId, listRef, onOpen, onReset }: Props) {
  const [shown, setShown] = useState(PAGE);
  if (!stories.length)
    return (
      <EmptyState
        mood="dort"
        title={domain ? `Rien à signaler en ${DOMAIN[domain].label.toLowerCase()}` : "Rien à signaler"}
        text="Aucun article de ce domaine dans les 72 dernières heures."
        action={domain ? <Button onClick={onReset}>Voir tous les domaines</Button> : undefined}
      />
    );
  return (
    <>
      <ol ref={listRef} className={s.list}>
        {stories.slice(0, shown).map((x, i) => (
          <li key={x.id}>
            <button type="button" className={s.story} aria-current={x.id === activeId || undefined} onClick={() => onOpen(x)}>
              <span className={s.rank}>{i + 1}</span>
              <span className={s.body}>
                <span className={s.title}>{x.title}</span>
                <span className={s.meta}>
                  <i style={{ background: DOMAIN[x.domain].color }} />
                  {domain ? null : <span className="sr-only">{DOMAIN[x.domain].label}</span>}
                  {[x.place?.name, plural(x.media, "média"), ago(x.lastAt, now)].filter(Boolean).join(" · ")}
                </span>
              </span>
            </button>
          </li>
        ))}
      </ol>
      {stories.length > shown && (
        <div className={s.more}>
          <Button variant="ghost" onClick={() => setShown((n) => n + PAGE)}>Afficher {Math.min(PAGE, stories.length - shown)} sujets de plus</Button>
        </div>
      )}
    </>
  );
}
