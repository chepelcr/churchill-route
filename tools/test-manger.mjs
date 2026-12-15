import { test } from "node:test";
import assert from "node:assert/strict";
import { NATIVITY, nativityBlocked } from "../src/domain/nativity.js";
import { manger } from "../src/render/c2d/manger.js";
import { meshRig } from "../src/render/three/rigMesh.js";

const crib = NATIVITY.figures.find(f => f.role === "nino");
const child = { skin: "#edb585", swaddle: "#eae6d8", halo: "#ffda93" };

function build(infant) {
  const solid = [], lit = [];
  const collect = (dest) => ({
    triangle(a, b, c, ink) {
      assert.match(ink, /^#[0-9a-f]{6}$/i);
      for (const point of [a, b, c]) assert.ok(point.every(Number.isFinite));
      dest.push({ ink, points: [a, b, c] });
    },
  });
  const rig = meshRig(collect(solid), 0, 0, 0, 1, 0, null, { emissive: collect(lit) });
  manger(rig, crib, 0, infant);
  rig.flush();
  return { solid, lit };
}

test("El lecho se conserva al aparecer el Niño y la aureola no se adelanta", () => {
  const empty = build(), full = build(child);
  assert.ok(empty.solid.length > 0);
  assert.equal(empty.lit.length, 0);
  assert.ok(!empty.solid.some(t => t.ink === child.skin));
  assert.deepEqual(full.solid.slice(0, empty.solid.length), empty.solid);
  assert.ok(full.lit.length && full.lit.every(t => t.ink === child.halo));
  assert.ok(full.solid.some(t => t.ink === child.swaddle));
});

test("Las dos manos sobresalen de la paja y la cuna cabe en su zona de colisión", () => {
  const { solid } = build(child);
  const skin = solid.filter(t => t.ink === child.skin).flatMap(t => t.points);
  for (const s of [-1, 1]) assert.ok(skin.some(([x]) => (x - crib.u) * s > 0.73));
  for (const { points } of solid) for (const [x, y, z] of points) {
    assert.ok(y >= -0.004, "La madera no atraviesa el piso");
    assert.ok(nativityBlocked(x, z), "La figura no invade el sendero");
  }
});
