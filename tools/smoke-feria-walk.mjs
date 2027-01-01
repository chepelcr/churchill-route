// LA FERIA A PIE: el vehículo parado en el tablado ofrece bajarse, se camina entre los juegos sin atravesarlos ni salirse por
// la baranda, y el set del DJ crece al acercarse. Contra `vite preview`: node tools/smoke-feria-walk.mjs [url] [carpeta]
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { onboard } from "./lib/onboarded.mjs";

const base = process.argv[2] || "http://localhost:8799/", shots = process.argv[3];
const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--autoplay-policy=no-user-gesture-required"] });
const page = await browser.newPage({ viewport: { width: 1000, height: 560 } }), errors = [];
page.on("pageerror", (e) => errors.push(e.message));
await onboard(page);
await page.addInitScript(() => localStorage.setItem("churchill_lang_v1", "es"));
await page.goto(new URL("?render=2d", base).href);   // la portada, liviana; al bajarse entra la vista 3D
// al volante de una vez: la ciudad abierta ya no sale en Recorrer (es Historia, que empieza a pie)
const start = await page.evaluate(() => { const f = WORLD2D.landmarkById("kios_paseo1"); return [f.x, f.y]; });
await page.goto(new URL(`?render=2d&editorPlay=1&x=${start[0]}&y=${start[1]}`, base).href);
await page.waitForFunction(() => Game.state.running && Game.state.mode === "explore");
await page.evaluate(() => {
  const { state } = Game, L = WORLD2D.FERIA[0], x = L.entrance.x, y = L.entrance.y + 40;
  Object.assign(state.p, { x, y, a: Math.PI / 2, vx: 0, vy: 0, speed: 0, drift: 0 });
  state.cam.x = x; state.cam.y = y; state.carrying = null; state.pendingOrder = null;
});
await page.waitForFunction(() => Game.state.parkOffer && Game.state.parkPlace === "feria", null, { timeout: 60000 });
assert.match(await page.locator(".park-action").innerText(), /feria/i, "el botón nombra la feria");
assert.ok(await page.evaluate(() => Game.toggleParkWalk()), "no dejó bajarse en la feria");
await page.waitForFunction(() => Game.state.parkWalk?.phase === "walking", null, { timeout: 60000 });
if (shots) await page.screenshot({ path: `${shots}/feria-pie-0.png` });

// caminar derecho a la tarima: se frena afuera de ella, y el set suena más fuerte
const near = (from) => page.evaluate(async (from) => {
  const { state } = Game, W = WORLD2D, dj = W.ATTRACTIONS.find((A) => A.kind === "dj"), a = state.parkWalk.actor, ppm = W.PX_PER_M;
  if (from) { a.x = dj.x + from[0] * ppm; a.y = dj.y + from[1] * ppm; state.parkWalk.cam = null; }
  state.parkWalk.lookYaw = state.parkWalk.cameraFacing = Math.atan2(dj.y - a.y, dj.x - a.x);
  Game.setParkWalkStick(0, -1.5);
  await new Promise((ok) => setTimeout(ok, 6000));
  Game.setParkWalkStick(0, 0);
  return { d: Math.hypot(a.x - dj.x, a.y - dj.y) / ppm, dj: Game.sfx?.mix?.dj ?? null };
}, from);
const far = await near(null), close = await near([0, -26]);
assert.ok(close.d > 12 && close.d < 26, `la tarima frena al caminante y se llega cerca (${close.d.toFixed(1)} m)`);
if (far.dj != null) assert.ok(close.dj > far.dj * 1.3, `el DJ suena más fuerte de cerca (${far.dj} → ${close.dj})`);
if (shots) await page.screenshot({ path: `${shots}/feria-pie-1.png` });
// contra la baranda del mar: no se sale del tablado
const edge = await page.evaluate(async () => {
  const { state } = Game, L = WORLD2D.FERIA[0], a = state.parkWalk.actor, ppm = WORLD2D.PX_PER_M;
  // la baranda del mar: el canto del tablado, que `y1` ya cuenta también el islote
  const sea = Math.max(...L.polys[0].filter((_, i) => i % 2));
  // desde varios puntos: en alguno puede haber alguien bailando justo en el camino
  const runs = []; let went = 0;
  for (const x of [26320, 26180, 26040, 26460, 26600]) {
    a.x = x; a.y = sea - 45; state.parkWalk.cam = null; state.parkWalk.lookYaw = state.parkWalk.cameraFacing = Math.PI / 2; const y0 = a.y;
    Game.setParkWalkStick(0, -1.5); for (let i = 0; i < 45; i++) await new Promise((ok) => requestAnimationFrame(ok)); Game.setParkWalkStick(0, 0);   // por cuadros: en una máquina lenta 3 s son dos pasos
    runs.push(Math.round(a.y - y0)); went = Math.max(went, a.y - y0); if (a.y >= sea) return { y: a.y, max: sea, runs };
  }
  return { y: a.y, max: sea, went, runs };
});
assert.ok(edge.y < edge.max && edge.went > 3, `la baranda frena (${JSON.stringify(edge)})`);
// el botón de Recorrer: directo adentro, a pie, de noche y sin vehículo
await page.goto(new URL("?render=2d", base).href);
await page.getByRole("button", { name: /^Recorrer/ }).click();
await page.locator('[data-realm="feria"]').click();
await page.waitForFunction(() => Game.state.running && Game.state.parkWalk?.place === "feria", null, { timeout: 60000 });
assert.ok(await page.evaluate(() => { const { parkWalk: w, weather } = Game.state, L = WORLD2D.FERIA[0]; return w.direct && weather === "night" && w.actor.y > L.entrance.y && w.actor.y < L.y1; }), "se aparece adentro de la feria");
assert.deepEqual(errors, []);
await browser.close();
console.log("✓ la feria a pie:", JSON.stringify({ far, close, edge }));
