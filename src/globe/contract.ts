/** Contrat entre le moteur (src/globe/engine.ts), la carte (components/) et le studio vidéo (studio/). */

export type Projection = "globe" | "planisphere";
export type MapStyle = "nuit" | "satellite" | "atlas";

export interface View { lat: number; lon: number; /** Distance à la surface, rayon terrestre = 1. */ distance: number; /** Inclinaison en degrés (0 = à la verticale). */ pitch?: number }

/** Un lieu sur la carte, qui regroupe les histoires situées au même endroit. */
export interface Marker {
  id: string;
  lat: number;
  lon: number;
  label: string;
  color: string;
  /** 0 à 1 : taille du point et hauteur du faisceau. */
  weight: number;
  /** Texte secondaire de l'étiquette (« 4 sujets »). */
  note?: string;
}

/** Trait de grand cercle entre deux pays cités par une même histoire. */
export interface Arc { id: string; from: { lat: number; lon: number }; to: { lat: number; lon: number }; color: string }

/** Repère secondaire (séisme, cyclone…), dessiné en anneau. */
export interface Ring { id: string; lat: number; lon: number; color: string; /** Rayon en pixels. */ size: number }

export interface ScreenPoint { x: number; y: number; visible: boolean }

export type Hit = { kind: "marker" | "ring"; id: string } | { kind: "country"; a2: string } | null;

export interface OverlayOptions {
  /** Nombre maximum d'étiquettes de lieux. */
  labels: number;
  /** Échelle du texte et des points (1 = écran ; plus grand pour une image 1080p). */
  scale: number;
  fontFamily: string;
  /** Lieu toujours étiqueté, en premier plan. */
  activeId?: string | null;
}

export interface GlobeEngineApi {
  /** Se résout quand la carte est dessinable (textures et frontières chargées) ; rejette si WebGL ou les fichiers manquent. */
  readonly ready: Promise<void>;
  readonly canvas: HTMLCanvasElement;
  /** Taille en pixels CSS et densité. `inset` = zones couvertes par l'interface : la Terre se centre dans ce qui reste. */
  setSize(width: number, height: number, pixelRatio: number, inset?: { top: number; right: number; bottom: number; left: number }): void;
  setStyle(style: MapStyle): void;
  /** Déroule le globe en planisphère, ou l'inverse. */
  setProjection(p: Projection, animate?: boolean): void;
  getProjection(): Projection;
  setMarkers(markers: Marker[]): void;
  setArcs(arcs: Arc[]): void;
  setRings(rings: Ring[]): void;
  /** Colorie les pays : code ISO à deux lettres → couleur CSS. `null` retire la couche. */
  setChoropleth(colors: Map<string, string> | null): void;
  /** Entoure un pays (code ISO à deux lettres). */
  setOutline(a2: string | null): void;
  getView(): Required<View>;
  setView(v: Partial<View>): void;
  flyTo(v: Partial<View>, ms?: number): void;
  /** Distance qui montre la Terre entière dans la place libre, selon la projection. */
  homeDistance(p?: Projection): number;
  zoomBy(factor: number): void;
  panBy(dxPixels: number, dyPixels: number): void;
  /** Degrés par seconde ; 0 = immobile. S'arrête tout seul pendant un glisser ou un vol. */
  setAutoRotate(degPerSecond: number): void;
  /** Avance les animations de dt millisecondes et dessine. */
  render(dt: number): void;
  /** Position à l'écran, en pixels CSS du canvas. `altitude` en rayons terrestres. */
  project(lat: number, lon: number, altitude?: number): ScreenPoint;
  /** Position géographique sous un point de l'écran, ou null dans le vide. */
  unproject(x: number, y: number): { lat: number; lon: number } | null;
  pick(x: number, y: number): Hit;
  /** Branche souris, tactile, molette et clavier sur un élément. Renvoie la fonction qui débranche. */
  attachControls(el: HTMLElement, on: { hover?(hit: Hit, x: number, y: number): void; click?(hit: Hit): void; interact?(): void }): () => void;
  /** Étiquettes des lieux les plus chauds, sans chevauchement, sur un canvas 2D aux mêmes pixels CSS que le moteur. */
  drawOverlay(ctx: CanvasRenderingContext2D, options: OverlayOptions): void;
  dispose(): void;
}
