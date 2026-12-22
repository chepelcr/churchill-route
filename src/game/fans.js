// LA GENTE EN LA GRADA — cómo se sienta, qué hace con el cuerpo y cuándo cambia. Sin DOM ni dibujo.
//
// Las piernas son las de quien va en moto o en bici (`gait.js → benchPose`); de la cintura para arriba cada quien está en
// lo suyo: las manos en los muslos, los codos en las rodillas, de brazos cruzados, aplaudiendo, conversando con el del
// lado, con el puño en alto. Cada gesto es una vuelta (`FAN_CLIPS`) que se mueve de verdad —respira, voltea, se
// acomoda— y con el tiempo cada persona pasa de uno a otro, a su ritmo. Lo usan las dos capas: la 3D
// (`three/crowdBodies.js`) y el sprite del lienzo (`c2d/avatar2d.js`). Cuánto dura y qué tan seguido sale cada gesto,
// `content/football.json → stands.clips`.
import FOOTBALL from "../content/football.json" with { type: "json" };
import { boneMatrices, legScale, reachArms } from "../avatar/skeleton.js";
import { benchPose, gaitPose, newGait } from "./gait.js";

const ST = FOOTBALL.stands, TAU = Math.PI * 2;
const clamp = (v) => Math.max(0, Math.min(1, v)), smooth = (k) => k * k * (3 - 2 * k), mix = (a, b, k) => a + (b - a) * k;
const fract = (v) => v - Math.floor(v);
// columna, pecho y cabeza: (`voxel.js → BONES`) inclinarse adelante es negativo, voltear a la izquierda positivo
const SPINE = 1, CHEST = 2, HEAD = 3;
const turn = (rot, b, pitch, yaw = 0, roll = 0) => { rot[b * 3] = roll; rot[b * 3 + 1] = yaw; rot[b * 3 + 2] = pitch; };

/** Cada gesto sentado: mueve el tronco y la cabeza, y devuelve adónde va cada mano (`at`: puntos del propio cuerpo). */
const SITS = {
  rest(rot, w) {
    turn(rot, SPINE, -0.07 + 0.02 * Math.sin(w), 0.05 * Math.sin(w)); turn(rot, CHEST, -0.03 + 0.015 * Math.sin(2 * w));
    turn(rot, HEAD, 0.05 + 0.05 * Math.sin(2 * w + 1), 0.34 * Math.sin(w) ** 3, 0.04 * Math.sin(w));
    return (at) => ({ R: at.thigh("R", 0.66), L: at.thigh("L", 0.58 + 0.06 * Math.sin(w)) });
  },
  lean(rot, w) {
    turn(rot, SPINE, -0.34 + 0.03 * Math.sin(w), 0.06 * Math.sin(w)); turn(rot, CHEST, -0.18); turn(rot, HEAD, 0.4 + 0.05 * Math.sin(w + 1), 0.22 * Math.sin(w), 0);
    return (at) => ({ R: at.front(0.98, 0.16, 0.05 + 0.03 * Math.sin(2 * w)), L: at.front(0.98, -0.16, 0.05 + 0.03 * Math.sin(2 * w)), elbowOut: 0.9 });
  },
  cross(rot, w) {
    turn(rot, SPINE, 0.05 + 0.015 * Math.sin(w)); turn(rot, CHEST, 0.02 * Math.sin(2 * w), 0.05 * Math.sin(w)); turn(rot, HEAD, -0.04, 0.28 * Math.sin(w), 0.05 * Math.sin(w));
    return (at) => ({ R: at.chest(0.5, -0.62), L: at.chest(0.4, 0.62), elbowOut: 1.1 });
  },
  clap(rot, w) {
    const open = Math.abs(Math.cos(2 * w));
    turn(rot, SPINE, -0.12, 0.05 * Math.sin(w)); turn(rot, CHEST, -0.03 - 0.03 * open); turn(rot, HEAD, 0.08 - 0.05 * open, 0.12 * Math.sin(w), 0.05 * Math.sin(w));
    return (at) => ({ R: at.chest(0.42, 0.1 + 0.62 * open, 1.55), L: at.chest(0.36, -0.1 - 0.62 * open, 1.55), elbowOut: 0.8 });
  },
  chat(rot, w) {
    turn(rot, SPINE, -0.05, 0.16, 0.03 * Math.sin(w)); turn(rot, CHEST, 0, 0.2); turn(rot, HEAD, 0.02 + 0.09 * Math.sin(3 * w), 0.5 + 0.1 * Math.sin(w), 0.06 * Math.sin(2 * w));
    return (at) => ({ R: at.chest(0.55 - 0.22 * Math.sin(2 * w), 0.7 + 0.3 * Math.sin(3 * w), 1.6), L: at.thigh("L", 0.6) });
  },
  fist(rot, w) {
    const up = 0.5 + 0.5 * Math.sin(2 * w);
    turn(rot, SPINE, -0.04 - 0.05 * up, -0.08); turn(rot, CHEST, 0.02, -0.06); turn(rot, HEAD, 0.12 * up, 0.08 * Math.sin(w));
    return (at) => ({ R: at.chest(-0.75 - 0.75 * up, 1.75, 1.1), L: at.thigh("L", 0.62), elbowOut: 0.9 });
  },
};
/** De pie, en el gol: los bailes de siempre. */
const UPS = { upParty: "party", upClap: "clap" };
export const FAN_CLIPS = [...Object.keys(SITS), ...Object.keys(UPS)];

/** La pose de `clip` en el punto `k` (0…1) de su vuelta, sobre el modelo `rig`/`joints`; el asiento (o los pies, de pie) en 0. */
export function fanPose(rig, joints, clip, k, out = { rot: new Float32Array(48), root: [0, 0, 0] }) {
  const w = k * TAU;
  if (UPS[clip]) { gaitPose(newGait(), rig, out, { arms: UPS[clip], ph: w }); out.scale = null; out.offset = null; return out; }
  benchPose(rig, out, ST.sit);
  out.scale = legScale(out);
  const hands = SITS[clip](out.rot, w), { T, R } = boneMatrices(joints, out);
  const wide = Math.abs(T[4][2] - T[7][2]) / 2, mid = (T[4][2] + T[7][2]) / 2, deep = rig.chestFront || 5;
  const targets = hands({
    // sobre el muslo, a `u` del camino a la rodilla
    thigh: (s, u) => { const h = T[s === "R" ? 10 : 13], n = T[s === "R" ? 11 : 14]; return [mix(h[0], n[0], u), mix(h[1], n[1], u) + 1.4, mix(h[2], n[2], u)]; },
    // entre las rodillas: `u` del camino, `z` en anchos de hombro
    front: (u, z, up) => [mix(T[10][0], T[11][0], u), T[11][1] + 2.2 + up * 10, mid + z * wide],
    // delante del pecho, en su marco: `down` y `z` en anchos de hombro, `far` cuánto se separa
    chest: (down, z, far = 1) => {
      const c = [(T[4][0] + T[7][0]) / 2, (T[4][1] + T[7][1]) / 2, mid], v = [deep * far, -down * wide, z * wide], M = R[CHEST];
      return c.map((q, i) => q + M[i * 3] * v[0] + M[i * 3 + 1] * v[1] + M[i * 3 + 2] * v[2]);
    },
  });
  return reachArms(out, joints, targets, ST.sit.armStretch);
}

const hash = (a, b) => fract(Math.sin(a * 12.9898 + b * 78.233) * 43758.5453);
const bag = Object.entries(ST.clips).filter(([, c]) => c.w > 0), total = bag.reduce((n, [, c]) => n + c.w, 0);
function pick(u) { let r = u * total; for (const [name, c] of bag) if ((r -= c.w) < 0) return name; return bag[0][0]; }

/**
 * QUÉ ESTÁ HACIENDO `seat` (`ph`: su semilla) a los `t` segundos: `{ a, ka, b, kb, mix }` — el gesto de donde viene, el
 * que va, y cuánto lleva del paso entre los dos. `up` (0…1): cuánto está de pie por un gol.
 */
export function fanState(seat, t, up = 0) {
  const u = fract(seat.ph * 1.37), [S0, S1] = ST.holdS, hold = mix(S0, S1, u), at = t / hold + seat.ph * 9.1, n = Math.floor(at), into = (at - n) * hold;
  const k = (clip) => fract(t / ST.clips[clip].s + seat.ph * 3.3);
  const now = pick(hash(seat.ph, n)), before = pick(hash(seat.ph, n - 1));
  if (up > 0) { const b = u < ST.upClapK ? "upClap" : "upParty"; return { a: now, ka: k(now), b, kb: k(b), mix: smooth(clamp(up)) }; }
  return { a: before, ka: k(before), b: now, kb: k(now), mix: before === now ? 1 : smooth(clamp(into / ST.blendS)) };
}
/** Cuánto está de pie quien se para `age` segundos después del gol, hasta `until`. */
export const riseOf = (age, from, until) => Math.min(clamp((age - from) / ST.riseS), clamp((until - age) / ST.riseS));
