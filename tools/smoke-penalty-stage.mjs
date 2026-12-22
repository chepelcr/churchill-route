// EL NIVEL DE PENALES (`content/world/stages.json → penaltyStages`), contra `vite preview`: se aparece junto al Faro sin
// reloj ni pedido, el ancla apunta al Lito Pérez, parado en la cancha sale «Empezar minijuego», perder deja intentar de
// nuevo y ganar supera el nivel.   node tools/smoke-penalty-stage.mjs [url] [carpeta]
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { onboard } from "./lib/onboarded.mjs";

const url = process.argv[2] || "http://localhost:8799/", dir = process.argv[3];
const browser = await chromium.launch({ args: ["--enable-unsafe-swiftshader"] });
try {
  const page = await browser.newPage({ viewport: { width: 740, height: 340 }, deviceScaleFactor: dir ? 2 : 1, locale: "es-CR" });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await onboard(page);
  await page.goto(`${url}?editorPlay=1&x=24300&y=18840`);
  await page.waitForFunction(() => document.body.dataset.gameScreen === "playing" && window.WORLD2D, null, { timeout: 40000 });
  const shot = async (name) => { if (dir) await page.screenshot({ path: `${dir}/${name}.png` }); };
  const at = await page.evaluate(() => {
    const W = WORLD2D, i = W.STAGES.findIndex((s) => s.kind === "penalties"), s = W.STAGES[i];
    Game.startStage(i);
    const from = W.landmarkById(s.start), to = W.landmarkById(s.venue), p = Game.state.p;
    return { id: s.id, away: Math.hypot(p.x - from.x, p.y - from.y) / W.PX_PER_M, want: Math.atan2(to.y - p.y, to.x - p.x), x: to.x, y: to.y };
  });
  await page.waitForTimeout(2500);
  await shot("1-faro");
  const s0 = await page.evaluate(() => ({ a: window.__compassAngle, clock: Game.state.timeLeft, order: Game.state.pendingOrder, load: Game.state.carrying, offer: Game.state.penaltyOffer }));
  const [pin, dial] = [await page.locator(".hud-right").boundingBox(), await page.evaluate(() => Game.state.compassAt)];
  assert.ok(Math.abs(dial.y - pin.y - pin.height / 2) < 1 && dial.x < pin.x && pin.x - dial.x < 50, "el ancla va junto al botón de ubicaciones");
  assert.ok(at.away < 40, `se aparece a ${at.away.toFixed(0)} m del Faro`);
  assert.ok(Math.abs(Math.sin(s0.a - at.want)) < 0.05 && Math.cos(s0.a - at.want) > 0, "el ancla apunta al estadio");
  assert.deepEqual([s0.clock, s0.order, s0.load, s0.offer], [null, null, null, false], "sin reloj, sin pedido y sin oferta en el Faro");

  await page.evaluate(async ({ x, y }) => {
    const { p, cam } = Game.state;
    Object.assign(p, { x, y: y + 52, vx: 0, vy: 0 }); cam.x = x; cam.y = y;
    await WORLD2D.ready(x, y, 1600, 1000);
  }, at);
  await page.locator(".penalty-offer").waitFor({ timeout: 20000 });
  assert.match(await page.locator(".penalty-offer").innerText(), /Empezar minijuego/);
  assert.equal(await page.locator(".district-tab").count(), 0, "en el estadio sólo va el marcador");
  assert.equal(await page.locator(".scoreboard").count(), 1);
  await shot("2-estadio");
  await page.locator(".penalty-offer").click();
  await page.waitForFunction(() => Game.state.shootout?.stage === "off", null, { timeout: 30000, polling: 30 });
  await page.waitForTimeout(350);
  await shot("2b-bajandose");
  await page.locator('.penalty-pad[data-settled="true"]').waitFor({ timeout: 60000 });
  assert.equal(await page.locator(".team-grid").count(), 0, "en el nivel no se elige equipo");
  await shot("3-tiro");
  // la tanda se define en el modelo: lo que se prueba es el nivel, no la puntería
  const end = (mine, theirs) => page.evaluate(([mine, theirs]) => {
    const { g } = Game.state.shootout;
    g.kicks = [Array(5).fill(mine), Array(5).fill(theirs)]; g.phase = "result"; g.outcome = "goal"; g.t = 9;
  }, [mine, theirs]);
  await end(false, true);
  await page.locator(".penalty-panel").waitFor({ timeout: 20000 });
  assert.equal(await page.evaluate(() => Game.state.over || Game.state.won), false, "perder no acaba el nivel");
  await shot("4-perdida");
  await page.locator(".penalty-panel .btn.gold").click();
  await page.locator(".penalty-panel").waitFor({ state: "detached" });
  await page.locator('.penalty-pad[data-settled="true"]').waitFor({ timeout: 20000 });
  await end(true, false);
  await page.locator(".penalty-panel").waitFor({ timeout: 20000 });
  assert.equal(await page.locator(".penalty-panel .btn").count(), 1, "ganada, sólo queda terminar");
  await shot("5-ganada");
  await page.locator(".penalty-panel .btn.gold").click();
  await page.locator(".results-stats").waitFor({ timeout: 40000 });
  await shot("6-resultados");
  const r = await page.evaluate(() => ({ cleared: JSON.parse(localStorage.getItem("churchill_progress_v1")).clearedStages, score: Game.state.score, coins: Game.state.runCoins, left: Game.state.shootout }));
  assert.ok(r.cleared.includes(at.id), "el nivel queda superado");
  assert.ok(r.score > 0 && r.coins > 0 && !r.left);
  assert.match(await page.locator(".results-stats").innerText(), /5 – 0/);
  // con el Paseo sin hacer, este nivel no puede ser un atajo al que sigue
  assert.equal(await page.getByText("Siguiente nivel").count(), 0, "«Siguiente» se salta el candado");
  assert.deepEqual(errors, []);
  console.log(`nivel de penales OK: ${at.id}, ${r.score} puntos, ${r.coins} monedas`);
} finally {
  await browser.close();
}
