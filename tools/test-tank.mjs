// EL TANQUE DEL PARQUE SE SUBE A PIE Y EN SILLA: de la verja del este al depósito y al mirador, y de vuelta (`domain/tank.js`).
import assert from "node:assert/strict";
import { test } from "node:test";
import { TANK, TANK_TOWER as D, atTankGate, tankSpeakers } from "../src/domain/tank.js";
import { LIGHTHOUSE, WATER_TOWER } from "../src/domain/stairLifts.js";

const BODY = 0.42, Z = D.FLOOR_M, G = TANK.gate, at = (a, r) => [Math.cos(D.angleOf(a)) * r, Math.sin(D.angleOf(a)) * r];
function walk(points, z = 0) {
  let [u, v] = points[0];
  for (const [U, V] of points.slice(1)) {
    const n = Math.max(1, Math.ceil(Math.hypot(U - u, V - v) / 0.1)), a = u, b = v;
    for (let i = 1; i <= n; i++) {
      const x = a + (U - a) * i / n, y = b + (V - b) * i / n, outside = !D.covers(x, y, z);
      assert.ok(outside ? atTankGate(x, y, BODY) : D.standsAt(x, y, z, BODY), `no cabe en (${x.toFixed(2)}, ${y.toFixed(2)}) a ${z.toFixed(2)} m`);
      const f = D.floorAt(x, y, z); assert.ok(Math.abs(f - z) <= 0.29, `escalón de ${(f - z).toFixed(2)} m`); z = f;
    }
    u = U; v = V;
  }
  return z;
}
const climb = []; for (let a = 0.02; a <= TANK.stairs.turns * 2 * Math.PI + 0.4; a += 0.12) climb.push(at(a, D.pathRM));
const way = [[G.v * -1 + 3.2, G.v], [3.9, G.v], [1.7, G.v]], out = [[0, 2.4], [0, 3.6], [0, 5.2], [1.3, 5.2], [-1.3, 5.2]];

test("de la verja al depósito por la escalera, y al mirador; y de vuelta", () => {
  let z = walk([...way, at(-0.3, D.pathRM), ...climb]); assert.ok(Math.abs(z - Z) < 0.01, `quedó a ${z}`);
  z = walk([climb.at(-1), ...out], z); assert.equal(z, Z);
  assert.ok(walk([[0, 5.2], [0, 2.4], climb.at(-1), ...climb.toReversed()], Z) < 0.1);
});
test("ni la pared, ni las otras rejas, ni el hueco, ni el aire", () => {
  for (const [u, v, z] of [[3.5, -G.v, 0], [-3.5, G.v, 0], [0, 3.6, 0], [3.6, 0, Z], [-3.6, 0, Z], [0, 6, Z], [2, 5.2, Z], [...at(-1, 2), Z], [0.3, 0.3, Z]]) assert.equal(D.standsAt(u, v, z, BODY), false, `${u},${v} a ${z}`);
  assert.ok(!atTankGate(4.5, -G.v, BODY)); assert.ok(!atTankGate(-4.5, G.v, BODY));
});
test("siempre hay aire sobre la cabeza", () => {
  for (let a = 0.05; a < TANK.stairs.turns * 2 * Math.PI; a += 0.1) { const z = a / 2 / Math.PI * D.PITCH_M, p = at(a, D.pathRM); assert.ok(D.roofAt(...p, z) - z > 3, `${a}`); }
  assert.ok(TANK.top.doorHM > 3.2 && G.hM > 3.2);
});
test("la plataforma empieza frente a la verja, termina en el descanso y cabe en la torre", () => {
  const L = WATER_TOWER, K = L.deck;
  assert.ok(D.standsAt(...L.bottom.slice(0, 2), 0, BODY)); assert.ok(D.standsAt(...L.top.slice(0, 2), Z, BODY)); assert.equal(L.top[2], Z);
  assert.ok(Math.hypot(K.radius + K.halfWidth, K.halfLength) < TANK.innerRM - 0.15); assert.ok(K.guide > TANK.stairs.coreRM + 0.1);
  assert.ok(K.radius - K.halfWidth > K.guide, "la plataforma no toca su riel");
  walk([...way, L.bottom.slice(0, 2)]); walk([L.top.slice(0, 2), ...out], Z);
  for (let k = 0; k <= 1; k += 0.01) { const [u, v, z] = L.point(k); const a = L.from + L.turn * k - D.START, tread = Math.min(Z, Math.max(0, a / 2 / Math.PI * D.PITCH_M)); assert.ok(z >= tread - 0.01, `bajo las gradas en ${k}`); assert.ok(D.roofAt(u, v, Math.min(z, Z)) - z > 3); }
  assert.ok(LIGHTHOUSE.tower && L.tower);
});
test("los parlantes siguen la escalera, por encima de quien sube y sin tapar un vano ni la plataforma", () => {
  const [w, d, h] = TANK.speakers.sizeM, K = WATER_TOWER.deck; assert.ok(tankSpeakers.length >= 5);
  for (const { a, z } of tankSpeakers) {
    const r = TANK.halfM - 0.35 - d * 1.5, p = [Math.cos(a) * r, Math.sin(a) * r], tread = [0, 1].map((k) => (k + D.turnAt(...p) / 2 / Math.PI) * D.PITCH_M).filter((f) => f < z).at(-1);
    assert.ok(z - h / 2 - tread > 2.3, `a ${z.toFixed(1)} m`); assert.ok(r > D.pathRM + BODY + 0.35, "no le pega al que sube"); assert.ok(r > Math.hypot(K.radius + K.halfWidth, K.halfLength) - 0.1);
    assert.ok(w / 2 < (0.57 - 0.5) * 7.8, "cabe en el machón"); assert.ok(z + h / 2 < TANK.floorM - TANK.top.slabM);
  }
});
