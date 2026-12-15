import { mounts } from "../src/domain/carousel.js";
import { test } from "node:test";
import assert from "node:assert/strict";
import { band, dressForVilla, handItems, selectGear, selectLight } from "../src/avatar/holiday.js";
import { DEFAULT_AVATAR } from "../src/avatar/index.js";
import { carveAvatar } from "../src/avatar/voxel.js";

const light = { id: 3, ready: true, shape: "round" };
const holiday = () => ({ gear: {}, lanterns: [light] });
test("El tambor ocupa ambas manos y respeta el inventario y el gorro", () => {
  for (const cane of [true, false]) for (const active of [null, light.id]) {
    const kit = holiday();
    selectLight(kit, active);
    selectGear(kit, { cane, hat: "santa" });
    assert.equal(handItems(kit).cane, cane);
    assert.equal(handItems(kit).light?.id ?? null, active);
    selectGear(kit, { ...kit.gear, drum: true });
    assert.deepEqual(handItems(kit), { drum: true });
    assert.equal(kit.active, null);
    assert.equal(kit.gear.cane, false);
    assert.equal(kit.gear.hat, "santa");
    assert.deepEqual(kit.lanterns, [light]);
    selectLight(kit, light.id);
    assert.equal(kit.gear.drum, false);
    assert.equal(handItems(kit).light, light);
  }
});
test("Al montar se guardan los objetos y al salir vuelve la selección", () => {
  for (const gear of [band, { cane: true }, {}]) {
    const kit = holiday();
    selectLight(kit, light.id);
    selectGear(kit, gear);
    const walk = { phase: "walking" };
    const before = handItems(kit, walk);
    for (let choice = 0; choice < mounts.length; choice++) {
      walk.visit = { ride: true, choice };
      assert.deepEqual(handItems(kit, walk), {});
      delete walk.visit;
      assert.deepEqual(handItems(kit, walk), before);
    }
  }
});
test("El uniforme conserva la identidad y el tambor del editor se sustituye por uno animado en el mapa", () => {
  const base = structuredClone(DEFAULT_AVATAR);
  const preview = dressForVilla(base, band);
  const live = dressForVilla(base, band, true);
  assert.deepEqual(base, DEFAULT_AVATAR);
  assert.deepEqual(preview.accessories.map(a => a.id), ["bandHat", "drum"]);
  assert.deepEqual(live.accessories.map(a => a.id), ["bandHat"]);
  for (const profile of [preview, live, dressForVilla(base, { hat: "santa" })]) {
    const mesh = carveAvatar(profile);
    assert.ok(mesh.positions.length && mesh.positions.every(Number.isFinite));
  }
});

test("El encendido recorre la corona y los arcos antes de llegar a la estrella", async () => {
  const { addGardens, duration, lightBand, colorOf, designs } = await import("../src/domain/villaLights.js");
  const items = ["tank-wreath", "carousel", "light-tunnel", "holiday-arch", "christmas-tree"].map(
    (kind,i) => ({ kind, x:0, y:-i }));
  addGardens(items, { ox:0, oy:0, ang:0 }, (x,y) => [x,y]);
  const [wreath, , last, first, tree] = items;
  assert.equal(wreath.waveStart, 0);
  assert.ok(first.waveStart < last.waveStart && last.waveStart < tree.waveStart);
  assert.equal(lightBand(2.2, wreath.waveStart, 1), 1);
  assert.equal(lightBand(1, first.waveStart, 0), 0);
  assert.equal(lightBand(tree.waveStart + 0.3, tree.waveStart, 0), 1);
  assert.equal(lightBand(tree.waveStart + 0.3, tree.waveStart, 1), 0);
  assert.equal(lightBand(tree.waveStart + 3, tree.waveStart, 1), 1);
  assert.equal(lightBand(duration, tree.waveStart, 1), 0);
  assert.equal(colorOf(null, 1), designs[1]);
  assert.equal(colorOf({ lanterns: [light], active: light.id }, 0), light);
});

test("Las luces envuelven las dos caras de la corona y cierran sin salto", async () => {
  const { wreathPoint } = await import("../src/domain/villaLights.js");
  for (let i = 0; i <= 96; i++) {
    const [x,y,z] = wreathPoint(7,16,i/96);
    const radial = (Math.hypot(x,y)-7)/0.64, vertical = (z-16.09)/0.66;
    assert.ok(Math.abs(Math.hypot(radial,vertical)-1) < 1e-10);
    if (i%8 === 0) assert.ok(radial > 0.99);
    if (i%8 === 4) assert.ok(radial < -0.99);
  }
});
