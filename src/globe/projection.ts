/**
 * Projection unique du globe et du planisphère.
 *
 * La Terre est une sphère de rayon 1/c qui touche toujours le plan z = 1 au centre de la vue.
 * c = 1 : le globe. c → 0 : la sphère devient si grande que le monde est à plat. Entre les deux, la carte se déroule.
 * Les shaders (shaders.ts) appliquent exactement les mêmes formules.
 */
export const RAD = Math.PI / 180;
/** En dessous, la courbure n'est plus visible : on garde une valeur finie pour éviter la division par zéro. */
export const FLAT = 0.0015;

export interface Center { /** radians */ lon: number; lat: number; c: number }
export interface Vec3 { x: number; y: number; z: number }

/** Latitude étirée du planisphère : moyenne entre l'équirectangulaire et Miller, moins écrasée que l'une, moins étirée que l'autre. */
const flatLat = (p: number) => 0.5 * p + 0.625 * Math.log(Math.tan(Math.PI / 4 + 0.4 * p));
export const stretch = (p: number, c: number) => flatLat(p) + (p - flatLat(p)) * c;

export function unstretch(y: number, c: number): number {
  let lo = -Math.PI / 2;
  let hi = Math.PI / 2;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (stretch(mid, c) < y) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

/** Ramène un écart de longitude entre -π et π. */
export const wrap = (l: number) => l - 2 * Math.PI * Math.floor((l + Math.PI) / (2 * Math.PI));

/** Position 3D et normale d'un point géographique (radians). */
export function toWorld(lon: number, lat: number, alt: number, o: Center): { p: Vec3; n: Vec3 } {
  const c = o.c;
  const a = c * stretch(lat, c);
  const d = c * stretch(o.lat, c);
  const b = c * wrap(lon - o.lon);
  const s = 2 * Math.sin(b / 2) ** 2;
  const e = 2 * Math.sin((a - d) / 2) ** 2;
  const ny = Math.sin(a - d) + Math.cos(a) * Math.sin(d) * s;
  const drop = e + Math.cos(a) * Math.cos(d) * s;
  const n = { x: Math.cos(a) * Math.sin(b), y: ny, z: 1 - drop };
  return { p: { x: n.x / c + n.x * alt, y: n.y / c + n.y * alt, z: 1 - drop / c + n.z * alt }, n };
}

/** Point de la Terre touché par un rayon (origine, direction normée), ou null. */
export function fromRay(origin: Vec3, dir: Vec3, o: Center): { lon: number; lat: number } | null {
  const c = o.c;
  const d = c * stretch(o.lat, c);
  let b: number;
  let y: number;
  if (c < 0.01) {
    if (dir.z >= 0) return null;
    const t = (1 - origin.z) / dir.z;
    b = origin.x + dir.x * t;
    y = origin.y + dir.y * t + stretch(o.lat, c);
  } else {
    const r = 1 / c;
    const oz = origin.z - (1 - r);
    const half = origin.x * dir.x + origin.y * dir.y + oz * dir.z;
    const disc = half * half - (origin.x ** 2 + origin.y ** 2 + oz * oz - r * r);
    if (disc < 0) return null;
    const t = -half - Math.sqrt(disc);
    if (t < 0) return null;
    const nx = (origin.x + dir.x * t) * c;
    const ny = (origin.y + dir.y * t) * c;
    const nz = (oz + dir.z * t) * c;
    y = Math.asin(Math.max(-1, Math.min(1, ny * Math.cos(d) + nz * Math.sin(d)))) / c;
    b = Math.atan2(nx, -ny * Math.sin(d) + nz * Math.cos(d)) / c;
  }
  if (Math.abs(b) > Math.PI || Math.abs(y) > stretch(Math.PI / 2 - 1e-3, c)) return null;
  return { lon: wrap(b + o.lon), lat: unstretch(y, c) };
}

/** Point sous le soleil à un instant donné (radians), à un demi-degré près. */
export function subsolar(at: number): { lon: number; lat: number } {
  const days = at / 86_400_000 - 10957.5;
  const g = (357.529 + 0.98560028 * days) * RAD;
  const q = 280.459 + 0.98564736 * days;
  const l = (q + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * RAD;
  const e = 23.439 * RAD;
  const ra = Math.atan2(Math.cos(e) * Math.sin(l), Math.cos(l));
  const gmst = (18.697374558 + 24.06570982441908 * days) * 15 * RAD;
  return { lon: wrap(ra - gmst), lat: Math.asin(Math.sin(e) * Math.sin(l)) };
}

/** Points intermédiaires du grand cercle entre deux lieux (radians). */
export function greatCircle(a: { lon: number; lat: number }, b: { lon: number; lat: number }, steps: number) {
  const v = (p: { lon: number; lat: number }) => [Math.cos(p.lat) * Math.cos(p.lon), Math.cos(p.lat) * Math.sin(p.lon), Math.sin(p.lat)] as const;
  const A = v(a);
  const B = v(b);
  const angle = Math.acos(Math.max(-1, Math.min(1, A[0] * B[0] + A[1] * B[1] + A[2] * B[2])));
  const points = Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps;
    const sa = angle < 1e-6 ? 1 - t : Math.sin((1 - t) * angle) / Math.sin(angle);
    const sb = angle < 1e-6 ? t : Math.sin(t * angle) / Math.sin(angle);
    const x = A[0] * sa + B[0] * sb;
    const y = A[1] * sa + B[1] * sb;
    const z = A[2] * sa + B[2] * sb;
    return { lon: Math.atan2(y, x), lat: Math.atan2(z, Math.hypot(x, y)) };
  });
  return { angle, points };
}
