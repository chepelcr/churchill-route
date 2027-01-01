// UNA MISIÓN DESDE HISTORIA, de punta a punta: se entra por la portada, el ancla lleva al puesto de la misión, parado ahí se ofrece, arranca
// donde uno está, se ganan sus entregas y se sigue en la misma ciudad con la que sigue.
// Contra `vite preview`:   node tools/smoke-story-missions.mjs [url] [carpeta de fotos]
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { onboard } from "./lib/onboarded.mjs";

const url = process.argv[2] || "http://localhost:8799/", dir = process.argv[3];
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM, args: ["--enable-unsafe-swiftshader"] });
try {
  const page = await browser.newPage({ viewport: { width: 740, height: 340 }, deviceScaleFactor: dir ? 2 : 1, locale: "es-CR" }), errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await onboard(page);
  await page.goto(`${url}#inicio`);
  const shot = async (name) => { if (dir) await page.screenshot({ path: `${dir}/${name}.png` }); };
  await page.locator("[data-mode=city]").click({ timeout: 40000 });
  await page.waitForFunction(() => document.body.dataset.gameScreen === "playing" && Game.state.story && !Game.state.arriving, null, { timeout: 60000 });
  await page.waitForTimeout(1500);
  await shot("1-a-pie");
  assert.match(await page.locator(".story-tip").innerText(), /Misión 1/);
  const card = () => page.locator(".hud-top").innerText();
  assert.doesNotMatch(await card(), /Misión/i, "el rótulo de la misión sale sólo mientras se hace");
  // al volante, parado en el puesto
  const at = await page.evaluate(async () => {
    const W = WORLD2D, s = Game.state, k = W.landmarkById(W.STAGES[0].kiosks[0]), [x, y] = k.spawn;
    Game.startExplore({ vehicleKey: s.vehicleKey, x, y: y, angle: 0, story: true, weather: "sunny" });
    await W.ready(x, y, 1600, 1000);
    return { x, y };
  });
  await page.locator(".mission-offer").waitFor({ timeout: 20000 });
  assert.equal(await page.evaluate(() => Game.state.carrying), null, "el puesto guarda la misión y no da un pedido suelto");
  await shot("2-oferta");
  await page.locator(".mission-offer .btn").click();
  await page.waitForFunction(() => Game.state.mode === "story" && Game.state.stageIdx === 0);
  const began = await page.evaluate(() => ({ x: Game.state.p.x, y: Game.state.p.y }));
  assert.ok(Math.hypot(began.x - at.x, began.y - at.y) < 40, "arranca donde uno está");
  // la primera vez, Piri enseña a manejar dentro de la misión y el reloj espera; acá se adelanta la lección (la camina `smoke-guide`)
  assert.ok(await page.evaluate(() => !!Game.state.tutorial && Game.state.timeLeft === null), "la primera misión enseña, sin reloj");
  assert.match(await card(), /Misión 1/i);
  await page.evaluate(() => { const t = Game.state.tutorial; t.step = t.total - 1; t.doneT = 4; });
  await page.waitForFunction(() => !Game.state.tutorial && Game.state.timeLeft > 60);
  for (let i = 0; i < 3; i++) for (const leg of ["carrying", "delivered"]) {
    await page.evaluate(async (leg) => {
      const s = Game.state, W = WORLD2D, k = W.landmarkById(s.stage.kiosks[0]), q = leg === "carrying" ? k : s.carrying.customer;
      Object.assign(s.p, { x: q.x, y: q.y, vx: 0, vy: 0, speed: 0 }); s.cam.x = q.x; s.cam.y = q.y; await W.ready(q.x, q.y, 1600, 1000);
    }, leg);
    await page.waitForFunction(({ leg, i }) => (leg === "carrying" ? !!Game.state.carrying : Game.state.stageDeliveries > i), { leg, i }, { timeout: 15000 });
  }
  await page.waitForFunction(() => document.body.dataset.gameScreen === "over");
  await page.waitForTimeout(600);
  await shot("3-ganada");
  const end = await page.evaluate(() => ({ x: Game.state.p.x, y: Game.state.p.y, won: Game.state.won }));
  assert.ok(end.won);
  await page.getByText("Seguir en Historia").click();
  await page.waitForFunction(() => Game.state.mode === "explore" && Game.state.story && document.body.dataset.gameScreen === "playing");
  const back = await page.evaluate(() => ({ x: Game.state.p.x, y: Game.state.p.y, cleared: Game.state.progress.clearedStages }));
  assert.ok(Math.hypot(back.x - end.x, back.y - end.y) < 40, "se sigue donde quedó el vehículo");
  assert.deepEqual(back.cleared, ["s1"]);
  await page.waitForTimeout(1500);
  await shot("4-la-que-sigue");
  assert.match(await card(), /HISTORIA/); assert.doesNotMatch(await card(), /Misión/i);
  assert.match(await page.locator(".story-tip").innerText(), /Misión 2/);
  await page.locator(".story-tip").waitFor({ state: "detached", timeout: 40000 });      // y el aviso de cuál sigue se va solo
  assert.deepEqual(errors, []);
  console.log("misión desde Historia: bien");
} finally { await browser.close(); }
