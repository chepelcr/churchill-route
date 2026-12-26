// UN APAREJO QUE NO DIBUJA: junta como puntos la superficie de lo que un pintor entrega en 3D, para medir en Node si algo le
// estorba a quien pasa. `cloud(paint, stepM, far)`: `far(p, m)` descarta de una vez lo que queda lejos.
import { turned } from "../../src/game/feriaMotion.js";
import { piece } from "../../src/render/c2d/rigPiece.js";

export function cloud(paint, step, far = () => false) {
  const out = [], sub = (a, b) => a.map((x, i) => x - b[i]), len = (v) => Math.hypot(...v), add = (p, tag) => { if (!far(p, 0)) out.push([...p, tag]); };
  const tri = (a, b, c, tag) => {
    const u = sub(b, a), v = sub(c, a), m = Math.max(len(u), len(v)); if (far(a, m)) return;
    const n = Math.max(1, Math.ceil(m / step)); for (let i = 0; i <= n; i++) for (let j = 0; i + j <= n; j++) add(a.map((x, k) => x + u[k] * i / n + v[k] * j / n), tag);
  };
  const poly = (P, ink) => { for (let i = 2; i < P.length; i++) tri(P[0], P[i - 1], P[i], `cara ${ink}`); };
  const line = (P, w, ink) => { for (let i = 1; i < P.length; i++) { const d = sub(P[i], P[i - 1]), l = len(d); if (far(P[i], l)) continue; for (let k = 0, n = Math.ceil(l / step); k <= n; k++) for (const [a, b] of [[0, 0], [w / 2, 0], [-w / 2, 0], [0, w / 2], [0, -w / 2]]) add([P[i - 1][0] + d[0] * k / n + a, P[i - 1][1] + d[1] * k / n + b, P[i - 1][2] + d[2] * k / n], `tubo ${ink}`); } };
  const obox = (o, a, b, c, ink) => { const at = (i, j, k) => o.map((x, q) => x + a[q] * i + b[q] * j + c[q] * k); for (const e of [-1, 1]) for (const F of [(i, j) => at(e, i, j), (i, j) => at(i, e, j), (i, j) => at(i, j, e)]) poly([F(-1, -1), F(1, -1), F(1, 1), F(-1, 1)], typeof ink === "string" ? ink : ink?.side); };
  const R = {
    C: [0, 0, 1e6], ppm: 1, shadow: false, at: (z, f) => f(), flush() {}, ink: (k) => k, faces: () => true, ground: (u, v) => [u, v], poly, glowPoly: poly, line, glowLine: line, skin: (P) => poly(P, "piel"), obox,
    box: (x, y, z0, z1, w, d, ink, ang = 0) => { const F = turned(ang, [x, y, (z0 + z1) / 2]); obox(F.p, F.f.map((q) => q * w / 2), F.s.map((q) => q * d / 2), [0, 0, (z1 - z0) / 2], ink); },
    ball() {}, dot() {}, glow() {}, puff() {}, water() {}, text() {}, panel() {}, wheel() {}, circle: () => [],
  };
  paint(R, piece); return out;
}
