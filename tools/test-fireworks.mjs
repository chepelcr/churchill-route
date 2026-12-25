// LA PÓLVORA DEL NACIMIENTO: siempre la misma, de todos los tipos, y sin que se amontone. `node --test tools/test-fireworks.mjs`
import test from "node:test";
import assert from "node:assert/strict";
import SIM from "../src/content/simulation.json" with { type: "json" };
import { KINDS, fireworkLight, fireworkSounds, liveShells } from "../src/game/fireworks.js";

const F = SIM.nativityShow.fireworks;
test("salen todos los tipos, con tintas que existen y en orden", () => {
  assert.deepEqual([...new Set(F.shells.map((s) => s[1]))].sort(), [...KINDS].sort());
  assert.ok(F.shells.every((s) => F.inks[s[2]]));
  assert.ok(F.shells.every((s, i) => !i || s[0] >= F.shells[i - 1][0]));
});
test("empieza en el Faro y sigue mientras uno se queda, sin amontonarse", () => {
  const faro = SIM.nativityShow.acts.faro.from;
  for (let t = 0; t < faro; t += 0.1) assert.equal(liveShells(t).length, 0);
  for (let t = 40; t < 600; t += 0.5) { const n = liveShells(t).length; assert.ok(n >= 1 && n <= 12, `${t} s: ${n}`); }
});
test("cada bomba suena una vez y alumbra", () => {
  let pum = 0;
  for (let t = 25; t < 37; t += 1 / 60) pum += fireworkSounds(t - 1 / 60, t).filter(([id]) => id === "polvora_pum").length;
  assert.equal(pum, F.shells.length);
  assert.ok(Math.max(...fireworkLight(30.4)) > 0.5);
  assert.equal(Math.max(...fireworkLight(20)), 0);
});
