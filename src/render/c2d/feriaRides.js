// LOS JUEGOS DE LA FERIA QUE FALTABAN EN 3D: la Tagada, el Pulpo, las Sillas Voladoras, los Chocones, el Gusanito, el
// Tiro al Blanco y los puestos de comida. Mismo trato que `feriaRigs.js`: la forma es código, y sus medidas (metros, o
// fracciones del radio con sufijo K) y todas sus tintas son data (`feriaAssets.json → <juego>.view3d`). Cada uno lleva su
// gente (`riders`: cuántos asientos van ocupados).
import { hash01 } from "./primitives.js";
import { bumperCar } from "./bumperCar.js";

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
// alguien sentado: su persona de Tsuru, o su caja mientras se talla
function rider(R, crew, role, V, u, v, z, face, arms = null) {
  if (crew?.place(R, role, V.person, u, v, z, face, { seated: true, arms })) return;
  const k = crew?.inks(role, V.person);
  R.box(u, v, z, z + 0.95, 0.5, 0.7, k ? k.body : V.inks.trim, face);
  R.ball([u, v, z + 1.25], 0.36, k ? k.skin : V.inks.trim, 10);
}

/** LA TAGADA: el plato que gira, se ladea y brinca, con la gente sentada en el borde agarrada de la baranda. */
export function tagada(R, { rM, t, ph, V, crew }) {
  const I = V.inks, r = V.dishK * rM, n = V.panels, spin = t * V.spin * TAU + ph, dir = t * V.tilt.speed * TAU + ph;
  const a = V.tilt.deg * Math.PI / 180 * (0.55 + 0.45 * Math.sin(t * 0.6 + ph)), hop = V.tilt.hopM * Math.abs(Math.sin(t * V.tilt.speed * TAU * 2 + ph));
  const cz = V.hubM + hop, dx = Math.cos(dir) * Math.sin(a), dy = Math.sin(dir) * Math.sin(a);
  // del marco del plato (ángulo, radio, alto) al de la feria: gira y se ladea hacia `dir`
  const D = (q, k, h) => { const u = Math.cos(q + spin) * k, v = Math.sin(q + spin) * k; return [u + dx * h, v + dy * h, cz + h - u * dx - v * dy]; };
  R.at(0.3, () => { drum(R, 0, 0, 0, V.baseM, V.baseK * rM, V.baseK * rM * 0.96, I.base, I.baseTop, 20); });
  R.at(V.baseM + 0.1, () => { drum(R, 0, 0, V.baseM, cz - 0.3, r * 0.3, r * 0.22, I.hub, null, 10); });
  R.at(cz - 0.1, () => band(R, loop(n, (q) => D(q, r * 0.5, -0.75)), loop(n, (q) => D(q, r, 0)), I.skirt));
  R.at(cz, () => {
    R.poly(loop(n, (q) => D(q, r * 0.97, 0.02)), I.floor);
    if (R.shadow) return;
    for (const k of [0.3, 0.6]) R.line([...loop(n, (q) => D(q, r * k, 0.05)), D(0, r * k, 0.05)], 0.07, I.trim);
    band(R, loop(n, (q) => D(q, r * 0.8, V.benchM)), loop(n, (q) => D(q, r, V.benchM)), I.bench);
    band(R, loop(n, (q) => D(q, r * 0.8, 0)), loop(n, (q) => D(q, r * 0.8, V.benchM)), I.trim);
  });
  R.at(cz + 0.6, () => band(R, loop(n, (q) => D(q, r, 0)), loop(n, (q) => D(q, r * 1.04, V.rimM)), I.rim));
  R.at(cz + V.rimM + 0.1, () => {
    R.line([...loop(n, (q) => D(q, r * 1.04, V.rimM + 0.12)), D(0, r * 1.04, V.rimM + 0.12)], 0.14, I.rail);
    if (!R.shadow) loop(V.bulbs, (q, i) => R.glow(D(q, r * 1.06, V.rimM * 0.6), V.bulbM, pick(I.bulbs, i + Math.floor(t * 4))));
  });
  if (!R.shadow) for (let i = 0; i < V.riders; i++) {
    const q = i / V.riders * TAU + 0.2, p = D(q, r * 0.88, V.benchM);
    R.at(p[2] + 0.5, () => rider(R, crew, `t${i}`, V, p[0], p[1], p[2] - V.seatDropM, q + spin + Math.PI, Math.sin(t * 0.9 + i * 2.4) > 0 ? "raised" : null));
  }
}

/** EL PULPO: la cabeza con sus ojos arriba del eje y ocho brazos que suben y bajan, con un carro en cada punta. */
export function octopus(R, { rM, t, ph, V, crew }) {
  const I = V.inks, L = V.armK * rM, spin = t * V.spin * TAU + ph, hz = V.hubM;
  R.at(V.baseM, () => drum(R, 0, 0, 0, V.baseM, V.baseK * rM, V.baseK * rM * 0.92, I.base, I.baseTop, 16));
  R.at(hz * 0.5, () => drum(R, 0, 0, V.baseM, hz, V.columnM, V.columnM * 0.8, I.hub, null, 12));
  loop(V.arms, (a0, i) => {
    const a = a0 + spin, el = (V.lift.deg + V.lift.swingDeg * Math.sin(t * V.lift.speed * TAU + i * TAU / V.arms * 3 + ph)) * Math.PI / 180;
    const at = (k, up = 0) => [Math.cos(a) * L * k * Math.cos(el), Math.sin(a) * L * k * Math.cos(el), hz + L * k * Math.sin(el) + Math.sin(k * Math.PI) * V.archM + up];
    const arm = [0.1, 0.35, 0.6, 0.82, 1].map((k) => at(k)), end = at(1), z = end[2] - V.hangM, [cw, cd, ch] = V.carM, face = a + t * V.carSpin * TAU * (i % 2 ? 1 : -1);
    R.at(end[2] + 0.1, () => {
      R.line(arm, V.armM, pick(I.arms, i));
      if (R.shadow) return;
      for (const k of [0.4, 0.62, 0.84]) R.glow(at(k, V.armM * 0.62), V.bulbM, pick(I.bulbs, i + Math.round(k * 5) + Math.floor(t * 3)));
      R.line([end, [end[0], end[1], z]], 0.16, I.base);
    });
    R.at(z, () => {
      const c = Math.cos(face), s = Math.sin(face);
      R.box(end[0], end[1], z - ch, z - ch * 0.45, cw, cd, { top: I.seat, side: pick(I.cars, i) }, face);
      R.box(end[0] - c * cw * 0.42, end[1] - s * cw * 0.42, z - ch * 0.45, z + 0.25, 0.25, cd, pick(I.cars, i), face);
      for (const e of [-1, 1]) R.box(end[0] - s * e * cd * 0.45, end[1] + c * e * cd * 0.45, z - ch * 0.45, z - ch * 0.1, cw, 0.16, pick(I.cars, i), face);
    });
    if (!R.shadow && i * V.riders % V.arms < V.riders) R.at(z + 0.4, () => rider(R, crew, `p${i}`, V, end[0], end[1], z - ch * 0.45 - V.seatDropM, face, i % 2 ? "raised" : null));
  });
  // la cabeza, con sus dos ojos hacia donde gira despacio
  const hr = V.headM, look = Math.PI / 2 + Math.sin(t * 0.5) * 0.7, hc = [0, 0, hz + hr * 0.75];
  R.at(hz + hr * 2.2, () => {
    R.ball(hc, hr, I.head, 18);
    if (R.shadow) return;
    for (const e of [-1, 1]) {
      const q = look + e * 0.42, p = (k, up) => [Math.cos(q) * hr * k, Math.sin(q) * hr * k, hc[2] + hr * up];
      R.ball(p(0.86, 0.32), hr * 0.26, I.eye, 10); R.ball(p(1.04, 0.35), hr * 0.14, I.pupil, 8);
    }
  });
}

/** LAS SILLAS VOLADORAS: la torre, la copa a rayas que gira ladeada, y las sillas que se abren colgadas de sus cadenas. */
export function swings(R, { rM, t, ph, V, crew }) {
  const I = V.inks, r = V.crownK * rM, spin = t * V.spin * TAU + ph, Hc = V.crownM, n = V.panels, a = V.tiltDeg * Math.PI / 180, dir = t * 0.35 + ph;
  const dx = Math.cos(dir) * Math.sin(a), dy = Math.sin(dir) * Math.sin(a);
  const D = (q, k, h) => { const u = Math.cos(q + spin) * k, v = Math.sin(q + spin) * k; return [u + dx * h, v + dy * h, Hc + h - u * dx - v * dy]; };
  R.at(V.baseM, () => drum(R, 0, 0, 0, V.baseM, V.baseK * rM, V.baseK * rM * 0.95, I.base, I.baseTop, 20));
  R.at(Hc * 0.5, () => {
    drum(R, 0, 0, V.baseM, Hc, V.towerM, V.towerM * 0.72, I.tower, null, 10);
    if (!R.shadow) for (const k of [0.25, 0.5, 0.75]) drum(R, 0, 0, Hc * k, Hc * k + 0.25, V.towerM * 1.08, V.towerM * 1.05, I.trim, null, 10);
  });
  const open = (V.openDeg + V.swayDeg * Math.sin(t * 0.8 + ph)) * Math.PI / 180;
  for (let i = 0; i < V.chairs; i++) {
    const q = i / V.chairs * TAU, top = D(q, r * 0.9, -0.05), ca = Math.cos(q + spin), sa = Math.sin(q + spin), l = V.chainM * (i % 2 ? 1 : 0.86);
    const p = [top[0] + ca * Math.sin(open) * l, top[1] + sa * Math.sin(open) * l, top[2] - Math.cos(open) * l], face = q + spin + Math.PI / 2;
    R.at(p[2] + 0.6, () => {
      for (const e of [-1, 1]) R.line([[top[0] - sa * e * 0.2, top[1] + ca * e * 0.2, top[2]], [p[0] - ca * 0.05 + sa * -e * 0.0 + Math.cos(face) * 0.05, p[1] + Math.sin(face) * 0.05, p[2] + 0.35]], 0.05, I.chain);
      R.box(p[0], p[1], p[2] - 0.08, p[2] + 0.08, 0.75, 0.75, pick(I.seats, i), face);
      R.box(p[0] - Math.cos(face) * 0.36, p[1] - Math.sin(face) * 0.36, p[2], p[2] + 0.8, 0.1, 0.75, pick(I.seats, i), face);
    });
    if (!R.shadow && i * V.riders % V.chairs < V.riders) R.at(p[2] + 0.9, () => rider(R, crew, `s${i}`, V, p[0], p[1], p[2] + 0.08 - V.seatDropM, face, i % 3 ? null : "raised"));
  }
  R.at(Hc + 0.5, () => {
    band(R, loop(n, (q) => D(q, r, 0)), loop(n, (q) => D(q, r * 1.04, V.bandM)), I.panels);
    R.poly(loop(n, (q) => D(q, r, 0)), I.under);
  });
  R.at(Hc + V.bandM + 0.6, () => {
    const rim = loop(n, (q) => D(q, r * 1.04, V.bandM)), tip = D(0, 0, V.bandM + V.roofM);
    for (let i = 0; i < n; i++) R.poly([rim[i], rim[(i + 1) % n], tip], pick(I.roof, i));
    if (R.shadow) return;
    R.line([...rim, rim[0]], 0.12, I.trim);
    loop(V.bulbs, (q, i) => R.glow(D(q, r * 1.07, V.bandM * 0.5), V.bulbM, pick(I.bulbs, i + Math.floor(t * 3))));
    R.glow([tip[0], tip[1], tip[2] + 0.2], V.bulbM * 2, pick(I.bulbs, 0));
  });
}

/** LOS CHOCONES: la pista de acero con su borde de hule, el marco de tubos que sostiene la red electrificada, y los carritos
 *  con su recorrido de siempre. Abierta por arriba: desde la cámara del juego se ve la pista. */
export function rink(R, { rM, t, ph, V, crew, part = null }) {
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
      R.at(z + V.curbM, () => R.box((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, z, z + V.curbM, L, 0.5, { top: pick(I.curb, k), side: I.curbSide }, ang));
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
  const C = V.car, M = V.drive;
  for (let i = 0; i < M.n; i++) {
    const s = hash01(i * 3.7 + ph) * TAU, w = M.areaK[0] * rM, h = M.areaK[1] * rM;
    bumperCar(R, Math.cos(t * M.speed + s) * w * 0.4, Math.sin(t * M.speed * 1.3 + s * 1.7) * h * 0.34, Math.sin(t * 0.7 + s) * 0.9, z + 0.03, pick(M.palette, i), C, i, t, crew);
  }
}

/** EL GUSANITO: la vía ondulada sobre sus parales, y el tren con su cabeza de ojos saltones. */
export function caterpillar(R, { rM, t, ph, V, crew }) {
  const I = V.inks, r = V.trackK * rM, zAt = (a) => V.trackM + V.waveM * Math.sin(a * V.waves), n = 48;
  R.at(0.1, () => R.poly(loop(28, (a) => [Math.cos(a) * r * 1.22, Math.sin(a) * r * 1.22, 0.05]), I.mat));
  const rail = (k) => { const p = loop(n, (a) => [Math.cos(a) * r * k, Math.sin(a) * r * k, zAt(a)]); return [...p, p[0]]; };
  R.at(V.trackM, () => {
    for (let i = 0; i < 16; i++) { const a = i / 16 * TAU, c = Math.cos(a), s = Math.sin(a), z = zAt(a); R.line([[c * r, s * r, 0], [c * r, s * r, z]], 0.16, I.post); R.line([[c * r * 0.9, s * r * 0.9, z], [c * r * 1.1, s * r * 1.1, z]], 0.12, I.post); }
    for (const k of [0.93, 1.07]) R.line(rail(k), 0.14, I.rail);
  });
  // el hongo del centro
  R.at(2.4, () => { drum(R, 0, 0, 0, 1.5, 0.6, 0.45, I.stem, null, 10); const e = loop(14, (a) => [Math.cos(a) * 1.7, Math.sin(a) * 1.7, 1.4]); for (let i = 0; i < 14; i++) R.poly([e[i], e[(i + 1) % 14], [0, 0, 2.7]], I.cap); if (!R.shadow) for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; R.dot([Math.cos(a) * 0.95, Math.sin(a) * 0.95, 2.0], 0.24, I.stem); } });
  const [cl, cw, ch] = V.carM, step = (cl + 0.35) / r, lead = t * V.spin * TAU + ph;
  for (let i = 0; i <= V.cars; i++) {
    const a = lead - i * step, z = zAt(a) + 0.12, u = Math.cos(a) * r, v = Math.sin(a) * r, face = a + Math.PI / 2, f = [Math.cos(face), Math.sin(face)], s = [Math.cos(a), Math.sin(a)];
    if (!i) {
      const hz = z + 0.95;
      R.at(hz + 1.2, () => {
        R.ball([u, v, hz], 0.98, I.head, 16);
        if (R.shadow) return;
        for (const e of [-1, 1]) {
          const p = (k, w, h) => [u + f[0] * k + s[0] * w * e, v + f[1] * k + s[1] * w * e, hz + h];
          R.ball(p(0.72, 0.4, 0.42), 0.3, I.eye, 10); R.ball(p(0.95, 0.4, 0.46), 0.15, I.pupil, 8);
          R.line([p(0.1, 0.3, 0.85), p(0.25, 0.55, 1.5)], 0.08, I.pupil); R.ball(p(0.25, 0.55, 1.55), 0.17, I.antenna, 8);
        }
        R.line([-0.42, -0.2, 0, 0.2, 0.42].map((w) => [u + f[0] * 0.97 + s[0] * w, v + f[1] * 0.97 + s[1] * w, hz - 0.22 - 0.14 * (1 - (w / 0.42) ** 2)]), 0.09, I.smile);
      });
      continue;
    }
    R.at(z + ch, () => {
      const ink = pick(I.cars, i);
      R.box(u, v, z, z + ch * 0.35, cl, cw, { top: I.seat, side: ink }, face);
      for (const e of [-1, 1]) { R.box(u + s[0] * e * (cw / 2 - 0.1), v + s[1] * e * (cw / 2 - 0.1), z + ch * 0.35, z + ch * 0.8, cl, 0.2, ink, face); R.box(u + f[0] * e * (cl / 2 - 0.1), v + f[1] * e * (cl / 2 - 0.1), z + ch * 0.35, z + (e < 0 ? ch * 1.25 : ch * 0.8), 0.2, cw, ink, face); }
      if (!R.shadow) for (const e of [-1, 1]) R.dot([u + s[0] * e * cw / 2, v + s[1] * e * cw / 2, z + ch * 0.4], 0.2, I.antenna);
    });
    if (!R.shadow && i <= V.riders) R.at(z + ch + 0.5, () => rider(R, crew, `g${i}`, V, u, v, z + ch * 0.35 - V.seatDropM, face, i % 2 ? null : "raised"));
  }
}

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
