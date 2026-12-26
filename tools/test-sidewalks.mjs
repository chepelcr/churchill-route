// node --test tools/test-sidewalks.mjs — la gente va por las aceras, cruza en las esquinas y respeta el semáforo (`src/game/sidewalks.js`, `signals.js`).
import { test } from "node:test";
import assert from "node:assert/strict";
import { clearToCross, makeSidewalks, roadAt } from "../src/game/sidewalks.js";
import { makeSignals } from "../src/game/signals.js";

const road = (cls, w, ...pts) => { const cum = [0]; for (let i = 2; i < pts.length; i += 2) cum.push(cum.at(-1) + Math.hypot(pts[i] - pts[i - 2], pts[i + 1] - pts[i - 1])); return { cls, w, pts, cum, len: cum.at(-1) }; };
// tres calles por tres avenidas, un poco torcidas como las del puerto; una es de cuatro tramos y otra no se parte
const P = (i, j) => [i * 260 + j * 24, j * 240 - i * 20], list = [];
for (let i = 0; i < 3; i++) list.push(road("residential", 41, ...[0, 1, 2].flatMap((j) => P(i, j))));
for (let j = 0; j < 3; j++) for (let i = 0; i < 2; i++) list.push(road("secondary", 60, ...P(i, j), ...P(i + 1, j)));
const offOf = (r) => r.w / 2 + 12, onRoad = (x, y) => list.some((r) => { for (let i = 0; i + 3 < r.pts.length; i += 2) { const dx = r.pts[i + 2] - r.pts[i], dy = r.pts[i + 3] - r.pts[i + 1], u = Math.max(0, Math.min(1, ((x - r.pts[i]) * dx + (y - r.pts[i + 1]) * dy) / (dx * dx + dy * dy))); if (Math.hypot(r.pts[i] + dx * u - x, r.pts[i + 1] + dy * u - y) < r.w / 2) return true; } return false; });
const S = makeSidewalks({ offOf, roads: () => list, walk: (x, y) => !onRoad(x, y) });

test("cada esquina tiene sus brazos y un cuadro de acera entre cada dos", () => {
  const c = S.cornerAt(...P(1, 1)); assert.equal(c.arms.length, 4);
  for (const g of c.gaps) assert.ok(g.ok, "un cuadro cayó en la calzada");
  assert.equal(S.cornerAt(...P(1, 0)).arms.length, 3); assert.equal(S.stops(list[0]).length, 3);
});
test("se camina siempre por la acera; la calle sólo se pisa cruzando un brazo de esquina a esquina", () => {
  let turns = 0, crossed = 0, seed = 7; const dice = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  for (let k = 0; k < 40; k++) {
    let r = list[k % list.length], s = r.len / 3, dir = k % 2 ? 1 : -1, side = k % 4 < 2 ? 1 : -1, aim = P(dice() * 2, dice() * 2);
    const q0 = roadAt(r, s); if (onRoad(q0.x - Math.sin(q0.ang) * side * offOf(r), q0.y + Math.cos(q0.ang) * side * offOf(r))) continue;
    for (let n = 0; n < 12; n++) {
      const N = S.ahead(r, s, dir); if (!N) break;
      const gap = S.gapOf(N.c, N.i, side), end = N.s - dir * S.reach(N.c, N.i, gap);
      for (let t = 0; t <= 1; t += 0.1) { const q = roadAt(r, s + (end - s) * t); assert.ok(!onRoad(q.x - Math.sin(q.ang) * side * (offOf(r) + 1), q.y + Math.cos(q.ang) * side * (offOf(r) + 1)), "caminando por la calzada"); }
      if (dice() < 0.4) aim = P(dice() * 2, dice() * 2);
      const w = S.choose(N.c, N.i, side, aim, dice); if (!w) break; turns++;
      if (w.cross != null) { crossed++; assert.ok(Math.abs(w.to - w.from) === 1 || Math.abs(w.to - w.from) === N.c.gaps.length - 1, "se cruza al cuadro vecino"); }
      ({ road: r, s, dir, side } = w);
    }
  }
  assert.ok(turns > 100 && crossed > 20 && crossed < turns, `${turns} esquinas, ${crossed} cruces`);
});
test("no se cruza con un carro llegando, y sí con uno parado o lejos", () => {
  const A = [0, -30], B = [0, 30], K = { leadS: 1.5, bodyPx: 2 }, car = (o) => [{ x: -90, y: 10, ang: 0, v: 60, go: 1, w: 26, h: 17, ...o }];
  assert.equal(clearToCross(A, B, car(), K), false); assert.equal(clearToCross(A, B, car({ go: 0, x: -30 }), K), true); assert.equal(clearToCross(A, B, car({ x: -200 }), K), true);
  assert.equal(clearToCross(A, B, car({ x: -13 - 1.4 * 3.125, go: 0 }), K), true, 'el que ya le paró no lo detiene');
  assert.equal(clearToCross(A, B, car({ ang: Math.PI }), K), true); assert.equal(clearToCross(A, B, car({ x: -5, go: 0 }), { ...K, mind: false }), false);
});
test("el semáforo nunca da paso a las dos calles, ni a la gente con la suya en verde", () => {
  const c = S.cornerAt(...P(1, 1)), K = { greenS: 14, amberS: 3, clearS: 1.5 }, post = { x: c.x + 30, y: c.y + 30, ang: c.arms[0].ang }, G = makeSignals(K, [post], () => c), seen = new Set();
  const car = (a) => ({ x: c.x - Math.cos(a) * 120, y: c.y - Math.sin(a) * 120, ang: a, v: 60 });
  for (let t = 0; t < 80; t += 0.25) {
    G.advance(0.25); seen.add(G.lensOf(post));
    const main = G.stopAt(car(c.arms[0].ang + Math.PI), 200), side = G.stopAt(car(c.arms[1].ang + Math.PI), 200);
    assert.ok(main < Infinity || side < Infinity, "las dos calles con paso");
    if (G.walkS(c, c.arms[0].ang) > 0) assert.ok(main < Infinity, "la gente cruza con los carros en verde");
  }
  assert.deepEqual([...seen].sort(), [0, 1, 2]);
});
