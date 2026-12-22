// src/avatar/kits.js — LA ROPA DE FÚTBOL: la camiseta, la pantaloneta y las medias de un diseño.
//
// El dibujo es data (`src/content/football.json → kits`: celdas del torso por vista) y se pinta encima de la
// camiseta y la pantaloneta de Tsuru, celda por celda, con las mismas partes del cuerpo: por eso el 3D, el 2D, la
// tienda y la gente de la cancha la llevan sin que ninguno sepa de fútbol. `compose.js` la llama en sus ganchos.
//
// Un perfil la lleva en `kit: { shirt, shorts, socks }` (ids de diseño). Puro: sin DOM.
import FOOTBALL from "../content/football.json" with { type: "json" };

export const kitOf = (id) => FOOTBALL.kits[id] || null;

/** El color con que se resume una camiseta (el marcador, la figura plana del lienzo): el más usado del frente. */
const mains = new Map();
export function kitColor(id) {
  if (mains.has(id)) return mains.get(id);
  const K = kitOf(id), n = {};
  for (const row of K.front) for (const ch of row) n[ch] = (n[ch] || 0) + 1;
  const hex = K.inks[Object.keys(n).sort((a, b) => n[b] - n[a])[0]];
  mains.set(id, hex);
  return hex;
}

/** Viste un perfil de Tsuru con un diseño. `pieces`: qué prendas; las que faltan quedan las de la persona. */
export function wearKit(profile, { shirt = null, shorts = null, socks = null, shoes = null }) {
  const out = { ...profile, kit: { shirt, shorts, socks } };
  if (shirt) {
    if (out.dress) out.bottom = { id: "jeans" };
    out.dress = null;
    out.top = { id: "tee", color: kitColor(shirt) };
  }
  if (shorts) {
    if (out.dress) { out.top = { id: "tee" }; out.dress = null; }
    out.bottom = { id: "shorts", color: kitOf(shorts).shorts.body };
  }
  if (shoes) out.shoes = { id: "sneakers", color: shoes };
  return out;
}

/** La camiseta sobre el torso y las mangas. `T`: los verbos de `compose.js` ({ put, as, asArm, tone }). */
export function paintKitShirt({ g, geo, p, view }, T) {
  const K = kitOf(p.kit.shirt);
  if (!K) return;
  const t = geo.torso, cells = K[view] || K.front;
  T.as("torso");
  cells.forEach((row, r) => { for (let c = 0; c < row.length; c++) T.put(g, t.r0 + r, t.c0 + c, K.inks[row[c]]); });
  for (const arm of geo.arms) {
    T.asArm(arm);
    for (let r = 0; r < K.sleeve.length; r++) {
      const hex = K.inks[K.sleeve[r]];
      for (let c = arm.upper.c0; c <= arm.upper.c1; c++) T.put(g, arm.upper.r0 + r, c, arm.far ? T.tone(hex, -0.2) : hex);
    }
  }
}

/** La pantaloneta (cuerpo, franja del costado y ruedo) y, si el diseño las trae puestas, las medias. */
export function paintKitShorts({ g, geo, p, view }, T) {
  const S = kitOf(p.kit.shorts)?.shorts, M = kitOf(p.kit.socks)?.socks;
  if (S) {
    T.as("hips");
    for (let r = geo.hips.r0; r <= geo.hips.r1; r++) for (let c = geo.hips.c0; c <= geo.hips.c1; c++) T.put(g, r, c, S.body);
    if (view !== "side") for (let r = geo.hips.r0; r <= geo.hips.r1; r++) { T.put(g, r, geo.hips.c0, S.side); T.put(g, r, geo.hips.c1, S.side); }
  }
  for (const leg of geo.legs) {
    T.asLeg(leg);
    const ink = (hex) => leg.far ? T.tone(hex, -0.2) : hex, mid = (leg.thigh.c0 + leg.thigh.c1) >> 1;
    const outer = leg.thigh.c0 < 18 ? leg.thigh.c0 : leg.thigh.c1;
    if (S) {
      const last = geo.seated && view === "side" ? leg.thigh.r1 : leg.shin.r0;
      for (let r = leg.thigh.r0; r <= last; r++) {
        const at = r <= leg.thigh.r1 ? leg.thigh : leg.shin;
        for (let c = at.c0; c <= at.c1; c++) {
          const edge = view === "side" ? c === mid || c === mid + 1 : c === outer;
          T.put(g, r, c, ink(r === last ? S.hem : edge ? S.side : S.body));
        }
      }
    }
    if (M) for (let r = leg.shin.r0 + 2; r <= leg.shin.r1; r++) for (let c = leg.shin.c0; c <= leg.shin.c1; c++) {
      T.put(g, r, c, ink(r === leg.shin.r0 + 2 ? M.top : M.body));
    }
  }
}
