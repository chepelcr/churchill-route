// LA CANCHA COMO GEOMETRÍA: su marco (centro, ángulo, medio largo y medio ancho, con el largo sobre los arcos), el
// césped achicado de un estadio (`world-props.json → stadiums3d.pitchInsets`) y la boca de los arcos. La pintan las
// calles (`c2d/streets.js`) y se juega en ella (`game/matches.js`), así que es una sola. Puro: sin DOM ni mundo.
import PROPS from "../assets/world-props.json" with { type: "json" };

const INSETS = PROPS.stadiums3d?.pitchInsets || {};

/** La boca del arco (medio ancho) y su fondo, del medio ancho de la cancha; todo en píxeles de mundo. */
export function goalMouth(hh) {
  const mouth = Math.max(5, Math.min(18, hh * 0.24));
  return { mouth, depth: Math.max(3, Math.min(8, mouth * 0.42)) };
}

/** Cada lado de un cuadrilátero se mete los metros que dice el registro para la dirección hacia la que mira (norte,
 *  sur, este, oeste), y las esquinas nuevas son los cruces de esas rectas. Devuelve el marco de la cancha chica con su
 *  `poly`, o `null` si no hay entrada o la huella no es un cuadrilátero. */
export function insetFrame(key, pts, F, ppm) {
  const I = INSETS[key];
  if (!I || !pts || pts.length !== 8) return null;
  let cx = 0, cy = 0;
  for (let i = 0; i < 8; i += 2) { cx += pts[i] / 4; cy += pts[i + 1] / 4; }
  const lines = [];
  for (let i = 0; i < 4; i++) {
    const ax = pts[i * 2], ay = pts[i * 2 + 1], bx = pts[((i + 1) % 4) * 2], by = pts[((i + 1) % 4) * 2 + 1];
    const ex = bx - ax, ey = by - ay, L = Math.hypot(ex, ey) || 1;
    let nx = -ey / L, ny = ex / L;
    if (nx * ((ax + bx) / 2 - cx) + ny * ((ay + by) / 2 - cy) < 0) { nx = -nx; ny = -ny; }
    const dir = Math.abs(nx) > Math.abs(ny) ? (nx > 0 ? "east" : "west") : (ny > 0 ? "south" : "north");
    const d = (I[dir] || 0) * ppm;
    lines.push({ px: ax - nx * d, py: ay - ny * d, ex, ey });
  }
  const out = [];
  for (let i = 0; i < 4; i++) {
    const a = lines[(i + 3) % 4], b = lines[i], den = a.ex * b.ey - a.ey * b.ex;
    const t = ((b.px - a.px) * b.ey - (b.py - a.py) * b.ex) / den;
    out.push(a.px + a.ex * t, a.py + a.ey * t);
  }
  return { ...F, ...extent(out, F.ang), poly: out };
}

// el centro y las medias medidas de un polígono sobre un ángulo dado
function extent(pts, ang) {
  const ca = Math.cos(ang), sa = Math.sin(ang);
  let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
  for (let i = 0; i < pts.length; i += 2) {
    const u = pts[i] * ca + pts[i + 1] * sa, v = -pts[i] * sa + pts[i + 1] * ca;
    u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v);
  }
  const um = (u0 + u1) / 2, vm = (v0 + v1) / 2;
  return { cx: um * ca - vm * sa, cy: um * sa + vm * ca, hw: (u1 - u0) / 2, hh: (v1 - v0) / 2 };
}

/** El marco donde se juega un campo del mundo (`W.FIELDS`), y si le queda un anillo alrededor del césped. */
export function pitchOf(field, key, ppm) {
  const poly = field.footprint;
  let F = { cx: field.cx, cy: field.cy, ang: field.ang || 0, hw: field.hw, hh: field.hh };
  if (!(F.hw > 0)) F = { ang: F.ang, ...extent(poly, F.ang) };
  if (F.hh > F.hw) F = { ...F, ang: F.ang + Math.PI / 2, hw: F.hh, hh: F.hw };
  const small = insetFrame(key, poly, F, ppm);
  return { ...(small || F), ring: !!small };
}

/** El punto penal, en píxeles desde la línea de fondo, y el área que lo rodea: su fondo, su medio ancho y su margen. */
export function penaltyArea(hw, hh, boxes) {
  const m = Math.max(6, Math.min(hw, hh) * 0.10), inset = boxes === "penalty" ? 0 : m;
  const bw = Math.min(hw * 0.28, hh * 0.9), bh = Math.max(12, Math.min(hh - m - 4, hh * 0.60));
  return { m, inset, bw, bh, spot: inset + bw * 0.72 };
}
export const penaltySpot = (hw, hh, boxes) => penaltyArea(hw, hh, boxes).spot;
