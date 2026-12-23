import { carousel } from "./carousel.js";
import { stage } from "./djStage.js";
import { piece } from "./rigPiece.js";
import { mixColor } from "./gfx.js";
import { SHIP_DOOR, doorK, frame, hinge, hammerCabin, hammerHub, occupied, seatFrame, shipBench, shipDeck, shipHull, steady, wheelCabin } from "../../game/feriaMotion.js";
import { coaster, foodstall, octopus, rink, shooting, swings, tagada } from "./feriaRides.js";
// LAS FORMAS DE LA FERIA EN 3D — la geometría de cada juego que se levanta y se mueve.
//
// Mismo corte que la flora: la ESPECIE es data y la FORMA es código. `feriaAssets.json → <juego>.view3d`
// dice qué forma lo dibuja, sus medidas (en metros, o en fracciones de su radio con sufijo K) y todas
// sus tintas; acá queda cómo se arma una rueda de Chicago, un martillo, un barco pirata, una tómbola,
// una casa del terror con el aparejo de `rig3d.js`. La tarima del DJ está en `djStage.js`; la Tagada, el Pulpo, las
// sillas, los chocones, el Gusanito, el tiro al blanco y los puestos de comida, en `feriaRides.js`.
//
// Cada forma ENCOLA sus piezas con su altura (`R.at`) y quien llama hace `R.flush()`. La misma forma
// se corre dos veces por cuadro: una con el mapeo del sol (su sombra, de un solo color) y otra con el
// de la cámara. El movimiento sale del reloj `t` y de la fase del juego, igual que el arte plano.
const TAU = Math.PI * 2;
const pick = (list, i) => list[((i % list.length) + list.length) % list.length];

// un pedazo de tubo entre dos puntos, con su celosía: dos largueros y el zigzag entre ellos (`w` el vector que los separa)
function truss(R, a, b, w, n, tubeM, ink, zigInk = ink) {
  const at = (k, e) => [0, 1, 2].map((i) => a[i] + (b[i] - a[i]) * k + w[i] * e);
  for (const e of [-1, 1]) R.line([at(0, e), at(1, e)], tubeM, ink);
  R.line(Array.from({ length: n + 1 }, (_, i) => at(i / n, i % 2 ? 1 : -1)), tubeM * 0.55, zigInk);
}
// la baranda de una plataforma w × d, abierta en el medio de sus dos frentes
function fence(R, w, d, z, V, I) {
  const g = V.gateM / 2, u = w / 2 - 0.12, v = d / 2 - 0.12;
  for (const s of [-1, 1]) for (const run of [[[-g, s * v], [-u, s * v], [-u, 0]], [[g, s * v], [u, s * v], [u, 0]]]) {
    for (const h of [0.5, 1]) R.line(run.map(([x, y]) => [x, y, z + V.fenceM * h]), 0.07, I.rail);
    for (let i = 0; i + 1 < run.length; i++) {
      const [p, q] = [run[i], run[i + 1]], n = Math.max(1, Math.round(Math.hypot(q[0] - p[0], q[1] - p[1]) / 1.1));
      for (let k = 0; k <= n; k++) { const x = p[0] + (q[0] - p[0]) * k / n, y = p[1] + (q[1] - p[1]) * k / n; R.line([[x, y, z], [x, y, z + V.fenceM]], 0.06, I.rail); }
    }
  }
}
// la plataforma con su canto de luces; las gradas las pone `feriaGates.js` (`view3d.landing`)
function platform(R, V, I) {
  const [w, d, h] = V.baseM;
  R.at(h, () => {
    R.box(0, 0, 0, h, w, d, { top: I.baseTop, side: I.base });
    if (R.shadow) return;
    for (const s of [-1, 1]) {
      R.line([[-w / 2, s * d / 2, h], [w / 2, s * d / 2, h]], 0.1, I.trim); R.line([[s * w / 2, -d / 2, h], [s * w / 2, d / 2, h]], 0.1, I.trim);
      for (let i = 0; i < V.bulbs; i++) R.glow([((i + 0.5) / V.bulbs - 0.5) * w, s * (d / 2 + 0.03), h * 0.55], V.bulbM, pick(I.bulbs, i));
    }
  });
  if (!V.gates.rectM) R.at(h + V.fenceM, () => fence(R, w, d, h, V, I));
}
/** LA RUEDA DE CHICAGO: los dos aros con sus rayos, que giran de una pieza; las góndolas abiertas con su techito, que
 *  cuelgan siempre derechas; y los dos caballetes en A con su plataforma. */
function wheel(R, { rM, t, ph, V, crew, night = 0, M = steady(V, t, ph), part = null }) {
  const I = V.inks, Rw = V.wheelK * rM, Hh = Rw + V.clearM, D = V.depthM, sp = V.legSpreadK * rM, h = V.baseM[2];
  if (part !== "live") {
    platform(R, V, I);
    for (const s of [-1, 1]) {
      const vy = s * (D / 2 + V.legOutM);
      for (const e of [-1, 1]) R.at(Hh * 0.45, () => truss(R, [e * sp, vy, h], [e * 0.15, s * (D / 2 + 0.35), Hh], [0.22, 0, 0], 12, V.legM * 0.5, I.leg));
    }
    R.at(Hh, () => R.line([[0, -(D / 2 + 0.6), Hh], [0, D / 2 + 0.6, Hh]], V.axleM, I.hub));
  }
  if (part === "still") return;
  const chase = Math.floor(t * 4) % 3, turn = frame([0, 0, Hh], [Math.cos(M.spin), 0, Math.sin(M.spin)], [-Math.sin(M.spin), 0, Math.cos(M.spin)]);
  const wheelRim = (R) => {
    const pt = (a, v, k = 1) => [Math.cos(a) * Rw * k, v, Math.sin(a) * Rw * k], seg = V.cabins * 4;
    for (const s of [-1, 1]) {
      const v = s * D / 2, ring = (k) => Array.from({ length: seg + 1 }, (_, i) => pt(i / seg * TAU, v, k));
      R.at(0, () => {
        R.line(ring(1), V.rimM * 0.6, I.rim); R.line(ring(V.innerK), V.rimM * 0.45, I.rim2);
        if (!R.shadow) R.line(Array.from({ length: seg + 1 }, (_, i) => pt(i / seg * TAU, v, i % 2 ? 1 : V.innerK)), V.spokeM * 0.6, I.rim2);
        for (let k = 0; k < V.spokes; k++) R.line([[0, v, 0], pt(k / V.spokes * TAU, v)], V.spokeM, I.spoke);
        R.poly(R.circle([0, v + s * 0.12, 0], [1, 0, 0], [0, 0, 1], V.hubM * 1.6, 20), I.hub);
        if (R.shadow) return;
        for (let k = 0; k < V.spokes; k++) {
          for (const q of [0.24, 0.42, 0.6]) R.glow(pt(k / V.spokes * TAU, v + s * 0.12, q), V.bulbM * 0.7, pick(I.bulbs, k + Math.round(q * 5) + chase));
          for (const q of [0, 0.5]) R.glow(pt((k + q) / V.spokes * TAU, v + s * 0.2), V.bulbM, pick(I.bulbs, k + q * 2 + chase));
        }
      });
    }
    for (let i = 0; i < V.cabins; i++) { const a = i / V.cabins * TAU; R.at(0, () => R.line([pt(a, -D / 2), pt(a, D / 2)], V.spokeM, I.rim2)); }
  };
  piece(R, `wheel:${rM}:${chase}`, turn, wheelRim);
  const [cu, cv, ch] = V.cabinM, lit = night > 0.35, lamp = V.cabinLamp;
  for (let i = 0; i < V.cabins; i++) {
    const F = wheelCabin(V, rM, M, i), c = i % I.cabins.length, z0 = -V.hangM - ch, side = I.cabins[c], roof = pick(I.cabinRoof, i);
    const warm = pick(I.cabinGlow, i);
    piece(R, `gondola:${i % (I.cabins.length * I.cabinGlow.length)}:${lit ? 1 : 0}`, F, (R) => R.at(-V.hangM, () => {
      const tub = z0 + V.tubM;
      R.box(0, 0, z0, z0 + 0.12, cu, cv, { top: I.floor, side });
      for (const s of [-1, 1]) {
        // la pared del lado, con el hueco de su puerta en el medio
        for (const e of [-1, 1]) { const w = (cu - V.doorM) / 2; R.box(e * (cu - w) / 2, s * (cv / 2 - 0.05), z0, tub, w, 0.1, side); }
        R.box(s * (cu / 2 - 0.05), 0, z0, tub, 0.1, cv, side);
        R.box(s * cu * 0.32, 0, z0 + 0.12, z0 + V.benchM, cu * 0.28, cv - 0.2, I.bench);
        for (const e of [-1, 1]) R.line([[s * (cu / 2 - 0.06), e * (cv / 2 - 0.06), tub], [s * (cu / 2 - 0.06), e * (cv / 2 - 0.06), -V.hangM - 0.3]], 0.07, I.rim);
        for (const e of [-1, 1]) R.line([[e * V.doorM / 2, s * cv / 2, tub], [e * cu / 2, s * cv / 2, tub]], 0.09, roof); R.line([[s * cu / 2, -cv / 2, tub], [s * cu / 2, cv / 2, tub]], 0.09, roof);
      }
      // el techito de cuatro aguas
      const e = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => [x * (cu / 2 + 0.15), y * (cv / 2 + 0.1), -V.hangM - 0.32]);
      for (let k = 0; k < 4; k++) R.poly([e[k], e[(k + 1) % 4], [0, 0, -V.hangM + 0.12]], k % 2 ? side : roof);
      if (!R.shadow) {
        R.glow([0, 0, -V.hangM - lamp.dropM], lamp.bulbM, warm); R.line([[0, 0, -V.hangM - 0.3], [0, 0, -V.hangM - lamp.dropM]], 0.05, I.rim);
        // el forro de adentro, en sombra: las cuatro paredes y el cielo raso
        const dark = mixColor(I.cabinShade, side, lamp.shadeK), x1 = cu / 2 - 0.105, y1 = cv / 2 - 0.105;
        for (const s of [-1, 1]) { for (const e of [-1, 1]) R.poly([[e * V.doorM / 2, s * y1, z0 + 0.13], [e * x1, s * y1, z0 + 0.13], [e * x1, s * y1, tub], [e * V.doorM / 2, s * y1, tub]], dark); R.poly([[s * x1, -y1, z0 + 0.13], [s * x1, y1, z0 + 0.13], [s * x1, y1, tub], [s * x1, -y1, tub]], dark); }
        R.poly(e.map(([u, v, z]) => [u * 0.98, v * 0.98, z - 0.005]), dark);
        // de noche, un plafón y una franja en las cuatro paredes de adentro, encendidos igual en todas
        if (lit) {
          const x = cu / 2 - 0.11, y = cv / 2 - 0.11, b = tub - 0.05, a = b - 0.07, dim = mixColor(I.cabinShade, warm, lamp.insideK);
          R.glowPoly(e.map(([u, v, z]) => [u * 0.34, v * 0.34, z - 0.02]), dim);
          for (const s of [-1, 1]) { for (const e of [-1, 1]) R.glowPoly([[e * V.doorM / 2, s * y, a], [e * x, s * y, a], [e * x, s * y, b], [e * V.doorM / 2, s * y, b]], dim); R.glowPoly([[s * x, -y, a], [s * x, y, a], [s * x, y, b], [s * x, -y, b]], dim); }
        }
        // de noche la tela del techo se enciende por dentro, y su borde lleva bombillos
        for (let k = 0; k < 4; k++) {
          const a = e[k], b = e[(k + 1) % 4], tip = [0, 0, -V.hangM + 0.12], on = (p, q) => p.map((n, j) => n + (tip[j] - n) * q);
          if (lit) { const m = (p, o) => p.map((n, j) => n * 0.86 + o[j] * 0.14 + (j === 2 ? 0.03 : 0)); R.glowPoly([on(m(a, b), 0.16), on(m(b, a), 0.16), on(m(b, a), 0.72), on(m(a, b), 0.72)], warm); }
          for (const q of [0, 0.5]) R.glow(a.map((n, j) => n + (b[j] - n) * q), 0.09, warm);
        }
      }
      R.line([[0, 0, -V.hangM + 0.1], [0, 0, 0]], 0.12, I.rim2);
    }));
    // sus dos puertas: se abre la que da a la plataforma
    for (const s of [-1, 1]) piece(R, `gondola:puerta:${i % I.cabins.length}`, hinge(F, [-V.doorM / 2, s * (cv / 2 - 0.05), z0], 1, s, doorK(M, i, s)), (R) => R.at(0.4, () => { R.box(V.doorM / 2, 0, 0.06, V.tubM, V.doorM - 0.05, 0.07, side); R.line([[0.04, 0, V.tubM], [V.doorM - 0.04, 0, V.tubM]], 0.09, roof); }));
    if (occupied("wheel", V, i, M)) R.at(F.p[2], () => crew?.sit(R, `w${i}`, V.person, seatFrame("wheel", V, rM, M, i, true), { guest: M.seats?.[i] }));
  }
}

/** EL MARTILLO: el caballete en A con su eje bien arriba y, a cada lado, un brazo de celosía de los de verdad — en una
 *  punta la cabina atravesada, que es la cabeza del martillo, con su jaula y sus asientos espalda con espalda; en la
 *  otra, el contrapeso. Los brazos van en espejo: se mecen cada vez más alto hasta dar la vuelta entera. */
function hammer(R, { rM, t, ph, V, crew, M = steady(V, t, ph), part = null }) {
  const I = V.inks, L = V.armK * rM, Lc = V.counterK * L, H = hammerHub(V, rM), [bw, , bh] = V.baseM, out = V.armOutM;
  if (part !== "live") {
    platform(R, V, I);
    for (const e of [-1, 1]) for (const s of [-1, 1]) R.at(H * 0.5, () => truss(R, [e * bw * V.legK, s * V.legGapM, bh], [e * 0.28, s * V.legGapM, H + 0.2], [0.24, 0, 0], 14, V.legM, I.tower, I.towerTop));
    for (const e of [-1, 1]) R.at(H * 0.5, () => {
      for (const k of [0.2, 0.42, 0.64, 0.86]) { const x = e * (bw * V.legK + (0.28 - bw * V.legK) * k), z = bh + (H - bh) * k; R.line([[x, -V.legGapM, z], [x, V.legGapM, z]], V.legM * 0.7, I.towerTop); }
      if (!R.shadow) for (let i = 1; i < V.legBulbs; i++) for (const s of [-1, 1]) { const k = i / V.legBulbs; R.glow([e * (bw * V.legK + (0.28 - bw * V.legK) * k), s * (V.legGapM + 0.09), bh + (H - bh) * k], V.bulbM, pick(I.bulbs, i)); }
    });
    R.at(H * 0.3, () => { const k = 0.3, x = bw * V.legK + (0.28 - bw * V.legK) * k, z = bh + (H - bh) * k; for (const s of [-1, 1]) R.line([[-x, s * V.legGapM, z], [x, s * V.legGapM, z]], V.legM, I.tower); });
    R.at(H + 0.4, () => {
      R.line([[0, -out - 0.25, H], [0, out + 0.25, H]], V.axleM, I.hub);
      R.box(0, 0, H - 0.5, H + 0.5, 1.3, V.legGapM * 2 + 0.3, { top: I.towerTop, side: I.hub });
    });
    // la caseta de quien lo opera
    const [bu, bv, w, z] = V.boothM;
    R.at(z, () => { R.box(bu, bv, 0, z * 0.45, w, w, { top: I.trim, side: I.booth }); for (const e of [-1, 1]) for (const s of [-1, 1]) R.line([[bu + e * w * 0.44, bv + s * w * 0.44, z * 0.45], [bu + e * w * 0.44, bv + s * w * 0.44, z]], 0.08, I.trim); R.box(bu, bv, z, z + 0.14, w * 1.25, w * 1.25, { top: I.trim, side: I.booth }); });
  }
  if (part === "still") return;
  const step = Math.floor(t * 6) % 3;
  V.arms.forEach((side, k) => {
    const C = hammerCabin(V, rM, M, k), hub = { ...C, p: [0, side * out, H] }, half = V.cabM[2] / 2;
    piece(R, `martillo:brazo:${rM}:${step}`, hub, (R) => {
      const low = -(L - half), w = V.armWM / 2, y = w * 0.62;
      R.at(low / 2, () => {
        for (const s of [-1, 1]) truss(R, [0, s * y, low], [0, s * y, Lc], [w, 0, 0], 16, V.armTubeM, I.arm, I.armZig);
        if (!R.shadow) for (const e of [-1, 1]) truss(R, [e * w, 0, low], [e * w, 0, Lc], [0, y, 0], 16, V.armTubeM * 0.7, I.arm, I.armZig);
        for (const s of [-1, 1]) { R.poly(R.circle([0, s * (y + 0.12), 0], [1, 0, 0], [0, 0, 1], V.hubM, 24), I.hub); R.poly(R.circle([0, s * (y + 0.15), 0], [1, 0, 0], [0, 0, 1], V.hubM * 0.62, 20), I.trim); }
        // la horqueta que agarra la cabina, y el contrapeso con sus franjas
        R.box(0, 0, low - 0.02, low + 0.32, 1.7, y * 2 + 0.24, { top: I.trim, side: I.hub });
        const [cw, cd, ch] = V.counterM;
        R.box(0, 0, Lc - ch / 2, Lc + ch / 2, cw, cd, { top: I.counterTop, side: I.counter });
        for (const q of [-0.28, 0, 0.28]) R.box(0, 0, Lc + ch * q - 0.07, Lc + ch * q + 0.07, cw + 0.04, cd + 0.04, I.trim);
        if (R.shadow) return;
        const n = V.armBulbs;
        for (let i = 0; i < n; i++) for (const s of [-1, 1]) for (const e of [-1, 1]) {
          const z = low + 0.5 + (Lc - low - 1.4) * i / (n - 1);
          R.glow([e * w, s * (y + 0.07), z], i % 3 === step ? V.bulbM * 1.5 : V.bulbM, I.bulbs[i % 3 === step ? 0 : 1]);
        }
      });
    });
    piece(R, `martillo:cabina:${k}`, C, (R) => hammerCab(R, V, pick(I.gondola, k), pick(I.gondolaTop, k), side));
    // la puerta de adelante, del lado de afuera
    piece(R, `martillo:puerta:${k}`, hinge(C, [V.doorM[1], side * half * V.cabM[1] / V.cabM[2], 0], -1, side, doorK(M, k)), (R) => hammerDoor(R, V, pick(I.gondola, k), side));
    for (let i = k * 4; i < k * 4 + 4; i++) if (occupied("hammer", V, i, M) && i !== M.mine) R.at(C.p[2], () => crew?.sit(R, `m${i}`, V.person, seatFrame("hammer", V, rM, M, i), { guest: M.seats?.[i], arms: Math.sin(t * 0.8 + i) > 0.2 ? "raised" : null }));
  });
}
/** La cabina del martillo: una cápsula acostada con las trompas cerradas, la tina abajo, el techo arriba y rejas en el medio. */
const cabAt = (w, h) => (x, a, k = 1) => { const c = Math.cos(a), s = Math.sin(a); return [x, w * k * Math.sign(c) * Math.abs(c) ** 0.55, h * k * Math.sign(s) * Math.abs(s) ** 0.55]; };
//: el hueco de la puerta en el costado: de la altura del piso al arranque del techo, en radianes
const CAB_DOOR = [-0.42, 0.95];
/** La hoja de la puerta: el pedazo de costado que le falta a la cabina, con su reja y su tirador, desde su bisagra. */
function hammerDoor(R, V, ink, side) {
  const I = V.inks, [, w, h] = V.cabM.map((v) => v / 2), at = cabAt(w, h), L = V.doorM[1] - V.doorM[0] - 0.04;
  // `dir` −1: el marco de la hoja mira al revés, y su costado con él
  const p = (x, a, k = 1) => { const q = at(0, a, k); return [x, -side * (q[1] - w), q[2]]; };
  R.at(0.1, () => {
    for (let i = 0; i < 3; i++) { const a = CAB_DOOR[0] * (1 - i / 3), b = CAB_DOOR[0] * (1 - (i + 1) / 3); R.poly([p(0, a), p(L, a), p(L, b), p(0, b)], ink); }
    const rows = [CAB_DOOR[0], 0, CAB_DOOR[1] * 0.5, CAB_DOOR[1]];
    for (const a of rows) R.line([p(0, a, 1.02), p(L, a, 1.02)], 0.07, I.trim);
    for (const x of [0, 0.25, 0.5, 0.75, 1]) R.line([0, 0.33, 0.66, 1].map((q) => p(x * L, (x % 1 ? 0 : CAB_DOOR[0]) + (CAB_DOOR[1] - (x % 1 ? 0 : CAB_DOOR[0])) * q, 1.02)), x % 1 ? V.barM : 0.07, x % 1 ? I.cage : I.trim);
  });
}
function hammerCab(R, V, ink, light, side) {
  const I = V.inks, [l, w, h] = V.cabM.map((v) => v / 2), mid = l * V.cabMidK, at = cabAt(w, h), [d0, d1] = V.doorM;
  const strip = (x0, x1, a0, a1, n, color) => { for (let i = 0; i < n; i++) { const a = a0 + (a1 - a0) * i / n, b = a0 + (a1 - a0) * (i + 1) / n; R.poly([at(x0, a), at(x1, a), at(x1, b), at(x0, b)], color); } };
  const top = 0.95;   // hasta dónde baja el techo, en radianes desde el costado
  R.at(0, () => {
    // la tina, con el hueco de la puerta del lado de afuera
    const D = side > 0 ? CAB_DOOR[0] : -Math.PI - CAB_DOOR[0];
    if (side > 0) strip(-mid, mid, -Math.PI, D, 12, ink); else strip(-mid, mid, D, 0, 12, ink);
    for (const [a, b] of [[-mid, d0], [d1, mid]]) strip(a, b, side > 0 ? D : -Math.PI, side > 0 ? 0 : D, 3, ink);
    R.box(0, 0, V.seatAtM[2] - 0.52, V.seatAtM[2] - 0.44, mid * 2, w * 1.7, I.floor);
    R.box(0, 0, V.seatAtM[2] - 0.44, V.seatAtM[2] + V.backM, 0.16, w * 1.7, I.seat);
    for (const e of [-1, 1]) for (const s of [-1, 1]) {
      R.box(e * 0.42, s * V.seatAtM[1], V.seatAtM[2] - 0.44, V.seatAtM[2], 0.68, 0.8, I.seat);
      if (!R.shadow) R.line([[e * 0.85, s * w * 0.9, V.seatAtM[2] + 0.36], [e * 0.85, 0.04 * s, V.seatAtM[2] + 0.36]], 0.09, I.trim);
    }
  });
  R.at(0.1, () => {
    // las trompas: secciones que se cierran, con una franja clara y el faro en la punta
    for (const e of [-1, 1]) {
      const rows = [[mid, 1], [mid + (l - mid) * 0.3, 0.95], [mid + (l - mid) * 0.62, 0.78], [mid + (l - mid) * 0.88, 0.5], [l, 0.24]], n = 20;
      for (let j = 1; j < rows.length; j++) for (let i = 0; i < n; i++) {
        const a = i / n * TAU, b = (i + 1) / n * TAU, [x0, k0] = rows[j - 1], [x1, k1] = rows[j];
        // la trompa es abierta de la mitad para arriba, con su reja: el parabrisas de quien va adelante
        if (Math.sin((a + b) / 2) > 0.1) { if (!R.shadow) { R.line([at(e * x0, b, k0), at(e * x1, b, k1)], V.barM, I.cage); R.line([at(e * x1, a, k1), at(e * x1, b, k1)], V.barM * 1.4, I.trim); } continue; }
        R.poly([at(e * x0, a, k0), at(e * x0, b, k0), at(e * x1, b, k1), at(e * x1, a, k1)], j === 2 ? light : ink);
      }
      R.poly(Array.from({ length: n }, (_, i) => at(e * l, i / n * TAU, 0.24)), I.trim);
      if (!R.shadow) R.glow([e * (l + 0.06), 0, 0], 0.17, I.bulbs[0]);
      R.line(Array.from({ length: n + 1 }, (_, i) => at(e * mid, i / n * TAU, 1.02)), 0.11, I.trim);
    }
  });
  R.at(h, () => {
    strip(-mid, mid, top, Math.PI - top, 6, light);
    for (const s of [0, 1]) {
      const A = (a) => (s ? Math.PI - a : a);
      const mine = s === (side > 0 ? 0 : 1), runs = mine ? [[-mid, d0], [d1, mid]] : [[-mid, mid]];
      for (const [a, b] of runs) R.line([at(a, A(0), 1.02), at(b, A(0), 1.02)], 0.1, I.trim); R.line([at(-mid, A(top), 1.01), at(mid, A(top), 1.01)], 0.1, I.trim);
      if (R.shadow) continue;
      for (let i = 1; i < V.bars; i++) { const x = (i / V.bars * 2 - 1) * mid; if (mine && x > d0 && x < d1) continue; R.line([0, 0.25, 0.5, 0.75, 1].map((q) => at(x, A(q * top), 1.01)), V.barM, I.cage); }
      for (const [a, b] of runs) R.line([at(a, A(top * 0.42), 1.01), at(b, A(top * 0.42), 1.01)], V.barM, I.cage);
      for (let i = 0; i < 6; i++) R.glow(at(((i + 0.5) / 6 * 2 - 1) * mid, A(top), 1.07), V.bulbM, pick(I.bulbs, i));
      // la estrella pintada en la tina
      const o = at(0, A(-0.35), 1.02), star = Array.from({ length: 10 }, (_, i) => { const q = i / 10 * TAU + Math.PI / 2, r = i % 2 ? 0.14 : 0.34; return [o[0] + Math.cos(q) * r, o[1], -h * 0.38 + Math.sin(q) * r]; });
      for (let i = 0; i < 10; i++) R.poly([[0, o[1], -h * 0.38], star[i], star[(i + 1) % 10]], light);
    }
  });
}

/** EL BARCO PIRATA: dos caballetes en A con su eje arriba, y el casco que se mece colgado de él — proa y popa
 *  levantadas, su borda, las bancas mirando al centro y el mascarón de proa. */
function swingboat(R, { rM, t, ph, V, crew, M = steady(V, t, ph), part = null }) {
  const I = V.inks, Rp = V.pivotK * rM, Hp = Rp + V.clearM, L = V.lengthK * rM, Wb = V.beamM, sp = V.legSpreadK * rM, fv = Wb / 2 + V.frameOutM;
  if (part !== "live") {
    for (const s of [-1, 1]) for (const e of [-1, 1]) R.at(Hp * 0.4, () => { truss(R, [e * sp, s * fv, 0], [e * 0.1, s * fv, Hp], [0.2, 0, 0], 12, V.legM * 0.5, I.frame); R.box(e * sp, s * fv, 0, 0.3, 1.1, 0.9, I.foot); if (!R.shadow) for (let i = 1; i < 7; i++) R.glow([e * (sp + (0.1 - sp) * i / 7), s * (fv + 0.12), Hp * i / 7], V.bulbM, pick(I.bulbs, i)); });
    R.at(Hp + 0.1, () => R.line([[0, -fv - 0.2, Hp], [0, fv + 0.2, Hp]], V.axleM, I.frame));
  }
  if (part === "still") return;
  const F = shipHull(V, rM, M);
  piece(R, `barco:${rM}`, F, (R) => {
    const atDoor = (a, b) => (a + b) / 2 > SHIP_DOOR[0] && (a + b) / 2 < SHIP_DOOR[1];
    const N = 18, rows = Array.from({ length: N + 1 }, (_, k) => { const x = (k / N - 0.5) * L, D = shipDeck(V, rM, x); return { x, w: D.half, z: D.z, keel: D.z - V.depthM * (1 - (2 * x / L) ** 2 * 0.72) }; });
    R.at(-0.3, () => {
      for (let k = 0; k < N; k++) for (const s of [-1, 1]) {
        const [a, b] = [rows[k], rows[k + 1]], lv = [[1, 0.04], [0.92, 0.42], [0.62, 0.78], [0, 1]], pt = (r, [wk, d]) => [r.x, s * r.w * wk, r.z + (r.keel - r.z) * d];
        for (let j = 0; j < 3; j++) R.poly([pt(a, lv[j]), pt(b, lv[j]), pt(b, lv[j + 1]), pt(a, lv[j + 1])], j === 1 ? I.hull2 : I.hull);
        if (!atDoor(a.x, b.x)) R.poly([[a.x, s * a.w, a.z], [b.x, s * b.w, b.z], [b.x, s * (b.w + 0.06), b.z + V.railM], [a.x, s * (a.w + 0.06), a.z + V.railM]], I.hull);
      }
      R.poly([...rows.map((r) => [r.x, r.w, r.z]), ...rows.slice().reverse().map((r) => [r.x, -r.w, r.z])], I.deck);
    });
    R.at(0.4, () => {
      for (const s of [-1, 1]) {
        for (const half of [rows.filter((r) => r.x < SHIP_DOOR[0] + 0.05), rows.filter((r) => r.x > SHIP_DOOR[1] - 0.05)]) R.line(half.map((r) => [r.x, s * (r.w + 0.06), r.z + V.railM]), 0.14, I.trim); R.line(rows.map((r) => [r.x, s * (r.w + 0.02), r.z - 0.1]), 0.1, I.trim);
        if (!R.shadow) for (let k = 1; k < N; k += 1) R.glow([rows[k].x, s * (rows[k].w + 0.1), rows[k].z - 0.12], V.bulbM, pick(I.bulbs, k));
        for (const e of [-1, 1]) R.line([[0, s * (Wb / 2 + 0.25), Rp], [e * L * V.hangK, s * (Wb / 2 + 0.1), V.sheerM * (2 * V.hangK) ** 2 + V.railM]], V.armM, I.frame);
      }
      for (let b = 0; b < V.benches; b++) {
        const x = shipBench(V, rM, b), D = shipDeck(V, rM, x), w = D.half * 0.9 - V.aisleM / 2, back = b > (V.benches - 1) / 2 ? 1 : -1;
        // la banca, partida por el pasillo del medio
        for (const s of [-1, 1]) { const v = s * (V.aisleM + w) / 2; R.box(x, v, D.z, D.z + V.benchHM, 0.6, w, I.bench); R.box(x + back * 0.36, v, D.z, D.z + V.benchHM + 0.7, 0.12, w, I.bench); }
      }
      // el mascarón en la proa y el espejo de popa
      const z = V.sheerM, e = L / 2;
      R.line([[e * 0.97, 0, z], [e * 1.06, 0, z + 0.9], [e * 1.02, 0, z + V.prowM + 0.5]], 0.42, I.trim); R.ball([e * 1.08, 0, z + V.prowM + 0.65], 0.42, I.trim); R.line([[e * 1.1, 0, z + V.prowM + 0.6], [e * 1.2, 0, z + V.prowM + 0.45]], 0.26, I.trim);
      R.line([[-e * 0.97, 0, z], [-e * 1.05, 0, z + V.prowM + 0.6]], 0.34, I.trim); R.box(-e * 1.03, 0, z + 0.5, z + V.prowM + 0.4, 0.12, 1.1, I.hull2);
    });
  });
  // las dos puertas de la borda
  for (const s of [-1, 1]) {
    const w = SHIP_DOOR[1] - SHIP_DOOR[0], a = shipDeck(V, rM, SHIP_DOOR[0]);
    piece(R, "barco:puerta", hinge(F, [SHIP_DOOR[0], s * (a.half + 0.03), a.z], 1, s, doorK(M, 0, s)), (R) => R.at(0.5, () => { R.box(w / 2, 0, 0.02, V.railM, w - 0.05, 0.08, I.hull); R.line([[0.03, 0, V.railM], [w - 0.03, 0, V.railM]], 0.14, I.trim); }));
  }
  for (let i = 0; i < V.benches * 2; i++) if (occupied("swingboat", V, i, M) && i !== M.mine) R.at(F.p[2] + 0.6, () => crew?.sit(R, `b${i}`, V.person, seatFrame("swingboat", V, rM, M, i), { guest: M.seats?.[i], arms: Math.sin(t * 0.9 + i * 1.7) > 0 ? "raised" : null }));
}

/** LA TÓMBOLA: el mostrador, su tablero de premios atrás, y la rueda de la fortuna sobre el tablero,
 *  recostada hacia atrás y girando de frente a quien juega. */
function wheelstall(R, { rM, t, ph, V }) {
  const I = V.inks, [cwK, cdK] = V.counterK, chh = V.counterHM, [bwK, bdK] = V.boardK, bh = V.boardHM;
  const cw = cwK * rM, cd = cdK * rM, bw = bwK * rM, bd = bdK * rM, bv = -cd / 2 - bd / 2;
  R.at(chh, () => R.box(0, 0, 0, chh, cw, cd, { top: I.counterTop, side: I.counter }));
  R.at(chh + 0.01, () => { if (!R.shadow) R.box(0, cd / 2 - 0.1, chh * 0.55, chh * 0.85, cw * 1.001, 0.2, I.counterBand); });
  R.at(bh, () => R.box(0, bv, 0, bh, bw, bd, { top: I.boardTop, side: I.board }));
  // la rueda de la fortuna se RECUESTA hacia atrás (`tiltDeg` desde la vertical): parada derecha, desde
  // arriba sería una raya; recostada se ve su cara con los gajos girando, como la ve quien juega
  const r = V.drumK * rM, th = V.tiltDeg * Math.PI / 180, spin = t * V.spin * TAU + ph;
  const e1 = [1, 0, 0], e2 = [0, -Math.sin(th), Math.cos(th)], nr = [0, Math.cos(th), Math.sin(th)];
  const c = [0, bv + bd / 2 + V.drumOutM, bh + V.drumTopM];
  const at = (a, rr, off) => [c[0] + e1[0] * Math.cos(a) * rr + nr[0] * off, c[1] + e2[1] * Math.sin(a) * rr + nr[1] * off, c[2] + e2[2] * Math.sin(a) * rr + nr[2] * off];
  R.at(bh + 0.3, () => R.line([[0, bv, bh], at(0, 0, -V.drumDepthM)], V.rimM * 3, I.board));
  R.at(bh + r, () => {
    const ring = (off, k = 1) => Array.from({ length: 28 }, (_, i) => at(i / 28 * TAU, r * k, off));
    R.poly(ring(-V.drumDepthM), I.drumBack);
    R.poly(ring(0), I.drum, R.shadow ? null : I.drumRim, V.rimM);
    if (R.shadow) return;
    for (let k = 0; k < V.spokes; k++) {
      const a0 = spin + k / V.spokes * TAU, a1 = spin + (k + 0.5) / V.spokes * TAU;
      R.poly([at(0, 0, 0.02), ...[0, 1, 2, 3, 4].map((j) => at(a0 + (a1 - a0) * j / 4, r * 0.94, 0.02))], pick(I.wedges, k));
    }
    R.dot(at(0, 0, 0.04), V.pointerM, I.drumRim);
    R.poly([at(Math.PI / 2 - 0.12, r * 1.12, 0.05), at(Math.PI / 2 + 0.12, r * 1.12, 0.05), at(Math.PI / 2, r * 0.86, 0.05)], I.pointer);
  });
  R.at(chh + 0.05, () => { if (!R.shadow) for (let i = 0; i < V.bulbs; i++) R.dot([(i / (V.bulbs - 1) - 0.5) * cw * 0.94, cd / 2, chh + 0.02], V.bulbM, pick(I.bulbs, i)); });
}

/** LA CASA DEL TERROR: un galpón pintado con su pretil morado; la PUERTA va en la pared —entrada de
 *  un lado, salida del otro—, con sus ojos que brillan arriba y el letrero sobre la entrada. */
function funhouse(R, { rM, t, V }) {
  const I = V.inks, W = V.widthK * rM, D = V.depthK * rM, H = V.heightM, p = V.parapetM;
  R.at(H, () => R.box(0, 0, 0, H, W, D, { top: I.roof, side: I.wall }));
  R.at(H + p, () => {
    R.box(0, -D / 2 + p / 2, H, H + p, W, p, I.trim); R.box(0, D / 2 - p / 2, H, H + p, W, p, I.trim);
    R.box(-W / 2 + p / 2, 0, H, H + p, p, D, I.trim); R.box(W / 2 - p / 2, 0, H, H + p, p, D, I.trim);
  });
  const blink = 0.5 + 0.5 * Math.sin(t * V.blinkHz * TAU);
  for (const side of [-1, 1]) {
    const v = side * (D / 2 + 0.03);
    // la puerta, su marco, el letrero y los ojos van SOBRE la pared: se encolan después del galpón
    R.at(H + 0.01, () => {
      if (!R.faces([0, v, 1], [0, side, 0])) return;
      // al frente, dos puertas: por una se entra y por la otra se sale (sus arcos, `view3d.gates`)
      for (const e of side > 0 ? [-1, 1] : [1]) {
        R.box(V.doorAtK * W * e, v, 0, V.doorM[1] + 0.3, V.doorM[0] + 0.6, 0.05, I.doorFrame);
        R.box(V.doorAtK * W * e, v + side * 0.02, 0, V.doorM[1], V.doorM[0], 0.06, I.door);
      }
      R.box(0, v, V.doorM[1], V.doorM[1] + V.signM[1], V.signM[0], 0.08, side > 0 ? I.sign : I.sign2);
      for (const ex of [-1, 1]) R.box(ex * W * V.eyeK, v, V.eyeHM, V.eyeHM + V.eyeM, V.eyeM * 1.6, 0.05, blink > 0.5 ? I.eye : I.eyeDim);
    });
  }
  R.at(H + p + 0.05, () => {
    if (R.shadow) return;
    for (let i = 0; i < V.bulbs; i++) {
      const q = i / V.bulbs, per = 2 * (W + D) * q;
      const [u, v] = per < W ? [-W / 2 + per, -D / 2] : per < W + D ? [W / 2, -D / 2 + per - W] : per < 2 * W + D ? [W / 2 - (per - W - D), D / 2] : [-W / 2, D / 2 - (per - 2 * W - D)];
      R.dot([u, v, H + p], V.bulbM, pick(I.bulbs, i));
    }
  });
}

export const FERIA_FORMS = Object.freeze({ carousel, wheel, hammer, swingboat, wheelstall, funhouse, stage, tagada, octopus, swings, rink, coaster, shooting, foodstall });
export const FERIA_FORM_NAMES = Object.freeze(Object.keys(FERIA_FORMS));
