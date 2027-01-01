// LOS PENALES, DE ENTRADA A SALIDA (`src/game/shootout.js`), contra `vite preview`: el vehículo se estaciona solo, uno se
// baja, corre y RECIÉN AHÍ baja la cámara; nadie del partido aparece ni desaparece —se mide lo que corre cada uno—, se tira
// y se ataja, y al salir todos vuelven a su puesto y el juego sigue.   node tools/smoke-penalties.mjs [url] [carpeta]
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { onboard } from "./lib/onboarded.mjs";

const url = process.argv[2] || "http://localhost:8799/", dir = process.argv[3];
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM, args: ["--enable-unsafe-swiftshader"] });
try {
  const page = await browser.newPage({ viewport: { width: 640, height: 300 }, locale: "es-CR" });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await onboard(page);
  await page.goto(`${url}?editorPlay=1&x=27985&y=19330`);
  await page.locator(".penalty-offer").waitFor({ timeout: 90000 });
  const shot = async (name) => { if (dir) await page.screenshot({ path: `${dir}/${name}.png` }); };
  // un cuadro a la vez: la etapa, la cámara y cuánto se movió cada quien
  await page.evaluate(() => {
    const log = window.__shots = { stages: [], early: 0, jump: 0, gone: 0, people: 0 };
    let last = null;
    const tick = () => {
      const s = Game.state.shootout;
      if (s) {
        if (log.stages.at(-1) !== s.stage) log.stages.push(s.stage);
        if ((s.stage === "park" || s.stage === "off") && s.progress > 0) log.early++;
        const now = new Map([...s.G.players, s.G.referee, s.shooter].map((o) => [o, [o.x, o.y]]));
        log.people = now.size;
        if (last && !["run", "fly", "result", "over"].includes(s.g.phase)) for (const [o, [x, y]] of last) {
          if (!now.has(o)) log.gone++; else { const d = Math.hypot(now.get(o)[0] - x, now.get(o)[1] - y); if (Number.isNaN(d) || d > log.jump) { log.jump = d; log.who = [s.stage, s.g.phase, s.leaving, o === s.shooter, x, y, ...now.get(o)].join(); } }
        }
        last = now;
      } else last = null;
      requestAnimationFrame(tick);
    };
    tick();
  });
  await shot("0-mapa");
  await page.locator(".penalty-offer").click();
  await page.locator(".team-grid").waitFor({ timeout: 90000 });
  await shot("1-equipos");
  await page.locator('[data-team="saprissa"]').click();
  await page.locator(".penalty-panel .btn.gold").click();
  await page.locator('.penalty-pad[data-settled="true"]').waitFor({ timeout: 90000 });
  await page.mouse.move(300, 130); await page.mouse.down(); await page.mouse.move(265, 172, { steps: 4 }); await page.waitForTimeout(150); await shot("2-tiro"); await page.mouse.up();
  assert.equal(await page.evaluate(() => Game.state.shootout.g.shot?.x > 0), true, "se jala a la izquierda y sale a la derecha");
  await page.locator('.penalty-pad[data-turn="1"][data-phase="run"]').waitFor({ timeout: 150000 });
  await shot("3-arco"); await page.mouse.click(420, 130); await page.waitForTimeout(250); await shot("3-tirada");
  await page.locator(".penalty-leave").click();
  await page.waitForFunction(() => !Game.state.shootout && document.body.dataset.gameScreen === "playing" && !Game.state.paused, null, { timeout: 150000 });
  await page.waitForTimeout(700);
  await shot("4-vuelta");
  const log = await page.evaluate(() => window.__shots);
  // `done` dura menos de un cuadro si ya todos volvieron
  assert.deepEqual(log.stages.filter((s) => s !== "done"), ["park", "off", "run", "play", "back", "on"], "las etapas, en orden");
  assert.equal(log.early, 0, "la cámara no baja hasta que uno corre");
  assert.equal(log.gone, 0, "nadie desaparece");
  // en un cuadro de 50 ms el que más corre anda por 35 m/s (la cancha entera en tres segundos): 5,5 px
  assert.ok(log.jump < 14, `alguien saltó ${log.jump.toFixed(1)} px en un cuadro (${log.who})`);
  assert.deepEqual(errors, []);
  console.log(`penales OK: ${log.stages.join(" → ")}; ${log.people} personas, el paso más largo ${log.jump.toFixed(1)} px`);
} finally {
  await browser.close();
}
