// node --test tools/test-couples.mjs — LAS PAREJAS QUE BAILAN (`src/game/couples.js`): las manos agarradas son el mismo punto para los dos,
// nadie salta de un cuadro a otro, y cada vuelta le toca primero a uno y después al otro.
import { test } from "node:test";
import assert from "node:assert/strict";
import { comeTogether, coupleAt, figureOf } from "../src/game/couples.js";
import { followRhythm } from "../src/game/rave.js";
import SIM from "../src/content/simulation.json" with { type: "json" };

const C = SIM.newYearShow.party.couples, D = { x: 0, y: 0, ang: 0.4, k: 0.3 };
const world = (p, [f, up, r]) => [p.x + f * Math.cos(p.ang) - r * Math.sin(p.ang), p.y + f * Math.sin(p.ang) + r * Math.cos(p.ang), up];
const gap = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]));

test("Las manos agarradas se encuentran, y sólo se sueltan para la vuelta", () => {
  for (let n = 0; n < 16 * 30; n += 0.25) {
    const [a, b] = coupleAt(D, n, C, 1), one = gap(world(a, a.reach.R), world(b, b.reach.L)), two = gap(world(a, a.reach.L), world(b, b.reach.R));
    if (figureOf(Math.floor(n / 16), D.k, C).move !== "vueltas" || n % 16 > 8) assert.ok(Math.max(one, two) < 1e-6, `tiempo ${n}: se soltaron`);
  }
});

test("Nadie salta, tampoco entre frases, y de frente cuando no giran", () => {
  const turn = (a) => Math.abs(Math.atan2(Math.sin(a), Math.cos(a)));
  for (let n = 0; n < 16 * 30; n += 0.05) {
    const was = coupleAt(D, n, C, 1), now = coupleAt(D, n + 0.05, C, 1);
    for (const i of [0, 1]) {
      assert.ok(Math.hypot(now[i].x - was[i].x, now[i].y - was[i].y) < 0.06 && turn(now[i].ang - was[i].ang) < 0.35, `tiempo ${n}`);
      for (const h of ["R", "L"]) assert.ok(gap(was[i].reach[h], now[i].reach[h]) < 0.25, `tiempo ${n}, mano ${h}`);
    }
    if (n % 16 > 8.2) assert.ok(turn(was[0].ang - was[1].ang - Math.PI) < 1e-6);
  }
});

test("Las figuras salen todas, y nunca dos seguidas", () => {
  const seen = new Set();
  for (let f = 0; f < 60; f++) { const a = figureOf(f, D.k, C).move; seen.add(a); if (a !== "base") assert.equal(figureOf(f + 1, D.k, C).move, "base"); }
  assert.deepEqual([...seen].sort(), ["base", "juntos", "vueltas"]);
});

test("Al cambiar la canción se cambia de paso al terminar la frase, sin brincar de sitio", () => {
  const R = SIM.newYearShow.djParty.rhythms, names = Object.keys(R), B = {}; let was = null; const seen = new Set();
  for (let n = 0; n < 16 * 24; n += 0.05) {
    const f = Math.floor(n / 16), before = B.now; followRhythm(B, names[Math.floor((n + 7) / 48) % names.length], f);
    if (before && B.now !== before) assert.ok(n % 16 < 0.06, `cambió en el tiempo ${n}`);
    const now = coupleAt(D, n, C, 1, R[B.now], B.since === f ? R[B.was] : R[B.now]);
    for (const q of now) seen.add(q.dance);
    if (was) for (const i of [0, 1]) assert.ok(Math.hypot(now[i].x - was[i].x, now[i].y - was[i].y) < 0.07, `tiempo ${n}: brincó`);
    assert.equal(!!now[0].reach.R, !R[B.now].apart); was = now;
  }
  assert.equal(seen.size, names.length * 2);
});

test("Se agarran en cualquier momento de la canción sin brincar ni pasar uno por encima del otro", () => {
  const R = SIM.newYearShow.djParty.rhythms, dt = 1 / 40, h = C.apartM / 2;
  for (const name of Object.keys(R)) for (let at = 0; at < 16 * 8; at += 1.7) {
    const P = { ...D, since: Math.floor(at / 16) }, from = [-1, 1].map((s) => [h * s * Math.cos(D.ang), h * s * Math.sin(D.ang), D.ang + (s > 0 ? Math.PI : 0) + 0.3 * s]);
    let was = from.map(([x, y, ang]) => ({ x, y, ang }));
    for (let s = dt; s < 9; s += dt) {
      const now = coupleAt(P, at + s * 2, C, 1, R[name]).map((q, i) => comeTogether(from[i], q, s, C));
      for (const i of [0, 1]) assert.ok(Math.hypot(now[i].x - was[i].x, now[i].y - was[i].y) < 0.07, `${name}, desde el tiempo ${at}, a los ${s.toFixed(2)} s`);
      assert.ok(Math.hypot(now[0].x - now[1].x, now[0].y - now[1].y) > C.apartM * 0.9, `${name}, desde el tiempo ${at}: uno encima del otro`); was = now;
    }
  }
});
