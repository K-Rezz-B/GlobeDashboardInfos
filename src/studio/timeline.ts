import type { Story } from "@/lib/types";

export type SegmentKind = "intro" | "story" | "outro";
export interface Segment {
  kind: SegmentKind;
  /** Début et durée, en secondes. */
  start: number;
  duration: number;
  /** Rang du sujet (0, 1…) ; -1 pour l'ouverture et le final. */
  rank: number;
  story: Story | null;
}
export interface Timeline { segments: Segment[]; total: number }

export const INTRO = 3.2;
export const OUTRO = 4.6;

/** Découpe la vidéo : ouverture, un plan par sujet situé, final en planisphère. Sans sujet : aucun plan. */
export function timeline(stories: Story[], options: { seconds: number }): Timeline {
  const placed = stories.filter((s) => s.place);
  if (!placed.length) return { segments: [], total: 0 };
  const segments: Segment[] = [{ kind: "intro", start: 0, duration: INTRO, rank: -1, story: null }];
  placed.forEach((story, rank) => segments.push({ kind: "story", start: INTRO + rank * options.seconds, duration: options.seconds, rank, story }));
  const start = INTRO + placed.length * options.seconds;
  segments.push({ kind: "outro", start, duration: OUTRO, rank: -1, story: null });
  return { segments, total: start + OUTRO };
}

export interface Moment { index: number; segment: Segment; /** Secondes écoulées dans le plan. */ local: number; done: boolean }

/** Plan affiché à l'instant `t` ; borné au début et à la fin de la vidéo. */
export function stateAt(line: Timeline, t: number): Moment | null {
  if (!line.segments.length) return null;
  const at = Math.min(Math.max(t, 0), line.total);
  let index = line.segments.length - 1;
  while (index > 0 && line.segments[index]!.start > at) index--;
  const segment = line.segments[index]!;
  return { index, segment, local: at - segment.start, done: t >= line.total };
}

/** Médias distincts cités par les sujets, dans l'ordre d'apparition. */
export const sourcesOf = (stories: Story[]) => [...new Set(stories.flatMap((s) => s.links.map((l) => l.source)))];

/** « 0:07 » */
export const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;

export function fileName(at: number, format: string, extension: string): string {
  const d = new Date(at);
  const two = (n: number) => String(n).padStart(2, "0");
  return `vigie-${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}-${format.replace(":", "x")}.${extension}`;
}
