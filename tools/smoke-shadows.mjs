// LAS SOMBRAS SIGUEN AL SOL — medido, no mirado.
//
//   node tools/smoke-shadows.mjs [devUrl]
//
// Con Vite en desarrollo. Compara la sombra en píxeles y la luz 3D con
// la posición del disco de la bóveda, en la misma hora y fecha del juego.
import assert from "node:assert/strict";
import { chromium } from "playwright";
const url = process.argv[2] || "http://localhost:8734/";
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM });
const page = await browser.newPage({ viewport: { width: 900, height: 560 } });
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
try {
  await page.addInitScript(() => localStorage.setItem("churchill_tuning_v1", JSON.stringify({ resolution: "baja" })));
  await page.goto(url, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => window.Game?.state, null, { timeout: 30000 });
  // La calidad baja usa sólo Canvas. Fijar la fecha cambia el lado del
  // mediodía sin tocar la latitud, el reloj ni la dirección de la cámara.
  for (const month of [6, 12]) {
    await page.clock.setFixedTime(new Date(Date.UTC(2026, month - 1, 21, 12)));
    const out = await page.evaluate(measure);
    assert.deepEqual(out.contractKeys, ["x", "y", "z", "reach", "direct", "shadowAlpha", "elevationRad"]);
    assert.ok(out.sweep > 2 && out.worst < out.sweep / 6, JSON.stringify(out));
    assert.ok(out.alphaRange > 0.2 && out.sunlit > 100);
    assert.ok(month === 6 ? out.noonDy > 0 : out.noonDy < 0);
    assert.ok(out.maxError < 1e-10, JSON.stringify(out));
    const byArea = out.heights.slice(0, 4).map(([, h]) => h);
    assert.deepEqual(byArea, [...byArea].sort((a, b) => a - b));
    console.log(`[shadows] mes ${month}, ${out.sunlit} muestras con sol, barrido ${out.sweep.toFixed(2)} px, error máximo ${out.maxError.toExponential(2)}`);
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}

async function measure() {
  // Resolve the LIVE import chain, including Vite's HMR query. Importing a
  // clean daynight path after an edit can mint a second `cycle`; the smoke then
  // moves one clock while shadows read another and reports a frozen sun.
  const shadowsUrl = new URL("/src/render/c2d/shadows.js", location.href);
  const shadowsSource = await fetch(shadowsUrl).then((r) => r.text());
  const solarSpec = shadowsSource.match(/from\s+["']([^"']*\/render\/sun\.js[^"']*)["']/)?.[1];
  if (!solarSpec) throw new Error("smoke-shadows could not resolve shadows.js's live solar module");
  const solarUrl = new URL(solarSpec, shadowsUrl);
  const solarSource = await fetch(solarUrl).then((r) => r.text());
  const daySpec = solarSource.match(/from\s+["']([^"']*\/game\/daynight\.js[^"']*)["']/)?.[1];
  if (!daySpec) throw new Error("smoke-shadows could not resolve sun.js's live daynight module");
  const [dn, sh, solar] = await Promise.all([
    import(new URL(daySpec, solarUrl).href),
    import(shadowsUrl.href),
    import(solarUrl.href),
  ]);
  const sky = await import("/src/game/sky.js");
  const { sky: config, sunShadow: model } = await fetch("/src/assets/effects.json").then(r => r.json());
  const floor = config.light.minElevationDeg * Math.PI / 180;
  const pxPerM = window.WORLD2D.PX_PER_M;
  const contractKeys = Object.keys(solar.sunDirection3());
  let maxError = 0, worst = 0, previous = null, noonDy = 0;
  const xs = [], alphas = [];
  function compare(actual, expected) {
    maxError = Math.max(maxError, Math.abs(actual - expected));
  }
  function sample() {
    const sun = sky.sunPosition(), ray = solar.sunDirection3();
    const person = sh.sunShadow(1.7), block = sh.sunShadow(16);
    for (const angle of [0.22, Math.PI / 2, -Math.PI / 3]) {
      const local = sh.localShadow(block, angle), c = Math.cos(angle), s = Math.sin(angle);
      compare(local.dx * c - local.dy * s, block.dx);
      compare(local.dy * c + local.dx * s, block.dy);
      compare(local.alpha, block.alpha);
    }
    compare(Math.hypot(ray.x, ray.y, ray.z), 1);
    compare(ray.direct, solar.sunlight() * Math.max(0, Math.min(1, sun.z / model.horizonFade)));
    compare(ray.elevationRad, Math.atan2(ray.z, Math.hypot(ray.x, ray.y)));
    compare(ray.reach, 1 / Math.tan(ray.elevationRad));
    if (ray.elevationRad < floor - 1e-10) throw Error("Luz por debajo del límite");
    for (const [height, shadow] of [[1.7, person], [16, block]]) {
      const h = height * pxPerM;
      compare(shadow.alpha, ray.shadowAlpha);
      compare(shadow.dx, -h * ray.x / ray.z);
      compare(shadow.dy, -h * ray.y / ray.z);
      if (sun.z <= 0) {
        compare(shadow.alpha, 0);
        continue;
      }
      // Cálculo independiente en coordenadas polares. El azimut del disco
      // se mide desde el norte y el eje Y del mapa crece hacia el sur.
      const length = h / Math.tan(Math.max(floor, sun.elevation));
      compare(shadow.dx, -Math.sin(sun.azimuth) * length);
      compare(shadow.dy, Math.cos(sun.azimuth) * length);
      const opacity = model.alphaAtDusk + sun.z * (model.alphaAtNoon - model.alphaAtDusk);
      compare(shadow.alpha, opacity * solar.sunlight() * Math.min(1, sun.z / model.horizonFade));
    }
    return person;
  }
  // Amanecer, mediodía y atardecer, incluida la vuelta 1 → 0 del reloj.
  for (let i = -32; i < 224; i++) {
    dn.setDayCycle(true, ((i + 256) % 256) / 256, 0.5);
    const { dx, dy, alpha } = sample();
    alphas.push(alpha);
    if (i === 64) noonDy = dy;
    if (!alpha) { previous = null; continue; }
    if (previous != null) worst = Math.max(worst, Math.abs(dx - previous));
    previous = dx;
    xs.push(dx);
  }
  // El mismo lateral del carro, visto desde fuera, se aclara al mirar
  // hacia el sol. De noche no queda un reflejo solar fijo al girar.
  const { makeRig } = await import("/src/render/c2d/rig3d.js");
  const { vehicle3d } = await fetch("/src/assets/actors.json").then(r => r.json());
  const g = document.createElement("canvas").getContext("2d");
  function side(angle) {
    const cam = { x: 100 * Math.cos(angle), y: 100 * Math.sin(angle) };
    const rig = makeRig(g, 0, 0, angle, pxPerM, cam, "cam", vehicle3d.shade);
    rig.poly([[0, -1, 0], [0, 1, 0], [0, 1, 1], [0, -1, 1]], "#555555");
    return parseInt(g.fillStyle.slice(1, 3), 16);
  }
  for (const hour of [0.14, 0.43, 0.75]) {
    dn.setDayCycle(true, hour);
    const delta = side(0) - side(Math.PI);
    if (hour === 0.75 ? delta !== 0 : delta * sky.sunPosition().x <= 0)
      throw Error("La iluminación lateral perdió la posición del sol a " + hour);
  }
  // Las etapas con clima fijo tienen su propia hora aun con el reloj apagado.
  dn.setDayCycle(false);
  for (const [weather, hour] of Object.entries(config.fixed)) {
    window.Game.state.weather = weather;
    compare(sky.skyHour(), hour);
    const { alpha } = sample();
    if (weather === "night") compare(alpha, 0);
    if (weather === "sunny" && alpha <= 0) throw Error("Día fijo sin sombra");
  }
  // …y que la altura inferida de una huella crezca con su área.
  const heights = [
    ["caseta 6x6 m", { aabb: { x0: 0, y0: 0, x1: 15, y1: 15 }, wnd: 1 }],
    ["casa 10x10 m", { aabb: { x0: 0, y0: 0, x1: 25, y1: 25 }, wnd: 1 }],
    ["esquina 20x20 m", { aabb: { x0: 0, y0: 0, x1: 50, y1: 50 }, wnd: 1 }],
    ["mercado 70x60 m", { aabb: { x0: 0, y0: 0, x1: 175, y1: 150 }, wnd: 1 }],
    ["bodega 20x20 sin ventanas", { aabb: { x0: 0, y0: 0, x1: 50, y1: 50 }, wnd: 0 }],
  ].map(([name, b]) => [name, +sh.buildingHeightM(b).toFixed(2)]);
  return { contractKeys, heights, maxError, noonDy, worst, sunlit: xs.length,
    sweep: Math.max(...xs) - Math.min(...xs), alphaRange: Math.max(...alphas) - Math.min(...alphas) };
}
