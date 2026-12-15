"use client";

import { ArrowCounterClockwise, CaretDown, CaretLeft, CaretRight, CaretUp, Check, DownloadSimple, Pause, Play, Record, X } from "@phosphor-icons/react";
import { useCallback, useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import { Button, IconButton, Kbd, Segmented } from "@/components/ui";
import type { MapStyle } from "@/globe/contract";
import { DOMAIN, DOMAINS } from "@/lib/domains";
import { number, plural } from "@/lib/format";
import type { Domain, NewsPayload, Story } from "@/lib/types";
import { LAYOUTS, type FormatId } from "./draw";
import { canRecord, download } from "./recorder";
import s from "./studio.module.css";
import { clock, fileName, timeline } from "./timeline";
import { useStage } from "./useStage";

type Seconds = "5" | "7" | "10";
type Quality = "1080p" | "1440p" | "4K";
const SCALE: Record<Quality, number> = { "1080p": 1, "1440p": 4 / 3, "4K": 2 };
const COUNTS = ["3", "5", "8", "10"] as const;
const OFFERED = 14;

interface Item { story: Story; on: boolean; title: string }
type Recorded = { phase: "idle" } | { phase: "recording"; mode: "frames" | "live" | "resumed" } | { phase: "saving" } | { phase: "error"; message: string } | { phase: "done"; url: string; name: string; size: number };

const RECORDING = {
  frames: (percent: number) => `Création de la vidéo image par image, ${percent} %`,
  live: () => "Enregistrement en temps réel. Gardez cet onglet affiché jusqu'à la fin.",
  resumed: () => "L'enregistrement s'est mis en pause quand l'onglet a été masqué, puis a repris au même endroit",
};

function offer(stories: Story[], domain: Domain | null, count: number): Item[] {
  return stories.filter((x) => x.place && (!domain || x.domain === domain)).slice(0, OFFERED).map((story, i) => ({ story, on: i < count, title: story.title }));
}

export function Studio({ news: incoming, domain: initialDomain, mapStyle, onClose }: { news: NewsPayload; domain: Domain | null; mapStyle: MapStyle; onClose(): void }) {
  // Les actualités sont figées à l'ouverture : la sélection ne change pas pendant qu'on prépare la vidéo.
  const [news] = useState(incoming);
  const [format, setFormat] = useState<FormatId>("9:16");
  const [quality, setQuality] = useState<Quality>("1080p");
  const [seconds, setSeconds] = useState<Seconds>("7");
  const [style, setStyle] = useState<MapStyle>(mapStyle);
  const [domain, setDomain] = useState<Domain | null>(initialDomain);
  const [items, setItems] = useState(() => offer(news.stories, initialDomain, 5));
  const [recorded, setRecorded] = useState<Recorded>({ phase: "idle" });
  const [recordable, setRecordable] = useState(true);
  const dialog = useRef<HTMLDialogElement>(null);

  const chosen = useMemo(() => items.filter((i) => i.on).map((i) => ({ ...i.story, title: i.title.trim() || i.story.title })), [items]);
  const world = useMemo(() => news.stories.filter((x) => !domain || x.domain === domain), [news, domain]);
  const line = useMemo(() => timeline(chosen, { seconds: Number(seconds) }), [chosen, seconds]);
  const busy = recorded.phase === "recording" || recorded.phase === "saving";

  const stage = useStage({
    layout: LAYOUTS[format], scale: SCALE[quality], style, line, chosen, world,
    onSaved: (blob, extension) => {
      const name = fileName(Date.now(), format, extension);
      const url = URL.createObjectURL(blob);
      setRecorded({ phase: "done", url, name, size: blob.size });
      download(url, name);
    },
    onRecordError: (message) => setRecorded({ phase: "error", message }),
    onLive: () => setRecorded({ phase: "recording", mode: "live" }),
    onInterrupted: () => setRecorded({ phase: "recording", mode: "resumed" }),
    onFinishing: () => setRecorded({ phase: "saving" }),
  });

  useEffect(() => {
    setRecordable(canRecord() || typeof VideoEncoder !== "undefined");
    const el = dialog.current;
    el?.showModal();
    return () => el?.close();
  }, []);

  const doneUrl = recorded.phase === "done" ? recorded.url : null;
  useEffect(() => () => { if (doneUrl) URL.revokeObjectURL(doneUrl); }, [doneUrl]);

  const startRecording = useCallback(() => {
    if (busy || !recordable || !line.segments.length || stage.status !== "ready") return;
    setRecorded({ phase: "recording", mode: "frames" });
    void stage.startRecording();
  }, [busy, recordable, line, stage]);
  const cancelRecording = () => {
    stage.cancelRecording();
    setRecorded({ phase: "idle" });
  };

  const onKey = useEffectEvent((e: KeyboardEvent) => {
    e.stopPropagation();
    const target = e.target as HTMLElement;
    if (target.closest("textarea, select, [role=radiogroup]") || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === " ") {
      if (target.closest("button:focus-visible, input:focus-visible")) return;
      e.preventDefault();
      if (!busy) stage.toggle();
    } else if (e.key === "ArrowLeft" && !busy) stage.step(-1);
    else if (e.key === "ArrowRight" && !busy) stage.step(1);
    else if (e.key.toLowerCase() === "r") startRecording();
  });
  useEffect(() => {
    const el = dialog.current;
    const listener = (e: KeyboardEvent) => onKey(e);
    el?.addEventListener("keydown", listener);
    return () => el?.removeEventListener("keydown", listener);
  }, []);

  const pickDomain = (next: Domain | null) => {
    setDomain(next);
    setItems(offer(news.stories, next, Math.max(3, chosen.length)));
  };
  const update = (id: string, patch: Partial<Item>) => setItems((list) => list.map((i) => (i.story.id === id ? { ...i, ...patch } : i)));
  const move = (index: number, by: number) =>
    setItems((list) => {
      const next = [...list];
      const [moved] = next.splice(index, 1);
      next.splice(index + by, 0, moved!);
      return next;
    });

  const layout = LAYOUTS[format];
  const unplaced = world.filter((x) => !x.place).length;
  const countValue = COUNTS.find((c) => Number(c) === chosen.length && items.slice(0, chosen.length).every((i) => i.on)) ?? "";
  const percent = line.total ? (stage.time / line.total) * 100 : 0;

  return (
    <dialog
      ref={dialog}
      className={s.studio}
      aria-labelledby="studio-title"
      onCancel={(e) => {
        e.preventDefault();
        if (busy) cancelRecording();
        else onClose();
      }}
    >
      <header className={s.header}>
        <h2 id="studio-title">Studio vidéo</h2>
        <p className={s.meta}>{`${plural(chosen.length, "sujet")}, ${clock(line.total)}`}</p>
        <IconButton label="Fermer" shortcut="Échap" onClick={onClose} disabled={busy} className={s.close}>
          <X size={18} />
        </IconButton>
      </header>

      <section className={s.main} aria-label="Aperçu">
        <div className={s.stage} style={{ "--ratio": layout.width / layout.height } as React.CSSProperties}>
          <canvas ref={stage.canvasRef} className={s.canvas} role="img" aria-label={stage.caption} />
          {stage.status === "loading" && <p className={s.over}>Chargement de la carte…</p>}
          {stage.status === "error" && (
            <div className={s.over} role="alert">
              <p>La carte ne s&apos;affiche pas. Vérifiez la connexion et que l&apos;accélération graphique du navigateur est active.</p>
              <Button onClick={stage.retry}>Réessayer</Button>
            </div>
          )}
          {stage.status === "ready" && !line.segments.length && <p className={s.over}>{items.length ? "Cochez au moins un sujet pour composer la vidéo" : "Aucun sujet situé dans ce domaine. Choisissez un autre domaine."}</p>}
        </div>

        <div className={s.transport}>
          <div className={s.keys}>
            <IconButton label="Sujet précédent" shortcut="←" onClick={() => stage.step(-1)} disabled={busy || !line.segments.length}><CaretLeft size={18} /></IconButton>
            <IconButton label={stage.playing ? "Pause" : "Lecture"} shortcut="Espace" onClick={stage.toggle} disabled={busy || !line.segments.length}>
              {stage.playing ? <Pause size={18} /> : <Play size={18} />}
            </IconButton>
            <IconButton label="Sujet suivant" shortcut="→" onClick={() => stage.step(1)} disabled={busy || !line.segments.length}><CaretRight size={18} /></IconButton>
          </div>
          <p className={s.time}>{`${clock(stage.time)} / ${clock(line.total)}`}</p>
          <div className={s.track} aria-hidden><i style={{ transform: `scaleX(${percent / 100})` }} /></div>
          {busy ? (
            <Button onClick={cancelRecording} disabled={recorded.phase === "saving"}>{recorded.phase === "saving" ? "Finalisation…" : "Annuler"}</Button>
          ) : (
            <Button variant="primary" icon={<Record size={18} />} onClick={startRecording} disabled={!recordable || !line.segments.length || stage.status !== "ready"}>
              Enregistrer la vidéo
            </Button>
          )}
        </div>

        <div className={s.notice} role="status">
          {recorded.phase === "recording" && (
            <p className={s.progress}><i className={s.live} />{RECORDING[recorded.mode](Math.round(percent))}</p>
          )}
          {recorded.phase === "error" && <p>{recorded.message}</p>}
          {recorded.phase === "done" && (
            <>
              <p><Check size={16} />{`${recorded.name} enregistrée dans vos téléchargements, ${number(recorded.size / 1e6, 1)} Mo`}</p>
              <Button variant="ghost" icon={<DownloadSimple size={16} />} onClick={() => download(recorded.url, recorded.name)}>Télécharger à nouveau</Button>
            </>
          )}
          {recorded.phase === "idle" && !recordable && <p>Ce navigateur ne sait pas enregistrer une vidéo. Ouvrez Vigie dans Chrome ou Edge, ou filmez l&apos;aperçu avec l&apos;enregistreur d&apos;écran de votre appareil.</p>}
          {recorded.phase === "idle" && recordable && <p className={s.hints}><Kbd>Espace</Kbd> lecture <Kbd>←</Kbd><Kbd>→</Kbd> sujets <Kbd>R</Kbd> enregistrer</p>}
        </div>
      </section>

      <fieldset className={s.settings} disabled={busy}>
        <legend className="sr-only">Réglages de la vidéo</legend>
        <div className={s.field}><span>Format</span>
          <Segmented<FormatId> label="Format" value={format} onChange={setFormat} options={[{ value: "9:16", label: "9:16" }, { value: "16:9", label: "16:9" }, { value: "1:1", label: "1:1" }]} />
        </div>
        <div className={s.field}><span>Définition</span>
          <Segmented<Quality> label="Définition" value={quality} onChange={setQuality} options={(["1080p", "1440p", "4K"] as const).map((v) => ({ value: v, label: v }))} />
        </div>
        <div className={s.field}><span>Durée par sujet</span>
          <Segmented<Seconds> label="Durée par sujet" value={seconds} onChange={setSeconds} options={(["5", "7", "10"] as const).map((v) => ({ value: v, label: `${v} s` }))} />
        </div>
        <div className={s.field}><span>Carte</span>
          <Segmented<MapStyle> label="Style de carte" value={style} onChange={setStyle} options={[{ value: "nuit", label: "Nuit" }, { value: "satellite", label: "Satellite" }, { value: "atlas", label: "Atlas" }]} />
        </div>
        <label className={s.field}><span>Domaine</span>
          <select className={s.select} value={domain ?? ""} onChange={(e) => pickDomain((e.target.value || null) as Domain | null)}>
            <option value="">Tous les domaines</option>
            {DOMAINS.map((d) => <option key={d.id} value={d.id}>{d.label}</option>)}
          </select>
        </label>
        <div className={s.field}><span>Nombre de sujets</span>
          <Segmented<string> label="Nombre de sujets" value={countValue} onChange={(v) => setItems((list) => list.map((i, n) => ({ ...i, on: n < Number(v) })))} options={COUNTS.map((v) => ({ value: v, label: v }))} />
        </div>

        <h3 className={s.listTitle}>Sujets, dans l&apos;ordre de passage</h3>
        {unplaced > 0 && <p className={s.help}>{`${plural(unplaced, "sujet")} sans lieu précis ${unplaced > 1 ? "ne sont pas proposés" : "n'est pas proposé"}, faute de point sur la carte`}</p>}
        <ol className={s.list}>
          {items.map((item, i) => (
            <li key={item.story.id} className={item.on ? s.on : undefined}>
              <input type="checkbox" checked={item.on} onChange={(e) => update(item.story.id, { on: e.target.checked })} aria-label={`Inclure : ${item.title}`} />
              <div className={s.words}>
                <textarea rows={2} maxLength={200} value={item.title} onChange={(e) => update(item.story.id, { title: e.target.value.replace(/\n/g, " ") })} aria-label={`Titre affiché du sujet ${i + 1}`} disabled={!item.on} />
                <p><i style={{ background: DOMAIN[item.story.domain].color }} />{`${item.story.place!.name}, ${plural(item.story.media, "média")}`}</p>
              </div>
              <div className={s.order}>
                <IconButton label="Monter" onClick={() => move(i, -1)} disabled={i === 0}><CaretUp size={16} /></IconButton>
                <IconButton label="Descendre" onClick={() => move(i, 1)} disabled={i === items.length - 1}><CaretDown size={16} /></IconButton>
                {item.title !== item.story.title && (
                  <IconButton label="Rétablir le titre" onClick={() => update(item.story.id, { title: item.story.title })}><ArrowCounterClockwise size={16} /></IconButton>
                )}
              </div>
            </li>
          ))}
        </ol>
      </fieldset>
    </dialog>
  );
}
