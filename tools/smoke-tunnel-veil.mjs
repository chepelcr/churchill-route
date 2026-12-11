// EL VELO DE LA MUNICIPALIDAD, MEDIDO CUADRO A CUADRO (`src/render/tunnelVeil.js`).
//
//   node tools/smoke-tunnel-veil.mjs [url-del-dev-fresco] [carpeta-de-capturas]
//
// Maneja una moto por el túnel en los dos sentidos —el sim a 1/60 por cuadro y el render en medio, como el
// juego— y anota en cada cuadro cuánto está metida bajo el edificio y cuánto velo se pintó. Exige lo que pidió
// quien lo diseñó: que el edificio se vuelva TRASLÚCIDO y no transparente (el alfa nunca baja de `alpha`),
// que el cambio sea SUAVE (nunca más de un `dt / fadeS` por cuadro, y en una sola dirección mientras entra) y
// que empiece sólo cuando el carro YA está debajo (con el carro en la rampa, el edificio es el de siempre).
// Además, que la oficina de adentro se pinte entera mientras dura el velo, y que al salir vuelva a ser macizo.
//
// Importa módulos fuente, así que va contra un servidor FRESCO (`pnpm dev --port 8736 --strictPort`), como
// las demás que lo hacen (CLAUDE.md, «LAS SMOKES QUE IMPORTAN MÓDULOS FUENTE»).
import assert from "node:assert/strict";
import fs from "node:fs";
import { chromium } from "playwright";
import { onboard } from "./lib/onboarded.mjs";

const url = process.argv[2] || "http://localhost:8736/";
const shots = process.argv[3] || null;
const MATERIALS = JSON.parse(fs.readFileSync(new URL("../src/assets/materials.json", import.meta.url), "utf8"));
const PROPS = JSON.parse(fs.readFileSync(new URL("../src/assets/world-props.json", import.meta.url), "utf8"));
const V = MATERIALS.tunnelVeil;
const STAFF = PROPS.interiors.municipalidad.staff.length;

const browser = await chromium.launch({ args: ["--enable-unsafe-swiftshader"] });
const page = await browser.newPage({ viewport: { width: 900, height: 620 } });
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
await onboard(page); // la intro y la bienvenida, hechas (tools/lib/onboarded.mjs)
await page.addInitScript(() => localStorage.setItem("churchill_intro_seen_v1", "1"));
try {
  await page.goto(new URL("?editorPlay=1&x=28800&y=19170", url).href);
  await page.waitForFunction(() => window.Game && window.WORLD2D);
  await page.waitForTimeout(2500);
  for (const direction of [1, -1]) {
    const run = await page.evaluate(async ({ direction }) => {
      const { keys } = await import("/src/game/input.js");
      const { update } = await import("/src/game/physics.js");
      const { traffic, parked } = await import("/src/game/state.js");
      const T = await import("/src/game/municipalTunnel.js");
      const { coverDepthM } = await import("/src/render/tunnelVeil.js");
      const { state, VEHICLES } = Game;
      await WORLD2D.ready(...T.tunnelPoints[direction > 0 ? 0 : T.tunnelPoints.length - 1]);
      const ppm = WORLD2D.PX_PER_M;
      const start = direction > 0 ? 0 : T.tunnelLength;
      const at = T.tunnelSection(start);
      const heading = Math.atan2(-at.nx, at.ny) + (direction > 0 ? 0 : Math.PI);
      Game.setAttract(false);
      Game.startExplore({ x: at.x - Math.cos(heading) * 16, y: at.y - Math.sin(heading) * 16, angle: heading, weather: "sunny" });
      Object.assign(state, { running: false, veh: VEHICLES.scooter, vehicleKey: "scooter", barriers: [], grade: 0, storyTip: null });
      const last = { level: 0, target: 0, alpha: 1, interior: null, rendered: false };
      window.__veilProbe = (o) => { if (o.interior != null) last.interior = o.interior; else Object.assign(last, o, { rendered: true }); };
      const frame = () => new Promise((r) => requestAnimationFrame(() => r()));
      for (let i = 0; i < 20; i++) await frame();       // que el velo de la corrida anterior se apague
      const rows = [];
      let track = start, exitTurn = false, after = 0;
      for (let f = 0; f < 2400; f++) {
        traffic.length = parked.length = 0;
        const p = state.p, t = T.tunnelAt(p.x, p.y);
        if (t && t.distance < T.tunnelHalfWidth * 2) track = t.s;
        if (direction > 0 ? track > T.tunnelLength - 2 : track < 2) exitTurn = true;
        const [ex, ey] = direction > 0 ? T.tunnelPoints.at(-1) : T.tunnelPoints[0];
        // al salir, derecho por donde apunta la boca (los últimos 4 m), hasta la calle
        const lip = T.tunnelSection(direction > 0 ? T.tunnelLength - 4 * ppm : 4 * ppm);
        const target = exitTurn ? { x: ex + (ex - lip.x) * 6, y: ey + (ey - lip.y) * 6 } : T.tunnelSection(track + direction * 10);
        const aim = Math.atan2(target.y - p.y, target.x - p.x);
        const err = Math.atan2(Math.sin(aim - p.a), Math.cos(aim - p.a));
        keys.w = p.speed < 24; keys.a = err < -0.04; keys.d = err > 0.04;
        update(1 / 60);
        last.interior = null; last.rendered = false;
        await frame();
        const half = state.veh.w / 2, cx = Math.cos(p.a) * half, cy = Math.sin(p.a) * half;
        rows.push({
          s: +(track / ppm).toFixed(2), level: last.level, target: last.target, alpha: last.alpha,
          front: +coverDepthM(p.x + cx, p.y + cy).toFixed(2), mid: +coverDepthM(p.x, p.y).toFixed(2),
          rear: +coverDepthM(p.x - cx, p.y - cy).toFixed(2), inTunnel: state.inMunicipalTunnel, interior: last.interior, rendered: last.rendered,
        });
        if (exitTurn && !state.inMunicipalTunnel && last.level === 0 && ++after > 30) break;
      }
      keys.w = keys.a = keys.d = false;
      window.__veilProbe = null;
      return { rows, length: T.tunnelLength / ppm };
    }, { direction });
    const rows = run.rows;
    const under = (r) => r.front > 0 || r.mid > 0 || r.rear > 0;
    const firstUnder = rows.findIndex(under);
    const firstVeil = rows.findIndex((r) => r.level > 0);
    const deepest = Math.max(...rows.map((r) => Math.max(r.front, r.mid, r.rear)));
    const minAlpha = Math.min(...rows.map((r) => r.alpha));
    const maxStep = Math.max(...rows.slice(1).map((r, i) => Math.abs(r.level - rows[i].level)));
    const lastRow = rows.at(-1);
    console.log(`[velo] sentido ${direction > 0 ? "oeste→sur" : "sur→oeste"}: ${rows.length} cuadros, bajo el edificio desde s=${rows[firstUnder]?.s} m, `
      + `velo desde s=${rows[firstVeil]?.s} m, alfa mínimo ${minAlpha.toFixed(3)}, paso máximo ${maxStep.toFixed(3)}, `
      + `más hondo ${deepest} m, oficina ${Math.max(...rows.map((r) => r.interior || 0))} personas, al final nivel ${lastRow.level}`);
    assert.ok(firstUnder > 0, "el recorrido tiene que empezar AFUERA del edificio");
    assert.ok(firstVeil >= firstUnder, `el velo empezó antes de que el carro estuviera debajo (cuadro ${firstVeil} < ${firstUnder})`);
    assert.ok(rows.slice(0, firstUnder).every((r) => r.level === 0 && r.alpha === 1), "con el carro en la rampa, el edificio es macizo");
    assert.ok(rows.slice(0, firstUnder).some((r) => r.inTunnel), "la prueba pasa por la rampa del túnel antes de entrar bajo el edificio");
    assert.ok(minAlpha >= V.alpha - 1e-9, `traslúcido, no transparente: el alfa bajó a ${minAlpha} (< ${V.alpha})`);
    assert.ok(Math.abs(minAlpha - V.alpha) < 1e-6, `bajo el edificio el velo tiene que llegar entero (${minAlpha} ≠ ${V.alpha})`);
    assert.ok(maxStep <= 0.1 / V.fadeS + 1e-9, `un salto de ${maxStep} en un cuadro: el cambio tiene que ser suave`);
    // mientras entra, sólo sube; mientras sale, sólo baja
    const peak = rows.findIndex((r) => r.level === 1);
    assert.ok(peak > firstVeil, "el velo llega a 1 bajo el edificio");
    for (let i = firstVeil + 1; i <= peak; i++) assert.ok(rows[i].level >= rows[i - 1].level, `el velo tembló al entrar (cuadro ${i})`);
    const out = rows.findLastIndex(under);
    for (let i = out + 2; i < rows.length; i++) assert.ok(rows[i].level <= rows[i - 1].level, `el velo tembló al salir (cuadro ${i})`);
    assert.equal(lastRow.level, 0, "al salir el edificio vuelve a ser macizo");
    // sólo los cuadros que el compositor pintó (con el tope de cuadros a 30, uno sí y otro no)
    const painted = rows.filter((r) => r.rendered);
    assert.ok(painted.length > rows.length / 3, "el compositor pintó la corrida");
    assert.ok(painted.filter((r) => r.level > 0).every((r) => r.interior === STAFF),
      `mientras dura el velo se pinta la oficina entera (${STAFF} personas)`);
    assert.ok(painted.filter((r) => r.level === 0).every((r) => !r.interior), "sin velo, la oficina no se pinta");
    if (shots) {
      fs.mkdirSync(shots, { recursive: true });
      await page.screenshot({ path: `${shots}/velo-${direction > 0 ? "oeste" : "sur"}-salida.png` });
    }
  }
  if (shots) {
    // tres fotos quietas del mismo cruce: en la rampa, entrando y debajo
    for (const [name, m, settle] of [["rampa", 9, 1200], ["entrando", 14, 300], ["debajo", 30, 1300]]) {
      await page.evaluate(async ({ m }) => {
        const { update } = await import("/src/game/physics.js");
        const { keys } = await import("/src/game/input.js");
        const { traffic, parked } = await import("/src/game/state.js");
        const T = await import("/src/game/municipalTunnel.js");
        const { state } = Game, ppm = WORLD2D.PX_PER_M;
        const at = T.tunnelSection(0), heading = Math.atan2(-at.nx, at.ny);
        Game.startExplore({ x: at.x - Math.cos(heading) * 16, y: at.y - Math.sin(heading) * 16, angle: heading, weather: "sunny" });
        Object.assign(state, { running: false, veh: Game.VEHICLES.scooter, vehicleKey: "scooter", barriers: [], grade: 0, storyTip: null });
        let track = 0;
        for (let f = 0; f < 3000 && track < m * ppm; f++) {
          traffic.length = parked.length = 0;
          const p = state.p, t = T.tunnelAt(p.x, p.y);
          if (t) track = t.s;
          const target = T.tunnelSection(track + 10), aim = Math.atan2(target.y - p.y, target.x - p.x);
          const err = Math.atan2(Math.sin(aim - p.a), Math.cos(aim - p.a));
          keys.w = p.speed < 24; keys.a = err < -0.04; keys.d = err > 0.04;
          update(1 / 60);
        }
        keys.w = keys.a = keys.d = false;
      }, { m });
      await page.waitForTimeout(settle);
      await page.screenshot({ path: `${shots}/velo-${name}.png` });
    }
  }
  assert.deepEqual(errors, []);
  console.log("[velo] traslúcido y no transparente, suave, sólo con el carro debajo, y con la oficina adentro");
} finally {
  await browser.close();
}
