// EL PASEO A PIE NO SE PEGA — mide el cuadro caminando por el Parque Mora y Cañas en 3D.
//
//   node tools/smoke-walk-perf.mjs [url] [--throttle 4]
//
// Contra `vite preview` (:8799). Arranca Recorrer ciudad, se baja en la entrada sur y mide tres cosas que una
// captura no puede probar:
//
//   1. EL SUELO NO SE REPINTA CON EL RELOJ. Con el reloj a mitad de un atardecer y el peatón quieto girando la
//      cámara, la paleta del suelo cambia de a 1/64 y antes eso repintaba todos los trozos de 1024², de a dos por
//      cuadro. Ahora el tinte del material lo absorbe: `ground.painted` no puede subir.
//   2. LO QUIETO NO SE REARMA. Caminando, el recolector puede armar mallas nuevas para lo que entra a la vista,
//      no rearmar cada cuadro lo que ya tenía: `collector.built` por segundo queda acotado.
//   3. EL CUADRO. p50 y p95 de los cuadros de rAF caminando, y cuántos pasan de 50 ms. En headless el rasterizado
//      es por software, así que los topes son blandos: lo que hay que cazar es un orden de magnitud, no 2 ms.
//      Para comparar dos versiones, A/B intercalado con la misma CPU frenada (`--throttle`), como pide CLAUDE.md.
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { onboard } from "./lib/onboarded.mjs";

const url = new URL("?render=auto", process.argv.find((a) => a.startsWith("http")) || "http://localhost:8799/").href;
const throttleAt = process.argv.indexOf("--throttle");
const throttle = throttleAt > 0 ? Number(process.argv[throttleAt + 1]) || 1 : 1;
const browser = await chromium.launch({ args: ["--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const errors = [];
// WALK_PERF_REPORT=1: sólo informa, para medir A/B una versión vieja que no pasa las compuertas
const check = process.env.WALK_PERF_REPORT ? (ok, msg) => { if (!ok) console.log(`[walk-perf] (no exige) ${msg}`); } : assert.ok;
try {
  const context = await browser.newContext({ viewport: { width: 1100, height: 620 }, serviceWorkers: "block" });
  const page = await context.newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  await onboard(page); // la intro y la bienvenida, hechas (tools/lib/onboarded.mjs)
  await page.addInitScript(() => {
    localStorage.setItem("churchill_intro_seen_v1", "1");
    localStorage.setItem("churchill_lang_v1", "es");
  });
  await page.goto(url);
  // al volante de una vez: la ciudad abierta ya no sale en Recorrer (es Historia, que empieza a pie)
  const start = await page.evaluate(() => { const f = WORLD2D.landmarkById("kios_paseo1"); return [f.x, f.y]; });
  await page.goto(new URL(`?render=2d&editorPlay=1&x=${start[0]}&y=${start[1]}`, url).href);
  await page.waitForFunction(() => Game.state.running && Game.state.mode === "explore");
  await page.evaluate(() => {
    const { state } = Game, ppm = WORLD2D.PX_PER_M, park = WORLD2D.CENTRO.places.find((p) => p.id === "mora");
    const c = Math.cos(park.ang), s = Math.sin(park.ang);
    const x = park.ox + (7.8 * c - 55 * s) * ppm, y = park.oy + (7.8 * s + 55 * c) * ppm;
    Object.assign(state.p, { x, y, a: park.ang - Math.PI / 2, vx: 0, vy: 0, speed: 0, drift: 0 });
    state.cam.x = x; state.cam.y = y; state.carrying = null;
    // a mitad del primer atardecer: el sol ocupa 0–0,42 del día y mezcla su último tercio hacia la tarde, así que
    // de aquí en adelante la paleta del suelo cambia de a 1/64 cada ~1,3 s
    Game.setDayClock(0.35);
  });
  await page.waitForFunction(() => Game.state.parkOffer, null, { timeout: 30000 });
  await page.keyboard.press("e");
  await page.waitForFunction(() => Game.state.parkWalk?.phase === "walking"
    && document.querySelector("#game-perspective")?.style.visibility === "visible", null, { timeout: 30000 });
  if (throttle > 1) await (await context.newCDPSession(page)).send("Emulation.setCPUThrottlingRate", { rate: throttle });

  // calentar: que el suelo de alrededor quede pintado y lo quieto con malla propia
  await page.evaluate(() => Game.setParkWalkStick(0, -1));
  await page.waitForTimeout(2500);
  await page.evaluate(() => Game.setParkWalkStick(0, 0));
  await page.waitForTimeout(4000);

  // 1) quieto, con el reloj corriendo en plena mezcla: cada escalón de la paleta repintaba todos los trozos
  const p0 = await page.evaluate(() => window.__three.ground.painted);
  await page.waitForTimeout(5000);
  const repaint = await page.evaluate((p0) => ({ painted: window.__three.ground.painted - p0, chunks: window.__three.ground.chunks }), p0);
  console.log(`[walk-perf] 5 s quieto en pleno atardecer: ${repaint.painted} trozos repintados (de ${repaint.chunks})`);
  check(repaint.painted === 0, "el suelo se repintó con el reloj: el tinte de la hora no lo está absorbiendo");

  // 2) y 3) caminar en un óvalo por la plaza midiendo cada cuadro
  const walk = await page.evaluate(async (seconds) => {
    const times = [], built0 = window.__three.collector.built;
    let last = performance.now(), running = true;
    const frame = (t) => { times.push(t - last); last = t; if (running) requestAnimationFrame(frame); };
    requestAnimationFrame(frame);
    const t0 = performance.now();
    while (performance.now() - t0 < seconds * 1000) {
      const k = (performance.now() - t0) / 1000;
      Game.setParkWalkStick(Math.sin(k * 0.9) * 0.6, -0.85);
      await new Promise((r) => setTimeout(r, 100));
    }
    running = false;
    Game.setParkWalkStick(0, 0);
    const built = window.__three.collector.built - built0;
    times.shift();
    times.sort((a, b) => a - b);
    const q = (f) => times[Math.min(times.length - 1, Math.floor(f * times.length))];
    return { frames: times.length, p50: q(0.5), p95: q(0.95), over50: times.filter((t) => t > 50).length, builtPerS: built / seconds };
  }, 10);
  console.log(`[walk-perf] caminando 10 s${throttle > 1 ? ` con la CPU frenada ${throttle}×` : ""}: ${walk.frames} cuadros, p50 ${walk.p50.toFixed(1)} ms, p95 ${walk.p95.toFixed(1)} ms, ${walk.over50} sobre 50 ms; ${walk.builtPerS.toFixed(1)} mallas armadas/s`);
  check(walk.builtPerS <= 6, `el recolector arma ${walk.builtPerS.toFixed(1)} mallas por segundo caminando: lo quieto se está rearmando`);
  check(walk.p95 < 250 * Math.max(1, throttle / 2), `p95 de ${walk.p95.toFixed(1)} ms: el paseo va a saltos`);
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
