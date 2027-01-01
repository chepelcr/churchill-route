// node --test tools/test-crowd.mjs — LA GENTE NO SE ENCIMA (`src/game/crowd.js`).
import { test } from "node:test";
import assert from "node:assert/strict";
import { keepApart } from "../src/game/crowd.js";
import SIM from "../src/content/simulation.json" with { type: "json" };

const ppm = 3.125, gap = SIM.personalSpace.personalM;
const closest = people => {
  let d = Infinity;
  for (let i = 0; i < people.length; i++) for (let j = i + 1; j < people.length; j++) {
    d = Math.min(d, Math.hypot(people[i].x - people[j].x, people[i].y - people[j].y) / ppm);
  }
  return d;
};

test("Un montón en el mismo punto se reparte hasta su espacio", () => {
  const heap = Array.from({ length: 12 }, (_, i) => ({ x: 100, y: 100, ang: i, seed: i + 1 }));
  for (let f = 0; f < 120; f++) keepApart(heap, ppm, () => "move", () => true, () => false);
  assert.ok(closest(heap) >= gap - 1e-6, `quedaron a ${closest(heap)} m`);
});

test("Dos que vienen de frente por un sendero se pasan sin atravesarse", () => {
  const a = { x: 0, y: 0, ang: 0, seed: 1 }, b = { x: 30, y: 0.2, ang: Math.PI, seed: 2 };
  const free = (pe, x, y) => Math.abs(y) < 2 * ppm;
  let near = Infinity;
  for (let f = 0; f < 600; f++) {
    for (const p of [a, b]) p.x += Math.cos(p.ang) * 1.2 * ppm / 60;
    keepApart([a, b], ppm, () => "move", free);
    near = Math.min(near, closest([a, b]));
    assert.ok(free(a, a.x, a.y) && free(b, b.x, b.y), "se salió del sendero");
  }
  assert.ok(a.x > b.x, "no se cruzaron: se quedaron empujándose");
  assert.ok(near > gap * 0.9, `se encimaron a ${near} m`);
});

test("Quien va atado a su calle o está parado no se mueve; el otro se corre todo", () => {
  const fixed = { x: 50, y: 50, ang: 0, seed: 1 }, loose = { x: 50.5, y: 50, ang: 0, seed: 2 };
  keepApart([fixed, loose], ppm, pe => pe === fixed ? "fixed" : "move", () => true, () => false);
  assert.deepEqual([fixed.x, fixed.y], [50, 50]);
  assert.ok(Math.abs(closest([fixed, loose]) - gap) < 1e-9);
});

test("Nadie se corre a un suelo que no es suyo, y una pareja que pasea no se separa", () => {
  const wall = { x: 0, y: 0, ang: 0, seed: 1 }, other = { x: 0.5, y: 0, ang: 0, seed: 2 };
  keepApart([wall, other], ppm, () => "move", (pe, x) => pe !== wall || x === 0, () => false);
  assert.equal(wall.x, 0, "se corrió fuera de su piso");
  const lead = { x: 10, y: 10, ang: 0, seed: 3 }, partner = { x: 10.6, y: 10, ang: 0, seed: 4, stroll: { leader: lead } };
  partner.stroll.leader = lead;
  keepApart([lead, partner], ppm, () => "move", () => true, () => false);
  assert.deepEqual([lead.x, partner.x], [10, 10.6]);
});

test("Los que celebran el Año Nuevo quedan bien repartidos", async () => {
  const { spreadSpots } = await import("../src/game/rave.js"), side = 30 * ppm, apart = 1.5 * ppm, hole = (x, y) => Math.hypot(x - side / 2, y - side / 2) > 5 * ppm;
  const spots = spreadSpots([0, 0, side, side], 40, apart, hole, { pairs: 0.24, seed: 1 });
  assert.equal(spots.length, 40); assert.ok(closest(spots) * ppm >= apart - 1e-6); assert.ok(spots.every((s) => hole(s.x, s.y)));
  // en cada cuarto de la caja hay gente: nadie amontonado en una esquina
  const quarter = [0, 0, 0, 0]; for (const s of spots) quarter[(s.x > side / 2) + 2 * (s.y > side / 2)]++;
  assert.ok(Math.min(...quarter) >= 6, `por cuartos: ${quarter}`);
});
