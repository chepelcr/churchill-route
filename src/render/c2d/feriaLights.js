// LAS LUCES DE LA FERIA — todas del sistema de iluminación, ningún poste.
//
// El campo se alumbra con lo que tiene colgado: las guirnaldas de la comida y de los chocones, los bombillos de la baranda, el
// foco de cada puesto y los bombillos de cada juego (`feriaAssets.json → <juego>.view3d.lamps`). Cada uno es una luz `decor`
// (`lightModel.js`): alumbra a su alto, en su radio y de su color, en las dos capas — en 3D entran al volumen de luz de los
// foquitos (`three/bulbField.js`), así que el mostrador bajo una guirnalda, el carrito que pasa y la gente reciben su luz.
//
// Se arman UNA vez y se entregan los mismos objetos mientras algo del campo esté a la vista: el volumen compara por
// identidad, y recortarlos con la cámara lo rehacía a cada paso.
import MATERIALS from "../../assets/materials.json" with { type: "json" };
import ASSETS from "./feriaAssets.json" with { type: "json" };
import { PX_PER_M } from "../../domain/units.js";
import { DECK_RISE_M, deckLevel, deckRise } from "../../domain/feriaDeck.js";
import { contactR, FACING_OFFSET } from "../../game/attractionContact.js";
import { WORLD2D as W } from "../../world2d/index.js";
import { GATE, forkGates, gatesOf } from "../../game/feriaGates.js";
import { fromIsle, toIsle } from "../../game/isleWalk.js";
import { podsOf, crowns, isleOf, moons } from "../../domain/isle.js";
import { hexRgb } from "../lightModel.js";
import { registerLampSource } from "./nightlights.js";
import { lampGrid } from "./feriaRides.js";
import { railBulbs } from "./feriaDeck.js";
import { signGate, strandHeight, strandsOf } from "../../domain/feriaPosts.js";
import { wellLamps } from "./isleTrails.js";

const L3 = MATERIALS.feria.lighting;
let lamps = null, box = null;

function build() {
  const out = [];
  const level = deckLevel(W.FERIA[0]);
  // `zM` sobre el tablado; `floorM`, el piso que alumbra visto desde él (la rampa baja)
  const add = (x, y, zM, { radiusM, intensity, ink }, floorM = 0) => out.push({
    x, y, baseM: level, heightM: floorM + zM, floorM, decor: true, r: radiusM * PX_PER_M, intensity, rgb: hexRgb(ink),
  });
  // las lamparitas de los pasillos: focos de verdad, que tiran sombra
  const N = L3.lantern;
  for (const st of strandsOf(W.FERIA[0], W.ATTRACTIONS)) if (st.lantern) {
    const heightM = strandHeight(st, st.lantern.q) - N.dropM;
    out.push({ x: st.lantern.x, y: st.lantern.y, type: "warm", baseM: level, heightM, lensM: heightM - N.sizeM, r: N.radiusM * PX_PER_M, intensity: N.intensity, rgb: hexRgb(N.ink) });
  }
  for (const st of strandsOf(W.FERIA[0], W.ATTRACTIONS)) if (st.light) for (let i = 0; i < st.bulbs.length; i += st.poolEvery) {
    const b = st.bulbs[i], F = W.FERIA[0], D = L3.floor, far = Math.hypot((b.x - F.cx) / PX_PER_M - D.at[0], (b.y - F.cy) / PX_PER_M - D.at[1]) - D.rM;
    // la pista del DJ queda a oscuras: la luz de una guirnalda llega hasta su orilla
    if (far > 3) add(b.x, b.y, strandHeight(st, b.q) - L3.bulbDropM, { ...st.light, radiusM: Math.min(st.light.radiusM, far) });
  }
  for (const F of W.FERIA || []) for (const b of railBulbs(F)) add(b.x, b.y, b.zM - b.floorM, L3.rail, b.floorM - DECK_RISE_M);
  // las lámparas bajo el rótulo de la entrada, a lo ancho del tablero (`materials.json → feria.deck.sign.light.lamps`)
  for (const F of W.FERIA || []) {
    const g = F.sign && signGate(F), S = MATERIALS.feria.deck.sign, P = S.light.lamps;
    if (!g) continue;
    const floorM = W.groundZAt(g.x, g.y) + deckRise(g.x, g.y) - level;
    for (let i = 0; i < P.n; i++) {
      const u = ((i + 0.5) / P.n - 0.5) * g.w;
      add(g.x + Math.cos(g.ang) * u, g.y + Math.sin(g.ang) * u, S.postHeightM - S.boardM - P.dropM, P, floorM);
    }
  }
  // la isla y el islote: sus luces de luna y los faroles de jícara de los senderos, cada una sobre su suelo
  const I = ASSETS.iriria.view3d.isle; if (toIsle(0, 0)) {
    const isle = ([u, v], z, floor, P) => add(...fromIsle(u, v), z - floor, P, floor);
    for (const p of moons(ASSETS.iriria.view3d)) isle(p, p[2], p[2] - I.walk.fence.highM - I.moon.upM, I.moon);
    for (const p of crowns(ASSETS.iriria.view3d)) isle(p, p[2], isleOf(ASSETS.iriria.view3d).height(p[0], p[1]), { ...I.canopy, radiusM: p[3] });
    for (const p of I.trailLamps) { const z = isleOf(ASSETS.iriria.view3d).height(...p); isle(p, z + 1.75, z, I.jicara); }
    isle(I.house.at, I.house.floorM + I.house.lamp.upM, I.house.floorM, I.house.lamp);   // la luz de la casa
    for (const p of wellLamps(ASSETS.iriria.view3d)) isle(p, p[2], p[2] - 1.7, I.jicara);   // y las de su escalera
    // las jícaras de la subida del tren, cada una de su color
    for (const { p, z, foot, i } of podsOf(ASSETS.iriria.view3d)) isle(p, z + 0.5, Math.max(foot, z - I.pods.light.radiusM * 0.6), { ...I.pods.light, ink: I.pods.light.inks[i % I.pods.light.inks.length] });
  }
  for (const A of W.ATTRACTIONS || []) {
    const dim = (p) => ({ ...p, intensity: p.intensity * L3.ridesK }), spec = ASSETS[A.kind], P = spec?.view3d?.lamps && [spec.view3d.lamps].flat().map(dim), V = spec?.view3d, rot = (A.ang || 0) + FACING_OFFSET[spec?.facing || "+x"];
    // los letreros de ENTRADA y SALIDA alumbran su puerta (`$rides.gate.lamp`)
    const G = GATE.lamp, sign = (g, side, floorM = 0) => { const c = Math.cos(rot), s = Math.sin(rot), [u, v] = g.p; add(A.x + (c * u - s * v) * PX_PER_M, A.y + (s * u + c * v) * PX_PER_M, GATE.heightM - GATE.boardM - G.dropM, { ...G, intensity: G.intensity * L3.ridesK, ink: G[side] }, floorM); };
    const doors = V && gatesOf(V); if (doors) { sign(doors.in, "in"); if (!V.gates.trail) sign(doors.out, "out", V.gates.outZ || 0); }
    if (V?.landing?.bridge?.isle) for (const g of forkGates(V)) sign(g, "out", V.landing.bridge.hM);
    if (!P) continue;
    const r = contactR(A);
    for (const p of P) if (p.grid) {
      // una retícula (los bombillos de la red de los chocones, los mismos que dibuja `feriaRides.js → rink`)
      const c = Math.cos(rot), s = Math.sin(rot);
      for (const [u, v] of lampGrid(p)) add(A.x + (c * u - s * v) * r, A.y + (s * u + c * v) * r, p.zM, { ...p, ink: p.inks[0] });
    } else if (p.at) {
      const c = Math.cos(rot), s = Math.sin(rot);
      p.at.forEach(([u, v, z], i) => add(A.x + (c * u - s * v) * PX_PER_M, A.y + (s * u + c * v) * PX_PER_M, z, { ...p, ink: p.inks[i % p.inks.length] }));
    } else if (p.upright) {
      // un anillo parado (la rueda), en el plano del juego
      for (let i = 0; i < p.upright; i++) {
        const a = i / p.upright * Math.PI * 2, u = Math.cos(a) * p.rK * r;
        add(A.x + Math.cos(rot) * u, A.y + Math.sin(rot) * u, p.zM + Math.sin(a) * p.rK * r / PX_PER_M, { ...p, ink: p.inks[i % p.inks.length] });
      }
    } else for (let i = 0; i < p.n; i++) {
      const a = i / p.n * Math.PI * 2 + rot;
      add(A.x + Math.cos(a) * p.rK * r, A.y + Math.sin(a) * p.rK * r, p.zM, { ...p, ink: p.inks[i % p.inks.length] });
    }
  }
  return out;
}

export function feriaLamps() {
  if (lamps) return lamps;
  lamps = build();
  box = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  for (const l of lamps) { box.x0 = Math.min(box.x0, l.x - l.r); box.y0 = Math.min(box.y0, l.y - l.r); box.x1 = Math.max(box.x1, l.x + l.r); box.y1 = Math.max(box.y1, l.y + l.r); }
  return lamps;
}

registerLampSource((view) => {
  if (!W.FERIA?.length || !deckLevel(W.FERIA[0])) return null;
  const all = feriaLamps();
  return box.x1 < view.x0 || box.x0 > view.x1 || box.y1 < view.y0 || box.y0 > view.y1 ? null : all;
});
