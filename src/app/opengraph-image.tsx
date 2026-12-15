import { ImageResponse } from "next/og";

export const alt = "Vigie, l'actualité du monde située sur une carte";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/** Quart de Terre à droite : méridiens et parallèles d'une carte marine, sur fond graphite. */
const CHART = `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="900" viewBox="-450 -450 900 900" fill="none" stroke="#e8c987">
<circle r="440" fill="#191a1d" stroke-opacity=".7" stroke-width="3"/>
<g stroke-opacity=".28" stroke-width="2">${[110, 220, 330].map((rx) => `<ellipse rx="${rx}" ry="440"/>`).join("")}<path d="M0-440V440"/>
${[-330, -220, -110, 0, 110, 220, 330].map((y) => { const x = Math.round(Math.sqrt(440 ** 2 - y ** 2)); return `<path d="M${-x} ${y}H${x}"/>`; }).join("")}</g>
<g fill="#e8c987" stroke="none"><circle cx="-190" cy="-160" r="13"/><circle cx="-60" cy="-90" r="8"/><circle cx="-120" cy="70" r="6"/></g></svg>`;

export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", position: "relative", background: "#0c0d0e", color: "#ededed", padding: 80 }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img alt="" width={900} height={900} src={`data:image/svg+xml;utf8,${encodeURIComponent(CHART)}`} style={{ position: "absolute", left: 620, top: -60 }} />
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", width: 560 }}>
          <div style={{ display: "flex", fontSize: 112, lineHeight: 1 }}>Vigie</div>
          <div style={{ display: "flex", marginTop: 32, fontSize: 40, lineHeight: 1.3, color: "#a9aaaf" }}>L'actualité du monde, située sur une carte</div>
        </div>
      </div>
    ),
    size,
  );
}
