"use client";
import { useEffect, useImperativeHandle, useMemo, useRef, useState, type CSSProperties, type ReactNode, type Ref } from "react";
import { EmptyState, LoadingGlobe } from "@/components/states";
import { Button } from "@/components/ui";
import type { Arc, GlobeEngineApi, Hit, MapStyle, Marker, Projection, Ring } from "@/globe/contract";
import { GlobeEngine } from "@/globe/engine";
import { coords } from "@/lib/format";
import s from "./Map.module.css";

export interface MapHandle { zoom(factor: number): void; home(): void; focus(lat: number, lon: number): void }

interface Props {
  ref?: Ref<MapHandle>;
  /** Faux quand la carte est cachée : plus rien n'est dessiné. */
  running: boolean;
  markers: Marker[]; arcs: Arc[]; rings: Ring[];
  colors: Map<string, string> | null;
  outline: string | null;
  activeId: string | null;
  /** Lieu du sujet ou du pays ouvert. `key` change = la carte s'y rend. */
  target: { key: string; lat: number; lon: number } | null;
  projection: Projection; mapStyle: MapStyle;
  inset: { top: number; right: number; bottom: number; left: number };
  labels: number;
  /** Mouvement réduit demandé par le système. */
  still: boolean;
  describe(hit: NonNullable<Hit>): { title: string; text?: string } | null;
  onPick(hit: NonNullable<Hit>): void;
  children?: ReactNode;
}

export function MapView(props: Props) {
  // Une nouvelle tentative repart d'un moteur neuf.
  const [attempt, setAttempt] = useState(0);
  return <Stage key={attempt} {...props} onRetry={() => setAttempt((n) => n + 1)} />;
}

function Stage(props: Props & { onRetry(): void }) {
  const { ref, running, markers, arcs, rings, colors, outline, target, projection, mapStyle, still, onRetry } = props;
  const host = useRef<HTMLDivElement>(null);
  const overlay = useRef<HTMLCanvasElement>(null);
  const readout = useRef<HTMLOutputElement>(null);
  const tip = useRef<HTMLDivElement>(null);
  const engine = useRef<GlobeEngineApi | null>(null);
  const latest = useRef(props);
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  const [hover, setHover] = useState<NonNullable<Hit> | null>(null);
  useEffect(() => {
    latest.current = props;
  });

  // Création du moteur, commandes et nettoyage.
  useEffect(() => {
    const el = host.current!;
    let alive = true;
    let e: GlobeEngineApi;
    try {
      e = new GlobeEngine();
    } catch {
      setState("failed");
      return;
    }
    engine.current = e;
    el.prepend(e.canvas);
    const detach = e.attachControls(el, {
      hover: (hit, x, y) => {
        setHover((old) => (JSON.stringify(old) === JSON.stringify(hit) ? old : hit));
        if (tip.current) tip.current.style.transform = `translate(${Math.max(8, Math.min(x + 16, el.clientWidth - 240))}px, ${Math.max(8, y - 12)}px)`;
      },
      click: (hit) => {
        if (hit) latest.current.onPick(hit);
      },
      interact: () => e.setAutoRotate(0),
    });
    e.ready.then(
      () => {
        if (!alive) return;
        const p = latest.current;
        e.setSize(el.clientWidth, el.clientHeight, 1, p.inset);
        e.setProjection(p.projection, false);
        const home = e.homeDistance(p.projection);
        if (p.still) e.setView({ lat: 22, lon: 15, distance: home, pitch: 0 });
        else {
          e.setView({ lat: 5, lon: -35, distance: home * 1.7, pitch: 0 });
          if (!p.target) {
            e.flyTo({ lat: 22, lon: 15, distance: home }, 2200);
            if (p.projection === "globe") e.setAutoRotate(2);
          }
        }
        setState("ready");
      },
      () => {
        if (alive) setState("failed");
      },
    );
    return () => {
      alive = false;
      detach();
      e.canvas.remove();
      e.dispose();
      engine.current = null;
    };
  }, []);

  const ready = state === "ready";
  useEffect(() => { if (ready) engine.current?.setMarkers(markers); }, [ready, markers]);
  useEffect(() => { if (ready) engine.current?.setArcs(arcs); }, [ready, arcs]);
  useEffect(() => { if (ready) engine.current?.setRings(rings); }, [ready, rings]);
  useEffect(() => { if (ready) engine.current?.setChoropleth(colors); }, [ready, colors]);
  useEffect(() => { if (ready) engine.current?.setOutline(outline); }, [ready, outline]);
  useEffect(() => { if (ready) engine.current?.setStyle(mapStyle); }, [ready, mapStyle]);

  useEffect(() => {
    const e = engine.current;
    if (!ready || !e || e.getProjection() === projection) return;
    e.setProjection(projection, !still);
    if (projection === "planisphere") e.setAutoRotate(0);
    const open = latest.current.target;
    const view = open ? focusView(e, open.lat, open.lon, projection) : { lat: projection === "globe" ? 22 : 12, distance: e.homeDistance(projection), pitch: 0 };
    if (still) e.setView(view);
    else e.flyTo(view, 1400);
  }, [ready, projection, still]);

  const key = target?.key ?? null;
  useEffect(() => {
    const t = latest.current.target;
    if (ready && engine.current && key && t) go(engine.current, t.lat, t.lon, latest.current);
  }, [ready, key]);

  useImperativeHandle(ref, (): MapHandle => ({
    zoom: (f) => engine.current?.zoomBy(f),
    home: () => {
      const e = engine.current;
      if (!e) return;
      const view = { distance: e.homeDistance(latest.current.projection), pitch: 0 };
      if (latest.current.still) e.setView(view);
      else e.flyTo(view, 900);
    },
    focus: (lat, lon) => {
      if (engine.current) go(engine.current, lat, lon, latest.current);
    },
  }), []);

  // Boucle de dessin : arrêtée quand la carte est cachée.
  useEffect(() => {
    if (!ready || !running) return;
    const e = engine.current!;
    const el = host.current!;
    const canvas = overlay.current!;
    const ctx = canvas.getContext("2d")!;
    const fontFamily = getComputedStyle(document.body).fontFamily;
    let width = 0;
    let height = 0;
    let ratio = 1;
    let right = latest.current.inset.right;
    let applied = "";
    let coord = "";
    let before = performance.now();
    let frame = 0;
    const measure = () => {
      width = el.clientWidth;
      height = el.clientHeight;
      ratio = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
    };
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    const draw = (t: number) => {
      frame = requestAnimationFrame(draw);
      const dt = Math.min(250, t - before);
      before = t;
      if (!width || !height) return;
      const p = latest.current;
      // Le panneau s'ouvre : la Terre glisse vers le centre de la place qui reste.
      const gap = p.inset.right - right;
      right = p.still || Math.abs(gap) < 0.5 ? p.inset.right : right + gap * (1 - Math.exp(-dt / 110));
      const size = [width, height, ratio, right.toFixed(1), p.inset.bottom].join();
      if (size !== applied) {
        applied = size;
        e.setSize(width, height, ratio, { ...p.inset, right });
      }
      e.render(dt);
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      ctx.clearRect(0, 0, width, height);
      e.drawOverlay(ctx, { labels: p.labels, scale: 1, fontFamily, activeId: p.activeId });
      const v = e.getView();
      const next = coords(v.lat, v.lon);
      if (next !== coord && readout.current) readout.current.textContent = coord = next;
    };
    frame = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(frame);
      watch.disconnect();
    };
  }, [ready, running]);

  const { describe } = props;
  const told = useMemo(() => (hover ? describe(hover) : null), [hover, describe]);

  return (
    <div className={s.stage} style={{ "--right": `${props.inset.right}px` } as CSSProperties}>
      <div ref={host} className={s.host} data-ready={ready || undefined} data-hit={told ? true : undefined} tabIndex={0} role="application" aria-label="Carte du monde. Flèches pour se déplacer, plus et moins pour zoomer. Les sujets sont aussi dans la liste.">
        <canvas ref={overlay} className={s.overlay} aria-hidden />
        <div ref={tip} className={s.tip} data-on={told ? true : undefined} aria-hidden>
          {told && <><strong>{told.title}</strong>{told.text && <span>{told.text}</span>}</>}
        </div>
      </div>
      <output ref={readout} className={s.coords} aria-label="Centre de la carte" aria-live="off" />
      {state === "loading" && <div className={s.state}><LoadingGlobe /></div>}
      {state === "failed" && (
        <div className={s.state}>
          <EmptyState mood="inquiete" title="La carte n'a pas pu s'afficher" text="Vérifiez la connexion et l'accélération matérielle (WebGL) du navigateur. La liste et le tableau restent utilisables." action={<Button onClick={onRetry}>Réessayer</Button>} />
        </div>
      )}
      {ready && props.children}
    </div>
  );
}

/** Vue rapprochée d'un lieu, inclinée sur le globe pour voir les faisceaux. */
const focusView = (e: GlobeEngineApi, lat: number, lon: number, p: Projection) => ({ lat, lon, distance: e.homeDistance(p) * 0.42, pitch: p === "globe" ? 22 : 0 });

function go(e: GlobeEngineApi, lat: number, lon: number, p: Props) {
  e.setAutoRotate(0);
  const view = focusView(e, lat, lon, p.projection);
  if (p.still) e.setView(view);
  else e.flyTo(view, 1500);
}
