// LO QUE EL SUMIDERO 3D RECIBE QUE NO ES UN APAREJO: la gente, los árboles y los faroles, armados en metros
// para three.js con las MISMAS medidas y tintas que los pinta el lienzo.
//
//   * la gente es `people3d.js → paintPerson3d` letra por letra: piernas, torso con la camisa de su tono,
//     brazos (arriba, saludando, tecleando, al teléfono, con papeles), cabeza y pelo o sombrero
//     (`actors.json → person3d`);
//   * un árbol es su receta desde arriba (`effects.json → flora25.topdown`): tronco hasta el arranque de la
//     copa y la copa por su forma — lóbulos de una frondosa, frondas de una palmera, pisos de un pino o de
//     un ciprés, ramas peladas —, con la paleta de su especie (`flora.json`);
//   * un farol es `lights.json → stand25`: pie, poste, brazo hacia la calzada y la cabeza con su lente.
import { colorOf, inkId } from "./geometry.js";
import ACTORS from "../../assets/actors.json" with { type: "json" };
import { hslHex } from "../c2d/people3d.js";
import MATERIALS from "../../assets/materials.json" with { type: "json" };

const P3 = ACTORS.person3d;
const WALKER = ACTORS.actors.walker;
const TAU = Math.PI * 2;

// ── utilidades: una caja orientada y un elipsoide de veinte caras, en coordenadas de three ──────────────
function boxW(faces, W, cu, cv, z0, z1, hw, hd, top, side) {
  // W(fu, fv, z) lleva un punto del marco de la figura a three; la caja va de z0 a z1, ±hd a lo largo, ±hw de lado
  const c = [[-hd, -hw], [hd, -hw], [hd, hw], [-hd, hw]].map(([u, v]) => [cu + u, cv + v]);
  const lo = c.map(([u, v]) => W(u, v, z0)), hi = c.map(([u, v]) => W(u, v, z1));
  faces.quad(hi[0], hi[1], hi[2], hi[3], top);
  faces.quad(lo[3], lo[2], lo[1], lo[0], side);
  for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; faces.quad(lo[i], lo[j], hi[j], hi[i], side); }
}
function tube(faces, a, b, r, ink, r1 = r) {
  // un tramo con grosor entre dos puntos de three (prisma cuadrado): `r` al pie, `r1` arriba (un tronco se afina)
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = Math.hypot(...d);
  if (L < 1e-4) return;
  const t = d.map((x) => x / L);
  let s = [t[2], 0, -t[0]];
  if (Math.hypot(...s) < 1e-3) s = [1, 0, 0];
  const sl = Math.hypot(...s); s = s.map((x) => x / sl * r);
  const u = [t[1] * s[2] - t[2] * s[1], t[2] * s[0] - t[0] * s[2], t[0] * s[1] - t[1] * s[0]];
  const ul = Math.hypot(...u) || 1, up = u.map((x) => x / ul * r);
  const k1 = r1 / r;
  const corner = (p, i, j, k = 1) => [p[0] + (s[0] * i + up[0] * j) * k, p[1] + (s[1] * i + up[1] * j) * k, p[2] + (s[2] * i + up[2] * j) * k];
  const ring = [[1, 1], [1, -1], [-1, -1], [-1, 1]];
  for (let k = 0; k < 4; k++) {
    const [i0, j0] = ring[k], [i1, j1] = ring[(k + 1) % 4];
    faces.quad(corner(a, i0, j0), corner(a, i1, j1), corner(b, i1, j1, k1), corner(b, i0, j0, k1), ink);
  }
}
const PHI = (1 + Math.sqrt(5)) / 2;
const ICO_V = [[-1, PHI, 0], [1, PHI, 0], [-1, -PHI, 0], [1, -PHI, 0], [0, -1, PHI], [0, 1, PHI], [0, -1, -PHI], [0, 1, -PHI],
  [PHI, 0, -1], [PHI, 0, 1], [-PHI, 0, -1], [-PHI, 0, 1]].map((v) => { const l = Math.hypot(...v); return v.map((x) => x / l); });
const ICO_F = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8],
  [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
const BALL_V = [...ICO_V], BALL_F = (() => {
  const mid = new Map(), half = (a, b) => { const k = a < b ? a * 99 + b : b * 99 + a; if (!mid.has(k)) { const m = [0, 1, 2].map((q) => ICO_V[a][q] + ICO_V[b][q]), l = Math.hypot(...m); mid.set(k, BALL_V.push(m.map((x) => x / l)) - 1); } return mid.get(k); };
  return ICO_F.flatMap(([a, b, c]) => { const x = half(a, b), y = half(b, c), z = half(c, a); return [[a, x, z], [x, b, y], [z, y, c], [x, y, z]]; });
})();
/** Un elipsoide de veinte caras centrado en `o` (three) con radios rx, ry (alto), rz; `inkOf(n)` por cara. */
function blob(faces, o, rx, ry, rz, inkOf) {
  if (rx > 0.75) {   // una copa grande, partida una vez más: los cuadritos (`pixelSkin.js`) piden que sea redonda
    const v = BALL_V.map(([x, y, z]) => [o[0] + x * rx, o[1] + y * ry, o[2] + z * rz]);
    for (const [a, b, c] of BALL_F) { const at = (i) => inkOf(BALL_V[i][1]); faces.triangle(v[a], v[b], v[c], [at(a), at(b), at(c)]); }
    return;
  }
  const v = ICO_V.map(([x, y, z]) => [o[0] + x * rx, o[1] + y * ry, o[2] + z * rz]);
  for (const [a, b, c] of ICO_F) {
    const ny = (ICO_V[a][1] + ICO_V[b][1] + ICO_V[c][1]) / 3;
    faces.triangle(v[a], v[b], v[c], inkOf(ny));
  }
}
// pseudoazar estable por semilla (nunca Math.random: el mismo árbol en el mismo lugar cada cuadro)
const rand = (seed, k) => { const x = Math.sin(seed * 12.9898 + k * 78.233) * 43758.5453; return x - Math.floor(x); };
const pick = (seed, k, [a, b]) => a + (b - a) * rand(seed, k);

// ── la gente ─────────────────────────────────────────────────────────────────────────────────────────────
/** `people3d.js → paintPerson3d` en malla: `faces` destino, la persona, su `look`, hacia dónde mira y su cota. */
export function personMesh(faces, pe, look, facing, baseZ, ppm) {
  const S = P3, k = Number(pe.scale || 1);
  const ca = Math.cos(facing), sa = Math.sin(facing), X0 = pe.x / ppm, Z0 = pe.y / ppm;
  const W = (fu, fv, z) => [X0 + fu * ca - fv * sa, baseZ + z, Z0 + fu * sa + fv * ca];
  const hue = Number.isFinite(pe.hue) ? pe.hue : 200;
  const skin = look.skin || WALKER.skin;
  const shirt = look.body || hslHex(hue, look.shirt || WALKER.shirt);
  const ph = pe.ph || 0;
  const jump = look.jump ? Math.abs(Math.sin(ph * S.jumpRate)) * look.jump : Math.abs(Math.sin(ph)) * S.bobM;
  const floorZ = look.baseM || 0, seat = look.seat;
  const [lw, ld, lh] = S.legsM.map((v) => v * k), [tw, td, th] = S.torsoM.map((v) => v * k);
  const hr = S.headM * k, z1 = floorZ + (seat ? seat.zM * k : jump + lh), z2 = z1 + th, zh = z2 + hr * 0.9;
  if (look.walk) {
    for (const side of [-1, 1]) {
      const step = look.walk.gait * look.walk.stride * side;
      const hip = W(0, side * lw * 0.26, z1);
      const knee = W(step * 0.24 + 0.06, side * lw * 0.27, floorZ + lh * 0.55 + Math.max(0, step) * 0.12);
      const footZ = floorZ + Math.max(0, step) * 0.26;
      const foot = W(step * 0.47, side * lw * 0.3, footZ + 0.09);
      tube(faces, hip, knee, lw * 0.22, look.pants || S.pants);
      tube(faces, knee, foot, lw * 0.18, look.pants || S.pants);
      boxW(faces, W, step * 0.47 + 0.07, side * lw * 0.3, footZ, footZ + 0.12, lw * 0.21, ld * 0.37, look.pants || S.pants, look.pants || S.pants);
    }
  } else if (!seat) boxW(faces, W, 0, 0, floorZ + jump, z1, lw / 2, ld / 2, look.pants || S.pants, look.pantsSide || S.pants);
  if (look.bag) boxW(faces, W, 0, (tw / 2 + S.bagM[0] / 2) * k, floorZ + jump + lh * 0.45, z1 + th * 0.2, S.bagM[0] * k / 2, S.bagM[1] * k / 2, look.bag, look.bag);
  boxW(faces, W, 0, 0, z1, z2, tw / 2, td / 2, shirt, shirt);
  const armR = Math.max(0.05, S.armM * k / 2);
  const reach = (side, fu, fv, z) => {
    const a = W(0, side * tw / 2, z2 - 0.05), b = W(fu, fv, z);
    tube(faces, a, b, armR, skin);
    blob(faces, b, armR * 1.4, armR * 1.4, armR * 1.4, () => skin);
  };
  const arm = (side, up) => reach(side, up ? 0.1 : 0.15, side * (tw / 2 + (up ? 0.25 : 0.05)), up ? z2 + S.raiseM : z1 + 0.1);
  if (look.walk) {
    for (const side of [-1, 1]) {
      const swing = -look.walk.gait * look.walk.stride * side;
      reach(side, swing * 0.4, side * (tw * 0.54 + 0.05), z1 + 0.07 + Math.abs(swing) * 0.12);
    }
  } else if (look.raised) { arm(-1, true); arm(1, true); }
  else if (look.wave) arm(1, Math.sin(ph * 3) > -0.2);
  if (seat) {
    const tap = Math.sin(ph) * 0.06 * k, fu = seat.reachM * k, z = floorZ + seat.handZM * k;
    reach(-1, fu + tap, -tw * 0.22, z);
    reach(1, fu - tap, tw * 0.22, z);
  }
  if (look.carry) {
    const fu = td / 2 + 0.28 * k, zc = z1 + th * 0.45;
    boxW(faces, W, fu, 0, zc, zc + 0.06 * k, 0.31 * k, 0.25 * k, look.carry, look.carry);
    reach(-1, fu - 0.05 * k, -0.24 * k, zc);
    reach(1, fu - 0.05 * k, 0.24 * k, zc);
  }
  if (look.phone) reach(1, 0.12 * k, hr * 0.95, zh);
  if (look.rod) {
    const out = Math.atan2(pe.ny || 0, pe.nx || 1) - facing;
    const b = [0.2 + Math.cos(out) * S.rodM, 0.25 + Math.sin(out) * S.rodM];
    tube(faces, W(0.2, 0.25, z1 + 0.2), W(b[0], b[1], z2 + 1.2), 0.03, look.rod);
  }
  blob(faces, W(0, 0, zh), hr, hr, hr, () => skin);
  // LA CARA (`person3d.face`): dos ojos y la boca al frente, hacia donde mira — la gente miraba con la nuca
  const Fc = S.face;
  if (Fc) {
    for (const s of [-1, 1]) blob(faces, W(hr * 0.88, s * hr * 0.34, zh + hr * 0.06), hr * Fc.eyeK, hr * Fc.eyeK, hr * Fc.eyeK, () => Fc.eye);
    blob(faces, W(hr * 0.9, 0, zh - hr * 0.34), hr * Fc.mouthK, hr * Fc.mouthK * 0.7, hr * Fc.mouthK, () => Fc.mouth);
  }
  if (look.hat) {
    blob(faces, W(0, 0, zh + 0.08 + hr * 0.5), hr * 1.6, hr * 0.12, hr * 1.6, () => look.hat.brim);
    blob(faces, W(0, 0, zh + 0.16 + hr * 0.6), hr * 0.85, hr * 0.45, hr * 0.85, () => look.hat.crown);
  } else {
    const hair = look.hair || S.hair[Math.floor(hashHue(hue) * S.hair.length)];
    blob(faces, W(-hr * 0.35, 0, zh + 0.06 + hr * 0.3), hr * 0.85, hr * 0.62, hr * 0.85, () => hair);
  }
}
// el mismo pelo que el lienzo (`hash01(hue * 0.13 + 3.1)` en people3d.js), sin importar gfx.js
function hashHue(hue) { const x = Math.sin((hue * 0.13 + 3.1) * 12.9898) * 43758.5453; return x - Math.floor(x); }

//: cuánto entra el tronco en la tierra: en una ladera el lado de abajo quedaba en el aire
const ROOT_M = 0.7;

// ── los árboles ──────────────────────────────────────────────────────────────────────────────────────────
/**
 * Un árbol de la receta desde arriba: `t` es lo que entrega `flora.js → paintFlora` (especie, forma, `rPx`
 * radio de copa, `hTop`/`hBase` metros, `lean` px, tintas del tronco). `faces` destino, `baseZ` su cota.
 */
export function treeMesh(faces, t, baseZ) {
  const { sp, kind, P, x, y, hTop, hBase, seed, ppm } = t;
  const R = Math.max(0.6, t.rPx / ppm), X = x / ppm, Z = y / ppm;
  const lx = (t.lean?.dx || 0) / ppm, lz = (t.lean?.dy || 0) / ppm;
  const missing = MATERIALS.centro.missing;
  const canopy = sp.canopy && sp.canopy.length ? sp.canopy : [missing];
  const trunkInk = t.inks?.lit || t.inks?.trunk || sp.trunk || missing;
  const shade = (ny) => canopy[Math.max(0, Math.min(canopy.length - 1, Math.round((ny * 0.5 + 0.5) * (canopy.length - 1))))];
  const trunkTop = kind === "palm" || kind === "fan" ? hTop * (P.trunkFrac ?? 0.9) : Math.max(hBase, hTop * 0.2);
  const tw = Math.max(0.12, (P.trunkWM ?? 0.4) * 0.5 * (t.s || 1)), taper = P.trunkTaper ?? 0.75;
  const at = (h) => { const f = hTop ? h / hTop : 0; return [X + lx * f, baseZ + h, Z + lz * f]; };
  // EL ICOSAEDRO NO LLEGA A SU RADIO EN VERTICAL: sus vértices de arriba y de abajo están a 0,85 de él. Una copa
  // medida «de `hBase` a `hTop`» con un radio a ojo quedaba casi dos metros arriba de donde terminaba el tronco
  // (en el guanacaste del parque): se veía el palo, un hueco y la copa flotando. Lo que tiene que tocar algo se
  // dimensiona con esto
  const ICO_Y = ICO_V[0][1];
  if (kind === "palm" || kind === "fan") {
    tube(faces, at(-ROOT_M), at(trunkTop), tw, trunkInk, tw * taper);
    const top = at(trunkTop), up = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
    blob(faces, top, R * (P.heartR ?? 0.15), R * 0.12, R * (P.heartR ?? 0.15), () => canopy[0]);
    const ink = (k) => canopy[Math.max(0, Math.min(canopy.length - 1, k))];
    // LA HOJA ES UN PEINE: un nervio que sube y cae en arco, y a cada lado sus hojuelas, echadas hacia la punta y colgando un poco. De un
    // solo rombo por hoja la palmera se veía desde arriba como una estrella de papel
    const frond = (a, len, w, rise, drop, teeth, tone) => {
      const ca = Math.cos(a), sa = Math.sin(a), rib = (t) => [top[0] + ca * len * t, top[1] + R * (rise * Math.sin(Math.PI * Math.min(1, t * 1.15) * 0.62) - drop * t * t), top[2] + sa * len * t];
      for (let k = 0; k < teeth; k++) {
        const t0 = 0.1 + 0.9 * k / teeth, t1 = 0.1 + 0.9 * (k + 0.94) / teeth, p = rib(t0), q = rib(t1), m = rib(Math.min(1.06, t1 + 0.09));
        const wide = w * Math.sin(Math.PI * (0.22 + 0.68 * (k + 0.5) / teeth));
        for (const sd of [-1, 1]) faces.triangle(p, q, [m[0] - sa * wide * sd, m[1] - wide * 0.42, m[2] + ca * wide * sd], ink(tone + (sd > 0 ? 1 : 0)));
      }
      const t = rib(0.86), e = rib(1.1), n = w * 0.14; faces.triangle([t[0] - sa * n, t[1], t[2] + ca * n], e, [t[0] + sa * n, t[1], t[2] - ca * n], ink(tone + 1));
    };
    // LA DE ABANICO: el peciolo pelado y en la punta la mano abierta, plisada
    const hand = (a, len, w, drop, tone) => {
      const ca = Math.cos(a), sa = Math.sin(a), c = [top[0] + ca * len * 0.5, top[1] + R * 0.1, top[2] + sa * len * 0.5], n = 7, r = len * 0.52;
      faces.triangle([top[0] - sa * 0.05, top[1], top[2] + ca * 0.05], c, [top[0] + sa * 0.05, top[1], top[2] - ca * 0.05], trunkInk);
      const tip = (k) => { const b = a + (k / n - 0.5) * 3.9, d = r * (0.72 + 0.28 * Math.cos(b - a)); return [c[0] + Math.cos(b) * d, c[1] - drop * R * (d / r) + (k % 1 ? 0.05 : -0.06) * R, c[2] + Math.sin(b) * d]; };
      for (let k = 0; k < n; k++) { const m = tip(k + 0.5), l = up(c, tip(k), 0.62), q = up(c, tip(k + 1), 0.62); faces.triangle(c, l, m, ink(tone)); faces.triangle(c, m, q, ink(tone + 1)); }
    };
    const n = Math.round(pick(seed, 1, P.fronds || P.leaves || [8, 10])), w = R * (P.widthR?.[0] ?? 0.18) * 1.9;
    for (let i = 0; i < n; i++) {
      const a = i / n * TAU + rand(seed, 10 + i) * 0.4, len = R * pick(seed, 30 + i, P.len || [0.82, 1.0]);
      if (kind === "fan") hand(a, len, w, 0.3, i % 2); else frond(a, len, w, 0.2, 0.52 + rand(seed, 50 + i) * 0.16, 6, 1 + (i % 2));
    }
    // las nuevas, más cortas y paradas, tapan el corazón
    const young = Math.round(n * 0.55);
    for (let i = 0; i < young; i++) {
      const a = (i + 0.5) / young * TAU + rand(seed, 70 + i) * 0.5, len = R * (0.5 + rand(seed, 80 + i) * 0.14);
      if (kind === "fan") hand(a, len, w, 0.02, 2); else frond(a, len, w * 0.72, 0.42, 0.3, 4, 2);
    }
    return;
  }
  if (kind === "conifer" || kind === "pine") {
    tube(faces, at(-ROOT_M), at(trunkTop), tw, trunkInk, tw * taper);
    // pisos de cono, del más ancho abajo al más chico arriba
    const rings = P.rings || P.tiers || 4, shrink = P.shrink ?? P.tierShrink ?? 0.62;
    let r = R, h0 = Math.max(trunkTop * 0.6, hTop * 0.12);
    const step = (hTop - h0) / rings;
    for (let i = 0; i < rings; i++) {
      const c = at(h0 + step * i), tip = at(h0 + step * (i + 1.6));
      const sides = 8, ink = canopy[Math.min(canopy.length - 1, i)];
      for (let k = 0; k < sides; k++) {
        const a0 = k / sides * TAU, a1 = (k + 1) / sides * TAU;
        faces.triangle([c[0] + Math.cos(a0) * r, c[1], c[2] + Math.sin(a0) * r], tip, [c[0] + Math.cos(a1) * r, c[1], c[2] + Math.sin(a1) * r], ink);
        faces.triangle([c[0] + Math.cos(a1) * r, c[1], c[2] + Math.sin(a1) * r], [c[0], c[1] - r * 0.05, c[2]], [c[0] + Math.cos(a0) * r, c[1], c[2] + Math.sin(a0) * r], canopy[0]);
      }
      r *= shrink;
    }
    return;
  }
  if (kind === "bare") {
    // RAMAS PELADAS NO ES UN PALO: el indio desnudo y el árbol seco llevan en el lienzo sus racimos de hojas
    // (`leaves`, `leafKeep`, `leafPer`), y en 3D salían sólo tronco y cinco varas — un palo vacío. Aquí cada rama
    // se abre en horquilla (`shrink`) y en la punta de cada brote, según su semilla, va un racimo de hojas
    tube(faces, at(-ROOT_M), at(trunkTop), tw, trunkInk, tw * taper);
    const n = Math.round(pick(seed, 1, P.limbs || [5, 7]));
    const top = at(trunkTop), leafInks = P.leaves && P.leaves.length ? P.leaves : canopy;
    const leafR = (P.leafR ? (P.leafR[0] + P.leafR[1]) / 2 : 0.1) * R * 2.2;
    const tuft = (p, k) => {
      if (rand(seed, 300 + k) > (P.leafKeep ?? 0.9)) return;
      const m = Math.max(1, Math.round(pick(seed, 320 + k, P.leafPer || [4, 6]) / 2));
      for (let j = 0; j < m; j++) {
        const a = rand(seed, 340 + k * 7 + j) * TAU, d = R * (P.leafSpread ?? 0.16) * rand(seed, 360 + k * 7 + j);
        const lr = leafR * (0.75 + 0.5 * rand(seed, 380 + k * 7 + j)), ink = leafInks[(k + j) % leafInks.length];
        blob(faces, [p[0] + Math.cos(a) * d, p[1] + lr * 0.2, p[2] + Math.sin(a) * d], lr, lr * 0.7, lr, () => ink);
      }
    };
    for (let i = 0; i < n; i++) {
      const a = i / n * TAU + (rand(seed, 20 + i) - 0.5) * (P.jitter ?? 0.6);
      const len = R * pick(seed, 40 + i, P.limbLen || [0.34, 0.44]) * 2;
      const end = [top[0] + Math.cos(a) * len, top[1] + len * 0.6, top[2] + Math.sin(a) * len];
      tube(faces, top, end, tw * 0.5, trunkInk, tw * 0.32);
      const k2 = pick(seed, 60 + i, P.shrink || [0.6, 0.76]);
      for (const sg of [-1, 1]) {
        const b = a + sg * 0.55, l2 = len * k2;
        const tip = [end[0] + Math.cos(b) * l2, end[1] + l2 * 0.5, end[2] + Math.sin(b) * l2];
        tube(faces, end, tip, tw * 0.3, trunkInk, tw * 0.18);
        tuft(tip, i * 2 + (sg > 0 ? 1 : 0));
      }
    }
    return;
  }
  if (P.umbrella3d) {
    // UNA SOMBRILLA (el guanacaste, `byForm.*.umbrella3d`): tronco corto y grueso hasta la horqueta, ramas que se
    // abren casi horizontales hacia el borde, y la copa ANCHA y aplanada por abajo: un lóbulo central bajo y
    // lóbulos achatados en anillo, todos con la panza a la misma altura, y unos pocos arriba para el domo
    const U = P.umbrella3d, H = hTop * (U.heightK ?? 0.62), RU = R * (U.widthK ?? 1.5);
    const under = H * (U.underK ?? 0.36), thick = H - under, tk = tw * (U.trunkK ?? 1.6);
    const fork = under * 0.82;
    tube(faces, at(-ROOT_M), at(fork), tk, trunkInk, tk * 0.8);
    const limbs = Math.round(pick(seed, 3, U.limbs || [5, 7]));
    for (let i = 0; i < limbs; i++) {
      const a = (i + rand(seed, 130 + i) * 0.7) / limbs * TAU, d = RU * pick(seed, 140 + i, [0.45, 0.7]);
      const o = at(fork), end = [o[0] + Math.cos(a) * d, o[1] + (under - fork) + thick * 0.15, o[2] + Math.sin(a) * d];
      tube(faces, o, end, tk * 0.55, trunkInk, tk * 0.22);
    }
    const flat = U.flatK ?? 0.42;   // cuánto más baja que ancha es cada pieza de la copa
    blob(faces, at(under + thick * 0.5), RU * 0.62, thick * 0.5 / ICO_Y, RU * 0.62, shade);
    const ring = Math.round(pick(seed, 1, P.lobes || [8, 10]));
    for (let i = 0; i < ring; i++) {
      const a = (i + rand(seed, 150 + i) * 0.5) / ring * TAU;
      const d = RU * pick(seed, 160 + i, P.lobeDist || [0.5, 0.66]), lr = RU * pick(seed, 170 + i, P.lobeR || [0.36, 0.5]) * 0.85;
      const ry = lr * flat, o = at(under + ry * ICO_Y + thick * 0.04 * rand(seed, 180 + i));
      blob(faces, [o[0] + Math.cos(a) * d, o[1], o[2] + Math.sin(a) * d], lr, ry, lr, shade);
    }
    // un anillo a media altura: sin él, entre la falda y la cima se veía un escalón — dos pisos y no un domo
    const mid = Math.max(3, Math.round(ring / 2));
    for (let i = 0; i < mid; i++) {
      const a = (i + 0.5 + rand(seed, 220 + i) * 0.5) / mid * TAU;
      const d = RU * pick(seed, 230 + i, [0.3, 0.42]), lr = RU * pick(seed, 240 + i, [0.3, 0.38]);
      const o = at(under + thick * 0.5);
      blob(faces, [o[0] + Math.cos(a) * d, o[1], o[2] + Math.sin(a) * d], lr, lr * flat * 1.3, lr, shade);
    }
    const tops = Math.round(pick(seed, 2, P.topLobes || [4, 6]));
    for (let i = 0; i < tops; i++) {
      const a = i / tops * TAU + rand(seed, 190 + i), d = RU * pick(seed, 200 + i, [0.1, 0.3]), lr = RU * pick(seed, 210 + i, [0.24, 0.32]);
      const o = at(H - lr * flat * ICO_Y);
      blob(faces, [o[0] + Math.cos(a) * d, o[1], o[2] + Math.sin(a) * d], lr, lr * flat, lr, (ny) => canopy[Math.min(canopy.length - 1, canopy.length - 1 - (ny < 0 ? 1 : 0))]);
    }
    return;
  }
  // FRONDOSA: el tronco SUBE HASTA EL CENTRO DE LA COPA —se pierde adentro, como en un árbol de verdad— y la
  // copa baja hasta donde el tronco se abre (`hBase`), con lóbulos abajo alrededor del tronco y unas ramas que
  // van del tronco a ellos: vista desde abajo se lee como un árbol, no como una bola sobre un palo
  const cy = (hBase + hTop) / 2, ry = Math.max(0.8, (hTop - hBase) / 2);
  tube(faces, at(-ROOT_M), at(cy), tw, trunkInk, tw * taper);
  const bottom = hBase - ry * 0.12, cc = (bottom + hTop) / 2, cr = (hTop - bottom) / 2 / ICO_Y;
  blob(faces, at(cc), R * (P.coreR ?? 0.62), cr, R * (P.coreR ?? 0.62), shade);
  const lobes = Math.round(pick(seed, 1, P.lobes || [6, 8]));
  for (let i = 0; i < lobes; i++) {
    const a = i / lobes * TAU + rand(seed, 50 + i) * (P.jitter ?? 0.5);
    const d = R * pick(seed, 60 + i, P.lobeDist || [0.42, 0.58]), lr = R * pick(seed, 70 + i, P.lobeR || [0.36, 0.5]);
    const h = cy + (rand(seed, 80 + i) - 0.5) * ry * 0.8;
    const o = at(h);
    blob(faces, [o[0] + Math.cos(a) * d, o[1], o[2] + Math.sin(a) * d], lr, lr * 0.8, lr, shade);
  }
  // abajo: la falda de la copa, pegada al tronco, y las ramas que la sostienen
  const skirt = 3 + Math.round(rand(seed, 200));
  for (let i = 0; i < skirt; i++) {
    const a = (i + rand(seed, 210 + i) * 0.6) / skirt * TAU, lr = R * pick(seed, 220 + i, P.lobeR || [0.36, 0.5]) * 0.8;
    const d = R * 0.28, h = hBase + lr * 0.55;
    const o = at(h), c = [o[0] + Math.cos(a) * d, o[1], o[2] + Math.sin(a) * d];
    blob(faces, c, lr, lr * 0.7, lr, shade);
    const fork = at(hBase - ry * 0.05);
    tube(faces, fork, [c[0], c[1] - lr * 0.3, c[2]], tw * 0.45, trunkInk, tw * 0.25);
  }
  const tops = Math.round(pick(seed, 2, P.topLobes || [4, 6]));
  for (let i = 0; i < tops; i++) {
    const a = i / tops * TAU + rand(seed, 90 + i);
    const d = R * pick(seed, 100 + i, P.topDist || [0.14, 0.3]), lr = R * pick(seed, 110 + i, P.topR || [0.22, 0.32]);
    const o = at(cy + ry * 0.55);
    blob(faces, [o[0] + Math.cos(a) * d, o[1], o[2] + Math.sin(a) * d], lr, lr * 0.75, lr, (ny) => canopy[Math.min(canopy.length - 1, canopy.length - 1 - (ny < 0 ? 1 : 0))]);
  }
}

// El primer punto visible desde fuera es la intersección más alejada del eje a esa altura.
function outerTreeSurface({ positions, normals }, x, y, z, dx, dz) {
  let far = -1;
  for (let i = 0; i < positions.length; i += 9) {
    const nx = normals[i], ny = normals[i + 1], nz = normals[i + 2];
    const denom = nx * dx + nz * dz;
    if (Math.abs(denom) < 1e-6) continue;
    const ax = positions[i] - x, ay = positions[i + 1] - y, az = positions[i + 2] - z;
    const d = (nx * ax + ny * ay + nz * az) / denom;
    if (d <= far || d <= 0) continue;
    const ux = positions[i + 3] - positions[i], uy = positions[i + 4] - positions[i + 1], uz = positions[i + 5] - positions[i + 2];
    const vx = positions[i + 6] - positions[i], vy = positions[i + 7] - positions[i + 1], vz = positions[i + 8] - positions[i + 2];
    const px = dx * d - ax, py = -ay, pz = dz * d - az;
    const uu = ux * ux + uy * uy + uz * uz, uv = ux * vx + uy * vy + uz * vz, vv = vx * vx + vy * vy + vz * vz;
    const pu = px * ux + py * uy + pz * uz, pv = px * vx + py * vy + pz * vz;
    const det = uu * vv - uv * uv;
    if (det < 1e-10) continue;
    const wa = (vv * pu - uv * pv) / det, wb = (uu * pv - uv * pu) / det;
    if (wa >= -1e-6 && wb >= -1e-6 && wa + wb <= 1 + 1e-6) far = d;
  }
  return far > 0 ? [x + dx * (far + 0.07), y, z + dz * (far + 0.07)] : null;
}

/** Los mismos focos con otras tintas: cada foco es un `blob` chico, siempre con la misma cantidad de caras. */
export function recolorTreeLights(lenses, lights) {
  const per = ICO_F.length * 9, colors = lenses.colors;
  for (let i = 0; i * per < colors.length; i++) {
    const { r, g, b } = colorOf(lights[i % lights.length]);
    for (let k = i * per; k < (i + 1) * per; k += 3) { colors[k] = r; colors[k + 1] = g; colors[k + 2] = b; }
  }
  lenses.sig = (Math.imul(lenses.sig, 31) + inkId(lights[0]) * 7 + inkId(lights[1])) | 0;
}

/** Guirnalda del tronco y focos sobre el exterior real de la copa a varias alturas. */
export function treeLightsMesh(faces, lenses, t, baseZ) {
  const { bulbs, lights } = t.decorations;
  const { positions, normals } = faces;
  const { P, hTop, hBase, ppm, seed } = t;
  const palm = t.kind === "palm" || t.kind === "fan";
  const umbrella = P.umbrella3d;
  const trunkHeight = palm ? hBase : umbrella ? hTop * (umbrella.heightK ?? 0.62) * (umbrella.underK ?? 0.36) * 0.82 : hBase;
  const center = (h) => [
    (t.x + (t.lean?.dx || 0) * h / hTop) / ppm,
    (t.y + (t.lean?.dy || 0) * h / hTop) / ppm,
  ];
  const skin = (h, a) => {
    const [x, z] = center(h);
    return outerTreeSurface(faces, x, baseZ + h, z, Math.cos(a), Math.sin(a));
  };
  const emit = (point, radius, i) => {
    if (point) blob(lenses, point, radius, radius, radius, () => lights[i % lights.length]);
  };
  const trunkBulbs = Math.floor(bulbs * (palm ? 0.54 : 0.40));
  for (let i = 0; i < trunkBulbs; i++) {
    const u = (i + 0.65) / trunkBulbs;
    emit(skin(trunkHeight * (0.06 + u * 0.89), u * TAU * 3.0), 0.12, i);
  }
  // Las frondas se abren en cintas finas. Un rayo horizontal al azar puede pasar entre dos hojas;
  // en este caso se muestrean directamente las caras de las frondas, por ambos lados de la corona.
  const fronds = [];
  let crownTop = trunkHeight;
  for (let i = 0; i < positions.length; i += 9) {
    const highest = Math.max(positions[i + 1], positions[i + 4], positions[i + 7]);
    crownTop = Math.max(crownTop, highest - baseZ);
    if (palm && highest > baseZ + trunkHeight * 0.79 && Math.abs(normals[i + 1]) > 0.18) fronds.push(i);
  }
  const count = bulbs - trunkBulbs;
  for (let i = 0; i < count; i++) {
    if (palm && fronds.length) {
      const k = fronds[Math.floor(i * fronds.length / count)];
      const point = [0, 1, 2].map((a) => (positions[k + a] + positions[k + 3 + a] + positions[k + 6 + a]) / 3);
      point[1] += i % 2 ? 0.07 : -0.07;
      emit(point, 0.15, i + trunkBulbs);
    } else {
      const a = seed * 0.21 + i * 2.39996;
      const h = trunkHeight + (crownTop - trunkHeight) * (0.13 + (i + 0.5) / count * 0.79);
      const point = skin(h, a) || skin(trunkHeight + (crownTop - trunkHeight) * 0.45, a);
      emit(point, 0.17, i + trunkBulbs);
    }
  }
}

// ── los faroles ──────────────────────────────────────────────────────────────────────────────────────────
function lampShell(faces, W, center, length, width, bottom, top, corner, ink) {
  const u = length / 2, v = width / 2, r = Math.min(u, v, corner) * 0.65;
  const ring = [[-u + r, -v], [-u, -v + r], [-u, v - r], [-u + r, v],
    [u - r, v], [u, v - r], [u, -v + r], [u - r, -v]];
  const hi = ring.map(([x, y]) => W(center + x, y, top));
  const lo = ring.map(([x, y]) => W(center + x, y, bottom));
  for (let i = 1; i < ring.length - 1; i++) {
    faces.triangle(hi[0], hi[i], hi[i + 1], ink);
    faces.triangle(lo[0], lo[i + 1], lo[i], ink);
  }
  for (let i = 0; i < ring.length; i++) {
    const j = (i + 1) % ring.length;
    faces.quad(hi[i], lo[i], lo[j], hi[j], ink);
  }
}

/** `lights.js → paintStanding` en malla: `l` es lo que entrega el sumidero. */
export function lampMesh(faces, lenses, l, baseZ, ppm) {
  const X = l.x / ppm, Z = l.y / ppm, HX = l.hx / ppm, HZ = l.hy / ppm;
  const r = Math.max(0.06, l.postM / 2), H = l.heightM;
  const foot = [X, baseZ + (l.baseM || 0), Z], top = [X, baseZ + H, Z], head = [HX, baseZ + H, HZ];
  if (!(l.baseM > 0)) blob(faces, [X, baseZ + 0.15, Z], r * 2.2, 0.15, r * 2.2, () => l.post);
  tube(faces, foot, top, r, l.post);
  if (Math.hypot(HX - X, HZ - Z) > 0.05) tube(faces, top, head, r * 0.8, l.post);
  const [hl, hw] = l.headM;
  const ca = Math.cos(l.ang), sa = Math.sin(l.ang);
  const W = (fu, fv, z) => [HX + fu * ca - fv * sa, baseZ + z, HZ + fu * sa + fv * ca];
  const underside = H - 0.18;
  lampShell(faces, W, 0, hl, hw, underside, H, hw * 0.45, l.housing);
  const lensZ = Math.min(underside - 0.06, H - l.lensDropM);
  const cell = hl / l.lamps;
  for (let i = 0; i < l.lamps; i++) {
    const center = -hl / 2 + cell * (i + 0.5);
    const length = cell * 0.88, width = hw * 0.84, corner = hw * 0.3;
    lampShell(faces, W, center, length, width, lensZ + 0.06, underside, corner, l.housing);
    lampShell(l.unlit ? faces : lenses, W, center, length, width, lensZ, lensZ + 0.06, corner, l.unlit ? l.housing : l.core);
  }
}
