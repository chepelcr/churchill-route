// tools/lib/bandPose.mjs — LOS MÚSICOS DE LA TARIMA EN NÚMEROS: la pose de cada uno en un golpe de su canción, armada igual que en la capa del avatar
// (`avatar3d/layer.js`), y sus dos manos medidas sobre el cuerpo tallado. Lo usa `tools/test-band.mjs`.
import "./viteish.mjs";
import { readFileSync } from "node:fs";
const A = await import("../../src/avatar/index.js"), { gesturePose } = await import("../../src/avatar/gestures.js"), B = await import("../../src/render/c2d/bandStage.js"), D = await import("../../src/domain/band.js");
const { default: FERIA } = await import("../../src/render/c2d/feriaAssets.json", { with: { type: "json" } });

export const BAND = FERIA.dj.view3d.band;
/** Los papeles que viajan al lado de esa grabación. */
export const papersOf = (recording) => D.openPapers(JSON.parse(readFileSync(new URL(`../../public/${recording.replace(/\.ogg$/, ".json")}`, import.meta.url))));
const { BONES, boneMatrices } = A, ix = (n) => BONES.indexOf(n), DEG = 180 / Math.PI;
const sub = (a, b) => a.map((v, i) => v - b[i]), dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0), unit = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); };
const people = new Map();
export function personOf(P) { let q = people.get(P.id); if (!q) { const look = B.lookOfPlayer(BAND, P), m = A.carveAvatar(look); people.set(P.id, (q = { look, m, c: A.statureOf(look) })); } return q; }

/**
 * QUÉ HACE `P` EN EL GOLPE `at`: lo de `bandStage.js → playing`, con `pose` (sus huesos) y `hands`: por mano, `bend` cuánto se quiebra la muñeca en grados, `stretch`
 * cuánto se estira el brazo para llegar, `pads` las yemas (el índice y los otros tres) y `target` lo que le tocaba agarrar. En celdas suyas, [adelante, arriba, derecha].
 */
export function poseOf(P, papers, at, sway = 1) {
  const { look, m, c } = personOf(P), k = 1 / c, O = B.playing(P, { papers, at, sway, look, carved: m, c, k }), rig = { ...A.rigOf(m), cellM: c }, st = A.newGait(), pose = A.gaitPose(st, rig, undefined, {});
  let lift = 0;
  if (P.plays === "drumkit") { A.gaitPose(st, rig, pose, { seated: true }); lift = D.KIT.seatC * k - (rig.hip + pose.root[1] - (rig.seatDrop || 0)); }
  pose.scale = null; gesturePose(pose, { play: O.play }, rig);
  const to = (v) => [v[0] / c, v[1] / c - lift, v[2] / c], hold = Object.fromEntries(Object.entries(O.reach.hold).map(([s, h]) => [s, { ...h, r: h.r / c }]));
  const target = { R: to(O.reach.R), L: to(O.reach.L) };
  A.reachArms(pose, m.joints, { ...target, hold });
  const { R, M, T } = boneMatrices(m.joints, pose), hands = {};
  for (const s of ["R", "L"]) {
    const K = R[ix("hand" + s)], F = [-K[1], -K[4], -K[7]], fore = unit(sub(T[ix("hand" + s)], T[ix("lowerArm" + s)])), tip = (f) => { const b = ix(f + "Tip" + s), q = M[b], end = [0, -1, 0]; return T[b].map((v, i) => v + q[i * 3 + 1] * end[1] * fingerOf(m, f, s)); };
    hands[s] = { bend: Math.acos(Math.max(-1, Math.min(1, dot(fore, F)))) * DEG, stretch: pose.scale ? Math.max(...pose.scale.slice(ix("upperArm" + s) * 3, ix("upperArm" + s) * 3 + 3)) : 1, pads: [tip("index"), tip("fingers")], palm: T[ix("hand" + s)].map((v, i) => v + F[i] * 1.4), target: target[s], hold: hold[s] };
  }
  return { ...O, m, c, pose, hands, lift };
}
/** Su brazo `side` en esa pose: el hombro, el codo y la muñeca, en celdas suyas [adelante, arriba, derecha]. */
export function armOf({ m, pose }, side) { const { T } = boneMatrices(m.joints, pose); return ["upperArm", "lowerArm", "hand"].map((n) => [...T[ix(n + side)]]); }
/** A cuánto pasan dos tramos rectos ([a, b] y [c, d]) uno del otro. */
export function apart([a, b], [c, d]) {
  const u = sub(b, a), v = sub(d, c), w = sub(a, c), uu = dot(u, u), vv = dot(v, v), uv = dot(u, v), uw = dot(u, w), vw = dot(v, w), den = uu * vv - uv * uv, cl = (x) => Math.max(0, Math.min(1, x));
  let s = den > 1e-9 ? cl((uv * vw - uw * vv) / den) : 0, t = vv ? (uv * s + vw) / vv : 0; if (t < 0 || t > 1) { t = cl(t); s = uu ? cl((uv * t - uw) / uu) : 0; }
  return Math.hypot(...a.map((x, i) => x + u[i] * s - c[i] - v[i] * t));
}
/** Sólo a dónde van sus dos manos en ese golpe, en celdas suyas: sin armar el cuerpo, que para medir el movimiento cuadro por cuadro son miles. */
export function handsAt(P, papers, at) { const { look, m, c } = personOf(P), { reach } = B.playing(P, { papers, at, look, carved: m, c, k: 1 / c }); return ["R", "L"].map((s) => reach[s].map((v) => v / c)); }
/** Lo que va de la última coyuntura a donde toca la yema: lo mismo que mide el segundo tramo, hasta `tipAt`. */
const fingerOf = (m, f, s) => Math.hypot(...sub(m.joints[ix(f + "Tip" + s)], m.joints[ix(f + s)])) * 0.72;
