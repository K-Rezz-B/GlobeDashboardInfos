import {
  BufferAttribute, BufferGeometry, CanvasTexture, Color, DataTexture, DoubleSide, InstancedBufferAttribute, InstancedBufferGeometry,
  LinearFilter, LinearMipmapLinearFilter, Mesh, NoColorSpace, PerspectiveCamera, RepeatWrapping, RGBAFormat, Scene, ShaderMaterial,
  type Texture, TextureLoader, Vector2, Vector3, WebGLRenderer,
} from "three";
import type { Position } from "geojson";
import { type Atlas, countryAt, drawChoropleth, drawMask, loadAtlas, outlineOf } from "./atlas";
import type { Arc, GlobeEngineApi, Hit, MapStyle, Marker, OverlayOptions, Projection, Ring, ScreenPoint, View } from "./contract";
import { attachControls } from "./controls";
import { LabelLayer } from "./labels";
import { type Center, FLAT, fromRay, greatCircle, RAD, stretch, subsolar, toWorld, unstretch, wrap } from "./projection";
import { AIR_FRAG, EARTH_FRAG, EARTH_VERT, LINE_FRAG, LINE_VERT, POINT_FRAG, POINT_VERT } from "./shaders";

const FOV = 28;
const TAN = Math.tan((FOV / 2) * RAD);
const MIN_DISTANCE = 0.16;
/** Même altitude que les points du shader. */
const POINT_ALT = 0.002;
const BACKGROUND = "#0c0d0e";
const OUTLINE = "#e8c987";
const STYLES: MapStyle[] = ["nuit", "satellite", "atlas"];
/** Latitudes montrées par défaut à plat : l'Antarctique dépasse. */
const FLAT_SOUTH = -58 * RAD;
const FLAT_NORTH = 82 * RAD;

const ease = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

type Inset = { top: number; right: number; bottom: number; left: number };
interface Flight { from: Required<View>; to: Required<View>; hump: number; t: number; ms: number }

export class GlobeEngine implements GlobeEngineApi {
  readonly ready: Promise<void>;
  readonly canvas: HTMLCanvasElement;
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(FOV, 1, 0.01, 50);
  private readonly loader = new TextureLoader();
  private readonly labels = new LabelLayer();
  private readonly detail: number;
  private readonly shared = { uC: { value: 1 }, uCenter: { value: new Vector2() }, uSize: { value: new Vector2(1, 1) }, uScale: { value: 1 } };
  private readonly earth: ShaderMaterial;
  private readonly borderLines: ShaderMaterial[] = [];
  private atlas: Atlas | null = null;
  private w = 1;
  private h = 1;
  private inset: Inset = { top: 0, right: 0, bottom: 0, left: 0 };
  private view: Required<View> = { lat: 22, lon: 12, distance: 4.4, pitch: 0 };
  private velocity = { x: 0, y: 0 };
  private flight: Flight | null = null;
  private projection: Projection = "globe";
  private unroll: { from: number; to: number; t: number } | null = null;
  private style: MapStyle = "nuit";
  private spin = 0;
  private dragging = false;
  private choroTarget = 0;
  private outlined: string | null = null;
  private markers: Marker[] = [];
  private rings: Ring[] = [];
  private layers = new Map<string, { mesh: Mesh; material: ShaderMaterial; age: number; ms: number }>();
  private disposed = false;

  constructor() {
    this.renderer = new WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    this.renderer.setClearColor(BACKGROUND);
    this.canvas = this.renderer.domElement;
    this.detail = Math.min(this.renderer.capabilities.maxTextureSize, matchMedia("(pointer: coarse)").matches ? 2048 : 4096);

    const blank = new DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1, RGBAFormat);
    blank.needsUpdate = true;
    this.earth = new ShaderMaterial({
      vertexShader: EARTH_VERT, fragmentShader: EARTH_FRAG, side: DoubleSide,
      uniforms: {
        ...this.shared, uAlt: { value: 0 }, uStyle: { value: new Vector3(1, 0, 0) }, uSun: { value: new Vector2() }, uChoro: { value: 0 },
        tRelief: { value: blank }, tNight: { value: blank }, tDay: { value: blank }, tMask: { value: blank }, tChoro: { value: blank },
      },
    });
    const sphere = earthGeometry();
    const air = new ShaderMaterial({ vertexShader: EARTH_VERT, fragmentShader: AIR_FRAG, side: DoubleSide, transparent: true, depthWrite: false, uniforms: { ...this.shared, uAlt: { value: 0.05 } } });
    const airMesh = new Mesh(sphere, air);
    airMesh.renderOrder = -1;
    this.scene.add(airMesh, new Mesh(sphere, this.earth));
    for (const child of this.scene.children) child.frustumCulled = false;
    this.ready = this.load();
  }

  private async load() {
    const [atlas, relief, night] = await Promise.all([loadAtlas(), this.texture("/textures/relief.png"), this.texture("/textures/night.jpg")]);
    if (this.disposed) return;
    this.atlas = atlas;
    const u = this.earth.uniforms;
    u.tRelief!.value = relief;
    u.tNight!.value = night;
    u.tMask!.value = prepare(new CanvasTexture(drawMask(atlas, this.detail)));
    this.addBorders("coasts", atlas.coasts.coordinates, 1.1);
    this.addBorders("borders", atlas.borders.coordinates, 0.9);
    if (this.outlined) this.setOutline(this.outlined);
    if (this.pendingColors) this.setChoropleth(this.pendingColors);
    this.applyStyle(1);
  }

  private async texture(url: string): Promise<Texture> {
    return prepare(await this.loader.loadAsync(url));
  }

  // --- Taille et vue ---

  setSize(width: number, height: number, pixelRatio: number, inset: Inset = { top: 0, right: 0, bottom: 0, left: 0 }) {
    const atHome = Math.abs(this.view.distance / this.homeDistance() - 1) < 0.02;
    const resized = width !== this.w || height !== this.h || pixelRatio !== this.renderer.getPixelRatio();
    this.w = Math.max(1, width);
    this.h = Math.max(1, height);
    this.inset = inset;
    // Un panneau qui s'ouvre ne change que la place libre : le tampon WebGL n'est pas recréé à chaque image.
    if (resized) {
      this.renderer.setPixelRatio(pixelRatio);
      this.renderer.setSize(this.w, this.h, false);
    }
    this.shared.uSize.value.set(this.w, this.h);
    if (atHome) this.view.distance = this.homeDistance();
    this.placeCamera();
  }

  homeDistance(p: Projection = this.projection): number {
    const freeW = Math.max(80, this.w - this.inset.left - this.inset.right);
    const freeH = Math.max(80, this.h - this.inset.top - this.inset.bottom);
    if (p === "globe") {
      const tan = ((0.88 * Math.min(freeW, freeH)) / this.h) * TAN;
      return 1 / Math.sin(Math.atan(tan)) - 1;
    }
    const tall = stretch(FLAT_NORTH, 0) - stretch(FLAT_SOUTH, 0);
    return Math.max((2 * Math.PI * this.h) / freeW, (tall * this.h) / freeH) / (2 * TAN) * 1.02;
  }

  /** Latitude centrale du planisphère : l'équateur si la carte entière tient, plus au nord sinon. */
  private flatHome(): number {
    const tall = (2 * stretch(Math.PI / 2, 0) * this.h) / (2 * this.homeDistance("planisphere") * TAN);
    return tall <= this.h - this.inset.top - this.inset.bottom + 8 ? 0 : 14;
  }

  getView() { return { ...this.view }; }

  setView(v: Partial<View>) {
    this.flight = null;
    this.velocity = { x: 0, y: 0 };
    this.view = this.bounded({ ...this.view, ...v });
  }

  private bounded(v: Required<View>): Required<View> {
    const max = this.projection === "globe" ? 85 : 72;
    return {
      lat: clamp(v.lat, -max, max), lon: wrap(v.lon * RAD) / RAD, pitch: clamp(v.pitch, 0, 65),
      distance: clamp(v.distance, MIN_DISTANCE, this.homeDistance() * (this.projection === "globe" ? 1.7 : 1.1)),
    };
  }

  flyTo(v: Partial<View>, ms?: number) {
    const from = { ...this.view };
    const to = this.bounded({ ...from, ...v });
    to.lon = from.lon + wrap((to.lon - from.lon) * RAD) / RAD;
    const { angle } = greatCircle({ lon: from.lon * RAD, lat: from.lat * RAD }, { lon: to.lon * RAD, lat: to.lat * RAD }, 1);
    this.velocity = { x: 0, y: 0 };
    // Prend un peu de hauteur en chemin, pour garder le monde lisible pendant le trajet.
    const room = Math.max(0, Math.log(this.homeDistance() / Math.max(from.distance, to.distance)));
    this.flight = { from, to, hump: Math.min(room, angle * 0.8), t: 0, ms: ms ?? clamp(900 + angle * 700, 900, 2400) };
  }

  zoomBy(factor: number) {
    const base = this.flight?.to.distance ?? this.view.distance;
    this.flyTo({ ...(this.flight?.to ?? {}), distance: base * factor }, 320);
  }

  panBy(dx: number, dy: number) {
    this.flight = null;
    const c = this.shared.uC.value;
    const k = (2 * this.view.distance * TAN) / this.h;
    const cos = Math.max(0.25, Math.cos(this.view.lat * RAD) * c + (1 - c));
    const y = stretch(this.view.lat * RAD, c) + dy * k;
    const edge = stretch(85 * RAD, c);
    this.view = this.bounded({ ...this.view, lon: this.view.lon - (dx * k) / cos / RAD, lat: unstretch(clamp(y, -edge, edge), c) / RAD });
  }

  setAutoRotate(v: number) { this.spin = v; }

  setProjection(p: Projection, animate = true) {
    if (p === this.projection) return;
    this.projection = p;
    const to = p === "globe" ? 1 : FLAT;
    const home = { distance: this.homeDistance(), pitch: 0, lat: p === "globe" ? clamp(this.view.lat, -40, 40) : this.flatHome() };
    if (animate) {
      this.unroll = { from: this.shared.uC.value, to, t: 0 };
      this.flyTo(home, 1900);
    } else {
      this.unroll = null;
      this.shared.uC.value = to;
      this.setView(home);
    }
  }

  getProjection() { return this.projection; }

  // --- Habillage ---

  setStyle(style: MapStyle) {
    this.style = style;
    const day = this.earth.uniforms.tDay!;
    if (style === "satellite" && !(day.value as Texture & { loaded?: boolean }).loaded) {
      void this.texture("/textures/day.jpg").then((t) => {
        (t as Texture & { loaded?: boolean }).loaded = true;
        day.value = t;
      }).catch(() => { if (this.style === "satellite") this.style = "nuit"; });
    }
  }

  private applyStyle(k: number) {
    const w = this.earth.uniforms.uStyle!.value as Vector3;
    const loaded = this.style !== "satellite" || (this.earth.uniforms.tDay!.value as Texture & { loaded?: boolean }).loaded;
    if (loaded) STYLES.forEach((s, i) => w.setComponent(i, w.getComponent(i) + ((s === this.style ? 1 : 0) - w.getComponent(i)) * k));
    const ink = new Color().setRGB(0.78 - 0.5 * w.z, 0.8 - 0.46 * w.z, 0.82 - 0.46 * w.z, NoColorSpace);
    this.borderLines.forEach((m, i) => {
      (m.uniforms.uTint!.value as Color).copy(ink);
      m.uniforms.uAlpha!.value = i === 0 ? 0.42 + w.z * 0.35 - w.y * 0.18 : 0.26 + w.z * 0.26 + this.earth.uniforms.uChoro!.value * 0.2;
    });
  }

  private pendingColors: Map<string, string> | null = null;

  setChoropleth(colors: Map<string, string> | null) {
    this.pendingColors = colors;
    this.choroTarget = colors ? 1 : 0;
    if (!colors || !this.atlas) return;
    const slot = this.earth.uniforms.tChoro!;
    (slot.value as Texture).dispose();
    slot.value = prepare(new CanvasTexture(drawChoropleth(this.atlas, colors, this.detail)));
  }

  setOutline(a2: string | null) {
    this.outlined = a2;
    const found = a2 && this.atlas?.countries.find((c) => c.a2 === a2);
    if (!found) return this.drop("outline");
    this.put("outline", lineGeometry(outlineOf(found).flatMap((ring) => chain(ring, new Color(OUTLINE)))), this.lineMaterial(0, 2, 1), 1);
  }

  private addBorders(id: string, lines: Position[][], width: number) {
    const white = new Color(1, 1, 1);
    const material = this.lineMaterial(0, width, 0.4);
    this.borderLines.push(material);
    this.put(id, lineGeometry(lines.flatMap((l) => chain(l, white))), material, 1);
  }

  setMarkers(markers: Marker[]) {
    const same = markers.length === this.markers.length && markers.every((m, i) => m.id === this.markers[i]!.id && m.weight === this.markers[i]!.weight && m.color === this.markers[i]!.color);
    this.markers = markers;
    if (same) return;
    if (!markers.length) {
      this.drop("beams");
      return this.drop("markers");
    }
    this.put("beams", lineGeometry(markers.map((m, i) => ({
      a: [m.lon * RAD, m.lat * RAD, 0], b: [m.lon * RAD, m.lat * RAD, 0.03 + m.weight * 0.24], color: new Color(m.color), t: [0, 1, i / markers.length],
    }))), this.lineMaterial(1, 3.5, 0.95), 1400);
    this.put("markers", pointGeometry(markers.map((m, i) => ({ ...m, size: markerSize(m), ring: 0, delay: i / markers.length }))), this.pointMaterial(), 1100);
  }

  setArcs(arcs: Arc[]) {
    if (!arcs.length) return this.drop("arcs");
    const segments = arcs.flatMap((arc, n) => {
      const { angle, points } = greatCircle({ lon: arc.from.lon * RAD, lat: arc.from.lat * RAD }, { lon: arc.to.lon * RAD, lat: arc.to.lat * RAD }, 56);
      const color = new Color(arc.color);
      const alt = (t: number) => Math.sin(Math.PI * t) * Math.min(0.28, angle * 0.16);
      return points.slice(1).map((b, i) => {
        const a = points[i]!;
        const lonB = a.lon + wrap(b.lon - a.lon);
        return { a: [a.lon, a.lat, alt(i / 56)], b: [lonB, b.lat, alt((i + 1) / 56)], color, t: [i / 56, (i + 1) / 56, n / arcs.length] } as Segment;
      });
    });
    this.put("arcs", lineGeometry(segments), this.lineMaterial(2, 2.2, 0.95), 2200);
  }

  setRings(rings: Ring[]) {
    this.rings = rings;
    if (!rings.length) return this.drop("rings");
    this.put("rings", pointGeometry(rings.map((r) => ({ ...r, ring: 1, delay: 0 }))), this.pointMaterial(), 600);
  }

  private lineMaterial(mode: number, width: number, alpha: number) {
    const tinted = mode === 0;
    return new ShaderMaterial({
      vertexShader: LINE_VERT, fragmentShader: tinted ? LINE_FRAG.replace("vec4(vColor, alpha)", "vec4(vColor * uTint, alpha)").replace("uniform float uAlpha", "uniform vec3 uTint; uniform float uAlpha") : LINE_FRAG,
      transparent: true, depthWrite: false, side: DoubleSide,
      uniforms: { ...this.shared, uWidth: { value: width }, uBase: { value: width }, uAlpha: { value: alpha }, uMode: { value: mode }, uGrow: { value: 0 }, uAltScale: { value: 1 }, uTint: { value: new Color(1, 1, 1) } },
    });
  }

  private pointMaterial() {
    return new ShaderMaterial({ vertexShader: POINT_VERT, fragmentShader: POINT_FRAG, transparent: true, depthTest: false, depthWrite: false, uniforms: { ...this.shared, uGrow: { value: 0 } } });
  }

  private put(id: string, geometry: BufferGeometry, material: ShaderMaterial, ms: number) {
    this.drop(id);
    const mesh = new Mesh(geometry, material);
    mesh.frustumCulled = false;
    mesh.renderOrder = { coasts: 1, borders: 1, outline: 2, beams: 3, arcs: 4, rings: 5, markers: 6 }[id] ?? 1;
    this.scene.add(mesh);
    this.layers.set(id, { mesh, material, age: 0, ms });
  }

  private drop(id: string) {
    const layer = this.layers.get(id);
    if (!layer) return;
    this.scene.remove(layer.mesh);
    layer.mesh.geometry.dispose();
    layer.material.dispose();
    this.layers.delete(id);
  }

  // --- Boucle ---

  render(dt: number) {
    if (this.disposed) return;
    const step = Math.min(dt, 100);
    this.animate(step);
    this.placeCamera();
    const sun = subsolar(Date.now());
    (this.earth.uniforms.uSun!.value as Vector2).set(sun.lon, sun.lat);
    const choro = this.earth.uniforms.uChoro!;
    choro.value += (this.choroTarget - choro.value) * Math.min(1, step / 160);
    this.applyStyle(Math.min(1, step / 180));
    const c = this.shared.uC.value;
    for (const l of this.layers.values()) {
      l.age += step;
      if (l.material.uniforms.uGrow) l.material.uniforms.uGrow.value = Math.min(1, l.age / l.ms);
      if (l.material.uniforms.uBase) l.material.uniforms.uWidth!.value = l.material.uniforms.uBase.value * this.shared.uScale.value;
      // De près, un faisceau garde une taille raisonnable ; à plat, l'arc se couche sur la carte.
      if (l.material.uniforms.uAltScale) l.material.uniforms.uAltScale.value = Math.min(1, 0.25 + this.view.distance * 0.45) * (l.material.uniforms.uMode!.value === 2 ? 0.1 + 0.9 * c : 0.4 + 0.6 * c);
    }
    this.renderer.render(this.scene, this.camera);
  }

  private animate(step: number) {
    if (this.unroll) {
      this.unroll.t = Math.min(1, this.unroll.t + step / 1900);
      this.shared.uC.value = Math.max(FLAT, this.unroll.from + (this.unroll.to - this.unroll.from) * ease(this.unroll.t));
      if (this.unroll.t === 1) this.unroll = null;
    }
    if (this.flight) {
      const f = this.flight;
      f.t = Math.min(1, f.t + step / f.ms);
      const k = ease(f.t);
      const mix = (a: number, b: number) => a + (b - a) * k;
      this.view = {
        lat: mix(f.from.lat, f.to.lat), lon: wrap(mix(f.from.lon, f.to.lon) * RAD) / RAD, pitch: mix(f.from.pitch, f.to.pitch),
        distance: Math.exp(mix(Math.log(f.from.distance), Math.log(f.to.distance)) + Math.sin(Math.PI * k) * f.hump),
      };
      if (f.t === 1) this.flight = null;
    } else if (!this.dragging) {
      const { x, y } = this.velocity;
      if (Math.abs(x) + Math.abs(y) > 0.01) {
        this.panBy(x * step, y * step);
        const decay = Math.exp(-step / 260);
        this.velocity = { x: x * decay, y: y * decay };
      }
      if (this.spin) this.view.lon = wrap((this.view.lon + (this.spin * step) / 1000) * RAD) / RAD;
    }
  }

  private placeCamera() {
    const { lat, lon, distance, pitch } = this.view;
    this.shared.uCenter.value.set(lon * RAD, lat * RAD);
    const p = pitch * RAD;
    this.camera.aspect = this.w / this.h;
    this.camera.near = distance * 0.05;
    this.camera.far = distance * 3 + 12;
    this.camera.position.set(0, -distance * Math.sin(p), 1 + distance * Math.cos(p));
    this.camera.up.set(0, Math.cos(p), Math.sin(p));
    this.camera.lookAt(0, 0, 1);
    const i = this.inset;
    this.camera.setViewOffset(this.w, this.h, (i.right - i.left) / 2, (i.bottom - i.top) / 2, this.w, this.h);
    this.camera.updateMatrixWorld();
  }

  private get center(): Center { return { lon: this.view.lon * RAD, lat: this.view.lat * RAD, c: this.shared.uC.value }; }

  project(lat: number, lon: number, altitude = 0): ScreenPoint {
    const { p, n } = toWorld(lon * RAD, lat * RAD, altitude, this.center);
    const cam = this.camera.position;
    const toCam = { x: cam.x - p.x, y: cam.y - p.y, z: cam.z - p.z };
    const facing = (n.x * toCam.x + n.y * toCam.y + n.z * toCam.z) / Math.hypot(toCam.x, toCam.y, toCam.z);
    const v = new Vector3(p.x, p.y, p.z).project(this.camera);
    const x = ((v.x + 1) / 2) * this.w;
    const y = ((1 - v.y) / 2) * this.h;
    return { x, y, visible: facing > (this.center.c > 0.9 ? 0.1 : 0) && v.z < 1 && x > -40 && y > -40 && x < this.w + 40 && y < this.h + 40 };
  }

  unproject(x: number, y: number) {
    const far = new Vector3((x / this.w) * 2 - 1, 1 - (y / this.h) * 2, 0.5).unproject(this.camera);
    const o = this.camera.position;
    const hit = fromRay(o, far.sub(o).normalize(), this.center);
    return hit && { lat: hit.lat / RAD, lon: hit.lon / RAD };
  }

  pick(x: number, y: number): Hit {
    const nearest = (kind: "marker" | "ring", items: { id: string; lat: number; lon: number; reach: number }[]): Hit => {
      let best: Hit = null;
      let bestD = Infinity;
      for (const m of items) {
        const s = this.project(m.lat, m.lon, POINT_ALT);
        const d = Math.hypot(s.x - x, s.y - y);
        if (s.visible && d < m.reach && d < bestD) {
          bestD = d;
          best = { kind, id: m.id };
        }
      }
      return best;
    };
    const label = this.labels.hit(x, y);
    if (label) return { kind: "marker", id: label };
    const found = nearest("marker", this.markers.map((m) => ({ ...m, reach: Math.max(12, markerSize(m) / 2 + 6) }))) ?? nearest("ring", this.rings.map((r) => ({ ...r, reach: Math.max(10, r.size / 2 + 2) })));
    if (found || !this.atlas) return found;
    const geo = this.unproject(x, y);
    const country = geo && countryAt(this.atlas, geo.lon, geo.lat);
    return country?.a2 ? { kind: "country", a2: country.a2 } : null;
  }

  attachControls(el: HTMLElement, on: Parameters<GlobeEngineApi["attachControls"]>[1]) {
    return attachControls(this, el, on, {
      drag: (active) => { this.dragging = active; if (active) { this.flight = null; this.velocity = { x: 0, y: 0 }; } },
      fling: (x, y) => { this.velocity = { x, y }; },
      zoomNow: (factor) => { this.flight = null; this.view = this.bounded({ ...this.view, distance: this.view.distance * factor }); },
    });
  }

  drawOverlay(ctx: CanvasRenderingContext2D, options: OverlayOptions) {
    this.shared.uScale.value = options.scale;
    this.labels.draw(ctx, this.markers, (m) => this.project(m.lat, m.lon, POINT_ALT), (m) => (markerSize(m) / 2) * options.scale, options, this.inset, this.w, this.h);
  }

  dispose() {
    this.disposed = true;
    for (const id of [...this.layers.keys()]) this.drop(id);
    for (const t of ["tRelief", "tNight", "tDay", "tMask", "tChoro"]) (this.earth.uniforms[t]!.value as Texture).dispose();
    this.earth.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }
}

const markerSize = (m: Marker) => 8 + m.weight * 14;

function prepare<T extends Texture>(t: T): T {
  t.colorSpace = NoColorSpace;
  t.wrapS = RepeatWrapping;
  t.minFilter = LinearMipmapLinearFilter;
  t.magFilter = LinearFilter;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}

/** Grille longitude × latitude, en écarts au centre de la vue : la carte défile sans couture. */
function earthGeometry(nx = 288, ny = 144) {
  const geo = new Float32Array((nx + 1) * (ny + 1) * 2);
  const index: number[] = [];
  for (let j = 0; j <= ny; j++) {
    for (let i = 0; i <= nx; i++) {
      const k = j * (nx + 1) + i;
      geo[k * 2] = (i / nx - 0.5) * 2 * Math.PI;
      geo[k * 2 + 1] = (j / ny - 0.5) * Math.PI;
      if (i < nx && j < ny) index.push(k, k + 1, k + nx + 1, k + 1, k + nx + 2, k + nx + 1);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute("geo", new BufferAttribute(geo, 2));
  g.setAttribute("position", new BufferAttribute(new Float32Array((nx + 1) * (ny + 1) * 3), 3));
  g.setIndex(index);
  return g;
}

interface Segment { a: number[]; b: number[]; color: Color; t: number[] }

function chain(line: Position[], color: Color): Segment[] {
  const out: Segment[] = [];
  for (let i = 1; i < line.length; i++) {
    const [x0, y0] = line[i - 1]!;
    const [x1, y1] = line[i]!;
    // Le trait qui suit l'antiméridien et celui du pôle Sud n'existent que dans les données.
    if ((Math.abs(x0!) > 179.99 && Math.abs(x1!) > 179.99) || (y0! < -89.9 && y1! < -89.9) || Math.abs(x0! - x1!) > 180) continue;
    out.push({ a: [x0! * RAD, y0! * RAD, 0], b: [x1! * RAD, y1! * RAD, 0], color, t: [0, 0, 0] });
  }
  return out;
}

function instanced(corners: number[], index: number[], count: number, attributes: Record<string, { size: number; data: Float32Array }>) {
  const g = new InstancedBufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(corners), 3));
  g.setIndex(index);
  for (const [name, a] of Object.entries(attributes)) g.setAttribute(name, new InstancedBufferAttribute(a.data, a.size));
  g.instanceCount = count;
  return g;
}

/** Couleurs en sRGB direct : les shaders n'appliquent aucune conversion. */
const rgb = (c: Color) => c.getRGB({ r: 0, g: 0, b: 0 }, "srgb");

function lineGeometry(segments: Segment[]) {
  const n = segments.length;
  const A = new Float32Array(n * 3);
  const B = new Float32Array(n * 3);
  const C = new Float32Array(n * 3);
  const T = new Float32Array(n * 3);
  segments.forEach((s, i) => {
    A.set(s.a, i * 3);
    B.set(s.b, i * 3);
    const c = rgb(s.color);
    C.set([c.r, c.g, c.b], i * 3);
    T.set(s.t, i * 3);
  });
  return instanced([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0], [0, 1, 2, 0, 2, 3], n, { iA: { size: 3, data: A }, iB: { size: 3, data: B }, iColor: { size: 3, data: C }, iT: { size: 3, data: T } });
}

function pointGeometry(points: { lat: number; lon: number; color: string; size: number; ring: number; delay: number }[]) {
  const n = points.length;
  const G = new Float32Array(n * 2);
  const C = new Float32Array(n * 3);
  const S = new Float32Array(n * 3);
  // Les plus gros d'abord : les petits restent visibles par-dessus.
  [...points].sort((a, b) => b.size - a.size).forEach((p, i) => {
    G.set([p.lon * RAD, p.lat * RAD], i * 2);
    const c = rgb(new Color(p.color));
    C.set([c.r, c.g, c.b], i * 3);
    S.set([p.size, p.ring, p.delay], i * 3);
  });
  return instanced([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], [0, 1, 2, 0, 2, 3], n, { iGeo: { size: 2, data: G }, iColor: { size: 3, data: C }, iShape: { size: 3, data: S } });
}
