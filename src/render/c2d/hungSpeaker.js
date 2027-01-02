// UNA CAJA COLGADA: el parlante de dos conos que cuelga de una pared (el tanque del parque, `tankTower.js`) o de un poste (la
// feria, `feriaSpeakers.js`), echado hacia la gente, con su brazo.
const TAU = Math.PI * 2;
/** `o`: su centro; `n`: hacia dónde suena, [u, v]; `tilt`: cuánto mira hacia abajo; `to`: de dónde cuelga el brazo. `Q`: su medida
 *  (`sizeM`: [ancho, fondo, alto]) y sus tintas (`case`, `trim`, `cone`, `dust`, `led`). */
export function hungSpeaker(R, Q, o, n, tilt, to) {
  const [w, d, h] = Q.sizeM, K = h / 0.86, c = Math.cos(tilt), s = Math.sin(tilt), t = [-n[1], n[0], 0];
  const f = [n[0] * c, n[1] * c, -s], up = [n[0] * s, n[1] * s, c], at = (x, y, k) => [0, 1, 2].map((i) => o[i] + t[i] * x + up[i] * y + f[i] * k);
  R.obox(o, f.map((q) => q * d / 2), t.map((q) => q * w / 2), up.map((q) => q * h / 2), Q.case);
  R.line([at(0, 0, -d / 2), to], 0.07, Q.trim);
  for (const [y, k] of [[-0.14 * K, 0.19 * K], [0.24 * K, 0.1 * K]]) for (const [q, lift, ink] of [[k, 0.01, Q.trim], [k * 0.86, 0.02, Q.cone], [k * 0.4, 0.03, Q.dust]])
    R.poly(Array.from({ length: 12 }, (_, i) => at(Math.cos(i / 12 * TAU) * q, y + Math.sin(i / 12 * TAU) * q, d / 2 + lift)), ink);
  R.glow(at(w * 0.36, -h * 0.42, d / 2 + 0.03), 0.03 * K, Q.led);
}
