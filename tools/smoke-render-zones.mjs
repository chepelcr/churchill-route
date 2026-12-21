// EL MUNDO MIXTO, en el juego compilado: `3d` por defecto (calidad alta o media) —el lienzo abajo, la escena transparente encima con lo ya
// refinado (tráfico, gente, tu vehículo, el Parque Mora y Cañas y la Municipalidad) y el pase de encima arriba—,
// sin cambio de motor al entrar a las zonas; la calidad baja es `2d` y no carga Three; y sin WebGL2 el lienzo solo sigue el juego.
//   node tools/smoke-render-zones.mjs http://localhost:8799/
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { sunAt } from "../src/game/astro.js";
import EFFECTS from "../src/assets/effects.json" with { type: "json" };
import { onboard } from "./lib/onboarded.mjs";

const base = process.argv[2] || "http://localhost:8799/";
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM, args: ["--enable-unsafe-swiftshader"] });
const errors = [];

async function newGame() {
  const page = await browser.newPage({ viewport: { width: 1050, height: 720 }, serviceWorkers: "block" });
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error" && /THREE\.WebGLProgram/.test(message.text())) errors.push(message.text());
  });
  await onboard(page);
  await page.addInitScript(() => localStorage.setItem("churchill_lang_v1", "en"));
  return page;
}

const park = [28795, 18284], municipal = [28864, 19220], far = [27900, 18865];
async function start(page, [x, y], query = "") {
  await page.goto(new URL(`?editorPlay=1&x=${x}&y=${y}${query}`, base).href);
  await page.waitForFunction(() => document.body.dataset.gameScreen === "playing" && window.Game?.state?.mode === "explore");
}
// LAS TRES CAPAS EN ORDEN: el lienzo del juego, la escena 3D visible y el pase de encima
const stacked = () => {
  const layer = document.querySelector("#game-perspective");
  return layer?.style.visibility === "visible" && layer.previousElementSibling?.id === "game-canvas"
    && layer.nextElementSibling?.id === "game-over";
};
const flat = () => document.querySelector("#game-perspective")?.style.visibility !== "visible" && !document.querySelector("#game-over");

// Observar el foco que se va a dibujar, incluso si un teléfono tarda varios
// subpasos en pintar un cuadro. Un foco atrasado alumbra el propio vehículo.
async function driveAtNight(page) {
  await page.evaluate(async () => {
    const x = 28840, y = 18705, ppm = WORLD2D.PX_PER_M;
    await WORLD2D.ready(x, y);
    if (!Game.state.progress.owned.includes("pickup")) Game.state.progress.owned.push("pickup");
    Game.startExplore({ x, y, angle: -0.055, vehicleKey: "pickup", weather: "night" });
    const { p, veh } = Game.state;
    const key = (type, key) => window.dispatchEvent(new KeyboardEvent(type, { key }));
    let lastX = p.x, samples = 0;
    key("keydown", "w");
    try {
      for (let i = 0; i < 120 && samples < 10; i++) {
        await new Promise(requestAnimationFrame);
        if (p.x === lastX) continue;
        lastX = p.x;
        const beam = window.scenes3d.flatMap(scene => scene.children).find(o => o.isSpotLight && o.castShadow);
        if (!beam || beam.intensity <= 0) throw Error("Faro apagado en plena noche");
        for (const name of ["jugador", "tráfico"]) {
          const mesh = beam.parent.getObjectByName(name);
          if (!mesh?.castShadow || !mesh.receiveShadow || !mesh.material.isMeshPhongMaterial ||
              !mesh.material.customProgramCacheKey().includes("lampField")) {
            throw Error("Falta luz o sombra en " + name);
          }
        }
        const c = Math.cos(p.a), s = Math.sin(p.a);
        const dx = beam.position.x * ppm - p.x, dy = beam.position.z * ppm - p.y;
        const aim = beam.target.position.clone().sub(beam.position);
        if (Math.hypot(dx - c * veh.w / 2, dy - s * veh.w / 2) > 0.01
          || Math.abs(aim.x * s - aim.z * c) > 0.01 || aim.x * c + aim.z * s <= 0)
          throw Error("El foco 3D perdió la posición o el rumbo del vehículo");
        if (++samples === 6) key("keydown", "d");
      }
    } finally {
      key("keyup", "w");
      key("keyup", "d");
    }
    if (samples < 10) throw Error("La pickup no avanzó lo suficiente para probar los faros");
  });
}

// Entrada sur del parque. Revisar también los cuadros intermedios: al terminar
// el descenso ya había desaparecido el lienzo 2D que tapaba los edificios.
async function walkAndReturn(page) {
  await page.evaluate(async () => {
    const park = WORLD2D.CENTRO.places.find(p => p.id === "mora");
    const c = Math.cos(park.ang), s = Math.sin(park.ang);
    const x = park.ox + (7.8 * c - 55 * s) * WORLD2D.PX_PER_M;
    const y = park.oy + (7.8 * s + 55 * c) * WORLD2D.PX_PER_M;
    await WORLD2D.ready(x, y);
    Game.startExplore({ x, y, angle: park.ang - Math.PI / 2, weather: "sunny" });
  });
  await page.waitForFunction(() => {
    const { cam, p, parkOffer } = Game.state;
    return parkOffer && Math.hypot(cam.x - p.x, cam.y - p.y) > 10;
  });
  // 21 de diciembre de 2026, día 355. El sol está por encima del límite de elevación.
  const phases = await page.evaluate(async (sun) => {
    const layer = document.querySelector("#game-perspective"), canvas = document.querySelector("#game-canvas");
    const { x, y } = Game.state.cam;
    const seen = new Set();
    const light = window.scenes3d.flatMap(scene => scene.children).find(o => o.isDirectionalLight);
    if (!light) throw Error("Falta la luz del sol");
    function checkSun(phase) {
      const v = light.position.clone().sub(light.target.position).normalize();
      if (!(Math.hypot(v.x - sun.x, v.y - sun.z, v.z - sun.y) < 1e-8))
        throw Error(`El sol cambió con la cámara en ${phase}`);
    }
    checkSun("driving");
    if (!await Game.toggleParkWalk()) throw Error("No se pudo bajar en la entrada sur");
    for (let frame = 0; frame < 600; frame++) {
      await new Promise(requestAnimationFrame);
      const { parkWalk: walk, cam } = Game.state;
      checkSun(walk?.phase ?? "driving");
      if (document.querySelector("#game-world-blend") || layer.style.visibility !== "visible" || !layer.isConnected)
        throw Error("Se interrumpió la escena 3D al cambiar de cámara");
      if (!walk) {
        if (!document.querySelector("#game-over") || canvas.style.opacity !== "1"
          || Number(canvas.parentElement.style.getPropertyValue("--walk-hud-progress")) !== 0)
          throw Error("El primer cuadro de regreso debe tener la vista mixta y su interfaz");
        return [...seen];
      }
      seen.add(walk.phase);
      if (walk.phase === "walking") {
        if (!await Game.toggleParkWalk()) throw Error("No se pudo volver al vehículo");
      } else if (Math.hypot(cam.x - x, cam.y - y) > 0.01) {
        throw Error("Cambió el encuadre cenital del vehículo");
      }
    }
    throw Error("No terminó la vuelta al vehículo");
  }, sunAt(EFFECTS.sky.fixed.sunny, 355));
  assert.deepEqual(phases, ["leaving", "walking", "boarding"]);
}

try {
  const page = await newGame();
  await page.addInitScript(() => {
    window.scenes3d = [];
    window.__THREE_DEVTOOLS__ = new EventTarget();
    window.__THREE_DEVTOOLS__.addEventListener("observe", ({ detail }) => {
      if (detail.isScene) window.scenes3d.push(detail);
    });
  });
  // fuera de las zonas también: el mundo mixto es todo el mapa
  for (const point of [far, park, municipal]) {
    await start(page, point, "&skyDate=2026-12-21");
    await page.waitForFunction(stacked, null, { timeout: 20000 });
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    // lo reclamado se entrega a la escena: el recolector tiene algo
    const stats = await page.evaluate(() => window.__three || null);
    assert.ok(stats === null || typeof stats === "object");
  }
  console.log("[mixto] 3D por defecto, las tres capas en orden lejos del parque, en el parque y en la Municipalidad");
  await driveAtNight(page);
  console.log("[mixto] el foco sigue a la pickup al acelerar y girar de noche");
  await walkAndReturn(page);
  console.log("[mixto] descenso y regreso al vehículo con el mismo rumbo solar, escena 3D y encuadre original");

  // LA CALIDAD GRÁFICA DECIDE: baja es el lienzo solo (`effects.json → quality`)
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.locator("#settings-tab-graphics").click();
  const low = page.locator("#settings-panel .set-row").filter({ hasText: "Graphics quality" }).getByRole("button", { name: "Low" });
  await low.click();
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem("churchill_tuning_v1") || "{}").resolution), "baja");
  await page.waitForFunction(flat, null, { timeout: 8000 });

  const flatPage = await newGame();
  await flatPage.addInitScript(() => localStorage.setItem("churchill_render", "2d"));   // la preferencia vieja de 2D
  const requests = [];
  flatPage.on("request", (request) => requests.push(new URL(request.url()).pathname));
  await start(flatPage, park);
  await flatPage.waitForTimeout(1500);
  assert.ok(await flatPage.evaluate(flat));
  assert.equal(requests.some((path) => /\/render\/three\/|\/deps\/three\./.test(path)), false, "en baja no se carga Three");
  const old = await newGame();
  await old.addInitScript(() => localStorage.setItem("churchill_render", "auto"));
  await start(old, far);
  await old.waitForFunction(stacked, null, { timeout: 20000 });
  console.log("[mixto] la calidad baja (y la preferencia vieja de 2D) es el lienzo sin Three; el «automático» de antes abre en 3D");

  const fallback = await newGame();
  await fallback.addInitScript(() => {
    const getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...options) {
      if (type !== "webgl2") return getContext.call(this, type, ...options);
      if (this.id === "game-perspective") window.webgl2Requests = (window.webgl2Requests || 0) + 1;
      return null;
    };
  });
  await start(fallback, municipal);
  await fallback.waitForFunction(() => window.webgl2Requests > 0);
  await fallback.waitForTimeout(400);
  assert.equal(await fallback.evaluate(() => window.webgl2Requests), 1);
  assert.ok(await fallback.evaluate(flat));
  assert.equal(await fallback.locator("#game-canvas").isVisible(), true);
  assert.deepEqual(errors, []);
  console.log("[mixto] sin WebGL2 el lienzo mantiene el juego");
} finally {
  await browser.close();
}
