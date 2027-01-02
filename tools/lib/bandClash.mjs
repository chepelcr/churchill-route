// tools/lib/bandClash.mjs — ¿SE METE UN MÚSICO EN SU INSTRUMENTO? Las piezas de cada quien, tal como las pone `bandStage.js`, vueltas cuerpos macizos, y
// cuántos puntos del cuerpo tallado caen adentro: los brazos por su medio (la tela se puede apoyar), el resto por su piel. Lo usa `tools/test-band.mjs`.
import { BAND, personOf, poseOf } from "./bandPose.mjs";
const { BONES, boneMatrices, crownRows, modelFor, pumpModels } = await import("../../src/avatar/index.js"), { bandStage } = await import("../../src/render/c2d/bandStage.js");
const { GUITAR_BODY } = await import("../../src/render/c2d/bandInstruments.js"), { ACCORDION } = await import("../../src/domain/band.js");
const { default: FERIA } = await import("../../src/render/c2d/feriaAssets.json", { with: { type: "json" } });
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], len = (v) => Math.hypot(...v);

/** Una pieza en su propio marco: sus cajas, sus varillas y sus pieles cerradas. */
function solidsOf(name, paint) {
  const out = { boxes: [], rods: [], skin: [], grid: {}, prism: null };
  const R = {
    C: [0, 0, 1e9], shadow: false, at: (_, fn) => fn(), faces: () => true, poly() {}, glowPoly() {}, dot() {}, glow() {}, glowLine() {}, panel() {}, text() {},
    circle: (o, e1, e2, r, n) => Array.from({ length: n }, (_, i) => { const a = i / n * Math.PI * 2; return [0, 1, 2].map((k) => o[k] + (e1[k] * Math.cos(a) + e2[k] * Math.sin(a)) * r); }),
    obox: (o, a, b, d) => out.boxes.push({ o, ax: [a, b, d] }), ball: (o, r) => out.rods.push({ a: o, b: o, r }),
    box: (u, v, z0, z1, w, d) => out.boxes.push({ o: [u, v, (z0 + z1) / 2], ax: [[w / 2, 0, 0], [0, d / 2, 0], [0, 0, (z1 - z0) / 2]] }),
    line: (pts, w) => { for (let i = 0; i + 1 < pts.length; i++) out.rods.push({ a: pts[i], b: pts[i + 1], r: w / 2 }); },
    // con las normales hacia afuera, aunque la cara venga volteada
    skin: ([a, b, c], _, N) => { const n = cross(sub(b, a), sub(c, a)), m = N ? N.reduce((s, v) => s + dot(n, v), 0) : 1; out.skin.push(m >= 0 ? [a, b, c] : [a, c, b]); },
  };
  paint(R, BAND.inks);
  if (name === "guitar") out.prism = GUITAR_BODY;
  if (name === "bellows") out.boxes.push({ o: [0, 0, 0], ax: [[ACCORDION.deepC, 0, 0], [0, 0.5, 0], [0, 0, 5.6]] });
  // las pieles, por casillas de (y, z): para un punto sólo se miran las caras que le quedan enfrente hacia +x
  for (const T of out.skin) { const y = T.map((q) => q[1]), z = T.map((q) => q[2]), nx = cross(sub(T[1], T[0]), sub(T[2], T[0]))[0]; if (Math.abs(nx) < 1e-9) continue; const e = { T, s: Math.sign(nx) }; for (let i = Math.floor(Math.min(...y)); i <= Math.max(...y); i++) for (let j = Math.floor(Math.min(...z)); j <= Math.max(...z); j++) { const k = i * 1000 + j; (out.grid[k] ||= []).push(e); } }
  return out;
}
const shapes = new Map(), shapeOf = (name, paint) => shapes.get(name) || (shapes.set(name, solidsOf(name, paint)), shapes.get(name));
/** ¿`p` está adentro? De las pieles, por cuántas se sale y por cuántas se entra yendo hacia un lado y hacia el otro: una campana abierta no encierra a nadie. */
function inside(S, p) {
  for (const { o, ax } of S.boxes) { const d = sub(p, o); if (ax.every((a) => Math.abs(dot(d, a)) < dot(a, a))) return true; }
  for (const { a, b, r } of S.rods) { const d = sub(b, a), l = dot(d, d), t = l ? Math.max(0, Math.min(1, dot(sub(p, a), d) / l)) : 0; if (len(sub(p, a.map((v, i) => v + d[i] * t))) < r) return true; }
  if (S.prism && Math.abs(p[2]) < S.prism.half) { let odd = false; const P = S.prism.ring; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > p[1]) !== (P[j][1] > p[1]) && p[0] < (P[j][0] - P[i][0]) * (p[1] - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) odd = !odd; if (odd) return true; }
  const y = p[1] + 1.7e-4, z = p[2] + 2.3e-4; let ahead = 0, behind = 0;
  for (const { T: [a, b, c], s } of S.grid[Math.floor(y) * 1000 + Math.floor(z)] || []) {
    const d = (b[1] - a[1]) * (c[2] - a[2]) - (c[1] - a[1]) * (b[2] - a[2]), u = ((y - a[1]) * (c[2] - a[2]) - (c[1] - a[1]) * (z - a[2])) / d, v = ((b[1] - a[1]) * (z - a[2]) - (y - a[1]) * (b[2] - a[2])) / d;
    if (u >= 0 && v >= 0 && u + v <= 1) { if (a[0] + (b[0] - a[0]) * u + (c[0] - a[0]) * v > p[0]) ahead += s; else behind -= s; }
  }
  return ahead > 0 && behind > 0;
}
const GROUPS = { brazo: /^upperArm/, antebrazo: /^lowerArm/, palma: /^hand/, tronco: /^(hips|spine)$/, cabeza: /^(head|hair)/, pierna: /^(thigh|shin|foot)/ };
const CORE = { brazo: 0.85, antebrazo: 0.85, palma: 0.6 }, NEXT = { upperArm: "lowerArm", lowerArm: "hand", hand: "index" };

/** Cuántos puntos de cada parte del cuerpo de `P` quedan adentro de cada pieza de su instrumento en el golpe `at`: { "antebrazoR>guitar": 12, … }. `only`: qué partes. */
export function clashes(P, papers, at, { only = Object.keys(GROUPS), step = 3, each = null } = {}) {
  const O = poseOf(P, papers, at), { m, c, pose, lift } = O, { M, T } = boneMatrices(m.joints, pose), parts = []; let post = null;
  const R = { C: [0, 0, 1e9], shadow: false, at: (_, fn) => fn(), box() {}, line() {}, glowLine() {}, faces: () => true, part: (name, F, paint) => parts.push({ name: name.replace("orquesta:", ""), F, paint }) };
  // la tarima mide a cada quien por su modelo tallado: sin él, lo para como a una persona media
  while (!modelFor(O.Q.look)) pumpModels();
  const V = FERIA.dj.view3d; bandStage(R, { V: { ...V, band: { ...BAND, players: [P] } }, crew: { place: (_, __, ___, u, v, z, face) => { post = { u, v, z, face }; return true; } }, beat: { at, bpm: papers.bpm, papers }, n: 99, topM: crownRows() });
  const cs = Math.cos(post.face), sn = Math.sin(post.face), out = {}, pos = m.positions;
  const groups = BONES.map((b) => Object.keys(GROUPS).find((g) => GROUPS[g].test(b)));
  for (let i = 0; i < m.skin.length; i += step) {
    const b = m.skin[i], g = groups[b]; if (!g || !only.includes(g)) continue;
    const J = m.joints[b], s = pose.scale ? [0, 1, 2].map((a) => pose.scale[b * 3 + a]) : [1, 1, 1], q = M[b], turn = (v) => [0, 1, 2].map((r) => q[r * 3] * v[0] + q[r * 3 + 1] * v[1] + q[r * 3 + 2] * v[2]);
    let w = turn([0, 1, 2].map((a) => (pos[i * 3 + a] - J[a]) * s[a])); const name = BONES[b], side = name.slice(-1);
    // de un brazo cuenta lo de adentro: cada punto, arrimado a su hueso
    if (CORE[g]) { const nx = NEXT[name.slice(0, -1)], d = sub(T[BONES.indexOf(nx + side)], T[b]), t = dot(w, d) / (dot(d, d) || 1), a = d.map((v) => v * t); w = a.map((v, k) => v + (w[k] - v) * CORE[g]); }
    // de sus celdas [adelante, arriba, derecha] al marco de la tarima
    const [f, h, r] = [0, 1, 2].map((k) => (w[k] + T[b][k] + (k === 1 ? lift : 0)) * c), p = [post.u + f * cs - r * sn, post.v + f * sn + r * cs, post.z + h];
    for (const { name: of, F, paint } of parts) {
      const d = sub(p, F.p), l = [F.f, F.s, F.up].map((a) => dot(d, a) / dot(a, a));
      if (inside(shapeOf(of, paint), l)) { const key = `${g}${CORE[g] || g === "pierna" ? side : ""}>${of}`; out[key] = (out[key] || 0) + 1; each?.(key, l, [f / c, h / c, r / c], name); }
    }
  }
  return out;
}
