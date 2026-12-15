import type { Marker, OverlayOptions, ScreenPoint } from "./contract";

interface Box { id: string; x: number; y: number; w: number; h: number }

/** Étiquettes des lieux, sans chevauchement. Chaque étiquette apparaît et disparaît en fondu, et ne change pas de côté sans raison. */
export class LabelLayer {
  private shown = new Map<string, { alpha: number; left: boolean }>();
  private boxes: Box[] = [];
  private lastDraw = 0;

  hit(x: number, y: number): string | null {
    return this.boxes.find((b) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h)?.id ?? null;
  }

  draw(
    ctx: CanvasRenderingContext2D, markers: Marker[], project: (m: Marker) => ScreenPoint, radius: (m: Marker) => number,
    o: OverlayOptions, inset: { top: number; right: number; bottom: number; left: number }, width: number, height: number,
  ) {
    const now = performance.now();
    const fade = Math.min(1, (now - this.lastDraw) / 180);
    this.lastDraw = now;
    const s = o.scale;
    const h = 24 * s;
    const pad = 8 * s;
    const nameFont = `500 ${13 * s}px ${o.fontFamily}`;
    const noteFont = `400 ${12 * s}px ${o.fontFamily}`;
    const placed: Box[] = [];
    const next = new Set<string>();

    // Une étiquette déjà visible garde la priorité sur une voisine à peine plus chaude : pas de clignotement.
    const rank = (m: Marker) => (m.id === o.activeId ? 10 : m.weight + (this.shown.get(m.id)?.alpha ? 0.12 : 0));
    const order = [...markers].sort((a, b) => rank(b) - rank(a)).slice(0, Math.max(40, o.labels * 4));
    const drawList: { m: Marker; p: ScreenPoint; box: Box; alpha: number; nameW: number }[] = [];

    for (const m of order) {
      const p = project(m);
      const known = this.shown.get(m.id);
      const active = m.id === o.activeId;
      const wanted = p.visible && (next.size < o.labels || active);
      if (!wanted && !known) continue;
      ctx.font = nameFont;
      const nameW = ctx.measureText(m.label).width;
      ctx.font = noteFont;
      const w = nameW + pad * 2 + (m.note ? ctx.measureText(m.note).width + 6 * s : 0);
      const gap = radius(m) + 6 * s;
      const at = (left: boolean): Box => ({ id: m.id, x: left ? p.x - gap - w : p.x + gap, y: p.y - h / 2, w, h });
      const free = (b: Box) =>
        b.x >= inset.left + 4 && b.x + b.w <= width - inset.right - 4 && b.y >= inset.top + 4 && b.y + b.h <= height - inset.bottom - 4 &&
        placed.every((q) => b.x > q.x + q.w + 4 * s || b.x + b.w + 4 * s < q.x || b.y > q.y + q.h + 4 * s || b.y + b.h + 4 * s < q.y);
      const first = known?.left ?? false;
      const left = free(at(first)) ? first : free(at(!first)) ? !first : null;
      const ok = wanted && (left !== null || active);
      const state = known ?? { alpha: 0, left: left ?? false };
      if (ok) {
        state.left = left ?? state.left;
        next.add(m.id);
        placed.push(at(state.left));
      }
      state.alpha += ((ok ? 1 : 0) - state.alpha) * fade;
      if (state.alpha < 0.02) {
        this.shown.delete(m.id);
        if (!ok) continue;
      }
      this.shown.set(m.id, state);
      drawList.push({ m, p, box: at(state.left), alpha: state.alpha, nameW });
    }
    for (const id of this.shown.keys()) if (!order.some((m) => m.id === id)) this.shown.delete(id);
    this.boxes = placed;

    ctx.save();
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";
    for (const { m, p, box, alpha, nameW } of drawList.reverse()) {
      ctx.globalAlpha = alpha;
      const active = m.id === o.activeId;
      if (active && p.visible) sight(ctx, p, radius(m) + 8 * s, s);
      ctx.fillStyle = active ? "#efeeeb" : "rgba(18,19,21,0.86)";
      ctx.beginPath();
      ctx.roundRect(box.x, box.y, box.w, box.h, 6 * s);
      ctx.fill();
      ctx.font = nameFont;
      ctx.fillStyle = active ? "#17181a" : "#ededed";
      ctx.fillText(m.label, box.x + pad, box.y + h / 2 + 0.5 * s);
      if (m.note) {
        ctx.font = noteFont;
        ctx.fillStyle = active ? "#4d4e53" : "#a9aaaf";
        ctx.fillText(m.note, box.x + pad + nameW + 6 * s, box.y + h / 2 + 0.5 * s);
      }
    }
    ctx.restore();
  }
}

/** Réticule de longue-vue autour du lieu choisi : quatre traits, rien d'autre. */
function sight(ctx: CanvasRenderingContext2D, p: ScreenPoint, r: number, s: number) {
  ctx.strokeStyle = "#e8c987";
  ctx.lineWidth = 2 * s;
  ctx.beginPath();
  for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
    ctx.moveTo(p.x + x * r, p.y + y * r);
    ctx.lineTo(p.x + x * (r + 8 * s), p.y + y * (r + 8 * s));
  }
  ctx.stroke();
  ctx.beginPath();
  ctx.lineWidth = 1 * s;
  ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
  ctx.stroke();
}
