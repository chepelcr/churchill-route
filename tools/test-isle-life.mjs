// node --test tools/test-isle-life.mjs — POR LOS SENDEROS DE LA ISLA SE CABE DE FRENTE, y en silla de ruedas también (`src/game/isleLife.js`).
import "./lib/viteish.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
const { advanceIsle, arrive, closeIsle, isleCrowd, net } = await import("../src/game/isleLife.js");
const { fromIsle, isleLevel, toIsle } = await import("../src/game/isleWalk.js");
const { floorAt } = await import("../src/game/feriaTrip.js");
const { WORLD2D: W } = await import("../src/world2d/index.js");
const SIM = (await import("../src/content/simulation.json", { with: { type: "json" } })).default;
const K = SIM.feriaLife.isle, N = net(), ppm = W.meta?.pxPerMeter || 3.125;

const person = (e, i, k, chair, v = 1.5) => { const q = e.rows[i], [x, y] = fromIsle(q.p[0], q.p[1]); const pe = { x, y, foot: isleLevel() + q.p[2] - floorAt(x, y), ang: 0, ph: 0, k, v, _avatar: { wheelchair: { enabled: chair } } }; arrive(pe, () => 0.4); return pe; };
const put = (pe, e, dir, i) => { const T = pe.trek, q = e.rows[i], s = T.lane * dir; Object.assign(T, { e, dir, to: dir > 0 ? e.b : e.a, i, left: 99, u: q.p[0] + q.s[0] * s, v: q.p[1] + q.s[1] * s, z: q.p[2], h: q.p[2], since: 0, wait: 0 }); };
const gap = (a, b) => Math.hypot(a.x - b.x, a.y - b.y) / ppm;
const ramps = N.edges.filter((e) => !K.stairs.includes(e.id) && !K.oneWay.includes(e.id) && e.rows.length > 50);

test("dos sillas de ruedas de frente se pasan en cualquier sendero, sin tocarse ni quedarse pegadas", () => {
  assert.ok(ramps.length > 12);
  for (const e of ramps) {
    closeIsle(); const m = e.rows.length >> 1, a = person(e, m - 20, 0.5, true), b = person(e, m + 20, 0.5, true); put(a, e, 1, m - 20); put(b, e, -1, m + 20);
    let near = 9, t = 0; while (t < 40 && !(a.trek.i > m + 12 && b.trek.i < m - 12 && a.trek.e === e && b.trek.e === e)) { advanceIsle(1 / 30, () => 0.9, () => {}); near = Math.min(near, gap(a, b)); t += 1 / 30; }
    assert.ok(t < 40, `en ${e.id} no se pasan`); assert.ok(near > 0.95, `en ${e.id} pasan a ${near.toFixed(2)} m`);
  }
});

test("a quien está parado se le da la vuelta, aunque venga otra silla de frente", () => {
  for (const e of ramps) {
    closeIsle(); const m = e.rows.length >> 1, a = person(e, m - 12, 0.5, true), b = person(e, m + 12, 0.5, true), c = person(e, m, 0.9, false); put(a, e, 1, m - 12); put(b, e, -1, m + 12); put(c, e, 1, m); c.trek.wait = 60; c.trek.look = 0;
    let near = 9, t = 0; while (t < 40 && !(a.trek.i > m + 8 && b.trek.i < m - 8)) { advanceIsle(1 / 30, () => 0.9, () => {}); near = Math.min(near, gap(a, b), t > 0.7 ? Math.min(gap(a, c), gap(b, c)) : 9); t += 1 / 30; if (a.trek.e !== e || b.trek.e !== e) break; }
    assert.ok(t < 40, `en ${e.id} se traban`); assert.ok(near > 0.65, `en ${e.id} pasan a ${near.toFixed(2)} m`);
  }
});

test("quien va en silla anda diez minutos por la isla sin agarrar las gradas, y sube y baja de verdad", () => {
  closeIsle(); let seed = 7; const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647, all = [0, 1, 2, 3, 4, 5].map((n) => person(ramps[n * 2 % ramps.length], 10, n / 6, true, 1.9)); let low = 99, high = -99;
  for (let f = 0; f < 600 * 12; f++) { advanceIsle(1 / 12, rand, () => {}); for (const pe of all) { assert.ok(!K.stairs.includes(pe.trek.e.id), "agarró las gradas"); low = Math.min(low, pe.trek.h); high = Math.max(high, pe.trek.h); } }
  assert.equal(isleCrowd().length, 6); assert.ok(high - low > 12, `sólo anduvieron entre ${low.toFixed(1)} y ${high.toFixed(1)}`); void toIsle;
});
