// EL TRAMPOLÍN: más carga, más alto; sin hacer nada se apaga; y las volteretas caen de pie.
import assert from "node:assert/strict";
import { test } from "node:test";
import fs from "node:fs";
import { feelAt, landsIn, mindOf, newJumper, stepJumper } from "../src/game/bounce.js";
const J = JSON.parse(fs.readFileSync(new URL("../src/assets/materials.json", import.meta.url))).punta.faro.play.trampoline, K = { ...J.bounce, matR: J.rM - J.padM, netR: J.rM - J.bounce.bodyRM }, dt = 1 / 60;
function hop(holdS, flip = () => 0, B = newJumper()) {
  let top = 0, low = 0, events = [];
  for (let t = 0; t < holdS; t += dt) { stepJumper(B, { press: true }, K, dt); low = Math.min(low, B.z); }
  for (let i = 0; i < 400; i++) { const e = stepJumper(B, { press: false, flip: flip(B) }, K, dt); events.push(...e); top = Math.max(top, B.z); low = Math.min(low, B.z); if (e.some((q) => q.kind !== "launch")) break; }
  return { top, low, events, B };
}
test("entre más se presiona, más alto se sale", () => {
  const h = [0.15, 0.4, 0.8, 1.2].map((s) => hop(s).top); for (let i = 1; i < h.length; i++) assert.ok(h[i] > h[i - 1] + 0.3, h.join()); assert.ok(h[3] > 3);
});
test("cargando en cada caída se llega más alto, con tope, y la lona nunca toca el suelo", () => {
  let B = newJumper(), last = 0; for (let i = 0; i < 8; i++) { const r = hop(1.2, undefined, B); last = r.top; assert.ok(r.low > -K.deepM, `${r.low}`); assert.ok(r.top <= K.topM + 0.05); } assert.ok(last > K.topM * 0.9, `${last}`);
});
test("sin presionar se va apagando", () => {
  const { B } = hop(1.2); let n = 0; for (let i = 0; i < 60 * 25 && B.phase !== "rest"; i++) n += stepJumper(B, {}, K, dt).filter((e) => e.kind === "launch").length; assert.equal(B.phase, "rest"); assert.ok(n >= 3 && n < 15, `${n}`);
});
test("una voltereta que se suelta a tiempo cae de pie; una que no se suelta puede caerse", () => {
  for (const s of [1, -1]) { const r = hop(1.2, (B) => (Math.abs(B.lean) < 4 ? s : 0)), land = r.events.find((e) => e.kind === "land"); assert.ok(land?.clean && land.flips === 1, JSON.stringify(r.events)); }
  let falls = 0; for (let i = 0; i < 12; i++) falls += hop(0.5 + i * 0.06, () => 1).events.some((e) => e.kind === "fall") ? 1 : 0; assert.ok(falls > 0 && falls < 12, `${falls}`);
});
test("agarrarle el tiempo al fondo conserva el impulso; quedarse abajo lo pierde", () => {
  // cae de 3 m, dobla las rodillas en el último tramo y suelta en el fondo, o se queda agachado
  const next = (late) => { const B = Object.assign(newJumper(), { phase: "air", z: 3, v: 0, H: 3 }); let down = 0; for (let i = 0; i < 400; i++) { const low = B.phase === "held"; down += low ? dt : 0; const e = stepJumper(B, { press: B.phase === "sink" || (low && down < late) || (B.phase === "air" && B.v < 0 && B.z < 0.6) }, K, dt).find((q) => q.kind === "launch"); if (e) return e.H; } };
  assert.ok(next(0.03) > 3, `${next(0.03)}`); const B = Object.assign(newJumper(), { phase: "air", z: 3, v: 0, H: 3 }); let flat = 0; for (let i = 0; i < 400 && !flat; i++) flat = stepJumper(B, {}, K, dt).find((q) => q.kind === "launch")?.H || 0;
  assert.ok(next(0.03) > flat + 0.8, `${next(0.03)} ${flat}`);
});
test("el centro devuelve más que la orilla, y en el colchón no se brinca", () => {
  const r = [0, 0.5, 0.95].map((k) => hop(0.8, undefined, newJumper(K.matR * k, 0)).top); assert.ok(r[0] > r[1] && r[1] > r[2] + 0.5, r.join());
  assert.ok(feelAt(K.matR + 0.1, 0, K).pad); const B = newJumper((K.matR + K.netR) / 2, 0); for (let i = 0; i < 200; i++) stepJumper(B, { press: i < 80 }, K, dt); assert.equal(B.phase, "rest"); assert.ok(B.z > 0);
  const F = Object.assign(newJumper((K.matR + K.netR) / 2, 0), { phase: "air", z: 3, v: 0, H: 3 }); let e; for (let i = 0; i < 200 && !e; i++) e = stepJumper(F, {}, K, dt)[0]; assert.ok(e.pad); assert.equal(F.H, 0);
});
test("en el aire uno se corre, y la red no deja salir", () => {
  const B = newJumper(); for (let n = 0; n < 60 * 20; n++) { stepJumper(B, { press: B.phase !== "air" && B.charge < 0.6, move: [1, 0] }, K, dt); assert.ok(Math.hypot(B.u, B.v2) <= K.netR + 1e-6); } assert.ok(B.u > 3, `${B.u}`);
});
test("quienes brincan solos no paran, no se caen y dan volteretas", () => {
  for (let seed = 0; seed < 5; seed++) { const B = newJumper(), M = {}; let hops = 0, flips = 0, falls = 0; for (let i = 0; i < 60 * 90; i++) for (const e of stepJumper(B, mindOf(M, B, seed, K, dt), K, dt)) { hops += e.kind === "launch"; flips += e.flips || 0; falls += e.kind === "fall"; } assert.ok(hops > 20, `${hops}`); assert.ok(flips > 0); assert.equal(falls, 0); }
});
test("landsIn dice cuándo cae", () => { const B = Object.assign(newJumper(), { phase: "air", z: 2, v: 0 }); assert.ok(Math.abs(landsIn(B, K) - Math.sqrt(4 / K.gravity)) < 1e-9); });
