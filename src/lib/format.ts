const TZ = "Europe/Paris";
const time = new Intl.DateTimeFormat("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: TZ });
const day = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long", timeZone: TZ });

export const formatTime = (at: number) => time.format(at);
/** « mardi 15 décembre » */
export const formatDay = (at: number) => day.format(at);

/** « à l'instant », « il y a 12 min », « il y a 3 h », « il y a 2 j » */
export function ago(at: number, now: number): string {
  const min = Math.max(0, Math.round((now - at) / 60_000));
  if (min < 2) return "à l'instant";
  if (min < 60) return `il y a ${min} min`;
  const h = Math.round(min / 60);
  return h < 36 ? `il y a ${h} h` : `il y a ${Math.round(h / 24)} j`;
}

export const number = (v: number, digits = 0) => new Intl.NumberFormat("fr-FR", { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(v);
export const signed = (v: number, digits = 2) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${number(Math.abs(v), digits)}`;
export const plural = (n: number, one: string, many = `${one}s`) => `${number(n)} ${n > 1 ? many : one}`;

/** Position façon carte marine : 48°51′N 2°21′E. La signature de Vigie. */
export function coords(lat: number, lon: number): string {
  const part = (v: number, pos: string, neg: string) => {
    const total = Math.round(Math.abs(v) * 60);
    return `${Math.floor(total / 60)}°${String(total % 60).padStart(2, "0")}′${v >= 0 ? pos : neg}`;
  };
  return `${part(lat, "N", "S")} ${part(((((lon + 180) % 360) + 360) % 360) - 180, "E", "O")}`;
}
