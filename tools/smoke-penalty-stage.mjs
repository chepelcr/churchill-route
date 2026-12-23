// EL NIVEL DE PENALES (`content/world/stages.json → penaltyStages`), contra `vite preview`: se aparece junto al Faro sin
// reloj ni pedido, el ancla apunta al Lito Pérez, parado en la cancha sale «Empezar nivel», perder la tanda es
// perder el nivel y ganarla lo supera y abre el que sigue.   node tools/smoke-penalty-stage.mjs [url] [carpeta]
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
  assert.match(await page.locator(".penalty-offer").innerText(), /Empezar nivel/);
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
  // perder la tanda es perder el nivel: sin panel en medio, la pantalla de derrota
  const again = async () => {
    await page.evaluate(async ({ x, y }) => { const { p, cam } = Game.state; Object.assign(p, { x, y: y + 52, vx: 0, vy: 0 }); cam.x = x; cam.y = y; await WORLD2D.ready(x, y, 1600, 1000); }, at);
    await page.locator(".penalty-offer").click({ timeout: 20000 });
    await page.locator('.penalty-pad[data-settled="true"]').waitFor({ timeout: 60000 });
  };
  await end(false, true);
  await page.locator(".results-stats").waitFor({ timeout: 40000 });
  await shot("4-perdida");
  assert.match(await page.locator("h2").first().innerText(), /PERDISTE LOS PENALES/i);
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem("churchill_progress_v1") || "{}").clearedStages?.length || 0), 0, "perdido no queda superado");
  assert.equal(await page.getByText("+60s").count(), 0, "un nivel sin reloj no vende segundos");
  await page.getByText("Repetir").click();
  await again();
  await end(true, false);
  await page.locator(".results-stats").waitFor({ timeout: 40000 });
  await shot("6-resultados");
  const r = await page.evaluate(() => ({ cleared: JSON.parse(localStorage.getItem("churchill_progress_v1")).clearedStages, score: Game.state.score, coins: Game.state.runCoins, left: Game.state.shootout }));
  assert.ok(r.cleared.includes(at.id), "el nivel queda superado");
  assert.ok(r.score > 0 && r.coins > 0 && !r.left);
  assert.match(await page.locator(".results-stats").innerText(), /5 – 0/);
  assert.equal(await page.getByText("Siguiente nivel").count(), 1, "ganado, abre el Mercado");
  assert.deepEqual(errors, []);
  console.log(`nivel de penales OK: ${at.id}, ${r.score} puntos, ${r.coins} monedas`);
} finally {
  await browser.close();
}
