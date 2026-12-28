// EL FARO SE SUBE A PIE: de la puerta al balcón y de vuelta, por la misma cuenta que usa el juego.
import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import { angleOf, FARO, FLOOR_M, faroFloorM, faroRoofM, faroStandsM, innerR, towerR } from "../src/domain/faro.js";

const BODY = 0.4, STEP = 0.1, RISE = 0.29;
/** Camina por los puntos en línea recta, a pasos de juego; falla si algo lo frena. */
function walk(points, z = 0) {
  let [u, v] = points[0];
  for (const [U, V] of points.slice(1)) {
    const n = Math.max(1, Math.ceil(Math.hypot(U - u, V - v) / STEP)), a = u, b = v;
    for (let i = 1; i <= n; i++) {
      const x = a + (U - a) * i / n, y = b + (V - b) * i / n;
      assert.ok(faroStandsM(x, y, z, BODY), `no cabe en (${x.toFixed(2)}, ${y.toFixed(2)}) a ${z.toFixed(2)} m`);
      const f = faroFloorM(x, y, z); assert.ok(Math.abs(f - z) <= RISE, `escalón de ${(f - z).toFixed(2)} m a ${z.toFixed(2)}`);
      z = f;
    }
    u = U; v = V;
  }
  return z;
}
const at = (a, r) => [Math.cos(angleOf(a)) * r, Math.sin(angleOf(a)) * r];
const climb = []; for (let a = 0; a <= FARO.stairs.turns * 2 * Math.PI + 0.4; a += 0.12) climb.push(at(a, 1.5));
const exit = FARO.lantern.exitDeg * Math.PI / 180, out = (r) => [Math.cos(exit) * r, Math.sin(exit) * r];

test("de la calle a la linterna por la escalera, y al balcón", () => {
  let z = walk([[towerR(0) - 0.1, 0], [2.2, 0], at(-0.25, 1.9), at(0.02, 1.5)]); assert.equal(Math.round(z * 10), 0);
  z = walk(climb, z); assert.ok(Math.abs(z - FLOOR_M) < 0.01, `quedó a ${z}`);
  z = walk([climb.at(-1), at(1.2, 1.5), out(1.5), out(FARO.lantern.rM + 0.5)], z); assert.equal(z, FLOOR_M);
  const ring = Array.from({ length: 60 }, (_, i) => { const k = exit + i / 59 * Math.PI * 2; return [Math.cos(k) * (FARO.lantern.rM + 0.5), Math.sin(k) * (FARO.lantern.rM + 0.5)]; }); walk(ring, z);
});
test("y se baja por donde se subió", () => { const z = walk([...climb].reverse(), FLOOR_M); assert.ok(z < 0.05); });
test("no se atraviesan la pared, la baranda del balcón ni la óptica", () => {
  assert.equal(faroStandsM(0, innerR(0), 0, BODY), false); assert.equal(faroStandsM(-3.7, 0, 0, BODY), false);
  assert.equal(faroStandsM(FARO.tower.galleryRM - BODY, 0, FLOOR_M, BODY), false); assert.equal(faroStandsM(0.3, 0.3, FLOOR_M, BODY), false);
});
test("siempre hay techo por encima de la cabeza al subir", () => {
  for (let a = 0; a < 25; a += 0.1) { const z = Math.min(FLOOR_M, a / (2 * Math.PI) * FLOOR_M / FARO.stairs.turns); if (a / (2 * Math.PI) >= FARO.stairs.turns) break; const [u, v] = at(a, 1.5); assert.ok(faroRoofM(u, v, z) - z > 2.2, `${a}: ${faroRoofM(u, v, z) - z}`); }
});

// el parqueo del Faro: las rayas de la bahía son [x0, y0, x1, y1] planas, y de ellas salen cajones de verdad
test("los cajones de la bahía del Faro tienen puestos con medida", () => {
  const m = JSON.parse(fs.readFileSync(new URL("../src/world2d/manifest.json", import.meta.url))), lines = m.punta.bays.find((b) => b.id === "bahia_faro").stallLines;
  assert.ok(lines.length > 6);
  for (const l of lines) { assert.equal(l.length, 4); assert.ok(l.every(Number.isFinite)); }
});

test("las islas de arena y de palmas no se pisan, y el abanico entre ellas queda libre", async () => {
  const { bedHit, faroBeds, FARO } = await import("../src/domain/faro.js");
  for (const B of faroBeds) { assert.ok(bedHit(...B.mid, 0.3)); assert.equal(B.banks[0].length, B.banks[1].length); for (const [u, v] of B.shrubs) assert.ok(bedHit(u, v, 0.1), "un arbusto fuera de su isla"); }
  for (let u = 6; u < 40; u++) assert.ok(!bedHit(u, 0, 0.6), `el abanico a ${u} m`);
  assert.ok(FARO.grounds.isle.hM > 0.2 && FARO.grounds.isle.hM < 0.6);
});

test("el cuerpo entero cabe bajo el dintel y bajo la losa, incluso en el último escalón", () => {
  const T = FARO.tower, L = FARO.lantern, S = FARO.stairs;
  assert.ok(T.doorHM > 3.2 && T.doorHalfM > 1);
  assert.ok(L.topM - FLOOR_M - 0.2 > 3.2);
  assert.ok(L.exitHalfM <= L.rM * Math.sin(Math.PI / 8) && L.exitHalfM > 0.9);
  for (let z = 0.1; z < FLOOR_M; z += 0.04) {
    const a = z / FLOOR_M * S.turns * 2 * Math.PI;
    const [x, y] = at(a, 1.5);
    assert.ok(faroStandsM(x, y, z, BODY));
    assert.ok(!faroStandsM(...at(a, S.coreRM + BODY), z, BODY));
    assert.ok(!faroStandsM(...at(a, innerR(z) - BODY / 2), z, BODY));
    assert.ok(faroRoofM(x, y, z) - z >= 3.2);
  }
  // Extremo del pelo que aún está bajo la losa cuando la cabeza ya va saliendo.
  const lastCovered = S.wellDeg * Math.PI / 180 + Math.asin(0.75 / 1.32);
  assert.ok((1 - lastCovered / (2 * Math.PI)) * FLOOR_M / S.turns - 0.18 > 3.2);
});

test("el atajo por el lado de la baranda del hueco queda cerrado", () => {
  assert.ok(!faroStandsM(...at(FARO.stairs.wellDeg * Math.PI / 180 - 0.1, 1.5), FLOOR_M, BODY));
  assert.ok(!faroStandsM(...at(3.9, 1.5), FLOOR_M, BODY));
});

test("el salvaescaleras sigue los peldaños y deja sitio para el afro y el gorro hasta el balcón", async () => {
  const { LIGHTHOUSE: L } = await import("../src/domain/stairLifts.js");
  const S = FARO.stairs, { radius, halfLength, halfWidth, guide } = L.deck;
  const height = 3.7, head = 0.8, pitch = FLOOR_M / S.turns;
  assert.ok(FARO.tower.doorHM > height && FARO.lantern.topM - FLOOR_M > height + 0.2);
  assert.ok(Math.hypot(radius + halfWidth, halfLength) < FARO.lantern.rM * 0.9);
  assert.ok(radius - head > guide + 0.05 && radius + head < FARO.lantern.rM * 0.9);
  for (const p of [L.bottom, L.top]) assert.ok(faroStandsM(...p, BODY) && faroFloorM(...p) === p[2]);
  for (let i = 0; i <= 1200; i++) {
    const k = i / 1200, [x, y, z] = L.point(k), a = L.from + k * L.turn - angleOf(0);
    const front = a + Math.atan2(halfLength, radius - halfWidth);
    const step = (Math.floor(front / (2 * Math.PI) * S.stepsPerTurn) + 0.5) * pitch / S.stepsPerTurn + 0.04;
    if (front >= 0 && z < FLOOR_M) assert.ok(z > step + 0.1, "la bandeja roza la grada");
    if (z + height < FLOOR_M - FARO.tower.slabM) continue;
    if (z < FLOOR_M - FARO.tower.slabM) {
      const back = a - Math.asin(head / radius);
      assert.ok(back > (S.turns - 1 + S.wellDeg / 360) * Math.PI * 2, "la cabeza roza la losa");
    }
    assert.ok(Math.abs(Math.hypot(x, y) - radius) < 0.001);
  }
});

test("las plataformas admiten las ruedas y los apoyapiés de ambas sillas en la talla más grande", async () => {
  await import("./lib/viteish.mjs");
  const A = await import("../src/avatar/index.js");
  const { LIFTS, LIGHTHOUSE } = await import("../src/domain/stairLifts.js");
  for (const model of ["classic", "sport"]) {
    const avatar = A.normalizeAvatar({ ...A.DEFAULT_AVATAR, height: 2, weight: 2, wheelchair: { enabled: true, model } });
    const body = A.modelNow(avatar), scale = A.TUNING.gait.scale.walkTopM * A.statureOf(avatar) / body.crown;
    const { wheels, frame } = A.chairMeshes(body, avatar.wheelchair);
    let width = 0, length = 0;
    for (const { mesh, hub, camber } of [...wheels, { mesh: frame, hub: [0, 0, 0], camber: 0 }]) {
      const pts = mesh.positions;
      for (let i = 0; i < pts.length; i += 3) {
        length = Math.max(length, Math.abs(hub[0] + pts[i]) * scale);
        width = Math.max(width, (Math.abs(hub[2]) + Math.abs(pts[i + 2] * Math.cos(camber)) + Math.abs(pts[i + 1] * Math.sin(camber))) * scale);
      }
    }
    for (const { deck, hall } of [...LIFTS, LIGHTHOUSE]) {
      assert.ok(width + 0.065 < deck.halfWidth && length < deck.halfLength, `${hall}: ${model} necesita ${width} × ${length} m por lado`);
    }
  }
});
