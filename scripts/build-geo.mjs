// Génère src/data/countries.json (noms français, gentilés, capitales) et public/geo/countries-50m.json.
// À relancer seulement si la liste des pays change : pnpm geo
import { geoContains } from "d3-geo";
import { feature } from "topojson-client";
import { readFileSync, writeFileSync } from "node:fs";

const all = JSON.parse(readFileSync("node_modules/world-countries/dist/countries.json", "utf8"));

// Natural Earth dessine les frontières de fait. La Crimée est rattachée à l'Ukraine, comme le reconnaît l'Assemblée générale de l'ONU.
const topo = JSON.parse(readFileSync("node_modules/world-atlas/countries-50m.json", "utf8"));
const shape = (id) => topo.objects.countries.geometries.find((g) => g.id === id);
const [russia, ukraine] = [shape("643"), shape("804")];
const crimea = russia.arcs.filter((arcs) => geoContains(feature(topo, { type: "Polygon", arcs }), [34.2, 45.2]));
if (crimea.length !== 1) throw new Error("Polygone de la Crimée introuvable");
russia.arcs = russia.arcs.filter((a) => a !== crimea[0]);
ukraine.arcs = [...(ukraine.type === "Polygon" ? [ukraine.arcs] : ukraine.arcs), crimea[0]];
ukraine.type = "MultiPolygon";
writeFileSync("public/geo/countries-50m.json", JSON.stringify(topo));

const wb = await (await fetch("https://api.worldbank.org/v2/country?format=json&per_page=300")).json();
const capitals = new Map(wb[1].filter((c) => c.longitude).map((c) => [c.iso2Code, [Number(c.latitude), Number(c.longitude)]]));
const frenchCapital = {
  GB: "Londres", RU: "Moscou", CN: "Pékin", US: "Washington", DE: "Berlin", UA: "Kiev", PL: "Varsovie", AT: "Vienne", PT: "Lisbonne",
  DK: "Copenhague", GR: "Athènes", CH: "Berne", BE: "Bruxelles", CZ: "Prague", RO: "Bucarest", EG: "Le Caire", SY: "Damas", IR: "Téhéran",
  IQ: "Bagdad", SA: "Riyad", AE: "Abou Dhabi", DZ: "Alger", LY: "Tripoli", PH: "Manille", KR: "Séoul", VN: "Hanoï", CU: "La Havane",
  MX: "Mexico", ET: "Addis-Abeba", SO: "Mogadiscio", AF: "Kaboul", NP: "Katmandou", BD: "Dacca", SG: "Singapour", KP: "Pyongyang",
  LB: "Beyrouth", IL: "Jérusalem", TD: "N'Djamena", GE: "Tbilissi", AM: "Erevan", AZ: "Bakou", MD: "Chisinau", TR: "Ankara", YE: "Sanaa",
  KW: "Koweït", UZ: "Tachkent", TJ: "Douchanbé", KG: "Bichkek", TM: "Achgabat", KZ: "Astana", MN: "Oulan-Bator", PS: "Ramallah",
  ZA: "Pretoria", LK: "Colombo", HT: "Port-au-Prince", DO: "Saint-Domingue", CR: "San José", PA: "Panama", TW: "Taipei", VA: "Vatican",
};
const frenchName = { CD: "RD Congo", PW: "Palaos", SH: "Sainte-Hélène" };
const own = { TW: [25.03, 121.56], PS: [31.9, 35.2], IL: [31.78, 35.22], VA: [41.9, 12.45], UA: [50.45, 30.52], SS: [4.85, 31.6], XK: [42.66, 21.16] };
const round = (n) => Math.round(n * 100) / 100;

const out = all.map((c) => {
  const f = c.demonyms?.fra ?? {};
  const cap = own[c.cca2] ?? capitals.get(c.cca2) ?? c.latlng;
  return {
    id: c.ccn3 || (c.cca2 === "XK" ? "XK" : ""), a2: c.cca2, a3: c.cca3, name: frenchName[c.cca2] ?? c.translations.fra.common, region: c.region,
    cap: frenchCapital[c.cca2] ?? c.capital[0] ?? "", lat: round(c.latlng[0]), lon: round(c.latlng[1]), capLat: round(cap[0]), capLon: round(cap[1]),
    dem: [...new Set([f.m, f.f].filter(Boolean))],
  };
});
writeFileSync("src/data/countries.json", "[\n" + out.map((c) => JSON.stringify(c)).join(",\n") + "\n]\n");
console.log(out.length, "pays");
