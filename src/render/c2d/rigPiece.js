// UNA PIEZA RÍGIDA del aparejo: se arma UNA vez en su propio marco y después sólo se mueve. En 3D es una malla que se
// guarda y se repite (`three/parts.js`); en el lienzo, los mismos trazos pasados por su marco. `F` sale de
// `game/feriaMotion.js` ({ p, f, up, s }, en metros del juego).
import { aim, put } from "../../game/feriaMotion.js";

function moved(R, F) {
  const at = (p) => put(F, p), v = (q) => aim(F, q), M = {
    ...R, C: R.C,
    at: (h, fn) => R.at(put(F, [0, 0, h])[2], fn),
    line: (pts, w, ink) => R.line(pts.map(at), w, ink),
    glowLine: (pts, w, ink) => R.glowLine(pts.map(at), w, ink),
    poly: (pts, ink, edge, w) => R.poly(pts.map(at), ink, edge, w),
    glowPoly: (pts, ink) => R.glowPoly(pts.map(at), ink),
    dot: (p, r, ink) => R.dot(at(p), r, ink),
    glow: (p, r, ink) => R.glow(at(p), r, ink),
    ball: (p, r, ink, n) => R.ball(at(p), r, ink, n),
    obox: (o, a, b, d, ink) => R.obox(at(o), v(a), v(b), v(d), ink),
    box: (x, y, z0, z1, w, d, ink, ang = 0) => {
      const c = Math.cos(ang), s = Math.sin(ang);
      M.obox([x, y, (z0 + z1) / 2], [c * w / 2, s * w / 2, 0], [-s * d / 2, c * d / 2, 0], [0, 0, (z1 - z0) / 2], ink);
    },
    skin: R.skin && ((P, inks, N, glow) => R.skin(P.map(at), inks, N && N.map(v), glow)),
    soft: (x, y, z0, z1, w, d, ink) => M.box(x, y, z0, z1, w, d, ink),
    faces: (p, n) => R.faces(at(p), v(n)),
  };
  return M;
}
/** `opts.gloss`: esmaltada, con el brillo de `materials.json → carousels.rides.gloss` (sólo en 3D). `opts.pixel`: de cuadritos (`materials.json → voxelSkin`). */
export function piece(R, name, F, paint, opts) {
  if (R.part) R.part(name, F, paint, opts); else paint(moved(R, F));
}
