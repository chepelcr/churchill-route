// LO QUE SE HACE EN LA EXPLANADA DEL FARO, a pie: brincar en el trampolín, manejar un go-kart y ver el atardecer desde un malecón.
// Medidas y ritmos, `materials.json → punta.faro.play`.
import { WORLD2D as W } from "../world2d/index.js";
import { bedHit, FARO } from "../domain/faro.js";
import { SURFACE } from "../domain/vocabulary.generated.js";
import { DAY_SECONDS, holdSky, moonPhase, releaseSky, timeOfDay } from "./daynight.js";
import { sunPosition } from "./sky.js";
import { faroFooting, toFaro } from "./faroWalk.js";
import { stepDrive } from "./drive3d.js";
import { mindOf, newJumper, nudge, stepJumper } from "./bounce.js";
import { keys } from "./input.js";
import { sfx } from "./audio.js";
import { seasonSolids } from "../content/seasons.js";
import { pedestrians, state } from "./state.js";

const ppm = W.PX_PER_M, P = FARO.play, J = P.trampoline, K = P.karts, S = P.sunset;
const turn = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a)), mix = (a, b, k) => a + (b - a) * k;
const ease = (k) => { const c = Math.min(1, Math.max(0, k)); return c * c * (3 - 2 * c); };
const at = ([e, s]) => { const f = W.landmarkById("faro"); return [f.x + e * ppm, f.y + s * ppm]; };

/** Los go-karts: `{ x, y, a, v, ink }` en px; se quedan donde uno los deja hasta que se va de la explanada. */
let karts = null;
export const faroKarts = () => (karts ??= W.landmarkById("faro") ? K.inks.map((ink, i) => { const a = K.angDeg * Math.PI / 180, d = (i - (K.inks.length - 1) / 2) * K.gapM, r = K.rowDeg * Math.PI / 180, [x, y] = at([K.at[0] + Math.cos(r) * d, K.at[1] + Math.sin(r) * d]); return { x, y, a, v: 0, ink, wheel: 0 }; }) : []);
export const trampolineAt = () => { const w = W.PUNTA?.waves?.[J.wave]; return w ? { x: w.x, y: w.y } : { x: -1e6, y: -1e6 }; };
// QUIENES BRINCAN AL LADO: la misma física que uno (`bounce.js`), cada quien con su cabeza. Corren mientras el trampolín se vea
let crowd = null, crowdT = 0;
const spots = J.folk.map(([k, a, scale]) => ({ u: Math.cos(a) * J.rM * k, v: Math.sin(a) * J.rM * k, scale }));
/** `{ u, v, scale, ang, B }` de cada uno, llevados hasta el segundo `t`. */
export function trampolineFolk(t) {
  crowd ??= spots.map((q, i) => ({ ...q, ang: i * 1.3, B: newJumper(q.u, q.v), M: { home: [q.u, q.v] } }));
  const dt = Math.min(0.1, Math.max(0, t - crowdT)); crowdT = t; if (state.paused) return crowd;
  const me = state.parkWalk?.play?.kind === "jump" && state.parkWalk.play.body;
  crowd.forEach((o, i) => { for (const e of stepJumper(o.B, mindOf(o.M, o.B, i, JK, dt), JK, dt)) if (me && e.kind === "land") nudge(me, e.H * o.scale, JK); o.ang += o.B.twist; o.u = o.B.u; o.v = o.B.v2; });
  // nadie se le encima a nadie: se corren, cada quien la mitad
  const all = me ? [...crowd.map((o) => o.B), me] : crowd.map((o) => o.B);
  for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) { const a = all[i], b = all[j], dx = b.u - a.u, dy = b.v2 - a.v2, d = Math.hypot(dx, dy) || 0.01, gap = 1.25 - d; if (gap > 0) { const k = gap / d * Math.min(1, dt * 6) / 2; a.u -= dx * k; a.v2 -= dy * k; b.u += dx * k; b.v2 += dy * k; } }

  return crowd;
}
/** Cómo va el cuerpo de quien brinca: los pies `[x, y, z]` (px, px, m sobre la lona en reposo) y su marco, volteado alrededor de la cadera. */
export function jumpBody(x, y, ang, B, scale = 1) {
  const c = Math.cos(B.lean), s = Math.sin(B.lean), f = [Math.cos(ang), Math.sin(ang)], h = J.bounce.bodyM * scale;
  return { x: x - f[0] * s * h * ppm, y: y - f[1] * s * h * ppm, z: B.z + h * (1 - c), basis: { f: [f[0] * c, f[1] * c, -s], up: [f[0] * s, f[1] * s, c] } };
}
const JK = { ...J.bounce, matR: J.rM - J.padM, netR: J.rM - J.bounce.bodyRM };
/** La pose del brinco (`arms: "brinco"` del paquete) como una fase: agachado, parado, estirado con los brazos arriba, o hecho un puño. */
export function jumpPose(B) {
  const p = B.fall > 0 ? 0.6 : B.phase === "air" ? (Math.abs(B.spin) > 2.5 ? 1 + Math.min(1, (Math.abs(B.spin) - 2.5) / 3) : Math.min(1, Math.max(0, B.z * 1.2)) * (1 - B.bend) - B.bend) : -Math.min(1, B.bend + Math.max(0, -B.z - 0.15) * 0.8);
  B.pose = B.pose === undefined ? p : B.pose + (p - B.pose) * 0.3; return (Math.max(-1, Math.min(2, B.pose)) + 1) / 3 * Math.PI * 2;
}
const boing = (H) => sfx.play("tramp_up", { gain: Math.min(1, 0.35 + H * 0.1) }), hush = (e) => sfx.play(e.kind === "fall" ? "tramp_fall" : "tramp_down");

/** ¿Pisa una islita de las palmas? */
export function onPalmIsle(x, y, bodyM) {
  const Q = W.PUNTA?.palmIsles; if (!Q) return false;
  const half = (Q.lenM - Q.wideM) / 2 * ppm, r = (Q.wideM / 2 + bodyM) * ppm;
  return Q.isles.some((o) => { const dx = x - o.x, dy = y - o.y; if (Math.abs(dx) > half + r || Math.abs(dy) > half + r) return false; const c = Math.cos(o.ang), s = Math.sin(o.ang), u = dx * c + dy * s; return Math.hypot(u - Math.max(-half, Math.min(half, u)), dy * c - dx * s) < r; });
}
/** ¿Pisa una isla del Faro, de arena o de palmas? Van levantadas con su bordillo: ahí no camina nadie, ni la gente de la calle. */
export function onFaroIsle(x, y, bodyM) {
  const [u, v] = toFaro(x, y);
  return (Math.hypot(u, v) < 46 && bedHit(u, v, bodyM) && W.surfaceAt(x, y) !== SURFACE.ROAD) || onPalmIsle(x, y, bodyM);
}
/** ¿Estorba algo ahí? Los troncos de los arriates, el trampolín y los karts (menos `mine`). */
export function faroSolid(x, y, bodyM, mine = null) {
  const near = (X, Y, r) => Math.hypot(x - X, y - Y) < (r + bodyM) * ppm;
  if (onFaroIsle(x, y, bodyM)) return true;
  const [u, v] = toFaro(x, y);
  if ([...FARO.grounds.domes, ...FARO.grounds.bins].some((T) => Math.hypot(u - T.at[0], v - T.at[1]) < (T.trunkM || 0.42) + bodyM)) return true;
  const T = trampolineAt(); if (near(T.x, T.y, J.rM + 0.1)) return true;
  return faroKarts().some((k) => k !== mine && near(k.x, k.y, 1.7));
}
/** ¿Está en uno de los malecones que salen al mar? */
export const onSpur = (x, y) => (W.PUNTA?.heads || []).some((h) => { const dx = x - h.x, dy = y - h.y, back = -(dx * h.dx + dy * h.dy); return back > -h.r && back < S.spurM * ppm && Math.abs(dx * h.dy - dy * h.dx) < h.r + ppm; });

/** Lo que se le ofrece a quien camina: `{ key, run }`, o null. */
export function faroOffer(walk) {
  if (walk?.phase !== "walking" || walk.place !== "faro" || walk.photo || walk.library || walk.visit) return null;
  if (walk.play) return walk.play.out ? null : { key: `faro.${walk.play.kind}.stop`, run: () => { walk.play.out = 0.001; } };
  const { x, y } = walk.actor, T = trampolineAt();
  if (Math.hypot(x - T.x, y - T.y) < (J.rM + J.reachM) * ppm) return { key: "faro.jump", run: () => { walk.play = { kind: "jump", t: 0, from: { x, y } }; } };
  const kart = faroKarts().find((k) => Math.hypot(k.x - x, k.y - y) < K.reachM * ppm);
  if (kart) return { key: "faro.kart", run: () => { walk.play = { kind: "kart", t: 0, kart, from: { x, y } }; walk.lookPitch = 0.3; } };
  if ((walk.footHeightM || 0) < 1 && onSpur(x, y)) return { key: "faro.sunset", run: () => startSunset(walk) };
  return null;
}
// ── EL ATARDECER: el reloj del cielo baja el sol en unos segundos y se queda en el arrebol hasta que uno decide volver ──
let hours = null;
function duskHours() {
  const at = (deg) => { for (let i = 0; i < 400; i++) { const u = 0.5 + i / 800; if (sunPosition(u).elevation * 180 / Math.PI < deg) return u; } return 0.75; };
  return (hours ??= [at(S.fromDeg), at(S.toDeg)]);
}
function startSunset(walk) { const now = timeOfDay(); walk.play = { kind: "sunset", t: 0, before: now, moon: moonPhase() }; Object.assign(walk, { vx: 0, vy: 0, stride: 0 }); }
/** Deja todo como estaba: al salir del lugar o al empezar otra partida. */
export function dropFaroPlay(walk) { if (walk?.play?.kind === "sunset") releaseSky(); if (walk) { walk.play = null; walk.transfer = null; } if (karts) karts = null; }

/** Un cuadro de lo que esté haciendo. `steer`: [derecha, adelante]. Devuelve true si se encargó de quien camina. */
export function updateFaroPlay(walk, dt, steer, ground, gas = false) {
  const G = walk?.play; if (!G) return false;
  const A = walk.actor; G.t += dt; if (G.out) G.out += dt;
  walk.vx = walk.vy = walk.stride = 0; walk.running = false;
  if (G.kind === "sunset") {
    const [u0, u1] = duskHours(), sun = sunPosition(); holdSky(mix(u0, u1, Math.min(1, G.t / S.forS)), G.moon);
    if (G.t < 2.5) { const a = Math.atan2(sun.y, sun.x); walk.lookYaw += turn(walk.lookYaw, a) * (1 - Math.exp(-dt * 3)); walk.lookPitch = mix(walk.lookPitch, S.pitch, 1 - Math.exp(-dt * 3)); A.ang += turn(A.ang, a) * (1 - Math.exp(-dt * 4)); }
    if (G.out) { releaseSky(); walk.play = null; }
    return true;
  }
  if (G.kind === "jump") {
    const T = trampolineAt(), up = J.mountS;
    if (G.out) {
      if (G.body) { G.leave = { x: A.x, y: A.y, z: walk.footHeightM }; G.body = null; walk.arms = null; } const L = G.leave || { x: T.x, y: T.y, z: J.hM }, k = Math.min(1, G.out / up); A.x = mix(L.x, G.from.x, ease(k)); A.y = mix(L.y, G.from.y, ease(k)); walk.footHeightM = L.z * (1 - ease(k)) + Math.sin(k * Math.PI) * 0.5;
      if (k >= 1) { walk.footHeightM = 0; walk.play = null; } return true;
    }
    if (G.t < up) { const k = G.t / up; A.x = mix(G.from.x, T.x, ease(k)); A.y = mix(G.from.y, T.y, ease(k)); walk.footHeightM = J.hM * ease(k) + Math.sin(k * Math.PI) * 0.6; A.ang += turn(A.ang, Math.atan2(T.y - G.from.y, T.x - G.from.x)) * Math.min(1, dt * 8); return true; }
    // la palanca corre a la persona por la lona, según la cámara; la voltereta tiene su botón, y con la palanca hacia atrás es de espaldas
    const B = (G.body ??= newJumper()), press = !!(G.press || keys[" "]), c = Math.cos(walk.cameraFacing), s = Math.sin(walk.cameraFacing), move = [c * steer[1] - s * steer[0], s * steer[1] + c * steer[0]];
    const push = Math.hypot(...move), ahead = move[0] * Math.cos(A.ang) + move[1] * Math.sin(A.ang), flip = G.flip || keys.f ? (G.way ??= ahead < -0.35 ? -1 : 1) : (G.way = undefined, 0);
    for (const e of stepJumper(B, { press, flip, move }, JK, dt)) {
      if (e.kind === "launch") { boing(e.H); if (e.pump > 0.55 && e.H > 2) G.note = { key: "faro.jump.pump", t: 0 }; continue; }
      G.best = Math.max(G.best || 0, e.H || 0); hush(e);
      if (e.kind === "fall") G.note = { key: "faro.jump.fall", t: 0 }; else if (e.pad) G.note = { key: "faro.jump.pad", t: 0 }; else if (e.flips) { G.flips = (G.flips || 0) + e.flips; G.note = { key: e.flips > 2 ? "faro.jump.flips" : e.flips > 1 ? "faro.jump.flip2" : "faro.jump.flip1", n: e.flips, t: 0 }; }
      if (!e.pad) for (const o of crowd || []) nudge(o.B, e.H || 0, JK);
    }
    if (G.note && (G.note.t += dt) > 1.6) G.note = null;
    A.x = T.x + B.u * ppm; A.y = T.y + B.v2 * ppm; walk.footHeightM = J.hM + B.z; if (push > 0.3 && B.phase !== "air" && !press) A.ang += turn(A.ang, Math.atan2(move[1], move[0])) * Math.min(1, dt * 8);
    walk.arms = "brinco"; walk.armsPh = jumpPose(B);
    return true;
  }
  // EL GO-KART: la marcha es de `drive3d.js`; aquí, con qué choca
  const Q = G.kart, z = ground(Q.x, Q.y);
  if (G.out) {
    for (let i = 0; i < 32; i++) { const a = Q.a + Math.PI / 2 + i * Math.PI / 8, r = (2.4 + (i >> 4)) * ppm, x = Q.x + Math.cos(a) * r, y = Q.y + Math.sin(a) * r; if (faroFooting(x, y, z, 0.4) && !faroSolid(x, y, 0.3)) { A.x = x; A.y = y; break; } }
    Q.v = 0; Q.wheel = 0; Q.brake = false; walk.footHeightM = 0; walk.play = null; walk.cam = null; return true;
  }
  Q.brake = stepDrive(Q, { right: steer[0], ahead: steer[1], gas: gas || Math.hypot(steer[0], steer[1]) > 1.02 }, K.drive, dt).brake;
  const c = Math.cos(Q.a), s = Math.sin(Q.a), x = Q.x + c * Q.v * ppm * dt, y = Q.y + s * Q.v * ppm * dt, side = Math.sign(Q.v || 1) * K.noseM;
  // las dos esquinas de adelante (o de atrás, en reversa) y el medio
  const shut = [-0.8, 0, 0.8].some((v) => { const X = x + (c * side - s * v * K.bodyM) * ppm, Y = y + (s * side + c * v * K.bodyM) * ppm; return !faroFooting(X, Y, z, 0.3) || faroSolid(X, Y, 0.25, Q) || seasonSolids(X, Y, ppm * 0.3).length || pedestrians.some((pe) => !pe.dead && Math.hypot(pe.x - X, pe.y - Y) < 0.9 * ppm); });
  if (!shut) { Q.x = x; Q.y = y; } else Q.v *= -K.bounce;
  A.x = Q.x - c * K.seatBackM * ppm; A.y = Q.y - s * K.seatBackM * ppm; A.ang = Q.a; walk.footHeightM = 0;
  walk.lookYaw += turn(walk.lookYaw, Q.a) * (1 - Math.exp(-dt * 3.2));
  return true;
}
