// LA PÓLVORA DE LAS FUNCIONES (el nacimiento y el Año Nuevo): siempre la misma, de todos los tipos, y sin que se amontone. `node --test tools/test-fireworks.mjs`
import test from "node:test";
import assert from "node:assert/strict";
import SIM from "../src/content/simulation.json" with { type: "json" };
import { KINDS, SPECIAL, pyro } from "../src/game/fireworks.js";

const F = SIM.nativityShow.fireworks, { live: liveShells, sounds: fireworkSounds, light: fireworkLight } = pyro(F);
const N = SIM.newYearShow, Y = pyro(N.fireworks);
test("salen todos los tipos, con tintas que existen y en orden", () => {
  assert.deepEqual([...new Set([...F.shells, ...N.fireworks.shells].map((s) => s[1]))].sort(), [...KINDS, ...SPECIAL].sort());
  for (const { shells, inks } of [F, N.fireworks]) {
    assert.ok(shells.every((s) => inks[s[2]] && (!s[7]?.core || inks[s[7].core])));
    assert.ok(shells.every((s, i) => !i || s[0] >= shells[i - 1][0]));
  }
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
test("el Año Nuevo revienta con la banda, escribe el año en el golpe final y no se apaga", () => {
  const beat = 60 / 160, first = 0.5625, year = N.fireworks.shells.find((s) => s[1] === "ano");
  assert.ok(N.fireworks.shells[0][0] < 0.1, "con la primera trompeta");
  assert.ok(Math.abs(year[0] - 32.06) < 0.02, "con el golpe final");
  // las del cuerpo de la canción, en el pulso o en el contratiempo
  for (const [t] of N.fireworks.shells) if (t > 1 && t < 32) { const k = (t - first) / beat; assert.ok(Math.abs(k - Math.round(k)) < 0.03, `${t}`); }
  for (let t = 1; t < 300; t += 0.25) { const n = Y.live(t).length; assert.ok(n >= 1 && n <= 22, `${t} s: ${n}`); }
});
