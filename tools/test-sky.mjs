// EL CIELO, medido: el sol según la fecha (el analema), la luna según su fase, y las nubes de vóxeles sobre su sombra.
//   node --test tools/test-sky.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { calendarMoonPhase, hourAngle, lunarExposure, moonAt, skyDayOfYear, sunAt } from "../src/game/astro.js";
import { LunarEclipse } from "../src/game/eclipse.js";
import SIM from "../src/content/simulation.json" with { type: "json" };
import { cloudVoxels, eachCloud } from "../src/render/cloudShapes.js";
import { hash01 } from "../src/render/c2d/primitives.js";
import EFFECTS from "../src/assets/effects.json" with { type: "json" };

const DEG = 180 / Math.PI;
const day = (iso) => skyDayOfYear(new Date(`${iso}T12:00:00`));

test("al mediodía del juego el sol culmina: sale por el este y se pone por el oeste", () => {
  assert.ok(Math.abs(hourAngle(0.25)) < 1e-9);
  const n = day("2026-03-20");
  assert.ok(sunAt(0.02, n).x > 0.5, "de mañana está al este");
  assert.ok(sunAt(0.48, n).x < -0.5, "de tarde está al oeste");
  assert.ok(sunAt(0.74, n).z < -0.5, "a medianoche está bajo el horizonte");
});

test("EL ANALEMA: en diciembre el sol del mediodía pasa al sur, en junio casi por el cenit y del lado norte", () => {
  const dec = sunAt(0.25, day("2026-12-21")), jun = sunAt(0.25, day("2026-06-21"));
  // Puntarenas a 10° N: 90 − 10 − 23,4 ≈ 56,6° en diciembre (al sur); 90 − 10 + 23,4 → 76,6° del lado norte en junio
  assert.ok(Math.abs(dec.elevation * DEG - 56.6) < 2.5, `diciembre ${dec.elevation * DEG}`);
  assert.ok(dec.y > 0, "en diciembre el sol del mediodía está al SUR (y del mundo hacia abajo)");
  assert.ok(Math.abs(jun.elevation * DEG - 76.6) < 2.5, `junio ${jun.elevation * DEG}`);
  assert.ok(jun.y < 0, "en junio está al NORTE");
  // la ecuación del tiempo corre el mediodía: en noviembre adelanta ~16 min, en febrero atrasa ~14
  assert.notEqual(Math.sign(sunAt(0.25, day("2026-11-03")).x), Math.sign(sunAt(0.25, day("2026-02-11")).x));
});

test("LA LUNA: llena sale cuando el sol se pone y culmina a medianoche; nueva no tiene cara alumbrada", () => {
  const n = day("2026-12-21");
  const full = moonAt(0.74, 0.5, n);
  assert.ok(full.z > 0.7, `la llena a medianoche está alta (${full.z})`);
  assert.ok(Math.abs(full.lit - 1) < 1e-9);
  assert.ok(moonAt(0.74, 0, n).lit < 1e-9, "la nueva no se ve");
  assert.ok(moonAt(0.74, 0, n).z < 0, "y a medianoche está bajo el horizonte, con el sol");
  const first = moonAt(0.5, 0.25, n);
  assert.ok(first.z > 0.5 && Math.abs(first.lit - 0.5) < 1e-9, "el cuarto creciente está alto al atardecer, mitad alumbrado");
});

test("las nubes de vóxeles son siempre las mismas y tienen base plana y torre", () => {
  const a = cloudVoxels(3), b = cloudVoxels(3);
  assert.equal(a, b);
  let ground = 0, tall = 0;
  for (let i = 0; i < a.top.length; i++) { if (a.top[i] >= 1) ground++; if (a.top[i] >= 3) tall++; }
  assert.ok(ground > 20 && tall > 0 && tall < ground, `${ground} columnas, ${tall} altas`);
  let deck = 0;
  for (const t of cloudVoxels(3, "deck").top) if (t) deck++;
  assert.ok(deck > ground, "el techo de tormenta cubre más que un cúmulo");
});

test("cada nube de la vista de arriba cae sobre su sombra: la misma retícula que `paintBlobs`", () => {
  const SC = EFFECTS.skyCover, seed = SC.seed, tile = SC.tile, cover = 0.45;
  const blobs = new Set();
  for (let gx = -6; gx <= 6; gx++) for (let gy = -6; gy <= 6; gy++) {
    if (hash01(gx * 1.87 + gy * 4.53 + seed) > cover) continue;
    const x = (gx + 0.5 + (hash01(gx * 9.31 + gy * 2.77 + seed) - 0.5) * 0.9) * tile;
    const y = (gy + 0.5 + (hash01(gx * 3.19 + gy * 12.7 + seed) - 0.5) * 0.9) * tile;
    blobs.add(`${x.toFixed(3)}:${y.toFixed(3)}`);
  }
  let clouds = 0;
  eachCloud(-6 * tile, -6 * tile, 6 * tile, 6 * tile, { tile, seed, cover, variants: 8 }, (c) => {
    if (Math.abs(c.gx) > 6 || Math.abs(c.gy) > 6) return;
    clouds++;
    assert.ok(blobs.has(`${c.x.toFixed(3)}:${c.y.toFixed(3)}`), `nube ${c.gx},${c.gy} sin sombra`);
  });
  assert.ok(clouds > 10);
});

test("el calendario inicial y la luz siguen la fase, el horizonte y la tormenta", () => {
  const epoch = Date.parse("2000-01-06T18:14:00Z");
  assert.equal(calendarMoonPhase(epoch), 0);
  const januaryFull = calendarMoonPhase(Date.parse("2000-01-21T04:40:00Z"));
  assert.ok(moonAt(0.74, januaryFull, 21).lit > 0.995);
  const n = day("2026-12-21");
  const full = moonAt(0.74, 0.5, n);
  assert.equal(lunarExposure(full, 1, 0), 1);
  assert.equal(lunarExposure(full, 0, 0), 0);
  assert.equal(lunarExposure(moonAt(0.25, 0.5, n), 1, 0), 0);
  assert.equal(lunarExposure(moonAt(0.25, 0, n), 1, 0), 0);
  assert.ok(lunarExposure(full, 1, 1) < 0.1);
  assert.equal(lunarExposure({ lit: 0.5, z: 1 }, 1, 0), 0.5);
  assert.ok(lunarExposure({ lit: 1, z: 0.01 }, 1, 0) < 0.05);
});

const { delayS, transitionS, totalityS, minLit, chance } = SIM.day.eclipse;
const noRoll = () => assert.fail("sorteo de eclipse inesperado");

test("solo hay una oportunidad por noche con la luna llena o casi llena", () => {
  const e = new LunarEclipse();
  e.step(60, 0, 1, noRoll);
  e.step(60, 0.7, 1, noRoll);
  e.step(60, 1, 0, noRoll);
  e.step(60, 1, minLit - 0.01, noRoll);
  e.step(1, 1, minLit, () => chance);
  e.step(3600, 1, 1, noRoll);
  assert.equal(e.amount, 0);
  e.step(1, 0, 1, noRoll);
  e.step(delayS[0] + transitionS, 1, minLit, () => 0);
  assert.equal(e.amount, 1);
  e.reset();
  assert.equal(e.amount, 0);
});

test("la sombra cruza la luna en ambos sentidos de la transición y termina en la noche fija", () => {
  const e = new LunarEclipse();
  const tick = dt => e.step(dt, 1, 1, noRoll);
  e.step(delayS[0], 1, 1, () => 0);
  assert.equal(e.amount, 0);
  tick(transitionS / 2);
  assert.equal(e.amount, 0.5);
  assert.ok(e.shadowOffset < 0);
  tick(transitionS / 2);
  assert.equal(e.amount, 1);
  assert.equal(Math.abs(e.shadowOffset), 0);
  tick(totalityS);
  assert.equal(e.amount, 1);
  tick(transitionS / 2);
  assert.equal(e.amount, 0.5);
  assert.ok(e.shadowOffset > 0);
  tick(transitionS / 2);
  tick(3600);
  assert.equal(e.amount, 0);
  assert.equal(e.shadowOffset, 3);
});

test("el eclipse se atenúa al amanecer y se reinicia al cambiar de partida", () => {
  const e = new LunarEclipse();
  e.step(delayS[0] + transitionS, 1, 1, () => 0);
  e.step(1, 0.3, 1, noRoll);
  assert.equal(e.amount, 0.3);
  e.step(1, 0, 1, noRoll);
  assert.equal(e.amount, 0);
  assert.equal(e.shadowOffset, -3);
  e.step(1, 1, 1, () => 0);
  e.reset();
  e.step(1, 1, 0, noRoll);
  assert.equal(e.amount, 0);
});
