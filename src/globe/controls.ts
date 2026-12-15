import type { GlobeEngineApi, Hit } from "./contract";

type Callbacks = Parameters<GlobeEngineApi["attachControls"]>[1];
interface Internals { drag(active: boolean): void; fling(vx: number, vy: number): void; zoomNow(factor: number): void }

const KEYS: Record<string, [number, number]> = { ArrowLeft: [80, 0], ArrowRight: [-80, 0], ArrowUp: [0, 80], ArrowDown: [0, -80] };

/** Glisser avec élan, pincer, molette, double-clic et flèches. Un clic n'est un clic que si le pointeur n'a pas bougé. */
export function attachControls(engine: GlobeEngineApi, el: HTMLElement, on: Callbacks, inner: Internals): () => void {
  const pointers = new Map<number, { x: number; y: number }>();
  let travel = 0;
  let last = { t: 0, vx: 0, vy: 0 };
  let pinch = 0;
  let hoverFrame = 0;
  const abort = new AbortController();
  const local = (e: MouseEvent) => {
    const r = el.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const gap = () => {
    const [a, b] = [...pointers.values()];
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  };
  const cursor = (hit: Hit) => { el.style.cursor = hit ? "pointer" : "grab"; };

  const down = (e: PointerEvent) => {
    if (e.button !== 0) return;
    el.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, local(e));
    if (pointers.size === 1) travel = 0;
    pinch = gap();
    last = { t: e.timeStamp, vx: 0, vy: 0 };
    inner.drag(true);
    on.interact?.();
  };

  const move = (e: PointerEvent) => {
    const p = local(e);
    const prev = pointers.get(e.pointerId);
    if (!prev) {
      if (e.pointerType === "touch" || !on.hover) return;
      cancelAnimationFrame(hoverFrame);
      hoverFrame = requestAnimationFrame(() => {
        const hit = engine.pick(p.x, p.y);
        cursor(hit);
        on.hover?.(hit, p.x, p.y);
      });
      return;
    }
    const dx = (p.x - prev.x) / pointers.size;
    const dy = (p.y - prev.y) / pointers.size;
    pointers.set(e.pointerId, p);
    travel += Math.abs(dx) + Math.abs(dy);
    if (travel < 4) return;
    el.style.cursor = "grabbing";
    on.hover?.(null, p.x, p.y);
    engine.panBy(dx, dy);
    const dt = Math.max(1, e.timeStamp - last.t);
    last = { t: e.timeStamp, vx: last.vx * 0.6 + (dx / dt) * 0.4, vy: last.vy * 0.6 + (dy / dt) * 0.4 };
    if (pointers.size === 2) {
      const now = gap();
      if (pinch && now) inner.zoomNow(pinch / now);
      pinch = now;
    }
  };

  const up = (e: PointerEvent) => {
    if (!pointers.delete(e.pointerId)) return;
    pinch = gap();
    if (pointers.size) return;
    inner.drag(false);
    const p = local(e);
    if (travel < 4 && e.type === "pointerup") {
      const hit = engine.pick(p.x, p.y);
      cursor(hit);
      on.click?.(hit);
    } else if (e.timeStamp - last.t < 60 && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
      inner.fling(last.vx, last.vy);
    }
    if (travel >= 4) el.style.cursor = "grab";
  };

  const opts = { signal: abort.signal };
  el.style.touchAction = "none";
  el.style.cursor = "grab";
  el.addEventListener("pointerdown", down, opts);
  el.addEventListener("pointermove", move, opts);
  el.addEventListener("pointerup", up, opts);
  el.addEventListener("pointercancel", up, opts);
  el.addEventListener("pointerleave", () => { cancelAnimationFrame(hoverFrame); on.hover?.(null, 0, 0); }, opts);
  el.addEventListener("dblclick", (e) => {
    const p = local(e);
    const geo = engine.unproject(p.x, p.y);
    if (geo) engine.flyTo({ ...geo, distance: engine.getView().distance * 0.5 }, 700);
  }, opts);
  el.addEventListener("wheel", (e) => {
    e.preventDefault();
    on.interact?.();
    inner.zoomNow(Math.exp(Math.max(-120, Math.min(120, e.deltaMode ? e.deltaY * 30 : e.deltaY)) * 0.0016));
  }, { ...opts, passive: false });
  el.addEventListener("keydown", (e) => {
    if (e.target !== el || e.ctrlKey || e.metaKey || e.altKey) return;
    const pan = KEYS[e.key];
    if (!pan) return;
    e.preventDefault();
    e.stopPropagation();
    on.interact?.();
    engine.panBy(...pan);
  }, opts);
  return () => {
    cancelAnimationFrame(hoverFrame);
    abort.abort();
  };
}
