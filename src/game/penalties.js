// LOS PENALES DEL LITO PÉREZ — la tanda que se juega bajándose del vehículo. Sin DOM ni dibujo.
//
// Metros: `x` a lo ancho del arco (0 al centro), `y` hacia arriba, `z` del arco hacia la cancha. Se turnan: uno tira
// (jala hacia atrás y suelta) y después ataja (escoge el lado). Gana el mejor de `kicks`, y
// después muerte súbita: la regla es la misma del partido (`football.js → shootoutWinner`). Las perillas,
// `content/football.json → penalties`.
import FOOTBALL from "../content/football.json" with { type: "json" };
import { shootoutWinner } from "./football.js";

export const RULES = FOOTBALL.penalties;
const P = RULES, HW = P.goalWM / 2, G = 9.8;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

/** Una tanda. `first`: quién abre, 0 (vos) o 1. */
export function newShootout(rng = Math.random, first = 0) {
  return start({ rng, kicks: [[], []], turn: first, winner: -1, events: [] });
}
function start(g) {
  return Object.assign(g, {
    phase: g.turn === 0 ? "aim" : "ready", t: 0, power: 0, charging: false, aim: { x: 0 },
    ball: { x: 0, y: P.ballR, z: P.spotM, roll: 0 }, shot: null, outcome: null,
    shooter: { x: -1.1, z: P.spotM + 2.6 }, keeper: { x: 0, y: 0, dive: null, k: 0, sway: 0 },
  });
}

/** JALAR HACIA ATRÁS, como una resortera: `dx, dy` es lo que se ha corrido el dedo, en fracciones de un jalón entero
 *  (derecha y abajo positivos). Entre más atrás, más fuerza; sale para el lado contrario al que se jala. */
export function pull(g, dx, dy) {
  if (g.phase !== "aim") return;
  g.power = dy > 0 ? clamp(Math.hypot(dx, dy), 0, 1) : 0;
  aimSide(g, -Math.atan2(dx, Math.max(dy, 1e-6)) / (P.pull.cornerDeg * Math.PI / 180) * HW);
}
/** Hacia dónde se está jalando (radianes desde «para atrás», positivo a la derecha): lo contrario de adonde sale. */
export const pullAngle = (g) => -g.aim.x / HW * P.pull.cornerDeg * Math.PI / 180;
/** Hacia dónde sale, a lo ancho (también con las flechas del teclado). */
export function aimSide(g, x) { if (g.phase === "aim") g.aim.x = clamp(x, -HW * 1.5, HW * 1.5); }
/** La fuerza con el teclado: sube mientras se mantiene. */
export function charge(g) { if (g.phase === "aim") { g.charging = true; g.power = 0; } }
/** Suelta. Con muy poca fuerza no es un tiro: devuelve false y se puede volver a jalar. */
export function release(g) {
  if (g.phase !== "aim") return false;
  g.charging = false;
  if (g.power < P.pull.minPower) { g.power = 0; return false; }
  const over = Math.max(0, g.power - P.overPower) / (1 - P.overPower), k = g.power, [low, high] = P.pull.heightM;
  // más fuerza, menos precisa; pasada de la raya, se va alta
  const spread = P.spreadM[0] + (P.spreadM[1] - P.spreadM[0]) * (over * 0.6 + k * k * 0.25);
  const x = g.aim.x + (g.rng() * 2 - 1) * spread, y = Math.max(P.ballR, low + (high - low) * Math.min(1, k / P.overPower) + (g.rng() * 2 - 1) * spread * 0.6 + over * 1.5);
  const T = P.flightS[0] + (P.flightS[1] - P.flightS[0]) * k;
  const reads = g.rng() < P.keeperRead, side = Math.abs(x) < 0.7 ? 0 : Math.sign(x);
  const go = reads ? side : side === 0 ? (g.rng() < 0.5 ? -1 : 1) : g.rng() < 0.3 ? 0 : -side;
  g.shot = { x, y, T, z0: P.spotM, x0: 0, dive: { x: go * Math.min(P.keeperDiveM, go === side ? Math.abs(x) + 0.2 : P.keeperDiveM), y: go === side ? Math.min(y, 1.9) : 0.8 }, at: Math.max(0.08, T * 0.4) };
  g.phase = "run"; g.t = 0;
  return true;
}
/** Tirarse a un lado (−1 o 1): vale desde que el otro arranca. Si es el lado de la bola, las manos la buscan solas. */
export function dive(g, side) {
  if (g.turn !== 1 || (g.phase !== "run" && g.phase !== "fly") || g.keeper.dive) return;
  const s = g.shot, right = Math.sign(s.x) === Math.sign(side) && onGoal(s);
  g.keeper.dive = right ? { x: clamp(s.x, -P.keeperDiveM, P.keeperDiveM), y: s.y } : { x: Math.sign(side) * P.keep.sideM, y: 1 };
}

const onGoal = (s) => Math.abs(s.x) < HW - P.ballR * 0.5 && s.y < P.goalHM - P.ballR * 0.5;
/** Dónde tiene las manos el portero, tirado `k` del camino. */
export const hands = (K) => (K.dive ? { x: K.dive.x * K.k, y: 1.05 + (K.dive.y - 1.05) * K.k } : { x: K.x, y: 1.05 });

function settle(g) {
  const s = g.shot, h = hands(g.keeper), on = onGoal(s);
  const saved = on && Math.hypot(s.x - h.x, s.y - h.y) < (g.turn === 1 ? P.keep.reachM : P.keeperReachM);
  g.outcome = saved ? "save" : on ? "goal" : "out";
  g.kicks[g.turn].push(g.outcome === "goal");
  g.events.push({ type: g.outcome, turn: g.turn });
  g.phase = "result"; g.t = 0;
}

export function stepShootout(g, dt) {
  g.t += dt;
  const K = g.keeper, b = g.ball, s = g.shot;
  if (K.dive) K.k = Math.min(1, K.k + dt * (g.turn === 1 ? P.keep.ms : P.keeperMS) / Math.max(1.6, Math.hypot(K.dive.x, K.dive.y - 1.05)));
  else { K.sway += dt; K.x = Math.sin(K.sway * 2.1) * (g.turn === 0 ? 0.35 : 0.12); }
  if (g.phase === "aim") { if (g.charging) g.power = Math.min(1, g.power + dt * P.powerPerS); return; }
  if (g.phase === "ready") {
    if (g.t < 1.2) return;
    const wide = g.rng() > P.rivalOnTarget, side = g.rng() < 0.5 ? -1 : 1;
    g.shot = { x: side * (wide ? HW + 0.5 : HW * (P.keep.fromK + g.rng() * (0.9 - P.keep.fromK))), y: 0.25 + g.rng() * 1.95, T: P.rivalFlightS, x0: 0, z0: P.spotM };
    g.events.push({ type: "whistle" });
    g.phase = "run"; g.t = 0;
    return;
  }
  if (g.phase === "run") {
    const k = Math.min(1, g.t / P.runS);
    g.shooter.z = P.spotM + 2.6 - k * 2.25; g.shooter.x = -1.1 + k * 0.88;
    if (k === 1) { g.phase = "fly"; g.t = 0; g.events.push({ type: "kick" }); }
    return;
  }
  if (g.phase === "fly") {
    const k = Math.min(1, g.t / s.T);
    if (s.dive && !K.dive && g.t >= s.at) K.dive = s.dive;
    b.x = s.x * k; b.z = P.spotM * (1 - k);
    const t = k * s.T, vy = (s.y - P.ballR + G * s.T * s.T / 2) / s.T;
    b.y = Math.max(P.ballR, P.ballR + vy * t - G * t * t / 2);
    b.roll += dt * 26;
    if (k === 1) settle(g);
    return;
  }
  if (g.phase === "result") {
    // a la red y al suelo, rechazada, o de largo
    if (g.outcome === "goal") b.z = Math.max(-1.5, b.z - dt * 9);
    else if (g.outcome === "save") { b.z += dt * 4; b.x += Math.sign(b.x || 1) * dt * 2; }
    else b.z -= dt * 11;
    b.y = Math.max(P.ballR, b.y - dt * (g.outcome === "goal" && b.z > -1.5 ? 0.5 : 4));
    if (g.t < P.resultS) return;
    g.winner = shootoutWinner(g.kicks, P.kicks);
    if (g.winner >= 0) { g.phase = "over"; g.t = 0; g.events.push({ type: "over", winner: g.winner }); return; }
    g.turn = 1 - g.turn;
    start(g);
  }
}

/** Las monedas de la tanda. */
export const prize = (g) => g.kicks[0].filter(Boolean).length * P.goal + (g.winner === 0 ? P.win : 0);
