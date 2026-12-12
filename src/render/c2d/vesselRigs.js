// LOS BARCOS EN 3D — el ferry del golfo como un cuerpo, y el costado de cualquier casco.
//
// EL FERRY es un roll-on/roll-off de doble proa, como los del golfo de Nicoya: casco magenta en la
// línea de flotación y obra muerta blanca, la cubierta de carros abierta con sus franjas amarillas,
// la superestructura a un costado con su fila de ventanas y sus paneles en el techo, el puente
// arriba con su franja magenta y el mástil, y un pórtico rosado con su rampa en CADA punta —
// cualquiera de las dos es proa. Medidas en metros (`materials.json → structure.ferry.model`);
// el largo y la manga son los del barco del mundo, así que la cubierta dibujada sigue siendo la
// caja que el colisionador conoce.
//
// EL CASCO DE UNA PANGA, UN YATE O EL BARCO DEL PUERTO no tiene receta de cajas: su arte se levanta
// a la altura de su borda y `paintHullSides` pinta su costado —la franja de flotación y la obra
// muerta— repitiendo su contorno del agua a la borda, como la silueta de un carro.
import ACTORS from "../../assets/actors.json" with { type: "json" };
import { ferryCanopyBounds } from "../ferryVeil.js";
import { state } from "../../game/state.js";
import { hash01, lastT, mixColor } from "./gfx.js";
import { paintDancer } from "./people3d.js";
import { lookFor } from "../../avatar/people.js";
import { facingEdges, paintSweep, parallaxOffset } from "./depth.js";
import { sink3d } from "../sink3d.js";

/**
 * El ferry. `R` es el aparejo en el marco del barco (u a lo largo, v de banda a banda, metros);
 * `L`/`B` su semieslora y semimanga, `M` el modelo del registro.
 */
export function ferryForm(R, { L, B, M, who = null }, canopy = R) {
  const I = M.inks, d = M.deckM, fb = M.freeboardM;
  // el casco: la franja magenta y la obra muerta blanca, con la cubierta de carros arriba
  R.at(M.boottopM, () => R.box(0, 0, 0, M.boottopM, 2 * L, 2 * B, I.boottop));
  R.at(d, () => R.box(0, 0, M.boottopM, d, 2 * L, 2 * B, { top: I.deck, side: I.hull }));
  R.at(d + 0.01, () => {
    if (R.shadow) return;
    for (const s of [-1, 1]) R.line([[-L + 1.2, s * B * M.laneK, d + 0.01], [L - 1.2, s * B * M.laneK, d + 0.01]], M.laneM, I.lane);
  });
  // las bordas a lo largo: blancas por fuera y con su canto magenta, que es lo que se ve desde arriba
  for (const s of [-1, 1]) {
    R.at(fb, () => R.box(0, s * (B - M.bulwarkM / 2), d, fb, 2 * L - 2, M.bulwarkM, { top: I.boottop, side: I.hull }));
  }
  // la superestructura a un costado: paredes blancas, la fila de ventanas, la franja magenta y el techo de paneles
  const sv0 = B * M.superK[0], sv1 = B, sl = L * M.superK[1], sv = (sv0 + sv1) / 2, sw = sv1 - sv0, zt = M.superTopM;
  // la caja va ANTES de la losa de pasajeros (y fuera de lo que se desvanece cuando el jugador va a bordo)
  R.at(zt - 0.35, () => R.box(0, sv, d, zt, 2 * sl, sw, { top: I.white, side: I.white }));
  R.at(zt + 0.01, () => {
    const [w0, w1] = M.windowsM;
    R.box(0, sv1 + 0.03, w0, w1, 2 * sl - 1, 0.06, I.window);
    R.box(0, sv0 - 0.03, w0, w1, 2 * sl - 1, 0.06, I.window);
    for (const e of [-1, 1]) R.box(e * (sl + 0.03), sv, w0, w1, 0.06, sw - 1, I.window);
    R.box(0, sv1 + 0.04, zt - 0.35, zt, 2 * sl, 0.08, I.stripe);
  });
  R.at(zt + 0.2, () => R.box(0, sv, zt, zt + 0.15, 2 * sl - 1.2, sw - 1, I.solar));
  for (const e of [-1, 1]) R.at(zt + 0.6, () => R.box(e * sl * 0.7, sv1 - 0.6, zt, zt + 0.55, 1.6, 0.9, I.raft));
  // el puente: su fila de ventanas, la franja magenta arriba y el mástil
  const [bl, bw, bh] = M.bridgeM, bv = sv0 + sw * M.bridgeAtK, zb = zt + bh;
  R.at(zb, () => R.box(0, bv, zt, zb, bl, bw, { top: I.white, side: I.white }));
  R.at(zb + 0.01, () => {
    const w0 = zt + bh * 0.42, w1 = zt + bh * 0.78;
    for (const s of [-1, 1]) R.box(0, bv + s * (bw / 2 + 0.03), w0, w1, bl - 0.4, 0.06, I.window);
    for (const e of [-1, 1]) R.box(e * (bl / 2 + 0.03), bv, w0, w1, 0.06, bw - 0.4, I.window);
    for (const s of [-1, 1]) R.box(0, bv + s * (bw / 2 + 0.05), zb - 0.35, zb, bl, 0.1, I.stripe);
    for (const e of [-1, 1]) R.box(e * (bl / 2 + 0.05), bv, zb - 0.35, zb, 0.1, bw, I.stripe);
  });
  R.at(zb + M.mastM, () => { R.line([[0, bv, zb], [0, bv, zb + M.mastM]], 0.18, I.mast); R.dot([0, bv, zb + M.mastM], 0.3, I.mast); });
  if (M.upper) upperDeck(R, canopy, { L, B, M, zt, who });
  // las rampas: el pórtico rosado en cada punta y la plancha que baja al muelle
  for (const e of [-1, 1]) {
    R.at(d - 0.05, () => R.box(e * (L + M.rampM / 2), 0, d - 0.25, d - 0.05, M.rampM, 2 * B * M.rampK, { top: I.deck, side: I.ramp }));
    for (const s of [-1, 1]) R.at(M.gantryM * 0.5, () => R.box(e * (L - 0.6), s * (B - 0.4), d, M.gantryM, 0.5, 0.5, I.ramp));
    R.at(M.gantryM + 0.2, () => R.box(e * (L - 0.6), 0, M.gantryM - 0.5, M.gantryM, 0.6, 2 * B - 0.3, I.ramp));
  }
}

/**
 * LA CUBIERTA DE PASAJEROS: la losa sobre la cubierta de carros, a la altura del techo de la
 * superestructura, entre los dos pórticos; sus postes rosados a lo largo de la borda, la baranda
 * blanca alrededor y la gente bailando encima. Los postes se quedan en el aparejo del casco.
 * La losa, la baranda y los pasajeros también se pueden entregar al velo por separado.
 */
function upperDeck(R, canopy, { L, B, M, zt, who }) {
  const U = M.upper, I = U.inks, d = M.deckM, zs = zt - U.slabM;
  const { halfLength: Lu, v0, v1 } = ferryCanopyBounds(L, B, M);
  const vm = (v0 + v1) / 2, wv = v1 - v0;
  // los postes, bajo la losa: en la borda libre y en las dos puntas de la losa
  const posts = Math.max(1, Math.round(2 * Lu / U.postEveryM));
  R.at(zs - 0.01, () => {
    for (let k = 0; k <= posts; k++) {
      const u = -Lu + 2 * Lu * k / posts + (k === 0 ? 0.4 : k === posts ? -0.4 : 0);
      R.box(u, v0 + 0.4, d, zs, U.postM, U.postM, I.post);
    }
  });
  canopy.at(zt + 0.03, () => canopy.box(0, vm, zs, zt, 2 * Lu, wv, { top: I.slab, side: I.slabSide }));
  // la baranda: por la borda libre, por las dos puntas y por el lado del puente
  canopy.at(zt + U.railM, () => {
    const h0 = zt, h1 = zt + U.railM, w = U.railWM;
    canopy.box(0, v0 + w / 2, h0, h1, 2 * Lu, w, I.rail);
    for (const e of [-1, 1]) canopy.box(e * (Lu - w / 2), vm, h0, h1, w, wv, I.rail);
  });
  // la gente: dispersa por la losa, quieta en su lugar (un hash por índice) y brincando al compás
  const D = U.dancers, t = lastT / 1000;
  for (let i = 0; i < D.count; i++) {
    const u = (-Lu + 1.8) + (2 * Lu - 3.6) * hash01(i * 7.31 + 0.5);
    const v = (v0 + 1.6) + (wv - 3.0) * hash01(i * 3.17 + 2.1);
    const ph = hash01(i * 5.9) * 6.283, hue = hash01(i * 1.7 + 0.3) * 360;
    paintDancer(canopy, u, v, zt, { t, ph, hue, scale: D.scale, jumpM: D.jumpM, rate: D.rate, shirt: D.shirt, ang: ph,
      avatar: lookFor("fiesta", `${who?.id ?? "ferry"}:cubierta:${i}`),
      owner: who ? ((who._dancers ??= [])[i] ??= {}) : null });
  }
}

/**
 * El COSTADO de un casco: su contorno (`pts`, plano [x, y, …] en el marco del barco) repetido del
 * agua a la borda — la franja de flotación abajo, la obra muerta arriba—, en coordenadas de mundo.
 * Devuelve el corrimiento de la borda {dx, dy} (mundo) para que quien llama levante el arte.
 */
export function paintHullSides(g, x, y, ang, sx, pts, heightM, low, high, bandK, side, ppm) {
  const o = parallaxOffset(state.cam, x, y, heightM, ppm);
  if (!o.dx && !o.dy) return o;
  const c = Math.cos(ang), s = Math.sin(ang), world = [];
  for (let i = 0; i < pts.length; i += 2) {
    const px = pts[i] * sx, py = pts[i + 1];
    world.push(x + px * c - py * s, y + px * s + py * c);
  }
  const band = (from, to, ink) => {
    const base = world.map((v, i) => v + (i % 2 ? o.dy : o.dx) * from);
    const dx = o.dx * (to - from), dy = o.dy * (to - from);
    g.fillStyle = mixColor(ink, side.ink, side.k);
    paintSweep(g, base, dx, dy, facingEdges(base, dx, dy));
  };
  band(0, bandK, low);
  band(bandK, 1, high);
  return o;
}

/** La semimanga del contorno `P` ([u, v] en metros) a la altura `u` de su eslora. */
function beamAt(P, u) {
  let half = 0;
  for (let i = 0; i < P.length; i++) {
    const a = P[i], b = P[(i + 1) % P.length];
    if ((a[0] - u) * (b[0] - u) > 0 || a[0] === b[0]) continue;
    const t = (u - a[0]) / (b[0] - a[0]);
    half = Math.max(half, Math.abs(a[1] + (b[1] - a[1]) * t));
  }
  return half;
}

/**
 * EL CASCO EN 3D. `paintHullSides` y el arte de la cubierta se pintan en el lienzo, que en 3D no se ve: con el
 * sumidero puesto el casco se entrega por el aparejo, en metros del marco del barco (proa hacia +u, por `sx`). El
 * costado en sus dos franjas —la de flotación hasta `bandK`, la obra muerta arriba—, hundido un poco para no flotar
 * encima; el plan a `fit.floorK` del alto (un bote abierto como la panga se ve hueco y su gente va adentro; uno con
 * cubierta, 1), y lo que el barco lleva (`fit`): bancadas, consola, motor fuera de borda, cabina con su franja de
 * ventanas y chimenea. Las tintas son las de su registro; las medidas, `actors.json → hull.view3d`. Sin sumidero
 * no hace nada (el lienzo ya pintó el suyo) y devuelve false.
 */
export function hull3d(x, y, ang, sx, pts, heightM, low, high, bandK, ppm, fit = {}) {
  const SK = sink3d();
  if (!SK?.rig) return false;
  const V = ACTORS.hull.view3d, R = SK.rig(x, y, ang, ppm, "cam", null, heightM);
  const P = [];
  for (let i = 0; i < pts.length; i += 2) P.push([(pts[i] * sx) / ppm, pts[i + 1] / ppm]);
  if (sx < 0) P.reverse();
  let L = 0;
  for (const [u] of P) L = Math.max(L, Math.abs(u));
  const z0 = -V.sinkK * heightM, hb = bandK * heightM, bow = Math.sign(sx) || 1;
  for (let i = 0; i < P.length; i++) {
    const a = P[i], b = P[(i + 1) % P.length];
    R.poly([[a[0], a[1], z0], [b[0], b[1], z0], [b[0], b[1], hb], [a[0], a[1], hb]], low);
    R.poly([[a[0], a[1], hb], [b[0], b[1], hb], [b[0], b[1], heightM], [a[0], a[1], heightM]], high);
  }
  const floorK = fit.floorK ?? V.floorK, fz = heightM * floorK;
  R.poly(P.map(([u, v]) => [u, v, fz]), fit.floor || high);
  if (floorK < 1) {
    // LA BORDA: el canto de arriba del costado, con su ancho, para que desde arriba el bote tenga orilla
    let B = 0;
    for (const [, v] of P) B = Math.max(B, Math.abs(v));
    const ku = 1 - V.gunwaleM / L, kv = 1 - V.gunwaleM / B;
    for (let i = 0; i < P.length; i++) {
      const a = P[i], b = P[(i + 1) % P.length];
      R.poly([[a[0], a[1], heightM], [b[0], b[1], heightM], [b[0] * ku, b[1] * kv, heightM], [a[0] * ku, a[1] * kv, heightM]], high);
    }
  }
  const at = (k) => k * L * bow;
  for (const t of fit.thwarts || []) {
    const u = at(t.uK), w = 2 * beamAt(P, u) * 0.96;
    if (w > 0) R.box(u, 0, heightM * V.thwartK - 0.07, heightM * V.thwartK + 0.07, V.thwartM, w, t.ink || V.thwart);
  }
  if (fit.console) {
    const [l, w, h] = V.consoleM;
    R.box(at(fit.console.uK), 0, fz, fz + h, l, w, fit.console.ink);
  }
  if (fit.outboard) {
    const [l, w, h] = V.outboardM, u = -bow * (L + V.outboardBackM);
    R.box(u, 0, z0, z0 + h, l, w, fit.outboard);
  }
  if (fit.cabin) {
    const C = fit.cabin, u = at(C.uK), len = C.lenK * 2 * L, w = 2 * beamAt(P, u) * (C.beamK ?? 0.78);
    R.box(u, 0, fz, fz + C.hM, len, w, C.ink);
    if (C.window) R.box(u, 0, fz + C.hM * V.windowK[0], fz + C.hM * V.windowK[1], len + 0.06, w + 0.06, C.window);
    if (C.funnel) R.box(u - bow * len * 0.2, 0, fz + C.hM, fz + C.hM + V.funnelM[1], V.funnelM[0], V.funnelM[0], C.funnel);
  }
  R.flush();
  return true;
}

/** El contorno de un casco de semieslora L y semimanga H (proa en +x), como lo dibuja `hull`. */
export function hullOutline(L, H) {
  return [L, 0, 0.55 * L, -0.82 * H, 0, -0.97 * H, -0.7 * L, -0.9 * H, -L, -0.45 * H,
    -L, 0.45 * H, -0.7 * L, 0.9 * H, 0, 0.97 * H, 0.55 * L, 0.82 * H];
}
