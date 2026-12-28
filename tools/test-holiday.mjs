import { mounts } from "../src/domain/carousel.js";
import { test } from "node:test";
import assert from "node:assert/strict";
import { band, dressForVilla, handItems, selectGear, selectLight } from "../src/avatar/holiday.js";
import { DEFAULT_AVATAR, carveAvatar } from "../src/avatar/index.js";

const light = { id: 3, ready: true, shape: "round" };
const holiday = () => ({ gear: {}, lanterns: [light] });
test("El tambor ocupa ambas manos y respeta el inventario y el gorro", () => {
  for (const cane of [true, false]) for (const active of [null, light.id]) {
    const kit = holiday();
    selectLight(kit, active);
    selectGear(kit, { cane, hat: "santa" });
    // el bastón dice cuál es: "candy" el de caramelo, "wood" el de madera
    assert.equal(handItems(kit).cane, cane && "candy");
    assert.equal(handItems(kit).light?.id ?? null, active);
    selectGear(kit, { ...kit.gear, drum: true });
    assert.deepEqual(handItems(kit), { drum: true, hideRightStick: false });
    assert.deepEqual(handItems(kit, { phase: "walking", bellPull: true }), { drum: true, hideRightStick: true });
    assert.equal(kit.active, null);
    assert.equal(kit.gear.cane, false);
    assert.equal(kit.gear.staff, false);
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
test("El uniforme conserva la identidad y el tambor se quita en una visita o al volante", () => {
  const base = structuredClone(DEFAULT_AVATAR);
  const preview = dressForVilla(base, band);
  const bare = dressForVilla(base, band, true);
  assert.deepEqual(base, DEFAULT_AVATAR);
  assert.deepEqual(preview.accessories.map(a => a.id), ["bandHat", "drum"]);
  assert.deepEqual(bare.accessories.map(a => a.id), ["bandHat"]);
  for (const profile of [preview, bare, dressForVilla(base, { hat: "santa" })]) {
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

test("La mano toma el farol cuando se enciende y la tapa deja pasar la postal", async () => {
  const { handoffAt, postcardAt } = await import("../src/domain/villaDelivery.js");
  const gift = handoffAt(1.45);
  assert.ok(gift.ignite > 0 && gift.ignite < 1);
  assert.ok(Math.abs(1.35 - gift.hand[0] - gift.v) < 1e-6);
  assert.ok(Math.abs(gift.artisan[0] - .92 - gift.v) < 1e-6);
  assert.equal(handoffAt(3).ignite,1);
  for (let frame=0;frame<=108;frame++) {
    const card = postcardAt(frame/30);
    if (card.v < .643 && card.v > .333) {
      assert.equal(card.tilt,0);
      assert.ok(card.flap > 1.35);
    }
    if (card.received > .2) assert.ok(card.v < .333);
  }
  // la tapa se cierra cuando la postal ya cayó adentro
  assert.equal(postcardAt(3.06).flap,0);
});

test("La cámara recorre la feria sin saltos y encuadra la estrella con el parque girado", async () => {
  const { villaTour } = await import("../src/render/cameras/villaTour.js");
  const show = {origin:{x:30,y:10,angle:Math.PI/2}, tree:{x:-108,y:12.1,heightM:20.3}};
  const sample = t => villaTour(show,t,3,()=>5);
  const diff = (a,b) => Math.hypot((a[0]-b[0])/3,(a[1]-b[1])/3,a[2]-b[2]);
  let previous = sample(0);
  for(let i=1;i<=570;i++) {
    const pose=sample(i/30);
    assert.ok(diff(previous.eye,pose.eye)<1, "desplazamiento en cuadro "+i);
    assert.ok(diff(previous.aim,pose.aim)<2, "objetivo en cuadro "+i);
    assert.ok(Math.hypot(pose.aim[0]-pose.eye[0],pose.aim[1]-pose.eye[1])>3);
    previous=pose;
  }
  assert.ok(diff(previous.aim,[-108,12.1,23.84])<1e-6);
});

test("El gorro cubre el afro sin perder la punta al caminar y sin mover los pies", async () => {
  const { catalog, composeAvatar } = await import("../src/avatar/index.js");
  for (const { id: style } of catalog.slots.hair) {
    const base = { ...DEFAULT_AVATAR, height: 2, hair: { ...DEFAULT_AVATAR.hair, style } };
    const festive = dressForVilla(base, { hat: "santa" });
    for (const direction of ["front", "back", "left", "right"]) {
      for (const frame of [0, 1]) {
        const opts = { direction, motion: "walk", frame, parts: true, outline: false };
        const plain = composeAvatar(base, opts), sprite = composeAvatar(festive, opts);
        assert.equal(sprite.height - sprite.anchorY, plain.height - plain.anchorY);
        const layers = sprite.parts.layers;
        const hat = layers["acc.santa"].filter(row => row.some(Boolean));
        assert.equal(hat.length, 15, style);
        assert.ok(layers["acc.santaTail"] && layers["acc.pompom"]);
        if (style === "afro") {
          const brim = layers["acc.santa"].findIndex(row => row.includes("#fff9ed"));
          assert.ok(layers.hair.findIndex(row => row.some(Boolean)) >= brim);
          assert.ok(hat[12].filter(Boolean).length >= 24);
        }
      }
    }
    const mesh = carveAvatar(festive);
    assert.ok(mesh.tall > mesh.crown && mesh.positions.every(Number.isFinite), style);
  }
});

test("El bastón de madera se lleva en la misma mano que el de caramelo", () => {
  const kit = holiday();
  selectGear(kit, { staff: true });
  assert.equal(handItems(kit).cane, "wood");
  selectGear(kit, { ...kit.gear, drum: true });
  assert.equal(kit.gear.staff, false);
});

test("la persona a pie, en su asiento y en el perfil queda lista aunque siga pendiente la cola del parque", async () => {
  const { modelFor } = await import("../src/avatar/index.js");
  const { preloadPlayer, playerReady, preparePlayer } = await import("../src/avatar/playerModels.js");
  const player = { avatar: DEFAULT_AVATAR }, gear = { hat: "santa", drum: true };
  preloadPlayer(player, gear);
  preparePlayer(player, gear);
  assert.ok(playerReady(player, gear));
  for (const look of [player.avatar, dressForVilla(player.avatar, gear), dressForVilla(player.avatar, gear, true)]) {
    assert.ok(modelFor(look)?.positions.length);
  }
  assert.ok(playerReady(null));
});
