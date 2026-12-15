/** Mêmes formules que projection.ts. `dLon` = écart à la longitude du centre, déjà ramené entre -π et π. */
const PROJECT = /* glsl */ `
  uniform float uC;
  uniform vec2 uCenter;
  const float PI = 3.141592653589793;
  float flatLat(float p) { p = clamp(p, -1.5690, 1.5690); return 0.5 * p + 0.625 * log(tan(PI / 4.0 + 0.4 * p)); }
  float stretchLat(float p) { return mix(flatLat(p), p, uC); }
  float wrapLon(float l) { return l - 2.0 * PI * floor((l + PI) / (2.0 * PI)); }
  vec3 world(float dLon, float lat, float alt, out vec3 n) {
    float a = uC * stretchLat(lat);
    float d = uC * stretchLat(uCenter.y);
    float b = uC * dLon;
    float sb = sin(b * 0.5); float s = 2.0 * sb * sb;
    float se = sin((a - d) * 0.5); float e = 2.0 * se * se;
    float drop = e + cos(a) * cos(d) * s;
    n = vec3(cos(a) * sin(b), sin(a - d) + cos(a) * sin(d) * s, 1.0 - drop);
    return vec3(n.x / uC, n.y / uC, 1.0 - drop / uC) + n * alt;
  }
`;

export const EARTH_VERT = /* glsl */ `
  ${PROJECT}
  attribute vec2 geo;
  uniform float uAlt;
  varying vec2 vGeo; varying vec3 vN; varying vec3 vPos;
  void main() {
    vGeo = vec2(geo.x + uCenter.x, geo.y);
    vPos = world(geo.x, geo.y, uAlt, vN);
    gl_Position = projectionMatrix * viewMatrix * vec4(vPos, 1.0);
  }
`;

export const EARTH_FRAG = /* glsl */ `
  precision highp float;
  uniform sampler2D tRelief, tNight, tDay, tMask, tChoro;
  uniform vec3 uStyle;      // poids : nuit, satellite, atlas
  uniform vec2 uSun;
  uniform float uC, uChoro;
  varying vec2 vGeo; varying vec3 vN; varying vec3 vPos;
  const float PI = 3.141592653589793;

  float gridLine(float v, float stepSize) {
    float g = v / stepSize; float w = fwidth(g);
    return 1.0 - smoothstep(0.0, 1.2, abs(fract(g - 0.5) - 0.5) / max(w, 1e-5));
  }

  void main() {
    vec2 uv = vec2(vGeo.x / (2.0 * PI) + 0.5, vGeo.y / PI + 0.5);
    vec2 mask = texture2D(tMask, uv).rg;
    float land = smoothstep(0.35, 0.65, mask.r);
    vec2 px = vec2(1.0 / 2048.0, 1.0 / 1024.0);
    float dx = texture2D(tRelief, uv + vec2(px.x, 0.0)).r - texture2D(tRelief, uv - vec2(px.x, 0.0)).r;
    float dy = texture2D(tRelief, uv + vec2(0.0, px.y)).r - texture2D(tRelief, uv - vec2(0.0, px.y)).r;
    float shade = clamp((dx - dy) * 2.4, -1.0, 1.0);   // lumière du nord-ouest, convention cartographique

    float cl = cos(vGeo.y);
    vec3 g = vec3(cl * cos(vGeo.x), cl * sin(vGeo.x), sin(vGeo.y));
    vec3 sun = vec3(cos(uSun.y) * cos(uSun.x), cos(uSun.y) * sin(uSun.x), sin(uSun.y));
    float day = smoothstep(-0.14, 0.2, dot(g, sun));

    vec3 nightTex = texture2D(tNight, uv).rgb;
    float lum = smoothstep(0.08, 0.42, nightTex.r);
    vec3 lights = (vec3(1.0, 0.74, 0.40) * lum + vec3(1.0, 0.93, 0.78) * lum * lum) * (1.0 - day);

    vec3 sea = mix(vec3(0.052, 0.066, 0.080), vec3(0.085, 0.112, 0.134), day) + mask.g * 0.018;
    vec3 ground = mix(vec3(0.120, 0.126, 0.132), vec3(0.285, 0.288, 0.282), day);
    vec3 nuit = mix(sea, ground * (1.0 + shade * 0.75), land) + lights * mix(0.35, 1.0, land);

    vec3 sat = texture2D(tDay, uv).rgb;
    sat = pow(sat, vec3(0.86)) * mix(0.13, 1.06, day) + lights * 0.95;

    vec3 atlas = mix(mix(vec3(0.850, 0.890, 0.882), vec3(0.565, 0.745, 0.812), smoothstep(0.02, 0.5, mask.g)),
                     vec3(0.902, 0.820, 0.620) * (1.0 + shade * 0.42), land) * mix(0.66, 1.0, day);

    vec3 col = nuit * uStyle.x + sat * uStyle.y + atlas * uStyle.z;

    float grid = max(gridLine(vGeo.x, PI / 12.0) * smoothstep(0.1, 0.35, cl), gridLine(vGeo.y, PI / 12.0));
    col = mix(col, mix(vec3(0.62, 0.68, 0.72), vec3(0.25, 0.38, 0.45), uStyle.z), grid * (1.0 - land * 0.6) * mix(0.10, 0.26, uStyle.z));

    vec4 choro = texture2D(tChoro, uv);
    col = mix(col, choro.rgb / max(choro.a, 0.001) * (1.0 + shade * 0.3), choro.a * uChoro * 0.9 * land);

    vec3 view = normalize(cameraPosition - vPos);
    float rim = 1.0 - clamp(dot(normalize(vN), view), 0.0, 1.0);
    float globe = smoothstep(0.6, 1.0, uC);
    col *= 1.0 - globe * 0.42 * pow(rim, 3.0);
    col += globe * vec3(0.40, 0.50, 0.58) * pow(rim, 6.0) * mix(0.35, 0.75, day);
    gl_FragColor = vec4(col, 1.0);
  }
`;

/** Mince atmosphère autour du globe : distance du rayon de vue au centre de la Terre. */
export const AIR_FRAG = /* glsl */ `
  precision highp float;
  uniform float uC;
  varying vec3 vPos;
  void main() {
    vec3 ray = normalize(vPos - cameraPosition);
    vec3 center = vec3(0.0, 0.0, 1.0 - 1.0 / uC);
    float d = length(cross(ray, center - cameraPosition)) * uC;
    // Seulement autour du disque : jamais de voile sur la carte.
    float a = smoothstep(1.045, 1.0, d) * smoothstep(0.985, 1.0, d);
    gl_FragColor = vec4(vec3(0.55, 0.66, 0.74), a * a * 0.30 * smoothstep(0.9, 1.0, uC));
  }
`;

/** Segments épais en pixels : frontières, contours, arcs et faisceaux. */
export const LINE_VERT = /* glsl */ `
  ${PROJECT}
  attribute vec3 iA, iB;       // longitude, latitude, altitude
  attribute vec3 iColor;
  attribute vec3 iT;           // avancement en A et en B, décalage de départ
  uniform vec2 uSize;
  uniform float uWidth, uAltScale;
  varying vec3 vColor; varying float vT; varying float vDelay;
  void main() {
    float mid = (iA.x + iB.x) * 0.5;
    float dMid = wrapLon(mid - uCenter.x);
    float shift = dMid - mid;
    vec3 n;
    vec4 a = projectionMatrix * viewMatrix * vec4(world(iA.x + shift, iA.y, 0.0012 + iA.z * uAltScale, n), 1.0);
    vec4 b = projectionMatrix * viewMatrix * vec4(world(iB.x + shift, iB.y, 0.0012 + iB.z * uAltScale, n), 1.0);
    vec2 dir = (b.xy / b.w - a.xy / a.w) * uSize;
    float len = length(dir);
    dir = len > 1e-4 ? dir / len : vec2(1.0, 0.0);
    vec4 p = mix(a, b, position.y);
    p.xy += vec2(-dir.y, dir.x) * position.x * uWidth / uSize * p.w;
    vColor = iColor; vT = mix(iT.x, iT.y, position.y); vDelay = iT.z;
    gl_Position = p;
  }
`;

export const LINE_FRAG = /* glsl */ `
  precision highp float;
  uniform float uAlpha, uGrow, uMode;   // mode 0 : trait plein, 1 : faisceau, 2 : arc
  varying vec3 vColor; varying float vT; varying float vDelay;
  void main() {
    float alpha = uAlpha;
    if (uMode > 0.5) {
      float grow = clamp(uGrow * 1.6 - vDelay * 0.6, 0.0, 1.0);
      if (vT > grow) discard;
      alpha *= uMode < 1.5 ? 1.0 - vT / max(grow, 0.001) * 0.8 : 0.45 + 0.55 * smoothstep(grow - 0.35, grow, vT) * (1.0 - smoothstep(0.96, 1.0, uGrow) * 0.6);
    }
    gl_FragColor = vec4(vColor, alpha);
  }
`;

export const POINT_VERT = /* glsl */ `
  ${PROJECT}
  attribute vec2 iGeo;
  attribute vec3 iColor;
  attribute vec3 iShape;       // diamètre en pixels, 1 = anneau, décalage de départ
  uniform vec2 uSize;
  uniform float uGrow, uScale;
  varying vec3 vColor; varying vec2 vQ; varying float vR; varying float vRing;
  void main() {
    vec3 n;
    vec3 p = world(wrapLon(iGeo.x - uCenter.x), iGeo.y, 0.002, n);
    float facing = dot(n, normalize(cameraPosition - p));
    float seen = uC < 0.9 ? 1.0 : smoothstep(0.02, 0.14, facing);
    float grow = clamp(uGrow * 1.6 - iShape.z * 0.6, 0.0, 1.0);
    float r = (iShape.x * 0.5) * uScale * seen * (1.0 - pow(1.0 - grow, 3.0));
    vec4 clip = projectionMatrix * viewMatrix * vec4(p, 1.0);
    clip.xy += position.xy * 2.0 * (r + 2.0 * uScale) / uSize * clip.w * step(0.01, r);
    vColor = iColor; vQ = position.xy * (r + 2.0 * uScale); vR = r; vRing = iShape.y;
    gl_Position = clip;
  }
`;

export const POINT_FRAG = /* glsl */ `
  precision highp float;
  uniform float uScale;
  varying vec3 vColor; varying vec2 vQ; varying float vR; varying float vRing;
  void main() {
    float d = length(vQ);
    float disc = 1.0 - smoothstep(vR - 0.7, vR + 0.7, d);
    float edge = 1.0 - smoothstep(vR + 1.0 * uScale, vR + 2.0 * uScale, d);
    float hole = smoothstep(vR - 2.4 * uScale, vR - 1.2 * uScale, d);
    if (vRing > 0.5) { gl_FragColor = vec4(vColor, disc * max(hole, 0.14)); }
    else { gl_FragColor = vec4(mix(vec3(0.05), vColor, disc), max(disc, edge * 0.85)); }
    if (gl_FragColor.a < 0.01) discard;
  }
`;
