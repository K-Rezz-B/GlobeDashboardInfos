"use client";

import { useCallback, useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import type { GlobeEngineApi, MapStyle } from "@/globe/contract";
import { GlobeEngine } from "@/globe/engine";
import type { Story } from "@/lib/types";
import { direct, flightOf } from "./director";
import { drawScene, type Fonts, type Layout } from "./draw";
import { exportVideo } from "./exporter";
import { canRecord, record, type Recording } from "./recorder";
import { stateAt, type Segment, type Timeline } from "./timeline";

interface Options {
  layout: Layout;
  /** 1 = image 1080p. */
  scale: number;
  style: MapStyle;
  line: Timeline;
  chosen: Story[];
  world: Story[];
  onSaved(blob: Blob, extension: string): void;
  onRecordError(message: string): void;
  /** L'export passe en temps réel : l'onglet doit rester affiché. */
  onLive(): void;
  onInterrupted(): void;
  onFinishing(): void;
}

/** À l'arrêt, on dessine encore ce temps après un changement : fondus de style, arcs et faisceaux qui se lèvent. */
const SETTLE = 1200;

/** Instant représentatif d'un plan, quand on s'y arrête sans lire la vidéo. */
const still = (seg: Segment) => seg.start + (seg.kind === "story" ? Math.min(seg.duration - 0.5, flightOf(seg.duration) + 1.4) : seg.kind === "intro" ? 1.8 : 3.4);

function readFonts(): Fonts {
  const root = getComputedStyle(document.documentElement);
  const body = getComputedStyle(document.body);
  const read = (name: string, fallback: string) => {
    const v = (body.getPropertyValue(name) || root.getPropertyValue(name)).trim();
    return v ? `${v}, ${fallback}` : fallback;
  };
  return { sans: read("--font-sans", "system-ui, sans-serif"), mono: read("--font-mono", "ui-monospace, monospace") };
}

/** Image de la vidéo : moteur, horloge, dessin et enregistrement sur un seul canvas à la taille finale. */
export function useStage(options: Options) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engine = useRef<GlobeEngineApi | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [attempt, setAttempt] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [index, setIndex] = useState(0);
  const fonts = useRef<Fonts>({ sans: "system-ui, sans-serif", mono: "monospace" });
  /** État de lecture lu à chaque image, hors de React. `index` = plan déjà mis en scène. */
  const play = useRef({ t: 0, on: false, index: -1, cut: true, settle: SETTLE, now: 0 });
  const recording = useRef<Recording | null>(null);
  /** Export image par image en cours : il dessine lui-même, la boucle d'affichage se tait. */
  const job = useRef<AbortController | null>(null);

  const { layout, scale, style, line, chosen, world } = options;

  const setOn = useCallback((on: boolean) => {
    play.current.on = on;
    setPlaying(on);
  }, []);

  /** Place la lecture sur un plan ; à l'arrêt, montre son image posée au lieu d'un début de vol. */
  const goTo = useCallback((next: number, cut = false) => {
    const seg = options.line.segments[next];
    const p = play.current;
    if (!seg) return;
    p.index = -1;
    p.cut = cut;
    p.t = p.on ? seg.start : still(seg);
    p.settle = SETTLE;
    setTime(p.t);
    setIndex(next);
  }, [options.line]);

  const frame = (dt: number) => {
    const canvas = canvasRef.current;
    const g = engine.current;
    const ctx = canvas?.getContext("2d", { alpha: false });
    const p = play.current;
    if (!canvas || !g || !ctx) return;
    if (!p.on && p.settle <= 0) return;
    if (p.on) p.t += dt / 1000;
    const moment = stateAt(line, p.t);
    if (moment && moment.index !== p.index) {
      direct(g, moment.segment, chosen, world, !p.on ? "still" : p.cut ? "cut" : "fly");
      p.index = moment.index;
      p.cut = false;
      setIndex(moment.index);
    }
    g.render(dt);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = "#0c0d0e";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(g.canvas, 0, 0, canvas.width, canvas.height);
    if (moment) {
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      drawScene(ctx, g, { layout, fonts: fonts.current, line, moment, stories: chosen, now: p.now, flight: flightOf(moment.segment.duration) });
    }
    p.settle -= dt;
    if (moment?.done && p.on) {
      p.t = line.total;
      setTime(p.t);
      setOn(false);
      void finish();
    }
  };
  const tickFrame = useEffectEvent((dt: number) => { if (!job.current) frame(dt); });

  const finish = async () => {
    const rec = recording.current;
    if (!rec) return;
    options.onFinishing();
    // La dernière image doit avoir le temps d'entrer dans le fichier.
    await new Promise((r) => setTimeout(r, 250));
    recording.current = null;
    try {
      const { blob, extension } = await rec.finish();
      options.onSaved(blob, extension);
    } catch {
      options.onRecordError("La vidéo n'a pas pu être finalisée. Relancez l'enregistrement, en 1080p si le problème revient.");
    }
  };

  const autoplay = useEffectEvent(() => {
    play.current.now = Date.now();
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) goTo(0, true);
    else {
      play.current.cut = true;
      setOn(true);
    }
  });

  useEffect(() => {
    let alive = true;
    let raf = 0;
    let g: GlobeEngineApi;
    setStatus("loading");
    const fail = (e: unknown) => {
      if (!alive) return;
      console.error("Studio : carte indisponible", e);
      setStatus("error");
    };
    try {
      g = new GlobeEngine();
    } catch (e) {
      fail(e);
      return;
    }
    fonts.current = readFonts();
    const { sans, mono } = fonts.current;
    const loadFonts = Promise.all([`600 64px ${sans}`, `500 32px ${sans}`, `400 32px ${sans}`, `400 32px ${mono}`, `500 32px ${mono}`].map((f) => document.fonts.load(f, "Éà′"))).catch(() => []);
    Promise.all([g.ready, loadFonts]).then(() => {
      if (!alive) return;
      engine.current = g;
      play.current.index = -1;
      setStatus("ready");
      let last = performance.now();
      const tick = (now: number) => {
        raf = requestAnimationFrame(tick);
        // Machine trop lente : la vidéo s'allonge, mais textes et caméra restent ensemble.
        tickFrame(Math.min(now - last, 100));
        last = now;
      };
      raf = requestAnimationFrame(tick);
    }, fail);
    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      job.current?.abort();
      job.current = null;
      recording.current?.cancel();
      recording.current = null;
      engine.current = null;
      g.dispose();
    };
  }, [attempt]);

  // Taille et style : l'image entière est recalculée, la lecture continue au même plan.
  useEffect(() => {
    const canvas = canvasRef.current;
    const g = engine.current;
    if (status !== "ready" || !canvas || !g) return;
    canvas.width = Math.round(layout.width * scale);
    canvas.height = Math.round(layout.height * scale);
    g.setSize(layout.width, layout.height, scale, { top: layout.top + 60, right: 0, bottom: layout.textZone, left: 0 });
    play.current.index = -1;
    play.current.settle = SETTLE;
  }, [status, layout, scale]);
  useEffect(() => {
    if (status !== "ready") return;
    engine.current?.setStyle(style);
    play.current.settle = SETTLE;
  }, [status, style]);
  useEffect(() => { if (status === "ready") autoplay(); }, [status]);

  // Sélection ou durée modifiée : on reste sur le même sujet s'il est toujours là.
  const previous = useRef(line);
  useEffect(() => {
    const before = previous.current;
    previous.current = line;
    if (before === line) return;
    const p = play.current;
    const current = stateAt(before, p.t)?.segment;
    const same = line.segments.findIndex((x) => x.kind === current?.kind && x.story?.id === current?.story?.id);
    if (same >= 0 && p.on) {
      p.t = line.segments[same]!.start + Math.min(p.t - current!.start, line.segments[same]!.duration - 0.1);
      p.index = same;
    } else goTo(Math.max(0, same));
    p.settle = SETTLE;
  }, [line, goTo]);

  useEffect(() => {
    if (!playing) return;
    const id = setInterval(() => setTime(play.current.t), 200);
    return () => clearInterval(id);
  }, [playing]);

  // Onglet masqué : le navigateur ne dessine plus, donc la vidéo attend le retour.
  const onVisibility = useEffectEvent(() => {
    const rec = recording.current;
    if (!rec) return;
    if (document.hidden) rec.pause();
    else {
      rec.resume();
      options.onInterrupted();
    }
  });
  useEffect(() => {
    const listener = () => onVisibility();
    document.addEventListener("visibilitychange", listener);
    return () => document.removeEventListener("visibilitychange", listener);
  }, []);

  const restart = () => {
    Object.assign(play.current, { t: 0, index: -1, cut: true, now: Date.now() });
    setTime(0);
    setOn(true);
  };
  const toggle = () => {
    if (status !== "ready" || !line.segments.length) return;
    if (play.current.on) setOn(false);
    else if (play.current.t >= line.total) restart();
    else setOn(true);
  };
  const step = (by: number) => {
    const at = stateAt(line, play.current.t);
    if (at) goTo(Math.min(line.segments.length - 1, Math.max(0, at.index + by)));
  };
  const startRecording = async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const control = new AbortController();
    job.current = control;
    restart();
    const bitrate = 20e6 * Math.min(3, scale * scale);
    try {
      const blob = await exportVideo({ canvas, fps: scale > 1.5 ? 30 : 60, bitrate, seconds: line.total, draw: frame, signal: control.signal });
      if (control.signal.aborted) return;
      job.current = null;
      if (blob) {
        setOn(false);
        setTime(line.total);
        options.onSaved(blob, "mp4");
      } else recordLive(canvas, bitrate);
    } catch (e) {
      if (control.signal.aborted) return;
      console.error("Studio : export interrompu", e);
      job.current = null;
      recordLive(canvas, bitrate);
    }
  };
  /** Secours en temps réel, pour les navigateurs sans encodeur WebCodecs. */
  const recordLive = (canvas: HTMLCanvasElement, bitrate: number) => {
    restart();
    frame(0);
    try {
      if (!canRecord()) throw new Error("MediaRecorder absent");
      recording.current = record(canvas, bitrate, (message) => {
        recording.current = null;
        setOn(false);
        options.onRecordError(message);
      });
      options.onLive();
    } catch {
      setOn(false);
      options.onRecordError("Ce navigateur n'arrive pas à créer la vidéo. Essayez en 1080p, ou dans Chrome ou Edge.");
    }
  };
  const cancelRecording = () => {
    job.current?.abort();
    job.current = null;
    recording.current?.cancel();
    recording.current = null;
    setOn(false);
  };

  const segment = line.segments[index];
  const caption = useMemo(
    () => (segment?.story ? `${segment.story.place!.name} : ${segment.story.title}` : segment?.kind === "outro" ? "Planisphère de tous les sujets" : "Aperçu de la vidéo, globe en rotation"),
    [segment],
  );

  return { canvasRef, status, playing, time, caption, toggle, step, startRecording, cancelRecording, retry: () => setAttempt((n) => n + 1) };
}
