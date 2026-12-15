"use client";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { EmptyState, LoadingGlobe, OfflineBanner } from "@/components/states";
import { Button } from "@/components/ui";
import { Board } from "@/components/Board";
import type { Hit, MapStyle, Projection, Ring } from "@/globe/contract";
import { placeId, toArcs, toMarkers } from "@/globe/markers";
import { isDomain } from "@/lib/domains";
import { ago, number, plural } from "@/lib/format";
import { COUNTRY } from "@/lib/gazetteer";
import { buildLayer, isLayer, LAYERS, type LayerId } from "@/lib/layers";
import type { Hazard, IndicatorsPayload, NewsPayload, Story } from "@/lib/types";
import { useJson } from "@/lib/use-json";
import { useNow, usePhone, useReducedMotion } from "@/lib/use-media";
import { useUrl } from "@/lib/use-url";
import { CountryPanel, FIGURES } from "./CountryPanel";
import { Header, type ViewName } from "./Header";
import { MapControls } from "./MapControls";
import { MapView, type MapHandle } from "./MapView";
import { MarketTicker } from "./MarketTicker";
import { DomainNav, StoryList } from "./Sidebar";
import { StoryPanel } from "./StoryPanel";
import s from "./App.module.css";
import map from "./Map.module.css";

const Studio = dynamic(() => import("@/studio/Studio").then((m) => m.Studio), { ssr: false, loading: () => <div className={s.studio}><LoadingGlobe /></div> });

const NO_STORIES: Story[] = [];
const PANEL = 360;
const HAZARD: Record<Hazard["kind"], { label: string; color: string }> = {
  seisme: { label: "Séisme", color: "#ededed" },
  cyclone: { label: "Cyclone", color: "#7cc4f2" },
  incendie: { label: "Incendie", color: "#f08a4b" },
  volcan: { label: "Volcan", color: "#e5646a" },
};

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

/** Rayon en pixels. La mesure change de sens selon le type : magnitude, vent en km/h, surface en hectares. */
function ringSize({ kind, magnitude: m }: Hazard): number {
  if (m === null) return 8;
  if (kind === "seisme") return clamp(4 + (m - 4.5) * 5, 4, 20);
  if (kind === "cyclone") return clamp(m / 12, 8, 20);
  return clamp(Math.sqrt(m) / 12, 6, 16);
}

function strength({ kind, magnitude: m }: Hazard): string | null {
  if (m === null) return null;
  if (kind === "seisme") return `magnitude ${number(m, 1)}`;
  return kind === "cyclone" ? `vents de ${number(m)} km/h` : `${number(m)} hectares`;
}

export function App({ initial }: { initial: NewsPayload | null }) {
  const [url, setUrl] = useUrl();
  const phone = usePhone();
  const still = useReducedMotion();
  const { data: news, error, loading, reload } = useJson<NewsPayload>("/api/news", { initial, initialAt: initial?.at, every: 300_000 });
  const now = useNow(news?.at ?? 0);
  const [toast, setToast] = useState<{ id: number; text: string } | null>(null);
  const [hazardsOn, setHazardsOn] = useState(false);
  const mapRef = useRef<MapHandle>(null);
  const list = useRef<HTMLOListElement>(null);

  const vue = url.get("vue");
  const studio = vue === "video";
  const view: ViewName = vue === "tableau" ? "tableau" : "carte";
  const domainParam = url.get("domaine");
  const domain = isDomain(domainParam) ? domainParam : null;
  const projection: Projection = url.get("projection") === "planisphere" ? "planisphere" : "globe";
  const styleParam = url.get("style");
  const mapStyle: MapStyle = styleParam === "satellite" || styleParam === "atlas" ? styleParam : "nuit";
  const layerParam = url.get("couche");
  const layer: LayerId = isLayer(layerParam) ? layerParam : "aucune";
  const storyId = url.get("sujet");
  const countryParam = url.get("pays");
  const country = !storyId && countryParam && COUNTRY.has(countryParam) ? countryParam : null;

  const stories = news?.stories ?? NO_STORIES;
  const shown = useMemo(() => (domain ? stories.filter((x) => x.domain === domain) : stories), [stories, domain]);

  // Un sujet ouvert reste lisible même si une relecture l'a renommé ou sorti de la liste.
  const kept = useRef<Story | null>(null);
  const story = useMemo(() => {
    if (!storyId) return null;
    const found = stories.find((x) => x.id === storyId);
    if (found) kept.current = found;
    return found ?? (kept.current?.id === storyId ? kept.current : null);
  }, [stories, storyId]);

  const indicatorsNeeded = !!country || (layer !== "aucune" && layer !== "actualite");
  const indicators = useJson<IndicatorsPayload>("/api/indicators", { enabled: indicatorsNeeded });
  const hazards = useJson<{ at: number; hazards: Hazard[] }>("/api/hazards", { enabled: hazardsOn, every: 900_000 });

  const say = useCallback((text: string) => setToast({ id: Date.now(), text }), []);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4200);
    return () => clearTimeout(t);
  }, [toast]);

  const panelOpen = !!storyId || !!country;
  const openStory = useCallback((x: Story, push = true) => setUrl({ sujet: x.id, pays: null }, push), [setUrl]);
  const openCountry = useCallback((a2: string) => setUrl({ pays: a2, sujet: null }, true), [setUrl]);
  const closePanel = useCallback(() => setUrl({ sujet: null, pays: null }, true), [setUrl]);
  const setView = useCallback((v: ViewName | "video") => setUrl({ vue: v === "carte" ? null : v }, true), [setUrl]);
  // Quitter le mode vidéo ramène à la vue d'où il a été ouvert.
  const cameFrom = useRef<ViewName>("carte");
  const openStudio = () => {
    cameFrom.current = view;
    setView("video");
  };
  const setProjection = useCallback((p: Projection) => setUrl({ projection: p === "globe" ? null : p }), [setUrl]);

  const refresh = async () => {
    const before = new Set(stories.map((x) => x.id));
    const next = await reload();
    if (!next) say("Les flux n'ont pas répondu. Les sujets déjà lus restent affichés.");
    else {
      const fresh = next.stories.filter((x) => !before.has(x.id)).length;
      say(fresh ? `À jour : ${plural(fresh, "nouveau sujet", "nouveaux sujets")}` : "À jour : aucun nouveau sujet");
    }
  };

  // Données de la carte.
  const markers = useMemo(() => toMarkers(shown), [shown]);
  const arcs = useMemo(() => (story ? toArcs([story]) : toArcs(shown, 16)), [story, shown]);
  const hazardList = hazardsOn ? hazards.data?.hazards : undefined;
  const rings = useMemo<Ring[]>(() => (hazardList ?? []).map((h) => ({ id: h.id, lat: h.lat, lon: h.lon, color: HAZARD[h.kind].color, size: ringSize(h) })), [hazardList]);
  const tint = useMemo(() => buildLayer(layer, { indicators: indicators.data, stories: shown }), [layer, indicators.data, shown]);
  const target = useMemo(() => {
    if (story?.place) return { key: story.id, lat: story.place.lat, lon: story.place.lon };
    const c = country ? COUNTRY.get(country) : null;
    return c ? { key: c.a2, lat: c.lat, lon: c.lon } : null;
  }, [story, country]);
  const inset = useMemo(() => (phone ? { top: 8, right: 0, bottom: 56, left: 0 } : { top: 16, right: panelOpen ? PANEL : 0, bottom: 64, left: 0 }), [phone, panelOpen]);

  const describe = useCallback((hit: NonNullable<Hit>) => {
    if (hit.kind === "ring") {
      const h = hazardList?.find((x) => x.id === hit.id);
      return h ? { title: h.title, text: [HAZARD[h.kind].label, strength(h), ago(h.at, now)].filter(Boolean).join(" · ") } : null;
    }
    if (hit.kind === "marker") {
      const here = shown.filter((x) => placeId(x) === hit.id);
      return here[0] ? { title: here[0].place!.name, text: here.length > 1 ? `${here.length} sujets, dont : ${here[0].title}` : here[0].title } : null;
    }
    if (!("a2" in hit)) return null;
    const c = COUNTRY.get(hit.a2);
    if (!c) return null;
    const figure = FIGURES.find((f) => f.id === layer);
    const value = figure && indicators.data?.[figure.id]?.[c.a3];
    const n = shown.reduce((k, x) => k + (x.place?.country === hit.a2 ? 1 : 0), 0);
    return { title: c.name, text: figure ? (value ? `${figure.label} : ${figure.show(value[0])} (${value[1]})` : "Pas de chiffre publié") : n ? plural(n, "sujet") : undefined };
  }, [hazardList, shown, layer, indicators.data, now]);

  const pick = useCallback((hit: NonNullable<Hit>) => {
    if (hit.kind === "country") openCountry(hit.a2);
    else if (hit.kind === "marker") {
      const first = shown.find((x) => placeId(x) === hit.id);
      if (first) openStory(first);
    } else {
      const told = describe(hit);
      if (told) say(`${told.title} · ${told.text}`);
    }
  }, [shown, openCountry, openStory, describe, say]);

  const toggleHazards = async (on: boolean) => {
    setHazardsOn(on);
    if (on && !hazards.data && !(await hazards.reload())) {
      setHazardsOn(false);
      say("Les relevés de séismes et de catastrophes n'ont pas répondu. Réessayez dans un instant.");
    }
  };

  const indicatorFailed = indicators.error && !indicators.data;
  useEffect(() => {
    if (!indicatorFailed || layer === "aucune" || layer === "actualite") return;
    say("Les chiffres de la Banque mondiale n'ont pas répondu. La couche a été retirée.");
    setUrl({ couche: null });
  }, [indicatorFailed, layer, say, setUrl]);

  const locate = () => {
    if (view === "tableau") setView("carte");
    if (target) mapRef.current?.focus(target.lat, target.lon);
    // Au téléphone, le panneau couvre la carte.
    if (phone) closePanel();
  };
  const step = (delta: number) => {
    if (!shown.length) return;
    const rows = [...(list.current?.querySelectorAll<HTMLButtonElement>("button") ?? [])];
    const focused = rows.indexOf(document.activeElement as HTMLButtonElement);
    const at = storyId ? shown.findIndex((x) => x.id === storyId) : focused;
    const next = Math.min(shown.length - 1, Math.max(0, at + delta));
    if (panelOpen) {
      openStory(shown[next]!, false);
      rows[next]?.scrollIntoView({ block: "nearest", behavior: still ? "auto" : "smooth" });
    } else rows[Math.min(next, rows.length - 1)]?.focus();
  };

  const keys = useRef<(e: KeyboardEvent) => void>(() => {});
  useEffect(() => {
    keys.current = (e) => {
      const el = e.target as HTMLElement;
      if (studio || e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented || el.closest("input, textarea, select")) return;
      const onMap = !!el.closest('[role="application"]');
      const arrows = !onMap && !el.closest('[role="radiogroup"]') && view === "carte";
      const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      if (k === "Escape" && panelOpen) closePanel();
      else if (k === "j" || (arrows && k === "ArrowDown")) step(1);
      else if (k === "k" || (arrows && k === "ArrowUp")) step(-1);
      else if (k === "v" && news) openStudio();
      else if (k === "t") setView(view === "tableau" ? "carte" : "tableau");
      else if (view === "carte" && k === "g") setProjection(projection === "globe" ? "planisphere" : "globe");
      else if (view === "carte" && !onMap && (k === "+" || k === "=")) mapRef.current?.zoom(0.7);
      else if (view === "carte" && !onMap && (k === "-" || k === "−")) mapRef.current?.zoom(1 / 0.7);
      else if (view === "carte" && k === "0") mapRef.current?.home();
      else return;
      e.preventDefault();
    };
  });
  useEffect(() => {
    const on = (e: KeyboardEvent) => keys.current(e);
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, []);

  const locateLabel = view === "tableau" || phone ? "Voir sur la carte" : "Recentrer";
  const noNews = !news && (error ? (
    <EmptyState mood="inquiete" title="Aucun média ne répond" text="Les flux d'actualité sont injoignables pour l'instant. Vérifiez votre connexion, puis réessayez." action={<Button onClick={() => void refresh()} disabled={loading}>{loading ? "Lecture des flux…" : "Réessayer"}</Button>} />
  ) : (
    <EmptyState mood="cherche" title="Lecture des flux…" text="Vigie interroge les médias. Quelques secondes suffisent." />
  ));

  return (
    <div className={s.app}>
      <OfflineBanner />
      <div className={s.shell} inert={studio}>
        <Header view={view} news={news} loading={loading} failed={error} onView={setView} onRefresh={() => void refresh()} onVideo={openStudio} />
        <main className={s.main} data-view={view}>
          <div className={s.carte} inert={view !== "carte"}>
            <aside className={s.side} aria-label="Sujets du moment">
              <DomainNav stories={stories} domain={domain} onDomain={(d) => setUrl({ domaine: d })} layout={phone ? "row" : "column"} />
              <div className={s.scroll}>
                {noNews || <StoryList key={domain ?? "tous"} stories={shown} domain={domain} now={now} activeId={storyId} listRef={list} onOpen={openStory} onReset={() => setUrl({ domaine: null })} />}
              </div>
            </aside>
            <section className={s.map} aria-label="Carte">
              <MapView
                ref={mapRef} running={view === "carte" && !studio} markers={markers} arcs={arcs} rings={rings} colors={tint?.colors ?? null}
                outline={country ?? story?.place?.country ?? null} activeId={story ? placeId(story) : null} target={target}
                projection={projection} mapStyle={mapStyle} inset={inset} labels={phone ? 5 : 12} still={still} describe={describe} onPick={pick}
              >
                {tint && (
                  <aside className={map.legend} aria-label="Légende">
                    <h2>{LAYERS.find((l) => l.id === layer)?.label}{LAYERS.find((l) => l.id === layer)?.unit && `, ${LAYERS.find((l) => l.id === layer)!.unit}`}</h2>
                    <ul>{tint.legend.map((l) => <li key={l.label}><i style={{ background: l.color }} />{l.label}</li>)}</ul>
                    <p>{tint.note}</p>
                  </aside>
                )}
                <MapControls
                  projection={projection} mapStyle={mapStyle} layer={layer} hazards={hazardsOn} hazardsBusy={hazardsOn && hazards.loading && !hazards.data}
                  onProjection={setProjection} onStyle={(v) => setUrl({ style: v === "nuit" ? null : v })} onLayer={(v) => setUrl({ couche: v === "aucune" ? null : v })}
                  onHazards={(on) => void toggleHazards(on)} onZoom={(f) => mapRef.current?.zoom(f)} onHome={() => mapRef.current?.home()}
                />
              </MapView>
            </section>
          </div>
          {view === "tableau" && (
            <div className={s.board}>
              <DomainNav stories={stories} domain={domain} onDomain={(d) => setUrl({ domaine: d })} layout="row" />
              <div className={s.scroll}>{noNews || <Board stories={stories} now={now} domain={domain} onOpen={openStory} />}</div>
            </div>
          )}
          {storyId && news && <StoryPanel story={story} stories={stories} now={now} locateLabel={locateLabel} onLocate={locate} onOpen={openStory} onCountry={openCountry} onClose={closePanel} />}
          {country && <CountryPanel a2={country} stories={stories} now={now} indicators={indicators.data} failed={indicatorFailed} locateLabel={locateLabel} onRetry={() => void indicators.reload()} onLocate={locate} onOpen={openStory} onClose={closePanel} />}
        </main>
        <MarketTicker />
      </div>
      <div className={s.toasts} role="status">{toast && <p key={toast.id}>{toast.text}</p>}</div>
      {studio && news && <Studio news={news} domain={domain} mapStyle={mapStyle} onClose={() => setView(cameFrom.current)} />}
    </div>
  );
}
