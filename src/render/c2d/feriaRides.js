// LOS JUEGOS DE LA FERIA QUE FALTABAN EN 3D: la Tagada, el Pulpo, las Sillas Voladoras, los Chocones, el Gusanito, el
// Tiro al Blanco y los puestos de comida. Mismo trato que `feriaRigs.js`: la forma es código, y sus medidas (metros, o
// fracciones del radio con sufijo K) y todas sus tintas son data (`feriaAssets.json → <juego>.view3d`). Cada uno lleva su
// gente (`riders`: cuántos asientos van ocupados).
import { hash01 } from "./primitives.js";
import { bumperCar } from "./bumperCar.js";
import { emitLight } from "./nightlights.js";
import { hexRgb } from "../lightModel.js";
import { piece } from "./rigPiece.js";
import { rail } from "./feriaGates.js";
import { GATE, gatesOf } from "../../game/feriaGates.js";
import { coasterTrack } from "../../game/coasterTrack.js";
import { doorK, hinge, inside, frame, occupied, octopusArm, put, rinkCar, seatCount, seatFrame, steady, swingsChair, swingsCrown, tagadaDish, turned, wormCar } from "../../game/feriaMotion.js";

const TAU = Math.PI * 2, U = [1, 0, 0], N = [0, 1, 0], Z = [0, 0, 1];
const pick = (list, i) => list[((i % list.length) + list.length) % list.length];
const isMesh = (R) => R.C[2] > 1e5;
const loop = (n, f) => Array.from({ length: n }, (_, i) => f(i / n * TAU, i));

/** Los puntos de una retícula de bombillos, en radios del juego. */
export const lampGrid = ({ grid: [n, m], areaK: [a, b] }) => Array.from({ length: n * m }, (_, i) => [(i % n / (n - 1) * 2 - 1) * a, (Math.floor(i / n) / (m - 1) * 2 - 1) * b]);

// una franja cerrada entre dos anillos de puntos, a tramos de color
function band(R, A, B, inks) {
  for (let i = 0; i < A.length; i++) { const j = (i + 1) % A.length; R.poly([A[i], A[j], B[j], B[i]], Array.isArray(inks) ? pick(inks, i) : inks); }
}
// un tambor parado: su costado y su tapa
function drum(R, u, v, z0, z1, r0, r1, side, top, n = 16) {
  const A = loop(n, (a) => [u + Math.cos(a) * r0, v + Math.sin(a) * r0, z0]), B = loop(n, (a) => [u + Math.cos(a) * r1, v + Math.sin(a) * r1, z1]);
  band(R, A, B, side); if (top) R.poly(B, top);
}
// la gente de un juego, cada quien en su plaza (`game/feriaMotion.js`); la tuya (`M.mine`) la ocupás vos
function riders(R, form, V, rM, M, crew, t) {
  if (R.shadow || !crew) return;
  for (let i = 0; i < seatCount(form, V); i++) {
    if (i === M.mine || !occupied(form, V, i, M)) continue;
    const F = seatFrame(form, V, rM, M, i);
    R.at(F.p[2] + 1, () => crew.sit(R, `${form}${i}`, V.person, F, { guest: M.seats?.[i], arms: Math.sin(t * 0.9 + i * 2.4) > 0.1 ? "raised" : null }));
  }
}

/** LA TAGADA: el plato que gira, se ladea y brinca, con la gente sentada en el borde agarrada de la baranda. */
export function tagada(R, { rM, t, ph, V, crew, M = steady(V, t, ph), part = null }) {
  const I = V.inks, r = V.dishK * rM, n = V.panels, F = tagadaDish(V, rM, M), cz = F.p[2];
  if (part !== "live") R.at(0.3, () => { drum(R, 0, 0, 0, V.baseM, V.baseK * rM, V.baseK * rM * 0.96, I.base, I.baseTop, 28); if (!R.shadow) loop(24, (q, i) => R.glow([Math.cos(q) * V.baseK * rM, Math.sin(q) * V.baseK * rM, V.baseM * 0.5], V.bulbM, pick(I.bulbs, i))); });
  if (part === "still") return;
  R.at(V.baseM + 0.1, () => drum(R, 0, 0, V.baseM, cz - 0.3, r * 0.3, r * 0.22, I.hub, null, 10));
  const step = Math.floor(t * 4) % I.bulbs.length, D = (q, k, h) => [Math.cos(q) * k, Math.sin(q) * k, h];
  // el tramo `i` del borde; el cero es la puerta
  const door = V.doorDeg * Math.PI / 180, at = (i) => [door + (i - 0.5) / n * TAU, door + (i + 0.5) / n * TAU];
  piece(R, `tagada:${rM}:${step}`, F, (R) => {
    R.at(-0.1, () => band(R, loop(n, (q) => D(q, r * 0.5, -0.75)), loop(n, (q) => D(q, r, 0)), I.skirt));
    R.at(0, () => {
      R.poly(loop(n, (q) => D(q, r * 0.97, 0.02)), I.floor);
      if (R.shadow) return;
      for (const k of [0.3, 0.6]) R.line([...loop(n, (q) => D(q, r * k, 0.05)), D(0, r * k, 0.05)], 0.07, I.trim);
      for (let i = 1; i < n; i++) { const [a, b] = at(i); R.poly([D(a, r * 0.8, V.benchM), D(b, r * 0.8, V.benchM), D(b, r, V.benchM), D(a, r, V.benchM)], pick([].concat(I.bench), i)); R.poly([D(a, r * 0.8, 0), D(b, r * 0.8, 0), D(b, r * 0.8, V.benchM), D(a, r * 0.8, V.benchM)], I.trim); }
    });
    R.at(0.6, () => { for (let i = 1; i < n; i++) { const [a, b] = at(i); R.poly([D(a, r, 0), D(b, r, 0), D(b, r * 1.04, V.rimM), D(a, r * 1.04, V.rimM)], pick([].concat(I.rim), i)); } });
    R.at(V.rimM + 0.1, () => {
      R.line(Array.from({ length: n }, (_, i) => D(at(i)[1], r * 1.04, V.rimM + 0.12)), 0.14, I.rail);
      if (!R.shadow) for (let i = 1; i < V.bulbs; i++) R.glow(D(door + i / V.bulbs * TAU, r * 1.06, V.rimM * 0.6), V.bulbM, pick(I.bulbs, i + step));
    });
  });
  // la puerta del borde, de dos hojas
  const leaf = r * 1.02 * Math.sin(Math.PI / n), rad = turned(door + Math.PI / 2);
  for (const e of [-1, 1]) {
    const q = door + e * Math.PI / n, H = hinge(inside(F, { ...rad, p: D(q, r * 1.02, 0) }), [0, 0, 0], -e, -1, doorK(M, 0));
    piece(R, `tagada:hoja:${rM}`, H, (R) => R.at(0.6, () => { R.box(leaf / 2, 0, 0.05, V.rimM, leaf - 0.05, 0.07, pick([].concat(I.rim), 0)); R.line([[0, 0, V.rimM + 0.12], [leaf - 0.04, 0, V.rimM + 0.12]], 0.14, I.rail); }));
  }
  riders(R, "tagada", V, rM, M, crew, t);
}

/** EL PULPO: ocho brazos de cuello de cisne que salen bajos de la columna, hacen un arco y se vuelven a parar en la punta con
 *  el carro encima; los tirantes con bombillos al mástil, y arriba la cabeza con sus ojos. */
export function octopus(R, { rM, t, ph, V, crew, M = steady(V, t, ph), part = null }) {
  const I = V.inks, L = V.armK * rM, hz = V.hubM, step = Math.floor(t * 3) % I.bulbs.length, [cw, cd, ch] = V.carM, mast = hz + V.mastM;
  if (part !== "live") R.at(V.baseM, () => drum(R, 0, 0, 0, V.baseM, V.baseK * rM, V.baseK * rM * 0.92, I.base, I.baseTop, 20));
  if (part === "still") return;
  R.at(hz * 0.6, () => { drum(R, 0, 0, V.baseM, hz + 0.35, V.columnM, V.columnM * 0.85, I.hub, I.trim, 12); drum(R, 0, 0, hz + 0.35, mast, 0.3, 0.2, I.hub, null, 8); });
  const path = smoothPath(V.armPath, 4), K = V.strut;
  for (let i = 0; i < V.arms; i++) {
    const { a, el } = octopusArm(V, rM, M, i), c = Math.cos(el), s = Math.sin(el), A = turned(a, [0, 0, hz]);
    A.f = [Math.cos(a) * c, Math.sin(a) * c, s]; A.up = [-Math.cos(a) * s, -Math.sin(a) * s, c];
    piece(R, `pulpo:brazo:${rM}:${(i + step) % I.bulbs.length}`, A, (R) => {
      // la viga, de cajón: ancha y alta en la columna, delgada en la punta
      const wide = (k) => V.armM[0] + (V.armM[1] - V.armM[0]) * k, deep = (k) => V.armDeepM[0] + (V.armDeepM[1] - V.armDeepM[0]) * k;
      const cut = path.map(([k, z], n) => {
        const [p, q] = [path[Math.max(0, n - 1)], path[Math.min(path.length - 1, n + 1)]], dx = (q[0] - p[0]) * L, dz = q[1] - p[1], d = Math.hypot(dx, dz), h = deep(k) / 2, w = wide(k) / 2;
        // `at(lado, alto)`: a lo ancho y a lo alto de la viga, de −1 a 1
        return { k, at: (e, u) => [k * L - dz / d * h * u, e * w, z + dx / d * h * u] };
      });
      cut.slice(1).forEach((b, n) => { const g = cut[n]; R.at(b.at(0, 0)[2], () => {
        R.poly([g.at(-1, -1), g.at(1, -1), b.at(1, -1), b.at(-1, -1)], I.armLow);
        for (const e of [-1, 1]) {
          R.poly([g.at(e, -1), g.at(e, 0.1), b.at(e, 0.1), b.at(e, -1)], I.armLow);
          R.poly([g.at(e, 0.1), g.at(e, 1), b.at(e, 1), b.at(e, 0.1)], I.arm);
          // la canaleta plateada de los focos, por el costado del arco
          if (!R.shadow && b.k > V.railK[0] && b.k < V.railK[1]) R.poly([g.at(e * 1.05, -0.2), g.at(e * 1.05, 0.35), b.at(e * 1.05, 0.35), b.at(e * 1.05, -0.2)], I.rail);
        }
        R.poly([g.at(-1, 1), g.at(1, 1), b.at(1, 1), b.at(-1, 1)], I.armTop);
        // los bombillos, colgados del filo de abajo todo el largo
        if (!R.shadow) for (const e of [-1, 1]) R.glow(b.at(e * 1.05, -1.25), V.bulbM, pick(I.bulbs, i + n + step));
      }); });
      const z = V.armPath.at(-1)[1]; R.at(z, () => R.line([[L, 0, z], [L, 0, z + V.postM]], 0.4, I.trim));
    });
    // los dos tirantes: del mástil a la rodilla del brazo
    const knee = path.reduce((b, p) => Math.abs(p[0] - K.atK) < Math.abs(b[0] - K.atK) ? p : b), to = put(A, [knee[0] * L, 0, knee[1] + V.armDeepM[0] * 0.4]), from = [Math.cos(a) * 0.25, Math.sin(a) * 0.25, mast - 0.3];
    R.at(mast, () => { R.line([from, to], K.wM, I.rail); if (!R.shadow) for (let n = 1; n <= K.bulbs; n++) { const q = n / (K.bulbs + 1); R.glow(from.map((x, k) => x + (to[k] - x) * q + (k === 2 ? 0.12 : 0)), V.bulbM, pick(I.bulbs, i + n + step)); } });
  }
  for (let i = 0; i < V.arms; i++) {
    const { car } = octopusArm(V, rM, M, i), w = cw * 0.5, hx = [w / 2, -cd / 2 * 1.01, ch * 0.2];
    const n = 28, ring = (k, z) => loop(n, (q) => { const x = Math.cos(q), y = Math.sin(q); return [Math.sign(x) * Math.abs(x) ** 0.75 * cw / 2 * k, Math.sign(y) * Math.abs(y) ** 0.6 * cd / 2 * k, typeof z === "function" ? z(x) : z]; });
    const lip = (x) => ch * (x < -0.45 ? V.shell.back : x < 0.05 ? V.shell.back + (V.shell.side - V.shell.back) * (x + 0.45) / 0.5 : V.shell.side + (V.shell.nose - V.shell.side) * Math.min(1, (x - 0.05) / 0.5));
    const gap = (i) => Math.abs((i + 0.5) / n * TAU - TAU * 0.75) < 0.42;
    const A = ring(0.72, 0), B = ring(0.92, ch * 0.2), C = ring(1, ch * 0.44), E = ring(1.03, lip);
    // un tramo del costado, del piso al borde: el mismo casco dibuja la puerta, corrido a su bisagra
    const side = (R, i, at) => { const [b, d, e, f, g, h] = [B[i], B[(i + 1) % n], C[(i + 1) % n], C[i], E[(i + 1) % n], E[i]].map(at); R.poly([b, d, e, f], I.carLow); R.poly([f, e, g, h], I.car); R.line([f, e], 0.05, I.trim); R.line([h, g], 0.1, I.lip); };
    piece(R, "pulpo:carro", car, (R) => R.at(ch * 0.5, () => {
      // la tina de dos tonos: el casco de atrás envuelve la espalda y baja en la puerta; la nariz va tapada
      R.poly(A, I.carLow);
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n; R.poly([A[i], A[j], B[j], B[i]], I.carLow); if (!gap(i)) side(R, i, (p) => p);
      }
      R.poly(B, I.seat);
      R.box(-cw * 0.16, 0, ch * 0.2, ch * 0.45, cw * 0.36, cd * 0.66, I.seat); R.box(-cw * 0.38, 0, ch * 0.45, ch * 1.1, 0.16, cd * 0.56, I.seat);
      // la nariz: del borde de adelante a un lomo redondo sobre las piernas
      const nose = E.filter((p) => p[0] > cw * V.shell.deckK).sort((p, q) => p[1] - q[1]), dome = (p, k) => [p[0] * (1 - k) + cw * V.shell.deckK * k, p[1] * (1 - k * 0.12), p[2] + Math.sin(k * Math.PI / 2) * V.shell.domeM];
      for (let i = 1; i < nose.length; i++) for (let q = 0; q < 3; q++) R.poly([dome(nose[i - 1], q / 3), dome(nose[i], q / 3), dome(nose[i], (q + 1) / 3), dome(nose[i - 1], (q + 1) / 3)], q ? I.car : I.carTop);
      R.line([[cw * 0.12, -cd * 0.42, ch * 0.72], [cw * 0.12, cd * 0.42, ch * 0.72]], 0.09, I.trim);
    }));
    piece(R, "pulpo:puerta", hinge(car, hx, -1, -1, doorK(M, i)), (R) => R.at(0.3, () => { for (let i = 0; i < n; i++) if (gap(i)) side(R, i, (p) => [hx[0] - p[0], hx[1] - p[1], p[2] - hx[2]]); }));
  }
  riders(R, "octopus", V, rM, M, crew, t);
  // la cabeza: el globo a gajos con sus bombillos, y los dos ojos hacia donde gira despacio
  const hr = V.headM, look = Math.PI / 2 + Math.sin(t * 0.5) * 0.7, hc = [0, 0, mast + hr * 0.8];
  R.at(mast + hr * 2.2, () => {
    R.ball(hc, hr, I.head, 18);
    if (R.shadow) return;
    for (let n = 0; n < 8; n++) for (const up of [-0.45, 0.1, 0.62]) { const q = n / 8 * TAU + M.spin, r = Math.sqrt(1 - up * up) * hr * 1.03; R.glow([Math.cos(q) * r, Math.sin(q) * r, hc[2] + up * hr], V.bulbM, pick(I.bulbs, n + step)); }
    for (const e of [-1, 1]) {
      const q = look + e * 0.42, p = (k, up) => [Math.cos(q) * hr * k, Math.sin(q) * hr * k, hc[2] + hr * up];
      R.ball(p(0.86, 0.32), hr * 0.26, I.eye, 10); R.ball(p(1.04, 0.35), hr * 0.14, I.pupil, 8);
    }
  });
}

// una curva que pasa por los puntos `[x, z]`, `n` tramos entre cada dos (Catmull-Rom)
function smoothPath(P, n) {
  const out = [P[0]], at = (i) => P[Math.max(0, Math.min(P.length - 1, i))];
  for (let i = 0; i < P.length - 1; i++) for (let j = 1; j <= n; j++) {
    const k = j / n, [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    out.push([0, 1].map((e) => 0.5 * (2 * b[e] + (c[e] - a[e]) * k + (2 * a[e] - 5 * b[e] + 4 * c[e] - d[e]) * k * k + (3 * b[e] - a[e] - 3 * c[e] + d[e]) * k ** 3)));
  }
  return out;
}

/** LAS SILLAS VOLADORAS: la torre, la copa a rayas que gira ladeada, y las sillas que se abren colgadas de sus cadenas. */
export function swings(R, { rM, t, ph, V, crew, M = steady(V, t, ph), part = null }) {
  const I = V.inks, r = V.crownK * rM, n = V.panels, F = swingsCrown(V, rM, M), Hc = F.p[2], step = Math.floor(t * 3) % I.bulbs.length;
  if (part !== "live") R.at(V.baseM, () => {
    drum(R, 0, 0, 0, V.baseM, V.baseK * rM, V.baseK * rM * 0.95, I.base, I.baseTop, 28);
    if (!R.shadow) loop(20, (q, i) => R.glow([Math.cos(q) * V.baseK * rM, Math.sin(q) * V.baseK * rM, V.baseM * 0.5], V.bulbM, pick(I.bulbs, i)));
    drum(R, 0, 0, V.baseM, V.chainM * 0.9, V.towerM * 1.25, V.towerM * 1.1, I.tower, I.trim, 12);
  });
  if (part === "still") return;
  // la torre de adentro sube con la copa al arrancar, y baja al parar
  R.at(Hc * 0.5, () => {
    drum(R, 0, 0, V.chainM * 0.9, Hc, V.towerM * 0.95, V.towerM * 0.85, I.tower, null, 12);
    if (!R.shadow) drum(R, 0, 0, Hc - 1.1, Hc - 0.85, V.towerM * 1.05, V.towerM * 1.05, I.trim, null, 12);
  });
  piece(R, `sillas:copa:${rM}:${step}`, F, (R) => {
    const D = (q, k, h) => [Math.cos(q) * k, Math.sin(q) * k, h];
    R.at(0.5, () => { band(R, loop(n, (q) => D(q, r, 0)), loop(n, (q) => D(q, r * 1.04, V.bandM)), I.panels); R.poly(loop(n, (q) => D(q, r, 0)), I.under); });
    R.at(V.bandM + 0.6, () => {
      const rim = loop(n, (q) => D(q, r * 1.04, V.bandM)), tip = [0, 0, V.bandM + V.roofM];
      for (let i = 0; i < n; i++) R.poly([rim[i], rim[(i + 1) % n], tip], pick(I.roof, i));
      if (R.shadow) return;
      R.line([...rim, rim[0]], 0.12, I.trim);
      loop(V.bulbs, (q, i) => { R.glow(D(q, r * 1.07, V.bandM * 0.5), V.bulbM, pick(I.bulbs, i + step)); R.glow(D(q, r * 0.6, -0.06), V.bulbM, I.bulbs[0]); });
      R.glow([0, 0, tip[2] + 0.2], V.bulbM * 2, I.bulbs[0]);
    });
  });
  for (let i = 0; i < V.chairs; i++) {
    // las cadenas bajan de un separador más ancho que la persona, así no le pasan por los brazos ni por el pelo
    const { top, seat } = swingsChair(V, rM, M, i, F), [sd, sw] = V.chairM, hw = sw / 2 + 0.06;
    R.at(seat.p[2] + 0.7, () => { for (const e of [-1, 1]) R.line([top, put(seat, [0, e * hw, V.barM]), put(seat, [0, e * hw, 0.75])], 0.05, I.chain); R.line([put(seat, [0, -hw, V.barM]), put(seat, [0, hw, V.barM])], 0.08, I.trim); });
    piece(R, `sillas:silla:${i % I.seats.length}`, seat, (R) => R.at(0.2, () => {
      const ink = pick(I.seats, i);
      R.box(0, 0, -0.08, 0.08, sd, sw, ink); R.box(-sd / 2, 0, 0, 1.05, 0.1, sw, ink);
      for (const e of [-1, 1]) R.line([[-sd / 2, e * hw, 0], [-sd / 2, e * hw, 0.75], [0, e * hw, 0.75]], 0.06, I.trim);
    }));
    // la barra que lo asegura a uno: sube para sentarse y baja antes de arrancar
    const a = doorK(M, i) * 1.9, c = Math.cos(a), s = Math.sin(a);
    piece(R, "sillas:barra", inside(seat, frame([-sd / 2 + 0.02, 0, 0.78], [c, 0, s], [-s, 0, c])), (R) => R.at(0, () => {
      if (!R.shadow) for (const e of [-1, 1]) R.line([[0, e * hw, 0], [sd + 0.1, e * hw, -0.3]], 0.05, I.chain);
      R.line([[sd + 0.1, -hw, -0.3], [sd + 0.1, hw, -0.3]], 0.07, I.trim);
    }));
  }
  riders(R, "swings", V, rM, M, crew, t);
}

/** LOS CHOCONES: la pista de acero con su borde de hule, el marco de tubos que sostiene la red electrificada, y los carritos
 *  con su recorrido de siempre. Abierta por arriba: desde la cámara del juego se ve la pista. */
export function rink(R, { rM, t, ph, V, crew, M = steady(V, t, ph), part = null }) {
  const I = V.inks, hu = V.halfK[0] * rM, hv = V.halfK[1] * rM, z = V.floorM, H = V.netM;
  if (part !== "live") {
    R.at(z, () => {
      R.box(0, 0, 0, z, hu * 2, hv * 2, { top: I.apron, side: I.side });
      if (R.shadow) return;
      const iu = hu * V.innerK, iv = hv * V.innerK, nu = V.plates[0], nv = V.plates[1];
      for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
        const a = -iu + 2 * iu * i / nu, b = -iv + 2 * iv * j / nv, e = a + 2 * iu / nu, f = b + 2 * iv / nv;
        R.poly([[a, b, z + 0.03], [e, b, z + 0.03], [e, f, z + 0.03], [a, f, z + 0.03]], (i + j) % 2 ? I.plate : I.plate2);
      }
    });
    const c = [[-hu, -hv], [hu, -hv], [hu, hv], [-hu, hv]].map(([u, v]) => [u * 0.985, v * 0.985]);
    for (let k = 0; k < 4; k++) {
      const [p, q] = [c[k], c[(k + 1) % 4]], n = k % 2 ? V.posts[1] : V.posts[0], ang = Math.atan2(q[1] - p[1], q[0] - p[0]), L = Math.hypot(q[0] - p[0], q[1] - p[1]);
      // el bordillo, abierto en las dos puertas (en el lado que da al pasillo)
      const g = GATE.wM / 2 + GATE.postM, cuts = k === 2 ? Object.values(gatesOf(V)).map((G) => p[0] - G.p[0]).sort((a, b) => a - b) : [], ends = [0, ...cuts.flatMap((s) => [s - g, s + g]), L];
      R.at(z + V.curbM, () => { for (let i = 0; i < ends.length; i += 2) { const f = (ends[i] + ends[i + 1]) / 2 / L; R.box(p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f, z, z + V.curbM, ends[i + 1] - ends[i], 0.5, { top: pick(I.curb, k), side: I.curbSide }, ang); } });
      for (let i = 0; i < n; i++) { const f = i / n, u = p[0] + (q[0] - p[0]) * f, v = p[1] + (q[1] - p[1]) * f; R.at(H * 0.6, () => R.line([[u, v, 0], [u, v, H]], V.postM, I.post)); }
      R.at(H, () => {
        for (const h of [H, H - V.beamM]) R.line([[...p, h], [...q, h]], V.postM * 0.7, I.post);
        if (R.shadow || !isMesh(R)) return;
        const m = Math.round(L / V.beamM), zig = Array.from({ length: m + 1 }, (_, i) => [p[0] + (q[0] - p[0]) * i / m, p[1] + (q[1] - p[1]) * i / m, H - (i % 2) * V.beamM]);
        R.line(zig, V.postM * 0.4, I.post);
      });
    }
    // la red: hilos finos de lado a lado
    if (!R.shadow) R.at(H + 0.05, () => {
      for (let i = 1; i < V.net[0]; i++) { const u = -hu + 2 * hu * i / V.net[0]; R.line([[u, -hv, H], [u, hv, H]], 0.04, I.net); }
      for (let i = 1; i < V.net[1]; i++) { const v = -hv + 2 * hv * i / V.net[1]; R.line([[-hu, v, H], [hu, v, H]], 0.04, I.net); }
      // los bombillos que cuelgan de la red, que son los que alumbran la pista
      for (const p of V.lamps || []) for (const [u, v] of lampGrid(p)) { R.line([[u * rM, v * rM, H], [u * rM, v * rM, p.zM]], 0.05, I.post); R.glow([u * rM, v * rM, p.zM], p.bulbM, p.inks[0]); }
    });
  }
  if (part === "still") return;
  const C = V.car, D = V.drive;
  for (let i = 0; i < D.n; i++) bumperCar(R, rinkCar(V, rM, M, i), pick(D.palette, i), i % D.palette.length, C, i, t, i && occupied("rink", V, i, M) ? crew : null, M.seats?.[i]);
}

/** EL GUSANITO: el tren de siempre, en una montaña rusa familiar — la cadena lo sube a la loma, cae, salta dos lomas, dobla
 *  en lo alto y se mete por debajo de su propia vía. La vía entera es una pieza quieta; sólo se mueven los carros. */
export function coaster(R, { rM, t, ph, V, A, crew, night = 0, M = steady(V, t, ph), part = null }) {
  const I = V.inks, C = V.coaster, T = coasterTrack(V), [cl, cw, ch] = V.carM;
  if (part !== "live") {
    const [u0, v0, u1, v1] = C.fence, S = C.station, mid = (S.u[0] + S.u[1]) / 2, len = S.u[1] - S.u[0];
    // la cerca, abierta en sus dos puertas
    R.at(C.fenceM, () => {
      const G = gatesOf(V), g = GATE.wM / 2 + GATE.postM;
      rail(R, [[G.in.p[0] + g, v1], [G.out.p[0] - g, v1]], C.fenceM, 0, I.rail);
      rail(R, [[G.in.p[0] - g, v1], [u0, v1], [u0, v0], [u1, v0], [u1, v1], [G.out.p[0] + g, v1]], C.fenceM, 0, I.rail);
    });
    // los postes: uno cada tanto, salvo que le caiga encima a un tramo de más abajo
    const every = Math.max(1, Math.round(C.postEveryM / (T.L / T.N)));
    for (let i = 0; i < T.N; i += every) {
      const r = T.rows[i], [u, v, z] = r.p;
      if (z < 0.8 || T.rows.some((q) => q.p[2] < z - 0.8 && Math.hypot(q.p[0] - u, q.p[1] - v) < 1.6)) continue;
      R.at(z * 0.6, () => {
        const s = [r.f[1], -r.f[0]], w = z > 3 ? z * 0.12 : 0;
        if (w) { for (const e of [-1, 1]) R.line([[u + s[0] * w * e, v + s[1] * w * e, 0], [u, v, z - C.spineM * 2]], C.postM, I.stem); R.line([[u - s[0] * w * 0.5, v - s[1] * w * 0.5, z * 0.5], [u + s[0] * w * 0.5, v + s[1] * w * 0.5, z * 0.5]], C.postM * 0.7, I.stem); }
        else R.line([[u, v, 0], [u, v, z - C.spineM]], C.postM, I.stem);
      });
    }
    // la vía en tramos: la espina, los dos rieles, los durmientes y sus bombillos
    const chunk = 12, on = (i, y, z) => put(frameOf(T.rows[i % T.N]), [0, y, z]);
    for (let a = 0; a < T.N; a += chunk) {
      const ids = Array.from({ length: Math.min(chunk, T.N - a) + 1 }, (_, k) => a + k);
      R.at(T.rows[a].p[2], () => {
        R.line(ids.map((i) => on(i, 0, -0.32)), C.spineM, I.spine);
        for (const e of [-1, 1]) R.line(ids.map((i) => on(i, e * C.gaugeM / 2, 0)), C.railM, I.rail);
        for (const i of ids) {
          if (i % C.tieEvery === 0) R.line([on(i, -C.gaugeM / 2, 0), on(i, 0, -0.32), on(i, C.gaugeM / 2, 0)], C.railM * 0.7, I.tie);
          if (!R.shadow && i % C.bulbEvery === 0) for (const e of [-1, 1]) R.glow(on(i, e * (C.gaugeM / 2 + 0.16), 0), C.bulbM, pick(I.bulbs, i / C.bulbEvery));
        }
      });
    }
    // la estación: el andén con sus gradas y su techo a rayas
    R.at(S.hM, () => {
      R.box(mid, (S.v[0] + S.v[1]) / 2, 0, S.hM, len, S.v[1] - S.v[0], { top: I.platform, side: I.platformSide });
    });
    R.at(S.roofM + 1, () => {
      const v0 = C.points[0][1] - 1.7, v1 = S.v[1], n = 10, w = len / n;
      for (const u of [S.u[0] + 0.3, mid, S.u[1] - 0.3]) for (const v of [v0 + 0.3, v1 - 0.25]) R.line([[u, v, 0], [u, v, S.roofM]], 0.18, I.stem);
      for (let i = 0; i < n; i++) { const a = S.u[0] + i * w, ink = pick(I.roof, i), ridge = (v0 + v1) / 2; for (const v of [v0 - 0.3, v1 + 0.3]) R.poly([[a, v, S.roofM], [a + w, v, S.roofM], [a + w, ridge, S.roofM + 1.1], [a, ridge, S.roofM + 1.1]], ink); }
      if (!R.shadow) for (let i = 0; i <= n * 2; i++) for (const v of [v0 - 0.3, v1 + 0.3]) R.glow([S.u[0] + i * w / 2, v, S.roofM - 0.06], 0.11, pick(I.bulbs, i));
    });
  }
  if (part === "still") return;
  const front = wormCar(V, M, 0), Lt = V.trainLamp;
  if (!R.shadow && night > 0 && A) for (let i = 0; i <= V.cars; i += Lt.every) { const p = wormCar(V, M, i).p, [x, y] = R.ground(p[0], p[1]); emitLight(`${A.id}:tren${i}`, { x, y, r: Lt.radiusM * R.ppm, rgb: hexRgb(Lt.ink), heightM: p[2] + 2.4, intensity: Lt.intensity * night }); }
  piece(R, "gusano:cabeza", front, (R) => R.at(2, () => {
    const hz = 0.95;
    R.ball([0, 0, hz], 0.98, I.head, 16); R.box(-0.5, 0, 0, 0.3, 1.2, 1.1, I.seat);
    if (R.shadow) return;
    for (const e of [-1, 1]) {
      R.ball([0.72, 0.4 * e, hz + 0.42], 0.3, I.eye, 10); R.ball([0.95, 0.4 * e, hz + 0.46], 0.15, I.pupil, 8);
      R.line([[0.1, 0.3 * e, hz + 0.85], [0.25, 0.55 * e, hz + 1.5]], 0.08, I.pupil); R.glow([0.25, 0.55 * e, hz + 1.55], 0.17, I.antenna);
    }
    R.line([-0.42, -0.2, 0, 0.2, 0.42].map((w) => [0.97, w, hz - 0.22 - 0.14 * (1 - (w / 0.42) ** 2)]), 0.09, I.smile);
  }));
  for (let i = 1; i <= V.cars; i++) piece(R, `gusano:carro:${i % I.cars.length}`, wormCar(V, M, i), (R) => R.at(ch, () => {
    const ink = pick(I.cars, i);
    R.box(0, 0, 0, ch * 0.35, cl, cw, { top: I.seat, side: ink }); R.box(-cl * 0.2, 0, ch * 0.35, ch * 0.5, cl * 0.4, cw - 0.3, I.seat);
    // los costados; el de la estación (−1), con el hueco de la puerta
    const [d0, d1] = V.doorM;
    R.box((d0 - cl / 2) / 2, -(cw / 2 - 0.1), ch * 0.35, ch * 0.8, d0 + cl / 2, 0.2, ink); R.box((d1 + cl / 2) / 2, -(cw / 2 - 0.1), ch * 0.35, ch * 0.8, cl / 2 - d1, 0.2, ink); R.box(0, cw / 2 - 0.1, ch * 0.35, ch * 0.8, cl, 0.2, ink);
    for (const e of [-1, 1]) { R.box(e * (cl / 2 - 0.1), 0, ch * 0.35, e < 0 ? ch * 1.25 : ch * 0.8, 0.2, cw, ink); if (!R.shadow) { R.glow([cl * 0.4, e * (cw / 2 + 0.03), ch * 0.6], 0.1, I.antenna); } }
    R.line([[-cl / 2, 0, 0.12], [-cl / 2 - 0.35, 0, 0.12]], 0.16, I.tie);
  }));
  for (let i = 1; i <= V.cars; i++) piece(R, `gusano:puerta:${i % I.cars.length}`, hinge(wormCar(V, M, i), [V.doorM[1], -(cw / 2 - 0.05), ch * 0.35], -1, -1, doorK(M, i)), (R) => R.at(0.3, () => { const w = V.doorM[1] - V.doorM[0]; R.box(w / 2, 0, 0, ch * 0.45, w - 0.04, 0.1, pick(I.cars, i)); if (!R.shadow) R.dot([w / 2, 0.06, ch * 0.2], 0.18, I.antenna); }));
  riders(R, "coaster", V, rM, M, crew, t);
}
const frameOf = (r) => ({ p: r.p, f: r.f, up: r.up, s: [r.up[1] * r.f[2] - r.up[2] * r.f[1], r.up[2] * r.f[0] - r.up[0] * r.f[2], r.up[0] * r.f[1] - r.up[1] * r.f[0]] });

// un toldo a rayas de un agua: alto atrás (−v), bajo al frente, con su caída de flecos
function awning(R, w, v0, v1, z0, z1, dropM, n, inks) {
  for (let i = 0; i < n; i++) {
    const a = -w / 2 + w * i / n, b = a + w / n, ink = pick(inks, i);
    R.poly([[a, v0, z0], [b, v0, z0], [b, v1, z1], [a, v1, z1]], ink);
    if (!R.shadow) R.poly([[a, v1, z1], [b, v1, z1], [b, v1, z1 - dropM], [(a + b) / 2, v1, z1 - dropM * 1.45], [a, v1, z1 - dropM]], ink);
  }
}

/** EL TIRO AL BLANCO: el mostrador, los blancos que pasan sobre su riel, y los peluches colgados. */
export function shooting(R, { rM, t, ph, V, crew, part = null }) {
  const I = V.inks, w = V.sizeK[0] * rM, d = V.sizeK[1] * rM, [hb, hf] = V.roofM, bv = -d / 2, fv = d / 2;
  if (part !== "live") {
    R.at(0.1, () => R.box(0, 0, 0, 0.1, w, d, I.floor));
    R.at(1.1, () => { R.box(0, fv - 0.4, 0, 1.0, w, 0.8, I.counter); R.box(0, fv - 0.35, 1.0, 1.12, w + 0.2, 1, I.counterTop); });
    R.at(hb * 0.6, () => {
      R.box(0, bv + 0.1, 0, hb - 0.1, w, 0.2, I.back);
      for (const e of [-1, 1]) { R.box(e * (w / 2 - 0.08), -0.3, 0, hf - 0.1, 0.16, d - 0.6, I.back); R.box(e * (w / 2 - 0.12), fv - 0.12, 0, hf, 0.22, 0.22, I.post); }
      if (R.shadow) return;
      for (const h of [1.1, 2.55]) R.box(0, bv + 0.4, h, h + 0.08, w - 0.4, 0.5, I.shelf);
    });
    R.at(hb + 0.1, () => awning(R, w + 0.8, bv - 0.3, fv + 0.7, hb, hf, 0.42, V.stripes, I.awning));
    // los premios: peluches con sus orejas en la repisa de arriba
    if (!R.shadow) R.at(hb * 0.7, () => { for (let i = 0; i < V.prizes; i++) { const u = (i + 0.5) / V.prizes * (w - 1) - (w - 1) / 2, ink = pick(I.prizes, i); R.ball([u, bv + 0.45, 2.9], 0.26, ink, 10); R.ball([u, bv + 0.52, 3.24], 0.19, ink, 8); for (const e of [-1, 1]) R.dot([u + e * 0.15, bv + 0.5, 3.42], 0.09, ink); } });
  }
  if (part === "still" || R.shadow) return;
  R.at(2, () => {
    for (let i = 0; i < V.targets; i++) {
      const u = (((i / V.targets + t * V.slide + ph) % 1 + 1) % 1 - 0.5) * (w - 1.2), o = [u, bv + 0.45, 1.75];
      I.target.forEach((ink, k) => R.poly(R.circle([o[0], o[1] + k * 0.015, o[2]], U, Z, V.targetM * (1 - k / I.target.length), 14), ink));
    }
  });
  if (V.keeper) R.at(2.4, () => crew?.place(R, "puesto", V.person, 0.8, 0.1, 0.1, Math.PI / 2, { arms: Math.sin(t * 0.5) > 0.5 ? "raised" : null }));
  R.at(hf + 0.1, () => { for (let i = 0; i < V.bulbs; i++) R.glow([(i / (V.bulbs - 1) - 0.5) * (w + 0.4), fv + 0.72, hf - 0.02], V.bulbM, pick(I.bulbs, i + Math.floor(t * 2))); });
}

/** UN PUESTO DE COMIDA por debajo de su toldo (el toldo es `world-props.json → bodies.chinamo`): el mostrador en U, la vitrina
 *  con lo que vende, la pared del fondo con su menú y quien atiende. Desde arriba lo tapa el toldo: sólo se arma en 3D. */
export function foodstall(R, { t, V, crew, food, part = null }) {
  const I = V.inks, [w, d] = V.sizeM, H = V.roofM, fv = d / 2, bv = -d / 2, C = V.counterM;
  if (part !== "live") {
    R.at(0, () => {
      R.box(0, 0, 0, 0.08, w, d, I.floor);
      for (const e of [-1, 1]) for (const v of [bv + 0.12, fv - 0.12]) R.line([[e * (w / 2 - 0.12), v, 0], [e * (w / 2 - 0.12), v, H]], 0.16, I.post);
      R.box(0, bv + 0.1, 0.08, H - 0.05, w - 0.2, 0.12, I.back);
      R.box(0, fv - 0.55, 0.08, C, w - 0.1, 0.9, { top: I.steel, side: food.accent });
      for (const e of [-1, 1]) R.box(e * (w / 2 - 0.4), -0.3, 0.08, C, 0.7, d - 1.6, { top: I.steel, side: food.accent });
      R.box(0, fv - 0.5, C, C + 0.08, w + 0.1, 1.1, I.steel);
      R.box(0, fv - 0.09, C - 0.3, C - 0.1, w - 0.1, 0.05, food.ink);
      // la vitrina: el marco y las bandejas con su comida
      const sh = C + 0.62;
      for (const e of [-1, 1]) R.line([[e * w * 0.34, fv - 0.22, C], [e * w * 0.34, fv - 0.22, sh], [e * w * 0.34, fv - 0.85, sh]], 0.05, I.steel);
      R.line([[-w * 0.34, fv - 0.22, sh], [w * 0.34, fv - 0.22, sh]], 0.05, I.steel);
      for (let i = 0; i < V.goods; i++) {
        const u = ((i + 0.5) / V.goods - 0.5) * w * 0.66, ink = pick(food.goods, i);
        R.box(u, fv - 0.55, C + 0.08, C + 0.14, w * 0.6 / V.goods, 0.55, I.tray);
        for (const [a, b, z] of [[-0.12, -0.12, 0.22], [0.12, -0.1, 0.22], [0, 0.12, 0.22], [0, -0.02, 0.4]]) R.ball([u + a, fv - 0.55 + b, C + z], 0.13, ink, 8);
      }
      // las ollas y el equipo de atrás
      for (let i = 0; i < 3; i++) { const u = (i - 1) * w * 0.24; R.box(u, bv + 0.6, 0.08, 1.05, w * 0.22, 0.8, I.steel); drum(R, u, bv + 0.6, 1.05, 1.45, 0.3, 0.3, I.tray, pick(food.goods, i + 1), 12); }
    });
    // el rótulo del frente, colgado bajo el toldo, y el menú de la pared
    const sign = (v, z, sw, sh, dir, bg, ink, lines, key) => {
      const k = 48, bw = sw * k, bh = sh * k;
      R.panel([0, v, z], [dir / k, 0, 0], [0, 0, -1 / k], [-bw / 2, -bh / 2, bw / 2, bh / 2], (g) => {
        g.fillStyle = bg; g.fillRect(-bw / 2, -bh / 2, bw, bh);
        g.fillStyle = ink; g.textAlign = "center"; g.textBaseline = "middle";
        lines.forEach((txt, i) => { const h = bh / lines.length; g.font = `${h * 0.66}px ${V.font}`; const m = g.measureText(txt).width; g.save(); g.translate(0, -bh / 2 + h * (i + 0.54)); if (m > bw * 0.92) g.scale(bw * 0.92 / m, 1); g.fillText(txt, 0, 0); g.restore(); });
      }, key);
    };
    R.at(1, () => {
      R.box(0, fv - 0.02, H - 0.72, H - 0.06, w - 0.3, 0.08, food.accent);
      sign(fv + 0.05, H - 0.39, w - 0.34, 0.62, 1, food.accent, food.ink, [food.label], `chinamo:${food.label}`);
      sign(bv + 0.19, 2.3, w * 0.7, 1.1, 1, I.menu, food.ink, [food.label, V.menuNote], `menu:${food.label}`);
    });
  }
  if (part === "still") return;
  R.at(2, () => {
    for (let i = 0; i < V.bulbs; i++) R.glow([((i + 0.5) / V.bulbs - 0.5) * w * 0.9, fv - 0.3, H - 0.85], V.bulbM, I.bulb);
    crew?.place(R, "atiende", V.person, w * 0.14, fv - 1.7, 0.08, Math.PI / 2, { ph: t });
  });
}
