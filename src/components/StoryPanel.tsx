import { ArrowUpRight, Crosshair } from "@phosphor-icons/react";
import { EmptyState } from "@/components/states";
import { Button, DomainTag } from "@/components/ui";
import { placeId } from "@/globe/markers";
import { DOMAIN } from "@/lib/domains";
import { ago, coords, plural } from "@/lib/format";
import type { Story } from "@/lib/types";
import { Panel, PanelStory } from "./Panel";
import s from "./Panel.module.css";

interface Props {
  story: Story | null; stories: Story[]; now: number; locateLabel: string;
  onLocate(): void; onOpen(x: Story): void; onCountry(a2: string): void; onClose(): void;
}

export function StoryPanel({ story, stories, now, locateLabel, onLocate, onOpen, onCountry, onClose }: Props) {
  if (!story)
    return (
      <Panel id="absent" label="Sujet introuvable" top={null} onClose={onClose}>
        <EmptyState mood="dort" title="Ce sujet n'est plus dans l'actualité" text="Vigie garde les articles des 72 dernières heures. Celui-ci en est sorti." action={<Button onClick={onClose}>Voir les sujets du moment</Button>} />
      </Panel>
    );
  const here = story.place ? stories.filter((x) => x.id !== story.id && placeId(x) === placeId(story)).slice(0, 8) : [];
  return (
    <Panel id={story.id} label={story.title} top={<DomainTag domain={story.domain} />} onClose={onClose}>
      <div className={s.lead}>
        <h2 className={s.title}>{story.title}</h2>
        {story.summary && <p>{story.summary}</p>}
        <span className={s.note}>{plural(story.media, "média")} · dernier article {ago(story.lastAt, now)}</span>
      </div>
      {story.place ? (
        <div className={s.place}>
          <strong>{story.place.name}</strong>
          <span>{coords(story.place.lat, story.place.lon)}</span>
          <Button onClick={onLocate} icon={<Crosshair size={16} />}>{locateLabel}</Button>
        </div>
      ) : (
        <p className={s.note}>Aucun lieu cité dans les titres : ce sujet n'apparaît pas sur la carte.</p>
      )}
      {story.related.length > 0 && (
        <section className={s.group}>
          <h3>Pays liés</h3>
          <div className={s.chips}>
            {story.related.map((r) => <button key={r.country} type="button" onClick={() => onCountry(r.country)}>{r.name}</button>)}
          </div>
        </section>
      )}
      <section className={s.group}>
        <h3>Articles<small>{story.links.length}</small></h3>
        <ul className={s.links}>
          {story.links.map((l) => (
            <li key={l.url}>
              <a className={s.link} href={l.url} target="_blank" rel="noopener noreferrer">
                <span><b>{l.source}</b>{ago(l.at, now)}<ArrowUpRight size={16} aria-label="nouvel onglet" /></span>
                {l.title}
              </a>
            </li>
          ))}
        </ul>
      </section>
      {here.length > 0 && (
        <section className={s.group}>
          <h3>Aussi à cet endroit<small>{here.length}</small></h3>
          <ul className={s.stories}>
            {here.map((x) => <PanelStory key={x.id} title={x.title} color={DOMAIN[x.domain].color} meta={`${DOMAIN[x.domain].label} · ${plural(x.media, "média")}`} onClick={() => onOpen(x)} />)}
          </ul>
        </section>
      )}
    </Panel>
  );
}
