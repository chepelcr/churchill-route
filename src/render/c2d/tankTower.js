// EL TANQUE DEL PARQUE POR DENTRO, en 3D: la verja corrediza del este, el caracol, el depósito vacío con su puerta y el mirador del lado del
// mar. La torre, las aletas, la cornisa y la cúpula siguen siendo el cuerpo de `centro.json`; su balcón y su cilindro (`only2d`) los arma
// este pintor, que sí los deja abiertos. Lo que se pisa sale de la misma cuenta (`domain/tank.js`).
import { TANK, TANK_TOWER as D, tankSpeakers } from "../../domain/tank.js";
import { WATER_TOWER } from "../../domain/stairLifts.js";
import { hash01 } from "./primitives.js";
import { piece } from "./rigPiece.js";
import { flat, on, patch, stairLamps, treads } from "./spiralStairs.js";
import { liftDeck, rail } from "./stairLifts.js";

const { gate: G, top: L, deck: K, inks: I, halfM: HALF } = TANK, Z = TANK.floorM, UNDER = Z - L.slabM, TAU = Math.PI * 2, N = 64, step = TAU / N;
const HOME = { p: [0, 0, 0], f: [1, 0, 0], s: [0, 1, 0], up: [0, 0, 1] }, IN = L.rM - L.wallM, BALCONY = 4.7, HOLE = TANK.innerRM + 0.02;
const way = Math.asin(L.exitHalfM / L.rM), mid = Math.PI / 2;
// los paños del cilindro: la puerta cae justo entre dos cortes
const cuts = [...Array.from({ length: N + 1 }, (_, i) => mid + way + (TAU - 2 * way) * i / N)];

function shell(R) {
  const rows = [Z, Z + 0.9, Z + L.waterM, L.topM + 0.1];
  for (let i = 0; i < N; i++) {
    const a = cuts[i], b = cuts[i + 1];
    patch(R, L.rM, L.rM, a, b, Z, rows[3], I.wall);
    for (let j = 0; j < 3; j++) patch(R, IN, IN, a, b, rows[j], rows[j + 1], [I.tide, I.wet, I.wall][j]);
    // lo que chorreó por fuera, y el óxido que dejó el agua por dentro
    const h = hash01(i * 3.7), q = (a + b) / 2, w = 0.02 + hash01(i * 9.1) * 0.03;
    if (h > 0.45) patch(R, L.rM + 0.01, L.rM + 0.01, q - w, q + w, rows[3] - 0.8 - h * 3, rows[3], I.stain);
    if (h < 0.35) patch(R, IN - 0.012, IN - 0.012, q - w / 4, q + w / 4, rows[2] - 0.2 - h * 2.4, rows[2] + 0.05, I.rust);
  }
  // el vano: sus dos cantos, el dintel y lo que queda encima
  const zd = Z + L.doorHM;
  for (const a of [mid - way, mid + way]) R.poly([on(IN, a, Z), on(L.rM, a, Z), on(L.rM, a, zd), on(IN, a, zd)], I.slab);
  for (let i = 0; i < 6; i++) { const a = mid - way + 2 * way * i / 6, b = a + 2 * way / 6; patch(R, L.rM, L.rM, a, b, zd, rows[3], I.wall); patch(R, IN, IN, a, b, zd, rows[3], I.wall); flat(R, IN, L.rM, a, b, zd, I.slab); flat(R, IN - 0.01, L.rM, a, b, Z + 0.01, I.floor); }
  for (let i = 0; i < N; i++) R.poly([on(0, 0, L.topM), on(IN, i * step, L.topM), on(IN, (i + 1) * step, L.topM)], I.ceiling);
}
function floors(R) {
  for (let i = 0; i < N; i++) {
    const a = i * step, b = a + step;
    flat(R, 0, HOLE, a, b, 0.03, i % 2 ? I.floor : I.floorAlt);                        // abajo
    flat(R, HOLE, BALCONY, a, b, UNDER, I.under); patch(R, HOLE, HOLE, a, b, UNDER, Z, I.riser);
    flat(R, HOLE, IN, a, b, Z, I.floor); flat(R, L.rM - 0.01, BALCONY, a, b, Z, I.slab); patch(R, BALCONY, BALCONY, a, b, UNDER, Z, I.under);
  }
  // el descanso de arriba, abierto donde llega la escalera, con su baranda
  const n = 24, W = D.wellTurn; for (let i = 0; i < n; i++) { const a = D.angleOf(W * i / n), b = D.angleOf(W * (i + 1) / n); flat(R, 0, HOLE, a, b, Z, i % 2 ? I.floor : I.floorAlt); flat(R, 0, HOLE, a, b, UNDER, I.soffit); }
  const e = D.angleOf(W), s = D.angleOf(0);
  for (const a of [e, s]) R.poly([on(0, a, UNDER), on(HOLE, a, UNDER), on(HOLE, a, Z), on(0, a, Z)], I.riser);
  for (const h of [0.5, 0.95]) R.line([on(0.3, e, Z + h), on(IN - 0.02, e, Z + h)], 0.05, I.iron);
  for (const r of [0.3, 1.4, 2.5, 3.6]) R.line([on(r, e, Z), on(r, e, Z + 0.95)], 0.05, I.iron);
}
function balcony(R) {
  const H = K.rail, bars = (a, b) => { for (let k = 1; k <= H.tubes; k++) R.line([[...a, Z + H.hM * k / H.tubes], [...b, Z + H.hM * k / H.tubes]], H.tubeM, I.iron); }, post = (p) => R.line([[...p, Z], [...p, Z + H.hM]], H.postM, I.iron);
  const r = BALCONY - 0.09, open = (p) => p[1] > 0 && Math.abs(p[0]) < K.halfM;
  for (let i = 0; i < 48; i++) { const a = on(r, i / 48 * TAU, 0).slice(0, 2), b = on(r, (i + 1) / 48 * TAU, 0).slice(0, 2); if (open(a) || open(b)) continue; bars(a, b); if (i % 2 === 0) post(a); }
  // el mirador: su losa sobre tres ménsulas, y la baranda en sus tres lados
  const v0 = L.rM - 0.1, v1 = K.outM, w = K.halfM;
  R.box(0, (v0 + v1) / 2, UNDER, Z + 0.005, w * 2, v1 - v0, I.slab);
  for (const u of [-w + 0.25, 0, w - 0.25]) for (const e of [-0.12, 0.12]) R.poly([[u + e, HALF, UNDER - 0.85], [u + e, v1 - 0.3, UNDER], [u + e, HALF, UNDER]], I.under);
  for (const u of [-w + 0.25, 0, w - 0.25]) R.poly([[u - 0.12, HALF, UNDER - 0.85], [u + 0.12, HALF, UNDER - 0.85], [u + 0.12, v1 - 0.3, UNDER], [u - 0.12, v1 - 0.3, UNDER]], I.riser);
  const x = w - 0.09, y = v1 - 0.09, line = (a, b) => { bars(a, b); const n = Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / H.everyM); for (let i = 0; i <= n; i++) post([a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n]); };
  line([-x, 4.15], [-x, y]); line([-x, y], [x, y]); line([x, y], [x, 4.15]);
}
// la hoja de la verja, de los mismos hierros que las otras: barrotes, tres marcos concéntricos y su fila de cuadros arriba
function leaf(R) {
  const w = G.halfM, h = G.hM - 0.12, bar = 0.05, sill = h - 0.55;
  const frame = (d) => R.line([[0, -w + d, 0.06 + d], [0, w - d, 0.06 + d], [0, w - d, sill - d], [0, -w + d, sill - d], [0, -w + d, 0.06 + d]], bar, I.iron);
  for (const d of [0.03, 0.3, 0.57]) frame(d);
  for (let v = -w + 0.03; v <= w; v += (2 * w - 0.06) / 8) R.line([[0, v, 0.05], [0, v, h]], bar * 0.8, I.iron);
  for (const z of [0.05, sill, h]) R.line([[0, -w, z], [0, w, z]], bar * 1.4, I.iron);
}
// un parlante de la villa: la caja colgada de su pared, echada hacia quien sube, con sus dos conos
function speakers(R) {
  const Q = TANK.speakers, [w, d, h] = Q.sizeM, tilt = 0.28, c = Math.cos(tilt), s = Math.sin(tilt);
  for (const { a, z } of tankSpeakers) {
    const n = [-Math.cos(a), -Math.sin(a)], t = [-n[1], n[0]], r = HALF - 0.35 - d * 0.75, o = [-n[0] * r, -n[1] * r, z];
    const f = [n[0] * c, n[1] * c, -s], up = [n[0] * s, n[1] * s, c], at = (x, y, k) => [0, 1, 2].map((i) => o[i] + t[i] * x + up[i] * y + f[i] * k);
    t[2] = 0;
    R.obox(o, f.map((q) => q * d / 2), t.map((q) => q * w / 2), up.map((q) => q * h / 2), Q.case);
    R.line([at(0, 0, -d / 2), [-n[0] * (HALF - 0.35), -n[1] * (HALF - 0.35), z]], 0.07, Q.trim);
    for (const [y, k] of [[-0.14, 0.19], [0.24, 0.1]]) for (const [q, lift, ink] of [[k, 0.01, Q.trim], [k * 0.86, 0.02, Q.cone], [k * 0.4, 0.03, Q.dust]])
      R.poly(Array.from({ length: 12 }, (_, i) => at(Math.cos(i / 12 * TAU) * q, y + Math.sin(i / 12 * TAU) * q, d / 2 + lift)), ink);
    R.glow(at(w * 0.36, -h * 0.42, d / 2 + 0.03), 0.03, Q.led);
  }
}
/** El interior en el marco del tanque; `open`: la verja, 0..1; `lift`: la plataforma en viaje; `music`: los parlantes de la villa. */
export function tankTower(R, { open = 0, lift = null, music = false }) {
  piece(R, "tanque:adentro", HOME, (R) => R.at(1, () => {
    treads(R, D, I, { rail: I.iron, posts: true }); floors(R); shell(R); balcony(R); rail(R, WATER_TOWER);
    R.line([[G.railM, G.v - G.halfM, G.hM], [G.railM, G.v + G.halfM + G.slideM, G.hM]], 0.1, I.iron);   // el riel
  }));
  if (lift?.L === WATER_TOWER) liftDeck(R, WATER_TOWER, lift.k, lift.focus);
  piece(R, "tanque:luces", HOME, (R) => R.at(1, () => { stairLamps(R, D, I, I.iron); R.line([[0, 0, L.topM], [0, 0, L.topM - 0.5]], 0.05, I.iron); R.glow([0, 0, L.topM - 0.6], 0.2, I.lens); }));
  if (music) piece(R, "tanque:parlantes", HOME, (R) => R.at(1, () => speakers(R)));
  piece(R, "tanque:verja", { ...HOME, p: [G.railM, G.v + G.slideM * open, 0] }, (R) => R.at(1, () => leaf(R)));
}
