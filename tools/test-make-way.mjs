// node --test tools/test-make-way.mjs — LA GENTE TE ABRE PASO (`src/game/makeWay.js`): nadie te encierra, nadie se queda parado enfrente
// esperando a que te quités, nadie te pasa por encima, y cada quien vuelve a lo suyo.
import { test } from "node:test";
import assert from "node:assert/strict";
import { bodyRoom, makeWay, pushing, takeBack } from "../src/game/makeWay.js";
import SIM from "../src/content/simulation.json" with { type: "json" };

const ppm = 3.125, Y = SIM.personalSpace.you, DT = 1 / 60, { hypot, cos, sin, PI } = Math, SLIDES = [0, PI / 6, -PI / 6, PI / 3, -PI / 3];
const away = (a, b) => hypot(a.x - b.x, a.y - b.y) / ppm;
const person = (x, y, more = {}) => ({ x: x * ppm, y: y * ppm, ang: 0, v: 1.4, ...more });
/** Vos, con el mismo paso de `parkWalk.js`: derecho o deslizándote, contra el cuerpo de la gente. `go`: hacia dónde y a cuánto (m/s). */
function stepYou(me, people, go, speed, chair, wall = () => true) {
  const d = speed * DT, room = bodyRoom(me, chair) * ppm, free = (x, y) => wall(x / ppm, y / ppm) && !people.some((p) => { const q = hypot(p.x - x, p.y - y); return q < room && q <= hypot(p.x - me.x, p.y - me.y); });
  const was = [me.x, me.y]; Object.assign(me, { vx: cos(go) * speed * ppm, vy: sin(go) * speed * ppm, chair });
  for (const a of SLIDES) { const k = cos(a), x = me.x + cos(go + a) * k * d * ppm, y = me.y + sin(go + a) * k * d * ppm; if (speed && free(x, y)) { me.x = x; me.y = y; break; } }
  pushing(me, d, hypot(me.x - was[0], me.y - was[1]) / ppm, DT);
}
/** Un cuadro: vos, lo de cada quien (`live`) y el paso que te abren. */
function frame(me, people, { go = 0, speed = 0, chair = false, live = () => {}, free, wall } = {}) {
  stepYou(me, people, go, speed, chair, wall); takeBack(people, me, ppm); for (const p of people) live(p); makeWay(people, me, DT, ppm, { free });
}
const walkOn = (p) => { p.x += cos(p.ang) * p.v * ppm * DT; p.y += sin(p.ang) * p.v * ppm * DT; };

for (const chair of [false, true]) test(`rodeado de gente que baila, salís hacia donde querás${chair ? " en silla" : ""}`, () => {
  for (let k = 0; k < 24; k++) for (const ring of [1, 1.3]) {
    const me = { x: 0, y: 0 }, n = Math.round(2 * PI * ring / 0.8), people = Array.from({ length: n * 2 }, (_, i) => { const a = i / n * 2 * PI, r = i < n ? ring : ring + 0.95; return person(cos(a) * r, sin(a) * r, { ang: a + PI, still: true, rave: {} }); });
    let t = 0, least = 9; for (; t < 3 && hypot(me.x, me.y) < 3.2 * ppm; t += DT) { frame(me, people, { go: k / 24 * 2 * PI, speed: chair ? 2.2 : 3.2, chair }); least = Math.min(least, ...people.map((p) => away(p, me))); }
    assert.ok(t < 2.6, `a los ${t.toFixed(1)} s seguís adentro, saliendo a ${k * 15}°`);
    assert.ok(least > 0.29, `le pasaste por encima a alguien (${least.toFixed(2)} m)`);
  }
});

test("quien viene de frente te rodea sin detenerse, aunque estés quieto en la mitad", () => {
  for (const off of [-0.6, -0.1, 0, 0.1, 0.6]) {
    const me = { x: 0, y: 0 }, p = person(-7, off), from = p.x; let least = 9, last = p.y, side = 0, turn = 0;
    for (let f = 0; f < 600; f++) { const a = p.ang; frame(me, [p], { live: walkOn }); least = Math.min(least, away(p, me)); side = Math.max(side, Math.abs(p.y - last) / ppm / DT); turn = Math.max(turn, Math.abs(p.ang - a)); last = p.y; }
    assert.ok(Math.abs(p.x - from - 1.4 * ppm * 10) < 1e-6, "se atrasó: se quedó esperando");
    assert.ok(least > Y.clearM * 0.86, `pasó a ${least.toFixed(2)} m`); assert.ok(side < 2, `se corrió de golpe, a ${side.toFixed(1)} m/s`); assert.ok(turn < 0.12, "volteó de golpe");
    assert.ok(Math.abs(p.y / ppm - off) < 0.02 && Math.abs(p.ang) < 0.02, "no volvió a su camino");
  }
});

test("a quien está en lo suyo lo apartás caminando, y vuelve a su lugar", () => {
  const me = { x: -4 * ppm, y: 0.1 * ppm }, people = [person(0, 0, { still: true }), person(0, 1, { still: true }), person(0, -1, { still: true })], home = people.map((p) => [p.x, p.y]);
  let least = 9; for (let f = 0; f < 200; f++) { frame(me, people, { go: 0, speed: 3.2 }); least = Math.min(least, ...people.map((p) => away(p, me))); for (const a of people) for (const b of people) if (a !== b) assert.ok(away(a, b) > 0.55, `se encimaron: ${away(a, b).toFixed(2)} m`); }
  assert.ok(me.x > 6 * ppm, `no pasaste: ibas por ${(me.x / ppm).toFixed(1)} m`); assert.ok(least > 0.5, `les pasaste por encima (${least.toFixed(2)} m)`);
  for (let f = 0; f < 240; f++) frame(me, people); people.forEach((p, i) => assert.ok(hypot(p.x - home[i][0], p.y - home[i][1]) < 1e-6 && !p.give, "no volvió a su lugar"));
});

test("si te parás en su lugar, se queda a tu lado; y nadie tiembla", () => {
  const me = { x: 0, y: 0 }, p = person(0.1, 0.05, { still: true }); let last = null, shake = 0;
  for (let f = 0; f < 240; f++) { frame(me, [p]); if (f > 120) shake = Math.max(shake, hypot(p.x - last[0], p.y - last[1]) / ppm); last = [p.x, p.y]; }
  assert.ok(away(p, me) > Y.clearM - 0.03, `quedó a ${away(p, me).toFixed(2)} m`); assert.ok(shake < 1e-3, "tiembla");
});

test("nadie se sale de su suelo por darte campo; sin por dónde, espera, y vos igual pasás", () => {
  // una pasarela de 1,1 m: no caben dos de lado
  const lane = (pe, x, y) => Math.abs(y / ppm) < 0.55, me = { x: 0, y: 0 }, p = person(-5, 0);
  for (let f = 0; f < 400; f++) { frame(me, [p], { live: walkOn, free: lane }); assert.ok(lane(p, p.x, p.y), "se salió de la pasarela"); assert.ok(away(p, me) > 0.45, "te pasó por encima"); }
  let t = 0; for (; t < 3 && me.x > -2.5 * ppm; t += DT) frame(me, [p], { go: PI, speed: 3.2, live: walkOn, free: lane, wall: (x, y) => Math.abs(y) < 0.55 });
  assert.ok(t < 2, "quedaste trabado en la pasarela");
  // contra una pared se corre para el otro lado
  const wall = (pe, x, y) => y / ppm < 0.3, you = { x: 0, y: 0 }, q = person(-6, 0.1); let least = 9;
  for (let f = 0; f < 600; f++) { frame(you, [q], { live: walkOn, free: wall }); assert.ok(wall(q, q.x, q.y)); least = Math.min(least, away(q, you)); } assert.ok(least > 0.7 && q.x > 6 * ppm, `pasó a ${least.toFixed(2)} m`);
});

test("una pareja que baila se corre junta", () => {
  const D = {}, me = { x: -3 * ppm, y: 0.05 * ppm }, two = [-0.5, 0.5].map((y) => person(0, y, { still: true, pair: D }));
  for (let f = 0; f < 150; f++) { frame(me, two, { go: 0, speed: 3.2 }); assert.ok(Math.abs(away(...two) - 1) < 1e-6, "se soltaron"); }
  assert.ok(me.x > 4 * ppm);
});

test("quien no se puede correr —montado, en una grada— no se mueve, y al alejarte no queda nada puesto", () => {
  const me = { x: 0, y: 0 }, p = person(0.5, 0, { rider: {} }), q = person(0.4, 0.4, { still: true });
  for (let f = 0; f < 60; f++) { takeBack([p, q], me, ppm); makeWay([p, q], { ...me, vx: 0, vy: 0 }, DT, ppm, { gives: (o) => !o.rider }); }
  assert.deepEqual([p.x, p.y], [0.5 * ppm, 0]); assert.ok(away(q, me) > 0.9);
  for (let f = 0; f < 200; f++) { takeBack([p, q], null, ppm); makeWay([p, q], null, DT, ppm); } assert.ok(hypot(q.x - 0.4 * ppm, q.y - 0.4 * ppm) < 1e-6 && !q.give);
});
