import { describe, expect, it } from "vitest";
import type { Story } from "@/lib/types";
import { clock, fileName, INTRO, OUTRO, sourcesOf, stateAt, timeline } from "@/studio/timeline";

const story = (id: string, placed = true): Story => ({
  id, title: id, summary: "", domain: "economie", place: placed ? { name: "Paris", country: "FR", lat: 48.9, lon: 2.4 } : null,
  related: [], media: 2, lastAt: 0, heat: 1,
  links: [{ title: id, url: "https://exemple.fr", source: "RFI", at: 0 }, { title: id, url: "https://exemple.fr/2", source: id, at: 0 }],
});

describe("séquence de la vidéo", () => {
  const line = timeline([story("a"), story("b", false), story("c")], { seconds: 7 });

  it("écarte les sujets sans lieu et encadre les autres d'une ouverture et d'un final", () => {
    expect(line.segments.map((s) => s.story?.id ?? s.kind)).toEqual(["intro", "a", "c", "outro"]);
    expect(line.total).toBeCloseTo(INTRO + 14 + OUTRO);
  });
  it("donne le plan et le temps écoulé dans ce plan", () => {
    expect(stateAt(line, INTRO + 8)).toMatchObject({ index: 2, done: false });
    expect(stateAt(line, INTRO + 8)!.local).toBeCloseTo(1);
  });
  it("reste sur la première et la dernière image hors bornes", () => {
    expect(stateAt(line, -3)).toMatchObject({ index: 0, local: 0 });
    expect(stateAt(line, 999)).toMatchObject({ index: 3, done: true });
  });
  it("n'a rien à montrer sans sujet situé", () => {
    expect(timeline([story("b", false)], { seconds: 5 })).toEqual({ segments: [], total: 0 });
    expect(stateAt(timeline([], { seconds: 5 }), 1)).toBeNull();
  });
  it("compte chaque média une seule fois", () => expect(sourcesOf([story("a"), story("c")])).toEqual(["RFI", "a", "c"]));
  it("nomme le fichier par date et format", () => {
    expect(fileName(new Date(2026, 11, 5, 12).getTime(), "9:16", "mp4")).toBe("vigie-2026-12-05-9x16.mp4");
    expect(clock(67.9)).toBe("1:07");
  });
});
