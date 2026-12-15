import { describe, expect, it } from "vitest";
import { FLAT, fromRay, greatCircle, RAD, subsolar, toWorld, wrap } from "@/globe/projection";

describe("projection", () => {
  it.each([1, 0.6, 0.2, FLAT])("revient au même point avec la courbure %s", (c) => {
    const center = { lon: 170 * RAD, lat: 20 * RAD, c };
    const cam = { x: 0, y: 0, z: 9 };
    for (const [lat, lon] of [[20, 170], [35, -170], [-10, 150], [48.85, 178]] as const) {
      const { p } = toWorld(lon * RAD, lat * RAD, 0, center);
      const d = { x: p.x - cam.x, y: p.y - cam.y, z: p.z - cam.z };
      const n = Math.hypot(d.x, d.y, d.z);
      const back = fromRay(cam, { x: d.x / n, y: d.y / n, z: d.z / n }, center)!;
      expect(back.lat / RAD).toBeCloseTo(lat, 2);
      expect(Math.abs(wrap(back.lon - lon * RAD)) / RAD).toBeLessThan(0.02);
    }
  });
  it("garde le centre de la vue au point de contact", () => {
    for (const c of [1, 0.5, FLAT]) {
      const { p } = toWorld(0.3, 0.4, 0, { lon: 0.3, lat: 0.4, c });
      expect([p.x, p.y, p.z].map((v) => Math.round(v * 1e6) / 1e6 + 0)).toEqual([0, 0, 1]);
    }
  });
  it("place le soleil : solstice de décembre au sud, midi UTC près de Greenwich", () => {
    const s = subsolar(Date.UTC(2026, 11, 21, 12));
    expect(s.lat / RAD).toBeCloseTo(-23.44, 0);
    expect(Math.abs(s.lon / RAD)).toBeLessThan(2);
  });
  it("suit le grand cercle", () => {
    const { angle, points } = greatCircle({ lon: 0, lat: 0 }, { lon: Math.PI / 2, lat: 0 }, 2);
    expect(angle).toBeCloseTo(Math.PI / 2);
    expect(points[1]!.lon).toBeCloseTo(Math.PI / 4);
  });
});
