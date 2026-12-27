import { carousel } from "./carousel.js";
import { stage } from "./djStage.js";
import { piece } from "./rigPiece.js";
import { bulbText } from "./bulbFont.js";
import { mixColor } from "./gfx.js";
import { SHIP_DOOR, doorK, frame, hinge, inside, hammerCabin, hammerDoors, hammerHalf, hammerHub, occupied, seatFrame, shipBench, shipDeck, shipHull, steady, wheelCabin } from "../../game/feriaMotion.js";
import { coaster } from "./iriria.js";
import { flume } from "./tuca.js";
import { cableway } from "./teleferico.js";
import { teacups } from "./tazas.js";
import { foodstall, octopus, rink, shooting, swings, tagada } from "./feriaRides.js";
// LAS FORMAS DE LA FERIA EN 3D — la geometría de cada juego que se levanta y se mueve.
//
// Mismo corte que la flora: la ESPECIE es data y la FORMA es código. `feriaAssets.json → <juego>.view3d`
// dice qué forma lo dibuja, sus medidas (en metros, o en fracciones de su radio con sufijo K) y todas
// sus tintas; acá queda cómo se arma una rueda de Chicago, un martillo, un barco pirata, una tómbola,
// una casa del terror con el aparejo de `rig3d.js`. La tarima del DJ está en `djStage.js`; la Tagada, el Pulpo, las
// sillas, los chocones, el tiro al blanco y los puestos de comida, en `feriaRides.js`.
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

/** EL MARTILLO, como el Sky Master: el mástil con su escalera y, a cada lado, un brazo de cajón con bombillos en flecha, el
 *  disco de rayos en el eje, el contrapeso con su rótulo curvo en una punta y en la otra la cabina, doblada al medio. Los
 *  brazos van en espejo: se mecen cada vez más alto hasta dar la vuelta entera. */
function hammer(R, { rM, t, ph, V, crew, M = steady(V, t, ph), part = null }) {
  const I = V.inks, H = hammerHub(V, rM), bh = V.baseM[2], out = V.armOutM, [mw, md] = V.mastM;
  if (part !== "live") {
    platform(R, V, I);
    R.at(H * 0.5, () => {
      // el mástil, sus cuñas al pie y la escalera de mantenimiento
      R.box(0, 0, bh, H + 0.3, mw, md, { top: I.towerTop, side: I.tower });
      R.box(0, 0, bh, bh + 0.35, mw + 1.5, md + 0.9, { top: I.towerTop, side: I.hub });
      for (const e of [-1, 1]) for (const s of [-1, 1]) R.poly([[e * mw / 2, s * md / 2, bh + 2.6], [e * mw / 2, s * md / 2, bh + 0.35], [e * (mw / 2 + 0.7), s * md / 2, bh + 0.35]], I.towerTop);
      if (R.shadow) return;
      const x = -mw / 2 - 0.16;
      for (const s of [-1, 1]) R.line([[x, s * 0.27, bh + 0.35], [x, s * 0.27, H - 0.6]], 0.07, I.rail);
      for (let z = bh + 0.7; z < H - 0.7; z += 0.42) R.line([[x, -0.27, z], [x, 0.27, z]], 0.05, I.rail);
    });
    R.at(H + 0.4, () => {
      R.line([[0, -out, H], [0, out, H]], V.axleM, I.hub);
      // la caja del motor, con sus dos bombas
      R.box(0, 0, H - 0.75, H + 0.6, mw + 0.5, md + 0.5, { top: I.towerTop, side: I.hub });
      for (const s of [-1, 1]) R.box(mw / 2 + 0.35, s * 0.3, H - 1.9, H - 0.8, 0.4, 0.4, { top: I.towerTop, side: I.hub });
    });
    // la caseta de quien lo opera
    const [bu, bv, w, z] = V.boothM;
    R.at(z, () => { R.box(bu, bv, 0, z * 0.45, w, w, { top: I.trim, side: I.booth }); for (const e of [-1, 1]) for (const s of [-1, 1]) R.line([[bu + e * w * 0.44, bv + s * w * 0.44, z * 0.45], [bu + e * w * 0.44, bv + s * w * 0.44, z]], 0.08, I.trim); R.box(bu, bv, z, z + 0.14, w * 1.25, w * 1.25, { top: I.trim, side: I.disc }); });
  }
  if (part === "still") return;
  const step = Math.floor(t * 6) % 3, per = V.rowsM.length * 4;
  V.arms.forEach((side, k) => {
    const C = hammerCabin(V, rM, M, k), ink = pick(I.gondola, k), light = pick(I.gondolaTop, k);
    piece(R, `martillo:brazo:${rM}:${k}:${step}`, { ...C, p: [0, side * out, H] }, (R) => hammerArm(R, V, V.armK * rM, side, step));
    piece(R, `martillo:cuna:${k}`, C, (R) => hammerWedge(R, V, ink, light));
    for (const e of [1, -1]) piece(R, `martillo:cabina:${k}:${e}`, hammerHalf(V, C, e), (R) => hammerCab(R, V, ink, light, e > 0 ? side : -side));
    // una puerta por fila, del lado de su plataforma: son dos filas para adelante y dos para atrás
    hammerDoors(V).forEach((D, row) => { for (const e of [1, -1]) piece(R, `martillo:puerta:${k}:${row}`, hinge(hammerHalf(V, C, e), [D[1], (e > 0 ? side : -side) * V.cabM[1] / 2, 0.3 - V.cabM[2] / 2], -1, e > 0 ? side : -side, doorK(M, k * per / 2 + row * 2 + (e > 0 ? 0 : 1))), (R) => hammerDoor(R, V, ink, D)); });
    for (let i = k * per; i < (k + 1) * per; i++) if (occupied("hammer", V, i, M) && i !== M.mine) R.at(C.p[2], () => crew?.sit(R, `m${i}`, V.person, seatFrame("hammer", V, rM, M, i), { guest: M.seats?.[i], arms: Math.sin(t * 0.8 + i) > 0.2 ? "raised" : null }));
  });
}
/** Un brazo entero en el marco de su eje: abajo (-z) va la cabina, arriba el contrapeso y su rótulo. */
function hammerArm(R, V, L, side, step) {
  const I = V.inks, [w0, w1, d] = V.arm, y = d / 2, low = -(L - V.cabM[2] / 2), [b0, b1, bw] = V.block, half = V.discM, S = V.sign, [r0, r1] = S.rM;
  const wide = (z) => { const q = Math.min(1, Math.abs(z) / -low); return (w0 + (w1 - w0) * q) / 2; };
  // una lámina con forma, con su grueso: las dos caras y el canto
  const slab = (P, e, ink, edge) => {
    P.forEach((a, i) => { const b = P[(i + 1) % P.length]; R.poly([[a[0], -e, a[1]], [b[0], -e, b[1]], [b[0], e, b[1]], [a[0], e, a[1]]], edge); });
    for (const s of [-1, 1]) if (R.shadow || R.faces([P[0][0], s * e, P[0][1]], [0, s, 0])) R.poly(P.map(([x, z]) => [x, s * e, z]), ink);
  };
  // las luces van sólo en la cara de afuera: la que da al mástil es lata lisa
  const lights = (P, e, r, ink) => { if (!R.shadow && R.faces([0, side * e, 0], [0, side, 0])) for (const [x, z, q] of P) R.glow([x, side * (e + 0.04), z], r * (q || 1), ink); };
  // flechas de bombillos que corren hacia la punta
  const chevrons = (from, to, w) => {
    const P = [], dir = Math.sign(to - from), n = Math.floor(Math.abs(to - from) / V.chevronM);
    for (let i = 0; i < n; i++) for (const q of [-1, -0.5, 0, 0.5, 1]) { const z = from + dir * (i + 0.5) * V.chevronM, x = q * (w(z) - 0.17); P.push([x, z + dir * (0.5 - Math.abs(q)) * V.chevronM * 0.9, (i + step * 2) % 3 ? 1 : 1.55]); }
    return P;
  };
  R.at(low / 2, () => {
    const beam = [[-w0 / 2, 0], [-w1 / 2, low], [w1 / 2, low], [w0 / 2, 0], [w0 / 2, b0], [-w0 / 2, b0]];
    slab(beam, y, I.arm, I.counterTop);
    for (const s of [-1, 1]) for (const e of [-1, 1]) R.line([[e * w1 / 2, s * y, low], [e * w0 / 2, s * y, 0], [e * w0 / 2, s * y, b0]], 0.06, I.armEdge);
    lights([...chevrons(-half, low + 0.2, wide), ...chevrons(half, b0, () => w0 / 2)], y, V.bulbM, I.bulbs[0]);
    // la horqueta que agarra la cabina y los tirantes a sus dos puntas
    R.box(0, 0, low - 0.05, low + 0.4, 2.2, d + 0.5, { top: I.counterTop, side: I.hub });
    for (const e of [-1, 1]) R.line([[e * wide(low * 0.45), 0, low * 0.45], [e * V.cabM[0] * 0.42, 0, low + V.cabM[0] * 0.42 * Math.sin(V.bendDeg * Math.PI / 180)]], 0.09, I.hub);
  });
  R.at(b1, () => {
    // el contrapeso, en punta de flecha
    const c = 0.42, m = bw / 2;
    slab([[-w0 / 2, b0 - 0.1], [-m, b0 + c], [-m, b1 - c], [-m + c, b1], [m - c, b1], [m, b1 - c], [m, b0 + c], [w0 / 2, b0 - 0.1]], y + 0.3, I.counter, I.counterTop);
    lights(chevrons(b0 + 0.15, b1 - 0.1, () => m), y + 0.3, V.bulbM, I.bulbs[0]);
    // el rótulo curvo, con el centro en el eje; sus letras van sólo en la cara de afuera, así cada frente de la atracción muestra las suyas
    const cells = bulbText(S.text), r = (r0 + r1) / 2, a1 = ((S.text.length * 6 - 1) / 2 * S.cellM + S.padM) / r, N = 18, arc = (rr, k) => { const a = a1 * k; return [Math.sin(a) * rr, Math.cos(a) * rr]; };
    const ring = [...Array.from({ length: N + 1 }, (_, i) => arc(r1, i / N * 2 - 1)), ...Array.from({ length: N + 1 }, (_, i) => arc(r0, 1 - i / N * 2))];
    const e = 0.14;
    for (let i = 0; i < N; i++) { const p = i / N * 2 - 1, q = (i + 1) / N * 2 - 1; for (const s of [-1, 1]) if (R.shadow || R.faces([0, s * e, r], [0, s, 0])) (R.shadow || s !== side ? R.poly : R.glowPoly)([arc(r0, p), arc(r0, q), arc(r1, q), arc(r1, p)].map(([x, z]) => [x, s * e, z]), I.sign); }
    ring.forEach((a, i) => { const b = ring[(i + 1) % ring.length]; R.poly([[a[0], -e, a[1]], [b[0], -e, b[1]], [b[0], e, b[1]], [a[0], e, a[1]]], I.sign); });
    for (const q of [-0.35, 0.35]) R.box(q * 2, 0, b1 - 0.1, r0 + 0.15, 0.14, 0.2, I.hub);
    for (const q of [-1, 1]) R.line([[q * w0 / 2, 0, b0 * 0.5], [...arc(r0, q * 0.86)].reduce((p, v, i) => { p[i * 2] = v; return p; }, [0, 0, 0])], 0.05, I.armEdge);
    if (R.shadow) return;
    const s = side;
    if (R.faces([0, s * e, r], [0, s, 0])) {
      R.glowLine([...ring, ring[0]].map(([x, z]) => [x, s * (e + 0.02), z]), 0.05, I.bulbs[0]);
      const h = S.cellM * 0.45;
      // desde +v la izquierda es -x; desde el otro lado, al revés
      for (const [c, w] of cells) { const a = s * c * S.cellM / r, rr = r + w * S.cellM, u = [Math.cos(a), -Math.sin(a)], v = [Math.sin(a), Math.cos(a)], p = v.map((n) => n * rr); R.glowPoly([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => [p[0] + (u[0] * i + v[0] * j) * h, s * (e + 0.03), p[1] + (u[1] * i + v[1] * j) * h]), I.bulbs[0]); }
    }
  });
  // el disco del eje, con sus rayos de bombillos
  R.at(0.2, () => {
    const v = side * (y + 0.16), at = (q) => R.circle([0, v + side * q, 0], [1, 0, 0], [0, 0, 1], half * (1 - q * 4), 28);
    slab(R.circle([0, 0, 0], [1, 0, 0], [0, 0, 1], half, 28).map((p) => [p[0], p[2]]), y + 0.16, I.arm, I.counterTop);
    if (R.shadow || !R.faces([0, v, 0], [0, side, 0])) return;
    R.poly(at(0.04), I.disc);
    for (let i = 0; i < 28; i++) { const a = i / 28 * TAU; R.glow([Math.cos(a) * half * 0.93, v + side * 0.05, Math.sin(a) * half * 0.93], V.bulbM * 0.9, I.bulbs[0]); }
    for (let i = 0; i < 16; i++) for (let q = 0; q < 4; q++) { const a = i / 16 * TAU, r = half * (0.3 + q * 0.155); R.glow([Math.cos(a) * r, v + side * 0.09, Math.sin(a) * r], V.bulbM * (q % 3 === step ? 1.1 : 0.75), I.bulbs[0]); }
  });
}
/** La cuña donde la cabina se dobla: tapa el hueco entre las dos mitades, del techo al piso. */
function hammerWedge(R, V, ink, light) {
  const [, w, h] = V.cabM.map((v) => v / 2), a = V.bendDeg * Math.PI / 180, A = cabRing(V), n = A.length, at = (e, [y, z]) => [e * Math.sin(a) * (h - z), y, h - Math.cos(a) * (h - z)];
  R.at(-0.1, () => { for (let i = 0; i < n; i++) { const p = A[i], q = A[(i + 1) % n]; if (i !== 3) R.poly([at(-1, p), at(1, p), at(1, q), at(-1, q)], i === 2 || i === 4 ? light : ink); } });
  if (!R.shadow) for (const s of [-1, 1]) for (let i = 0; i < 4; i++) R.glow([0, s * (w + 0.05), -h * 0.8 + i * h * 0.4], V.bulbM, V.inks.bulbs[0]);
}

// LA CABINA DEL MARTILLO: larga y rectangular, como un bus. `cabRing` es su corte —costados rectos, techo y piso achaflanados—
// a `k` del tamaño, en [al lado, alto]
const cabRing = (V, k = 1) => { const w = V.cabM[1] / 2, h = V.cabM[2] / 2, b = 0.42; return [[w - b * 0.6, -h], [w, -h + b * 0.6], [w, h - b], [w - b, h], [b - w, h], [-w, h - b], [-w, -h + b * 0.6], [b * 0.6 - w, -h]].map((p) => p.map((v) => v * k)); };
/** La hoja de la puerta, desde su bisagra: la lata de abajo y la ventana con sus barrotes. */
function hammerDoor(R, V, ink, D) {
  const I = V.inks, L = D[1] - D[0] - 0.05, H = V.cabM[2] - 0.75, p = V.panelM - 0.3;
  R.at(0.1, () => {
    R.box(L / 2, 0, 0, p, L, 0.08, ink);
    R.line([[0, 0, 0], [0, 0, H], [L, 0, H], [L, 0, 0]], 0.08, I.trim); R.line([[0, 0, p], [L, 0, p]], 0.08, I.trim);
    if (!R.shadow) { for (const q of [0.33, 0.66]) R.line([[L * q, 0, p], [L * q, 0, H]], V.barM, I.cage); R.line([[L - 0.16, 0.08, p * 0.55], [L - 0.16, 0.08, p * 0.85]], 0.06, I.trim); }
  });
}
/** Media cabina, del doblez a su punta. `side`: de qué lado lleva la puerta, 0 si no lleva. */
function hammerCab(R, V, ink, light, side) {
  const I = V.inks, [l, w, h] = V.cabM.map((v) => v / 2), [[d0, d1], [d2, d3]] = hammerDoors(V), sill = -h + V.panelM, eave = h - 0.42, floor = V.seatHM - 0.41, body = l - 0.45, nose = 0.9;
  R.at(-0.2, () => {
    R.box(body / 2, 0, -h, floor, body, w * 2 - 0.5, { top: I.floor, side: I.hub });
    // las filas: respaldo, banca y la barra que cierra sobre las piernas
    R.box(0.08, 0, floor, V.seatHM + V.backM, 0.14, w * 2 - 0.3, I.seat);
    V.rowsM.forEach((x, r) => {
      for (const e of [1]) for (const s of [-1, 1]) {
        { const from = r ? x - V.rowBackM : x - 0.45, to = x + 0.41; R.box(e * (from + to) / 2, s * V.sideM, V.seatHM - 0.16, V.seatHM, to - from, V.sideM * 1.8, I.seat); }
        if (r) R.box(e * (x - V.rowBackM), s * V.sideM, floor, V.seatHM + V.backM, 0.12, V.sideM * 1.8, I.seat);
        if (!R.shadow) R.line([[e * (x - 0.44), s * (V.sideM * 1.9), V.seatHM + 0.75], [e * (x + 0.5), s * (V.sideM * 1.9), V.seatHM + 0.42], [e * (x + 0.5), s * 0.08, V.seatHM + 0.42]], 0.08, I.trim);
      }
    });
  });
  R.at(0, () => {
    const lo = cabRing(V), runs = (s) => (s === side ? [[0, d0], [d1, d2], [d3, body]].filter(([a, b]) => b - a > 0.02) : [[0, body]]);
    for (const s of [-1, 1]) for (const [a, b] of runs(s)) {
      // la lata del costado con su chaflán de abajo, la franja y el marco de las ventanas
      R.poly([[a, s * lo[0][0], -h], [b, s * lo[0][0], -h], [b, s * w, lo[1][1]], [a, s * w, lo[1][1]]], ink);
      R.poly([[a, s * w, lo[1][1]], [b, s * w, lo[1][1]], [b, s * w, sill], [a, s * w, sill]], ink);
      R.poly([[a, s * (w + 0.02), sill - 0.62], [b, s * (w + 0.02), sill - 0.62], [b, s * (w + 0.02), sill - 0.36], [a, s * (w + 0.02), sill - 0.36]], light);
      R.line([[a, s * w, sill], [b, s * w, sill]], 0.1, I.trim);
      if (R.shadow) continue;
      const n = Math.max(1, Math.round((b - a) / V.windowM));
      for (let i = 0; i <= n; i++) { const x = a + (b - a) * i / n; R.line([[x, s * w, sill], [x, s * w, eave]], i % 3 && i < n ? V.barM : 0.09, i % 3 && i < n ? I.cage : I.trim); }
      R.line([[a, s * w, (sill + eave) / 2], [b, s * w, (sill + eave) / 2]], V.barM, I.cage);
      for (let i = 0; i < n; i += 2) R.glow([a + (b - a) * (i + 0.5) / n, s * (w + 0.05), sill - 0.18], V.bulbM, pick(I.bulbs, i / 2));
    }
    // la punta: la lata que se cierra, el parabrisas con sus barrotes, el bómper y los faros
    for (const e of [1]) {
      const A = cabRing(V), B = cabRing(V, nose), n = A.length;
      const p = (r, x, i) => [e * x, r[i % n][0], r[i % n][1]], mid = (r, s, x) => [e * x, s * r[2][0], sill * (r === B ? nose : 1)];
      // de la ventana para abajo, cerrada; arriba, sólo su marco
      for (const i of [0, 7, 6]) { const j = (i + 1) % n; if (i === 6) R.poly([p(A, body, 6), mid(A, -1, body), mid(B, -1, l), p(B, l, 6)], ink); else R.poly([p(A, body, i), p(A, body, j), p(B, l, j), p(B, l, i)], ink); }
      R.poly([p(A, body, 1), mid(A, 1, body), mid(B, 1, l), p(B, l, 1)], ink);
      R.poly([p(B, l, 0), p(B, l, 1), mid(B, 1, l), mid(B, -1, l), p(B, l, 6), p(B, l, 7)], ink);
      R.poly([[e * (l + 0.01), -w * nose, sill * nose - 0.6], [e * (l + 0.01), w * nose, sill * nose - 0.6], [e * (l + 0.01), w * nose, sill * nose - 0.34], [e * (l + 0.01), -w * nose, sill * nose - 0.34]], light);
      R.box(e * (l + 0.06), 0, -h * nose + 0.12, -h * nose + 0.36, 0.16, w * 1.7, I.trim);
      R.line([mid(A, -1, body), mid(B, -1, l), mid(B, 1, l), mid(A, 1, body)], 0.09, I.trim);
      for (const i of [2, 3, 4, 5]) R.line([p(A, body, i), p(B, l, i)], 0.08, I.trim);
      R.line([mid(B, 1, l), ...[2, 3, 4, 5].map((i) => p(B, l, i)), mid(B, -1, l)], 0.09, I.trim);
      if (R.shadow) continue;
      for (const q of [-0.6, -0.2, 0.2, 0.6]) R.line([[e * l, q * w * nose, sill * nose], [e * l, q * w * nose, h * nose]], V.barM, I.cage);
      for (const s of [-1, 1]) { R.poly(R.circle([e * (l + 0.03), s * w * 0.62, sill * nose - 0.86], [0, 1, 0], [0, 0, 1], 0.24, 16), I.trim); R.glowPoly(R.circle([e * (l + 0.05), s * w * 0.62, sill * nose - 0.86], [0, 1, 0], [0, 0, 1], 0.17, 16), I.bulbs[0]); }
    }
  });
  R.at(h, () => {
    // el techo, con sus dos chaflanes, sus nervios y los bombillos del alero
    const A = cabRing(V), B = cabRing(V, nose);
    for (const i of [2, 3, 4]) {
      R.poly([[0, ...A[i]], [body, ...A[i]], [body, ...A[i + 1]], [0, ...A[i + 1]]], light);
      for (const e of [1]) R.poly([[e * body, ...A[i]], [e * body, ...A[i + 1]], [e * l, ...B[i + 1]], [e * l, ...B[i]]], ink);
    }
    for (const s of [-1, 1]) {
      R.line([[0, s * w, eave], [body, s * w, eave]], 0.1, I.trim);
      if (!R.shadow) for (let i = 0; i < 5; i++) R.glow([(i + 0.5) / 5 * body, s * (w + 0.04), eave + 0.06], V.bulbM, pick(I.bulbs, i));
    }
    if (!R.shadow) for (let i = 1; i < 4; i++) { const x = i / 3 * body; R.line([2, 3, 4, 5].map((k) => [x, A[k][0] * 1.005, A[k][1] * 1.01]), 0.06, I.trim); }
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
  // la barra de cada banca: arriba para sentarse, sobre las piernas mientras anda
  const [ahead, high, thick] = V.barM, shut = 1 - (M.bar ?? (M.docked ? 0 : 1));
  for (let b = 0; b < V.benches; b++) {
    const x = shipBench(V, rM, b), D = shipDeck(V, rM, x), w = D.half * 0.9 - V.aisleM / 2, back = b > (V.benches - 1) / 2 ? 1 : -1, a = shut * 1.9, c = Math.cos(a), n = Math.sin(a);
    for (const s of [-1, 1]) piece(R, `barco:barra:${w.toFixed(2)}`, inside(F, frame([x + back * 0.3, s * (V.aisleM + w) / 2, D.z + V.benchHM + high], [-back * c, 0, n], [back * n, 0, c])), (R) => R.at(1, () => {
      for (const e of [-1, 1]) R.line([[0, e * (w / 2 - 0.04), 0], [ahead + 0.3, e * (w / 2 - 0.04), 0]], thick, I.trim); R.line([[ahead + 0.3, -w / 2, 0], [ahead + 0.3, w / 2, 0]], thick * 1.6, I.trim);
    }));
  }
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

export const FERIA_FORMS = Object.freeze({ carousel, wheel, hammer, swingboat, wheelstall, funhouse, stage, tagada, octopus, swings, teacups, rink, coaster, flume, cableway, shooting, foodstall });
export const FERIA_FORM_NAMES = Object.freeze(Object.keys(FERIA_FORMS));
