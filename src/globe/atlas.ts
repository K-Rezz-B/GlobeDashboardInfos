import { geoBounds, geoContains, geoEquirectangular, geoPath } from "d3-geo";
import type { Feature, MultiLineString, MultiPolygon, Polygon, Position } from "geojson";
import { feature, mesh } from "topojson-client";
import type { GeometryCollection, Topology } from "topojson-specification";
import { COUNTRY_BY_ID } from "@/lib/gazetteer";

type Shape = Feature<Polygon | MultiPolygon, { name: string }>;
export interface CountryShape { a2: string | null; shape: Shape; bounds: [[number, number], [number, number]] }
export interface Atlas { countries: CountryShape[]; borders: MultiLineString; coasts: MultiLineString }

let pending: Promise<Atlas> | null = null;

/** Frontières du monde (Natural Earth, 1:50 M), lues une seule fois pour toute l'application. */
export function loadAtlas(): Promise<Atlas> {
  pending ??= (async () => {
    const res = await fetch("/geo/countries-50m.json");
    if (!res.ok) throw new Error(`Frontières introuvables (HTTP ${res.status})`);
    const topo = (await res.json()) as Topology<{ countries: GeometryCollection<{ name: string }> }>;
    const all = topo.objects.countries;
    const shapes = feature(topo, all).features as Shape[];
    return {
      countries: shapes.map((shape) => {
        const id = shape.id === undefined ? (shape.properties.name === "Kosovo" ? "XK" : "") : String(shape.id).padStart(3, "0");
        return { a2: COUNTRY_BY_ID.get(id)?.a2 ?? null, shape, bounds: geoBounds(shape) };
      }),
      borders: mesh(topo, all, (a, b) => a !== b),
      coasts: mesh(topo, all, (a, b) => a === b),
    };
  })().catch((e: unknown) => {
    pending = null;
    throw e;
  });
  return pending;
}

function sheet(width: number) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = width / 2;
  const ctx = canvas.getContext("2d")!;
  const path = geoPath(geoEquirectangular().scale(width / (2 * Math.PI)).translate([width / 2, width / 4]).precision(0.2), ctx);
  return { canvas, ctx, path };
}

/** Rouge = terre ; vert = proximité de la côte (terre floutée), pour les hauts-fonds. */
export function drawMask(atlas: Atlas, width: number): HTMLCanvasElement {
  const land = sheet(width);
  land.ctx.fillStyle = "#f00";
  land.ctx.beginPath();
  for (const c of atlas.countries) land.path(c.shape);
  land.ctx.fill();
  const out = sheet(width);
  out.ctx.fillStyle = "#000";
  out.ctx.fillRect(0, 0, width, width / 2);
  out.ctx.globalCompositeOperation = "lighter";
  out.ctx.drawImage(land.canvas, 0, 0);
  const green = sheet(width / 4);
  green.ctx.fillStyle = "#0f0";
  green.ctx.beginPath();
  for (const c of atlas.countries) green.path(c.shape);
  green.ctx.fill();
  out.ctx.filter = `blur(${width / 340}px)`;
  out.ctx.drawImage(green.canvas, 0, 0, width, width / 2);
  return out.canvas;
}

export function drawChoropleth(atlas: Atlas, colors: Map<string, string>, width: number): HTMLCanvasElement {
  const { canvas, ctx, path } = sheet(width);
  for (const c of atlas.countries) {
    const color = c.a2 && colors.get(c.a2);
    if (!color) continue;
    ctx.fillStyle = ctx.strokeStyle = color;
    ctx.beginPath();
    path(c.shape);
    ctx.fill();
    // Le léger trait comble l'anticrénelage entre pays voisins.
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  return canvas;
}

export function countryAt(atlas: Atlas, lon: number, lat: number): CountryShape | null {
  for (const c of atlas.countries) {
    const [[w, s], [e, n]] = c.bounds;
    if (lat < s - 0.1 || lat > n + 0.1 || (w <= e ? lon < w - 0.1 || lon > e + 0.1 : lon < w && lon > e)) continue;
    if (geoContains(c.shape, [lon, lat])) return c;
  }
  return null;
}

export const outlineOf = (c: CountryShape): Position[][] => (c.shape.geometry.type === "Polygon" ? c.shape.geometry.coordinates : c.shape.geometry.coordinates.flat());
