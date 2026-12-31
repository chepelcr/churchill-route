// SUBIRSE Y BAJARSE DE UN JUEGO DE LA FERIA, paso a paso — lo mismo para vos (`feriaVisit.js`) y para la gente que hace
// fila (`feriaGuests.js`): el portón, la escalera, la plataforma, la puerta del carro, darse vuelta y sentarse.
//
// `who` = { actor: { x, y, ang }, footHeightM }: quien camina. Los puntos son [u, v, alto] en metros del juego
// (`feriaMotion.js → boardWay`), así que el alto de cada paso ya viene en el camino.
import { WORLD2D as W } from "../world2d/index.js";
import FERIA from "../render/c2d/feriaAssets.json" with { type: "json" };
import { deckRise } from "../domain/feriaDeck.js";
import { PX_PER_M as ppm } from "../domain/units.js";
import { SEATS, boardWay, smooth } from "./feriaMotion.js";
import { gateSteps } from "./feriaGates.js";

export const RIDES = FERIA.$rides;
const { cos, sin, hypot, atan2, min, max } = Math;
const mix = (a, b, k) => a + (b - a) * k;
const turn = (a, b) => atan2(sin(b - a), cos(b - a));
export const floorAt = (x, y) => W.groundZAt(x, y) + deckRise(x, y);

export const toRide = ({ A, rot }, { x, y }) => {
  const dx = (x - A.x) / ppm, dy = (y - A.y) / ppm, c = cos(rot), s = sin(rot);
  return [dx * c + dy * s, dy * c - dx * s];
};
/** Un punto (u, v, h) del juego en el mundo: [x px, y px, z m]. */
export function toWorld({ A, rot }, [u, v, h = 0]) {
  const c = cos(rot), s = sin(rot);
  return [A.x + (u * c - v * s) * ppm, A.y + (u * s + v * c) * ppm, floorAt(A.x, A.y) + h];
}
export const dirToWorld = ({ rot }, [u, v, h]) => [u * cos(rot) - v * sin(rot), u * sin(rot) + v * cos(rot), h];

/** Camina hacia `points[leg.step]`; true al llegar al último. En las gradas va más despacio. */
export function follow(who, ride, leg, points, dt, paceK = 1) {
  const goal = points[leg.step];
  if (!goal) return true;
  const { actor } = who, at = toRide(ride, actor), h = leg.h ?? 0, du = goal[0] - at[0], dv = goal[1] - at[1], d = hypot(du, dv);
  const rise = Math.abs((goal[2] || 0) - h), slow = rise > 0.02 && rise > d * 0.15 ? RIDES.climbK : 1, go = RIDES.walkMS * paceK * slow * dt, k = d <= go ? 1 : go / d;
  const [x, y] = toWorld(ride, [at[0] + du * k, at[1] + dv * k]);
  leg.h = mix(h, goal[2] || 0, k);
  if (d > 0.02) actor.ang += turn(actor.ang, atan2(dv, du) + ride.rot) * min(1, dt * 10);
  Object.assign(actor, { x, y }); lift(who, ride, leg.h);
  actor.steps = gateSteps(ride.V, at[0] + du * k, at[1] + dv * k, leg.h, actor.ang - ride.rot);
  if (k >= 1) leg.step++;
  return leg.step >= points.length;
}
// los pies a `h` metros del piso del juego; a ras se pisa lo que haya, salvo que ahí el piso ya no esté (la plataforma de la Tuca, sobre su hueco)
function lift(who, ride, h) { const d = floorAt(ride.A.x, ride.A.y) + h - floorAt(who.actor.x, who.actor.y); who.footHeightM = h || d > 0.5 ? d : 0; }

/** El camino para subirse por la puerta `key` a la plaza cuyo asiento es `F`; al revés, el de bajarse. */
export const wayIn = (ride, F, key, outM, M) => boardWay(ride, F, key, outM, M);

/**
 * DE PIE FRENTE AL ASIENTO → SENTADA. `k` 0…1, y al revés para levantarse. Primero se da vuelta, después baja al asiento;
 * en los caballos y los carritos (`hop`) pasa la pierna y se sube de un impulso. Devuelve la pose para quien la pinta.
 */
export function sitDown(who, ride, stand, F, k, from) {
  const S = SEATS[ride.form], hop = S.hop && F.astride !== false, yaw = atan2(F.f[1], F.f[0]) + ride.rot;
  const face = from ?? yaw, spin = smooth(k / (hop ? 0.5 : 0.4)), e = smooth((k - (hop ? 0.2 : 0.36)) / (hop ? 0.8 : 0.64));
  const p = [0, 1, 2].map((i) => mix(stand[i], F.p[i], e)); if (hop) p[2] += sin(e * Math.PI) * 0.25;
  const [x, y, z] = toWorld(ride, p), a = face + turn(face, yaw) * spin, f = dirToWorld(ride, F.f), up = dirToWorld(ride, F.up);
  Object.assign(who.actor, { x, y, ang: a, steps: null });
  who.footHeightM = z - floorAt(x, y);
  const u = [up[0] * e, up[1] * e, mix(1, up[2], e)], l = hypot(...u) || 1;
  return {
    basis: k >= 1 ? { f, up } : { f: [cos(a), sin(a), 0], up: u.map((n) => n / l) },
    rider: { seated: smooth((e - (hop ? 0.35 : 0)) / (hop ? 0.65 : 0.95)), swing: hop ? sin(e * Math.PI) * 0.6 : 0,
      bench: !F.astride, armLift: k === 1 ? F.armLift : 0 },
    reach: k > 0.8 ? F.reach ?? null : null,
  };
}
export const headingOf = (ride, a, b) => atan2(b[1] - a[1], b[0] - a[0]) + ride.rot;
export const clampK = (n) => max(0, min(1, n));
