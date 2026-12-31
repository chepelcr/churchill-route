// EL TRAMPOLÍN Y LOS GO-KARTS de la explanada del Faro (`game/faroPlay.js`; medidas y tintas, `materials.json → punta.faro.play`).
import PROPS from "../../assets/world-props.json" with { type: "json" };
import { WORLD2D as W } from "../../world2d/index.js";
import { state } from "../../game/state.js";
import { FARO } from "../../domain/faro.js";
import { sink3d } from "../sink3d.js";
import { faroKarts, jumpBody, jumpPose, trampolineAt, trampolineFolk } from "../../game/faroPlay.js";
import { lookFor } from "../../avatar/people.js";
import { ctx } from "./gfx.js";
import { queueBodyLike } from "./bodies.js";
import { makeRig } from "./rig3d.js";
import { paintDancer } from "./people3d.js";
import { castShadow, localShadow, sunShadow, sweptDisc, sweptShadow } from "./shadows.js";
import { piece } from "./rigPiece.js";
import { toReach, wheelGrips } from "../../domain/steering.js";

const P = FARO.play, J = P.trampoline, K = P.karts, TAU = Math.PI * 2, SHADE = PROPS.signs.banca.view3d.shade;
const HOME = { p: [0, 0, 0], f: [1, 0, 0], s: [0, 1, 0], up: [0, 0, 1] }, N = 24;
const on = (r, a, z) => [Math.cos(a) * r, Math.sin(a) * r, z];
const ring = (R, r0, r1, z0, z1, ink) => { for (let i = 0; i < N; i++) { const a = i / N * TAU, b = (i + 1) / N * TAU; R.poly([on(r0, a, z0), on(r1, a, z1), on(r1, b, z1), on(r0, b, z0)], typeof ink === "function" ? ink(i) : ink); } };

// EL TRAMPOLÍN, de verdad: patas en U forradas, el aro de tubo, la lona colgada de sus resortes, el colchón de la orla y la red alta con
// sus parales forrados. La lona se hunde donde cae cada quien
function frame(R) {
  const I = J.inks, r = J.rM, h = J.hM, top = h + J.netM, tube = (z, w, ink, rr = r) => { for (let i = 0; i < 40; i++) R.line([on(rr, i / 40 * TAU, z), on(rr, (i + 1) / 40 * TAU, z)], w, ink); };
  for (let i = 0; i < J.poles; i++) { const a = (i + 0.5) / J.poles * TAU, e = 0.13; R.line([on(r, a - e, h - 0.08), on(r + 0.12, a - e, 0.06), on(r + 0.12, a + e, 0.06), on(r, a + e, h - 0.08)], 0.12, I.leg); }
  tube(h - 0.08, 0.14, I.ring);
  // el colchón, por gajos de dos colores, con su canto hacia afuera
  for (let i = 0; i < 40; i++) { const a = i / 40 * TAU, b = (i + 1) / 40 * TAU, ink = i % 8 < 4 ? I.pad : I.padAlt, q = r - J.padM; R.poly([on(q, a, h + 0.05), on(r + 0.12, a, h + 0.05), on(r + 0.12, b, h + 0.05), on(q, b, h + 0.05)], ink); R.poly([on(r + 0.12, a, h - 0.13), on(r + 0.12, a, h + 0.05), on(r + 0.12, b, h + 0.05), on(r + 0.12, b, h - 0.13)], ink); R.poly([on(q, a, h - 0.08), on(q, a, h + 0.05), on(q, b, h + 0.05), on(q, b, h - 0.08)], ink); }
  // la red: parales, el aro de arriba y la malla, con la entrada abierta del lado de la calle
  for (let i = 0; i < J.poles; i++) { const a = (i + 0.5) / J.poles * TAU; R.line([on(r + 0.2, a, h - 0.4), on(r + 0.2, a, top)], 0.17, i % 2 ? I.padAlt : I.pad); R.line([on(r + 0.2, a, top), on(r + 0.2, a, top + 0.1)], 0.24, I.ring); }
  // de poste a poste, recta: el aro y la malla cuelgan de los parales y terminan justo en ellos; la entrada es un vano entero, el de la escalera
  const at = (i, z) => on(r + 0.2, (i + 0.5) / J.poles * TAU, z), span = (i, k, z) => { const p = at(i, z), q = at(i + 1, z); return [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k, z]; }, door = J.poles - 1, many = 9;
  for (let i = 0; i < J.poles; i++) {
    R.line([at(i, top), at(i + 1, top)], 0.07, I.ring); if (i === door) continue;
    for (let k = 0; k < 5; k++) R.line([at(i, h + 0.05 + (J.netM - 0.05) * k / 5), at(i + 1, h + 0.05 + (J.netM - 0.05) * k / 5)], k ? 0.022 : 0.04, I.net);
    for (let k = 1; k < many; k++) R.line([span(i, k / many, h + 0.05), span(i, k / many, top)], 0.018, I.net);
  }
  // la escalerita de la entrada
  for (const e of [-1, 1]) R.line([[r + 0.85, e * 0.36, 0.02], [r + 0.16, e * 0.36, h]], 0.08, I.ring);
  for (let k = 1; k < 5; k++) { const q = k / 5; R.line([[r + 0.85 - 0.69 * q, -0.36, h * q], [r + 0.85 - 0.69 * q, 0.36, h * q]], 0.09, I.ring); }
}
/** La lona con los hoyos de quienes están cayendo: `dips`, [u, v, hondo]. */
function mat(R, dips) {
  const r = J.rM - J.padM + 0.12, z = (u, v) => dips.reduce((m, [a, b, d]) => m - d * Math.exp(-((u - a) ** 2 + (v - b) ** 2) / 1.9), J.hM - 0.04), K = [0, 0.22, 0.42, 0.6, 0.76, 0.9, 1], n = 28;
  const p = (k, i) => { const a = i / n * TAU, u = Math.cos(a) * r * k, v = Math.sin(a) * r * k; return [u, v, k === 1 ? J.hM - 0.04 : z(u, v)]; };
  for (let q = 0; q + 1 < K.length; q++) for (let i = 0; i < n; i++) R.poly(q ? [p(K[q], i), p(K[q + 1], i), p(K[q + 1], i + 1), p(K[q], i + 1)] : [p(0, i), p(K[1], i), p(K[1], i + 1)], J.inks.mat);
  // las dos líneas de costura, que dejan ver cómo cede
  for (const k of [K[2], K[4]]) for (let i = 0; i < n; i++) { const a = p(k, i), b = p(k, i + 1); R.line([[a[0], a[1], a[2] + 0.02], [b[0], b[1], b[2] + 0.02]], 0.05, J.inks.spring); }
}
const looks = J.folk.map((_, i) => lookFor("puerto", `trampolin${i}`));

const { dark: DARK, rubber: RUBBER, steel: STEEL, seat: SEAT, plate: PLATE, engine: ENGINE, tread: TREAD, brake: BRAKE } = K.parts;
/** El mismo aparejo con todo `k` veces más grande: el kart se dibuja en sus medidas reales y crece entero. */
const big = (R, k) => { const m = (p) => p.map((q) => q * k); return { box: (u, v, a, b, l, w, ink) => R.box(u * k, v * k, a * k, b * k, l * k, w * k, ink), obox: (c, a, b, d, ink) => R.obox(m(c), m(a), m(b), m(d), ink), line: (p, w, ink) => R.line(p.map(m), w * k, ink), poly: (p, ink) => R.poly(p.map(m), ink) }; }, Z = K.scaleK;
function kartBody(R, ink) {
  R.box(0, 0, 0.1, 0.17, 1.55, 0.62, DARK);                                               // la bandeja
  R.box(0.88, 0, 0.12, 0.3, 0.24, 1.05, ink); R.box(0.66, 0, 0.17, 0.42, 0.34, 0.42, ink); R.box(0.6, 0, 0.42, 0.47, 0.24, 0.3, PLATE);   // la trompa con su número
  for (const e of [-1, 1]) { R.box(0, e * 0.52, 0.12, 0.32, 0.86, 0.2, ink); R.box(0, e * 0.52, 0.32, 0.35, 0.8, 0.14, PLATE); }
  R.box(-0.96, 0, 0.18, 0.3, 0.09, 1.15, DARK);
  R.box(-K.seatBackM / Z, 0, 0.17, K.seatM / Z, 0.46, 0.46, SEAT); R.obox([-0.46, 0, 0.47], [0.04, 0, 0], [0, 0.22, 0], [-0.09, 0, 0.28], SEAT);
  for (const e of [-1, 1]) R.box(-0.24, e * 0.24, 0.2, 0.42, 0.42, 0.05, SEAT);
  R.box(-0.68, 0.2, 0.17, 0.5, 0.32, 0.3, STEEL); R.box(-0.68, -0.22, 0.17, 0.34, 0.26, 0.24, ENGINE);
  R.line([[0.55, 0, 0.3], [0.24, 0, 0.62]], 0.04, STEEL);
}
// EL VOLANTE DEL KART: con esta cuenta se dibuja y se agarra (`domain/steering.js`)
const WHEEL = { at: [0.22 * Z, 0, 0.64 * Z], rM: 0.17 * Z, tubeM: 0.035 * Z, tiltDeg: 43.8 }, WHEEL_K = 1.3;
/** Las manos de quien maneja el kart, en el volante y girando con él. */
export const kartGrips = (k) => toReach(wheelGrips(WHEEL.at, WHEEL, k.wheel * WHEEL_K), [-K.seatBackM, 0, 0]);
function steer(R) {
  const point = (a) => on(WHEEL.rM, a, 0);
  for (let i = 0; i < 12; i++) R.line([point(i / 12 * TAU), point((i + 1) / 12 * TAU)], WHEEL.tubeM, RUBBER);
  R.line([point(0), point(Math.PI)], 0.03 * Z, RUBBER);
}
function wheel(R, w) { const r = 0.2, n = 14; for (let i = 0; i < n; i++) { const a = i / n * TAU, b = (i + 1) / n * TAU, p = (q, k, y) => [Math.cos(q) * k, y, Math.sin(q) * k]; R.poly([p(a, r, -w), p(b, r, -w), p(b, r, w), p(a, r, w)], i % 2 ? RUBBER : TREAD); for (const y of [-w, w]) { R.poly([p(a, r, y), p(b, r, y), p(b, 0.1, y), p(a, 0.1, y)], RUBBER); R.poly([p(a, 0.1, y), p(b, 0.1, y), [0, y, 0]], i % 7 ? STEEL : DARK); } } }
/** Un kart en su marco: la carrocería, las cuatro llantas, el volante y la luz de freno. */
export function paintKart(R, k) {
  piece(R, `faro:kart:${k.ink}`, HOME, (R) => R.at(0.5 * Z, () => kartBody(big(R, Z), k.ink)));
  for (const [u, v, turns] of [[0.62, 0.52, 1], [0.62, -0.52, 1], [-0.62, 0.55, 0], [-0.62, -0.55, 0]]) {
    const a = turns ? k.wheel * 0.42 : 0, c = Math.cos(a), s = Math.sin(a), q = -k.roll, cq = Math.cos(q), sq = Math.sin(q);
    piece(R, `faro:rueda:${turns ? "del" : "tras"}`, { p: [u * Z, v * Z, 0.2 * Z], f: [c * cq, s * cq, sq], s: [-s, c, 0], up: [-c * sq, -s * sq, cq] }, (R) => R.at(0.4 * Z, () => wheel(big(R, Z), turns ? 0.09 : 0.13)));
  }
  const q = k.wheel * WHEEL_K, c = Math.cos(q), s = Math.sin(q);
  const tilt = WHEEL.tiltDeg * Math.PI / 180, x = Math.sin(tilt), z = Math.cos(tilt);
  piece(R, "faro:timon", { p: WHEEL.at, f: [x * c, s, z * c], s: [-x * s, c, -z * s], up: [-z, 0, x] },
    (R) => R.at(WHEEL.at[2], () => steer(R)));
  // la luz de freno
  if (k.brake) for (const e of [-1, 1]) R.at(0.5 * Z, () => R.box(-1.01 * Z, e * 0.42 * Z, 0.2 * Z, 0.27 * Z, 0.04 * Z, 0.16 * Z, BRAKE));
}
const seen = (v, x, y, m) => x > v.x0 - m && x < v.x1 + m && y > v.y0 - m && y < v.y1 + m;

/** Se encolan con lo que se levanta. `t`, segundos. */
export function drawFaroPlay(view, t) {
  const f = W.landmarkById("faro"), ppm = W.PX_PER_M; if (!f || !seen(view, f.x, f.y, 90 * ppm)) return;
  const T = trampolineAt(), walk = state.parkWalk, mine = walk?.play?.kind === "jump" && !walk.play.out;
  if (seen(view, T.x, T.y, 14 * ppm)) {
    // cinco brincan siempre, cada quien por su pedazo de lona
    const folk = trampolineFolk(t), dips = folk.map((q) => [q.u, q.v, Math.max(0, -q.B.z) * q.scale]); if (mine && walk.play.body) dips.push([walk.play.body.u, walk.play.body.v2, Math.max(0, -walk.play.body.z)]);
    { const s = sunShadow(J.hM); castShadow(ctx, () => ctx.fill(sweptDisc(new Path2D(), T.x, T.y, J.rM * ppm, s.dx, s.dy))); }
    queueBodyLike({ x: T.x, y: T.y, paint: () => {
      const R = makeRig(ctx, T.x, T.y, 0, ppm, state.cam, "cam", SHADE, J.hM + J.netM);
      R.at(J.hM, () => mat(R, dips));
      folk.forEach((q, i) => {
        const B = q.B, up = B.phase === "air", P = jumpBody(T.x + q.u * ppm, T.y + q.v * ppm, q.ang, B, q.scale), SK = sink3d();
        if (SK?.avatar?.(q, looks[i], { x: P.x, y: P.y, facing: q.ang, baseM: J.hM + (up ? P.z : P.z * q.scale), scale: q.scale, arms: "brinco", ph: jumpPose(B), ...(Math.abs(B.lean) > 0.02 ? { basis: P.basis } : {}) })) return;
        paintDancer(R, q.u, q.v, J.hM, { t: 0, rate: 0, ph: Math.PI / 2, jumpM: B.z, scale: q.scale, hue: i * 70, ang: q.ang, owner: q, avatar: looks[i] });
      });
      piece(R, "faro:trampolin", HOME, (R) => R.at(J.hM + 0.1, () => frame(R)));
      R.flush();
    } });
  }
  for (const k of faroKarts()) {
    if (!seen(view, k.x, k.y, 4 * ppm)) continue;
    k.roll = (k.roll || 0) + k.v * Math.min(0.05, Math.max(0, t - (k.t ?? t))) / (0.2 * Z); k.t = t;
    { const s = localShadow(sunShadow(0.35), k.a), a = ppm * Z, b = 0.62 * ppm * Z;
      ctx.save(); ctx.translate(k.x, k.y); ctx.rotate(k.a); castShadow(ctx, () => ctx.fill(sweptShadow(new Path2D(), [[-a, -b], [a, -b], [a, b], [-a, b]], s.dx, s.dy, true))); ctx.restore(); }
    queueBodyLike({ x: k.x, y: k.y, paint: () => {
      const R = makeRig(ctx, k.x, k.y, k.a, ppm, state.cam, "cam", SHADE, 0.7 * Z);
      paintKart(R, k);
      R.flush();
    } });
  }
}
