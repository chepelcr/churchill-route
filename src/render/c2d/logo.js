// UN LOGO COMO DATA (`feriaAssets.json → dj.view3d.logo`): polígonos y trazos en los píxeles del arte original, y dos formas de
// acomodarlo. El motor no sabe qué dice: traza lo que el registro trae, así que se ve nítido en la pantalla de LED, en el
// piso de la tarima y sobre el dosel, a cualquier tamaño. Puro: sólo necesita un contexto de lienzo.
import { yearStrokes, yearWidth } from "../../domain/yearDigits.js";
const trace = (g, pts, r, close) => {
  g.beginPath();
  g.moveTo(...pts[0]);
  for (let i = 1; i < pts.length - (close ? 0 : 1); i++) g.arcTo(...pts[i], ...pts[(i + 1) % pts.length], r);
  if (close) g.closePath(); else g.lineTo(...pts[pts.length - 1]);
};
function part(g, P) {
  for (const poly of P.polys || []) { trace(g, poly, 0, true); g.fill(); }
  for (const s of P.strokes || []) { g.lineWidth = s.w; trace(g, s.pts, s.rPx || 0, false); g.stroke(); }
}
const size = ([x0, y0, x1, y1]) => [x1 - x0, y1 - y0];

/**
 * El logo centrado en el origen, tan grande como quepa en `w` x `h`. `layout`: `"stack"` es el original, la figura encima del
 * nombre; `"wide"`, la figura a la izquierda y el nombre al lado, para una franja larga.
 */
export function paintLogo(g, L, layout, w, h, ink) {
  g.save();
  g.fillStyle = g.strokeStyle = ink; g.lineCap = "butt"; g.lineJoin = "miter";
  const put = (P, cx, cy, k) => { const [x0, y0, x1, y1] = P.box; g.save(); g.translate(cx, cy); g.scale(k, k); g.translate(-(x0 + x1) / 2, -(y0 + y1) / 2); part(g, P); g.restore(); };
  if (layout === "wide") {
    const [mw, mh] = size(L.mark.box), [nw, nh] = size(L.name.box), kn = mh * L.wide.nameK / nh, gap = mh * L.wide.gapK, W = mw + gap + nw * kn;
    const k = Math.min(w / W, h / mh);
    put(L.mark, (-W / 2 + mw / 2) * k, 0, k); put(L.name, (W / 2 - nw * kn / 2) * k, mh * L.wide.dropK * k, kn * k);
  } else {
    const bx = [L.mark, L.name, L.tag].map((P) => P.box), x0 = Math.min(...bx.map((b) => b[0])), y0 = Math.min(...bx.map((b) => b[1])), x1 = Math.max(...bx.map((b) => b[2])), y1 = Math.max(...bx.map((b) => b[3]));
    const k = Math.min(w / (x1 - x0), h / (y1 - y0));
    g.scale(k, k); g.translate(-(x0 + x1) / 2, -(y0 + y1) / 2);
    for (const P of [L.mark, L.name, L.tag]) part(g, P);
  }
  g.restore();
}

/** El año (`domain/yearDigits.js`) centrado en el origen, tan grande como quepa en `w` x `h`. */
export function paintYear(g, text, w, h, ink) {
  const k = Math.min(w / (yearWidth(text) + 0.2), h / 1.2);
  g.save(); g.strokeStyle = ink; g.lineWidth = k * 0.15; g.lineCap = g.lineJoin = "round";
  for (const line of yearStrokes(text)) { g.beginPath(); line.forEach(([x, y], i) => g[i ? "lineTo" : "moveTo"](x * k, (0.5 - y) * k)); g.stroke(); }
  g.restore();
}
