// LA MISIÓN DE PENALES (`content/world/stages.json → penaltyStages`), contra `vite preview`: se aparece en una esquina del Lito Pérez, sin reloj ni
// pedido y con «Empezar misión» a la vista; perder la tanda es perder la misión y ganarla la supera y abre la que sigue. Y desde Historia: cuando
// le toca, en el estadio sale sólo ella y entra derecho a la tanda; ya ganada, vuelven los penales de siempre.
//   node tools/smoke-penalty-stage.mjs [url] [carpeta]
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { onboard } from "./lib/onboarded.mjs";

const url = process.argv[2] || "http://localhost:8799/", dir = process.argv[3];
const SLOW = 150000;   // sin tarjeta gráfica la tanda corre a unos pocos cuadros por segundo, y cada cuadro avanza a lo sumo 0,05 s
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM, args: ["--enable-unsafe-swiftshader"] });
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
    const to = W.landmarkById(s.venue), p = Game.state.p;
    return { id: s.id, i, num: s.num, away: Math.hypot(p.x - to.x, p.y - to.y) / W.PX_PER_M, want: Math.atan2(to.y - p.y, to.x - p.x), px: p.x, py: p.y, x: to.x, y: to.y };
  });
  await page.locator(".penalty-offer").waitFor({ timeout: 30000 });
  await shot("1-estadio");
  const s0 = await page.evaluate(() => ({ a: window.__compassAngle, clock: Game.state.timeLeft, order: Game.state.pendingOrder, load: Game.state.carrying, offer: Game.state.penaltyOffer }));
  const [pin, dial] = [await page.locator(".hud-right").boundingBox(), await page.evaluate(() => Game.state.compassAt)];
  assert.ok(Math.abs(dial.y - pin.y - pin.height / 2) < 1 && dial.x < pin.x && pin.x - dial.x < 50, "el ancla va junto al botón de ubicaciones");
  assert.ok(at.away < 60, `se aparece a ${at.away.toFixed(0)} m del centro de la cancha`);
  assert.match(await page.locator(".hud-top").innerText(), new RegExp(`Misión ${at.num}`, "i"), "haciéndola, su rótulo");
  assert.ok(Math.abs(Math.sin(s0.a - at.want)) < 0.05 && Math.cos(s0.a - at.want) > 0, "el ancla apunta al estadio");
  assert.deepEqual([s0.clock, s0.order, s0.load, s0.offer], [null, null, null, true], "sin reloj, sin pedido y ya en la cancha");
  assert.match(await page.locator(".penalty-offer").innerText(), /Empezar misión/);
  assert.equal(await page.locator(".district-tab").count(), 0, "en el estadio sólo va el marcador");
  assert.equal(await page.locator(".scoreboard").count(), 1);
  await page.locator(".penalty-offer").click();
  await page.waitForFunction(() => Game.state.shootout?.stage === "off", null, { timeout: 30000, polling: 30 });
  await page.waitForTimeout(350);
  await shot("2b-bajandose");
  await page.locator('.penalty-pad[data-settled="true"]').waitFor({ timeout: SLOW });
  assert.equal(await page.locator(".team-grid").count(), 0, "en el nivel no se elige equipo");
  await shot("3-tiro");
  // la tanda se define en el modelo: lo que se prueba es el nivel, no la puntería
  const end = (mine, theirs) => page.evaluate(([mine, theirs]) => {
    const { g } = Game.state.shootout;
    g.kicks = [Array(5).fill(mine), Array(5).fill(theirs)]; g.phase = "result"; g.outcome = "goal"; g.t = 9;
  }, [mine, theirs]);
  // perder la tanda es perder el nivel: sin panel en medio, la pantalla de derrota
  const again = async () => {
    await page.locator(".penalty-offer").click({ timeout: 20000 });
    await page.locator('.penalty-pad[data-settled="true"]').waitFor({ timeout: SLOW });
  };
  await end(false, true);
  await page.locator(".results-stats").waitFor({ timeout: SLOW });
  await shot("4-perdida");
  assert.match(await page.locator("h2").first().innerText(), /PERDISTE LOS PENALES/i);
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem("churchill_progress_v1") || "{}").clearedStages?.length || 0), 0, "perdido no queda superado");
  assert.equal(await page.getByText("+60s").count(), 0, "un nivel sin reloj no vende segundos");
  await page.getByText("Repetir").click();
  await again();
  await end(true, false);
  await page.locator(".results-stats").waitFor({ timeout: SLOW });
  await shot("6-resultados");
  const r = await page.evaluate(() => ({ cleared: JSON.parse(localStorage.getItem("churchill_progress_v1")).clearedStages, score: Game.state.score, coins: Game.state.runCoins, left: Game.state.shootout }));
  assert.ok(r.cleared.includes(at.id), "el nivel queda superado");
  assert.ok(r.score > 0 && r.coins > 0 && !r.left);
  assert.match(await page.locator(".results-stats").innerText(), /5 – 0/);
  assert.equal(await page.getByText("Siguiente misión").count(), 1, "ganada, abre el Mercado");
  // DESDE HISTORIA, parado en la misma esquina
  const arrive = (cleared) => page.evaluate(async ({ cleared, px, py }) => {
    const s = Game.state; Game.quit(); s.progress.clearedStages = cleared;
    Game.startExplore({ vehicleKey: s.vehicleKey, x: px, y: py, angle: 0, story: true, weather: "sunny" }); await WORLD2D.ready(px, py, 1600, 1000);
  }, { cleared, px: at.px, py: at.py });
  const offers = async () => [await page.locator(".mission-offer").count(), await page.locator(".penalty-offer").count()];
  await page.goto(`${url}?editorPlay=1&x=${at.px}&y=${at.py}`);
  await page.waitForFunction(() => document.body.dataset.gameScreen === "playing" && window.WORLD2D, null, { timeout: 40000 });
  await arrive(["s1", "s2", at.id]);
  await page.locator(".penalty-offer").waitFor({ timeout: 20000 });
  assert.deepEqual(await offers(), [0, 1], "ya ganada, los penales de siempre");
  await arrive(["s1", "s2"]);
  await page.locator(".mission-offer").waitFor({ timeout: 20000 });
  assert.deepEqual(await offers(), [1, 0], "le toca a la misión: sólo ella");
  assert.doesNotMatch(await page.locator(".hud-top").innerText(), /Misión/i, "el rótulo, sólo haciéndola");
  await shot("7-historia");
  await page.locator(".mission-offer .btn").click();
  await page.waitForFunction(() => document.body.dataset.gameScreen === "penalties" && !!Game.state.shootout && Game.state.story, null, { timeout: SLOW });
  assert.deepEqual(errors, []);
  console.log(`misión de penales OK: ${at.id}, ${r.score} puntos, ${r.coins} monedas; en Historia entra derecho a la tanda`);
} finally {
  await browser.close();
}
