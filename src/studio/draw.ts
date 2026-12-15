import type { GlobeEngineApi } from "@/globe/contract";
import { DOMAIN } from "@/lib/domains";
import { ago, coords, formatDay, plural } from "@/lib/format";
import type { Story } from "@/lib/types";
import { sourcesOf, type Moment, type Timeline } from "./timeline";

export type FormatId = "16:9" | "9:16" | "1:1";

/**
 * Mise en page de chaque format, en pixels pour une image « 1080p ».
 * En 9:16, les marges évitent les boutons et légendes de TikTok, Reels et Shorts.
 */
export interface Layout {
  width: number; height: number;
  left: number; right: number; top: number;
  /** Bas du bloc de texte. */
  bottom: number;
  /** Hauteur réservée au texte : la Terre se centre au-dessus. */
  textZone: number;
  title: number; minTitle: number; maxLines: number; headline: number; small: number;
}
export const LAYOUTS: Record<FormatId, Layout> = {
  "16:9": { width: 1920, height: 1080, left: 96, right: 480, top: 64, bottom: 80, textZone: 250, title: 64, minTitle: 44, maxLines: 3, headline: 112, small: 30 },
  "9:16": { width: 1080, height: 1920, left: 72, right: 140, top: 190, bottom: 400, textZone: 760, title: 66, minTitle: 48, maxLines: 5, headline: 124, small: 34 },
  "1:1": { width: 1080, height: 1080, left: 64, right: 64, top: 56, bottom: 64, textZone: 330, title: 56, minTitle: 40, maxLines: 4, headline: 96, small: 30 },
};

export interface Fonts { sans: string; mono: string }
export interface Scene {
  layout: Layout;
  fonts: Fonts;
  line: Timeline;
  moment: Moment;
  /** Sujets de la vidéo, titres déjà corrigés par l'utilisateur. */
  stories: Story[];
  now: number;
  flight: number;
}

const INK = "#f2f2f0";
const INK_2 = "rgba(242,242,240,0.78)";
const PLATE = "rgba(12,13,14,0.86)";

const clamp = (v: number) => Math.min(1, Math.max(0, v));
/** Même courbe que l'interface : départ vif, arrivée douce. */
const ease = (v: number) => 1 - (1 - clamp(v)) ** 4;

export function wrap(ctx: CanvasRenderingContext2D, text: string, width: number): string[] {
  const lines: string[] = [];
  let line = "";
  // L'espace avant « : ; ? ! » et dans « » ne se coupe pas.
  for (const word of text.replace(/'/g, "’").replace(/ ([:;?!»])/g, " $1").replace(/« /g, "« ").split(" ")) {
    const next = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(next).width > width) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

/** Resserre les lignes sans en ajouter : pas de mot seul en dernière ligne. */
function balance(ctx: CanvasRenderingContext2D, text: string, width: number, lines: string[]): string[] {
  let best = lines;
  for (let w = width - 20; w > width * 0.55; w -= 20) {
    const next = wrap(ctx, text, w);
    if (next.length > lines.length) break;
    best = next;
  }
  return best;
}

/** Titre entier, jamais coupé : la taille descend jusqu'à `minTitle`, puis les lignes s'ajoutent. */
function fitTitle(ctx: CanvasRenderingContext2D, text: string, l: Layout, family: string) {
  const width = l.width - l.left - l.right;
  for (let size = l.title; ; size -= 2) {
    ctx.font = `600 ${size}px ${family}`;
    const lines = wrap(ctx, text, width);
    if (lines.length <= l.maxLines || size <= l.minTitle) return { size, lines: balance(ctx, text, width, lines) };
  }
}

/** Ligne qui monte derrière un cache : le mouvement suit le sens de lecture. */
function risingLine(ctx: CanvasRenderingContext2D, text: string, x: number, baseline: number, size: number, p: number) {
  if (p <= 0) return;
  ctx.save();
  if (p < 1) {
    ctx.beginPath();
    ctx.rect(0, baseline - size * 1.02, 4000, size * 1.3);
    ctx.clip();
  }
  ctx.globalAlpha *= clamp(p * 2);
  ctx.fillText(text, x, baseline + (1 - ease(p)) * size);
  ctx.restore();
}

/** Voile neutre derrière le texte seulement, pour rester lisible sur tous les styles de carte. */
function scrim(ctx: CanvasRenderingContext2D, l: Layout, textTop: number, alpha: number) {
  const top = Math.max(0, textTop - 170);
  const g = ctx.createLinearGradient(0, top, 0, textTop + 40);
  g.addColorStop(0, "rgba(10,11,12,0)");
  g.addColorStop(1, `rgba(10,11,12,${0.84 * alpha})`);
  ctx.fillStyle = g;
  ctx.fillRect(0, top, l.width, l.height - top);
}

function wordmark(ctx: CanvasRenderingContext2D, s: Scene) {
  const { layout: l, fonts } = s;
  const head = ctx.createLinearGradient(0, 0, 0, l.top + 130);
  head.addColorStop(0, "rgba(10,11,12,0.72)");
  head.addColorStop(1, "rgba(10,11,12,0)");
  ctx.fillStyle = head;
  ctx.fillRect(0, 0, l.width, l.top + 130);

  // Un trait par sujet : on sait où on en est dans la vidéo.
  const count = s.stories.length;
  const right = l.width - l.left;
  const gap = 10;
  const w = (right - l.left - gap * (count - 1)) / count;
  for (let i = 0; i < count; i++) {
    const seg = s.line.segments[i + 1]!;
    const t = s.moment.segment.start + s.moment.local;
    const x = l.left + i * (w + gap);
    ctx.fillStyle = "rgba(242,242,240,0.28)";
    ctx.beginPath(); ctx.roundRect(x, l.top, w, 6, 3); ctx.fill();
    const p = clamp((t - seg.start) / seg.duration);
    if (p > 0) { ctx.fillStyle = INK; ctx.beginPath(); ctx.roundRect(x, l.top, Math.max(6, w * p), 6, 3); ctx.fill(); }
  }
  const y = l.top + 30 + l.small;
  ctx.fillStyle = INK;
  ctx.font = `600 ${l.small}px ${fonts.sans}`;
  ctx.fillText("Vigie", l.left, y);
  const { rank, kind } = s.moment.segment;
  ctx.textAlign = "right";
  ctx.fillStyle = INK_2;
  ctx.font = `500 ${l.small - 2}px ${fonts.mono}`;
  ctx.fillText(kind === "story" ? `${rank + 1}/${count}` : formatDay(s.now), right, y);
  ctx.textAlign = "left";
}

function headline(ctx: CanvasRenderingContext2D, s: Scene, lines: string[], sub: string[], delay: number) {
  const { layout: l, fonts } = s;
  const { local, segment } = s.moment;
  const out = segment.kind === "intro" ? 1 - clamp((local - segment.duration + 0.35) / 0.35) : 1;
  const lh = l.headline * 1.04;
  const subSize = l.small + 4;
  const subH = subSize * 1.4;
  const height = lines.length * lh + 24 + sub.length * subH;
  const top = l.height - l.bottom - height;
  ctx.save();
  ctx.globalAlpha = out;
  scrim(ctx, l, top, ease((local - delay + 0.3) / 0.5));
  ctx.fillStyle = INK;
  ctx.font = `600 ${l.headline}px ${fonts.sans}`;
  ctx.letterSpacing = `${-l.headline * 0.025}px`;
  lines.forEach((t, i) => risingLine(ctx, t, l.left - 4, top + lh * i + l.headline * 0.86, l.headline, (local - delay - i * 0.12) / 0.7));
  ctx.letterSpacing = "0px";
  ctx.font = `400 ${subSize}px ${fonts.sans}`;
  ctx.fillStyle = INK_2;
  sub.forEach((t, i) => risingLine(ctx, t, l.left, top + lines.length * lh + 24 + subH * i + subSize, subSize, (local - delay - 0.35 - i * 0.08) / 0.6));
  ctx.restore();
}

/** Repère du lieu : trait fin depuis le point exact, nom et position façon carte marine. */
function callout(ctx: CanvasRenderingContext2D, engine: GlobeEngineApi, s: Scene, story: Story, p: number) {
  const place = story.place!;
  const at = engine.project(place.lat, place.lon);
  if (!at.visible || p <= 0) return;
  const { layout: l, fonts } = s;
  const name = l.small + 8;
  const meta = l.small - 6;
  ctx.font = `600 ${name}px ${fonts.sans}`;
  const nameW = ctx.measureText(place.name).width;
  const position = coords(place.lat, place.lon);
  ctx.font = `400 ${meta}px ${fonts.mono}`;
  const w = Math.max(nameW, ctx.measureText(position).width) + 44;
  const h = name + meta + 46;
  const side = at.x + 70 + w < l.width - 40 ? 1 : -1;
  const x = side > 0 ? at.x + 70 : at.x - 70 - w;
  const y = at.y - 60 - h;
  const k = ease(p);
  ctx.save();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(at.x, at.y, 15, 0, Math.PI * 2 * k); ctx.stroke();
  const ex = side > 0 ? x : x + w;
  const sx = at.x + side * 11, sy = at.y - 11;
  ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx + (ex - sx) * k, sy + (y + h / 2 - sy) * k); ctx.stroke();
  ctx.globalAlpha = clamp((p - 0.35) * 2.5);
  ctx.fillStyle = PLATE;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 12); ctx.fill();
  ctx.fillStyle = INK;
  ctx.font = `600 ${name}px ${fonts.sans}`;
  ctx.fillText(place.name, x + 22, y + 16 + name * 0.86);
  ctx.fillStyle = INK_2;
  ctx.font = `400 ${meta}px ${fonts.mono}`;
  ctx.fillText(position, x + 22, y + h - 20);
  ctx.restore();
}

/** Nom des pays reliés par un arc, quand ils sont dans le cadre. */
function relatedLabels(ctx: CanvasRenderingContext2D, engine: GlobeEngineApi, s: Scene, story: Story, alpha: number, floor: number) {
  const { layout: l, fonts } = s;
  ctx.save();
  ctx.globalAlpha = clamp(alpha);
  ctx.font = `500 ${l.small - 4}px ${fonts.sans}`;
  for (const r of story.related) {
    const at = engine.project(r.lat, r.lon);
    const w = ctx.measureText(r.name).width + 28;
    if (!at.visible || at.x < 30 || at.x + w > l.width - 30 || at.y < l.top + 110 || at.y > floor - 60) continue;
    ctx.fillStyle = PLATE;
    ctx.beginPath(); ctx.roundRect(at.x + 14, at.y - 22, w, 44, 8); ctx.fill();
    ctx.fillStyle = INK;
    ctx.fillText(r.name, at.x + 28, at.y + (l.small - 4) * 0.34);
  }
  ctx.restore();
}

function storyText(ctx: CanvasRenderingContext2D, engine: GlobeEngineApi, s: Scene, story: Story) {
  const { layout: l, fonts } = s;
  const { local, segment } = s.moment;
  const out = 1 - clamp((local - segment.duration + 0.3) / 0.3);
  const { size, lines } = fitTitle(ctx, story.title, l, fonts.sans);
  const lh = size * 1.13;
  const top = l.height - l.bottom - (l.small + 26) - lines.length * lh - (l.small + 24);

  ctx.save();
  ctx.globalAlpha = out;
  scrim(ctx, l, top, ease((local - 0.35) / 0.5));
  relatedLabels(ctx, engine, s, story, (local - s.flight * 0.8) * 2 * out, top);
  callout(ctx, engine, s, story, (local - s.flight * 0.72) / 0.7);
  ctx.globalAlpha = out;

  const tag = clamp((local - 0.5) / 0.5);
  ctx.save();
  ctx.globalAlpha *= tag;
  ctx.fillStyle = DOMAIN[story.domain].color;
  ctx.beginPath(); ctx.arc(l.left + 11, top + l.small * 0.64, 11, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = INK;
  ctx.font = `500 ${l.small}px ${fonts.sans}`;
  ctx.fillText(DOMAIN[story.domain].label, l.left + 38, top + l.small);
  ctx.restore();

  ctx.fillStyle = INK;
  ctx.font = `600 ${size}px ${fonts.sans}`;
  ctx.letterSpacing = `${-size * 0.012}px`;
  const titleTop = top + l.small + 24;
  lines.forEach((t, i) => risingLine(ctx, t, l.left, titleTop + lh * i + size * 0.86, size, (local - 0.65 - i * 0.1) / 0.65));
  ctx.letterSpacing = "0px";

  ctx.fillStyle = INK_2;
  ctx.font = `400 ${l.small}px ${fonts.sans}`;
  ctx.globalAlpha = out * clamp((local - 0.95 - lines.length * 0.1) / 0.5);
  ctx.fillText(`${plural(story.media, "média")} · ${ago(story.lastAt, s.now)}`, l.left, titleTop + lines.length * lh + 26 + l.small * 0.8);
  ctx.restore();
}

/** Dessine les textes par-dessus la carte. Le contexte est déjà à l'échelle de la mise en page. */
export function drawScene(ctx: CanvasRenderingContext2D, engine: GlobeEngineApi, s: Scene) {
  const { layout: l, fonts, moment } = s;
  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "left";
  const sources = sourcesOf(s.stories);
  const facts = [`${plural(s.stories.length, "sujet")},`, plural(sources.length, "média")] as const;
  const [weekday, ...date] = formatDay(s.now).split(" ");
  if (moment.segment.kind === "story") storyText(ctx, engine, s, moment.segment.story!);
  else if (moment.segment.kind === "intro") headline(ctx, s, ["Le monde", ...splitHeadline(ctx, s, `ce ${weekday}`, date.join(" "))], [facts.join(" ")], 0.25);
  else {
    ctx.save();
    ctx.globalAlpha = clamp((moment.local - 1.7) / 0.5);
    engine.drawOverlay(ctx, { labels: new Set(s.stories.map((x) => `${x.place!.country}:${x.place!.name}`)).size, scale: l.width > l.height ? 1.8 : 2, fontFamily: fonts.sans });
    ctx.restore();
    ctx.font = `400 ${l.small + 4}px ${fonts.sans}`;
    const shown = sources.slice(0, 6);
    const credit = `Sources : ${shown.join(", ")}${sources.length > shown.length ? ` et ${plural(sources.length - shown.length, "autre")}` : ""}`;
    headline(ctx, s, splitHeadline(ctx, s, ...facts), wrap(ctx, credit, l.width - l.left - Math.min(l.right, 200)), 1.3);
  }
  wordmark(ctx, s);
}

/** Sur une ligne si elle tient, sinon coupée entre les deux groupes de mots. */
function splitHeadline(ctx: CanvasRenderingContext2D, s: Scene, a: string, b: string): string[] {
  ctx.save();
  ctx.font = `600 ${s.layout.headline}px ${s.fonts.sans}`;
  const fits = ctx.measureText(`${a} ${b}`).width < s.layout.width - s.layout.left * 2;
  ctx.restore();
  return fits ? [`${a} ${b}`] : [a, b];
}
