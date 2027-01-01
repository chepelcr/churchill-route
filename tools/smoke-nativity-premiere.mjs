// EL ESTRENO AL ENTRAR A LA VILLA: node tools/smoke-nativity-premiere.mjs [url]
//
// Contra un build de ensayo, como `smoke-nativity-show.mjs`. Quien entra a la villa con el Niño ya nacido espera UNA pantalla
// de carga y lo primero que ve al abrirse es la función, sin telón negro; al terminar baja al parque. También mira que la
// pantalla del teléfono se pida encendida mientras carga.
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { onboard } from "./lib/onboarded.mjs";

const url = process.argv[2] || "http://localhost:8799/";
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM, args: ["--enable-unsafe-swiftshader"] });
const page = await browser.newPage({ viewport: { width: +(process.env.ANCHO || 320), height: +(process.env.ALTO || 180) } });
const errors = [];
page.on("pageerror", (e) => errors.push(e.stack || e.message));
await onboard(page, { nativity: true });
await page.addInitScript(() => {
  window.AudioContext = window.webkitAudioContext = undefined;
  window.awake = [];
  Object.defineProperty(navigator, "wakeLock", { value: { request: async () => { window.awake.push(document.body.dataset.gameScreen + (window.Game?.state.parkWalkLoading ? " cargando" : "")); const t = new EventTarget(); t.release = async () => {}; return t; } } });
});
await page.clock.install({ time: new Date("2026-12-24T20:10:00-06:00") });
const began = Date.now(), seen = [];
async function until(what, ok, dt = 120, limitS = 300) {
  for (const t0 = Date.now(); ;) {
    await page.clock.fastForward(dt);
    const s = await page.evaluate(() => {
      const s = window.Game?.state, S = s?.nativityShow;
      return { screen: document.body.dataset.gameScreen, phase: S?.phase, time: S?.time, curtain: S?.curtain, arriving: !!s?.arriving, intro: !!s?.parkWalk?.intro, walking: !!s?.parkWalk?.actor,
        cover: !!document.querySelector(".arrival:not(.out)"), invite: !!document.querySelector("dialog.nativity-notice") };
    });
    seen.push(s);
    if (ok(s)) { if (what) console.log("  ok ", what, ((Date.now() - began) / 1000).toFixed(0) + " s"); return s; }
    if (Date.now() - t0 > limitS * 1000) throw Error(`no llegó: ${what} ${JSON.stringify(s)}`);
    await new Promise((r) => setTimeout(r, 10));
  }
}
try {
  await page.goto(url + "?nacimiento", { waitUntil: "commit" });
  await until("la portada", (s) => s.screen === "title", 200);
  await page.locator('[data-mode="explore"]').click({ timeout: 90000 });
  await page.locator('[data-realm="villa"]').click({ timeout: 90000 });
  await until("la función, de una vez", (s) => s.phase === "show" && s.time > 1, 200);
  const crib = await page.evaluate(() => ({ x: Game.state.cam.x, y: Game.state.cam.y }));
  const open = seen.filter((s) => s.screen === "playing" && !s.cover && !s.arriving);
  assert.ok(open.every((s) => s.phase === "show" || s.phase === "load"), "después de la pantalla de carga no hay otra cosa que la función");
  assert.ok(open.every((s) => !(s.curtain > 0.05)), "sin pantalla negra al empezar");
  assert.ok((await page.evaluate(() => window.awake)).length, "la pantalla se pide encendida mientras carga");
  if (process.env.CORTO) await page.locator(".nativity-skip").click();
  await until("se queda en el Faro", (s) => s.phase === "stay" && s.time > 34, 250);
  assert.equal(await page.locator(".nativity-skip").count(), 0, "sin «Saltar» al final");
  if (process.env.FOTO) await page.screenshot({ path: process.env.FOTO + "-final.png" });
  await page.locator(".nativity-stay .btn.gold").click();
  for (let i = 0; i < 25; i++) await until("", () => true, 120);
  await page.locator(".nativity-stay .btn.gold").click();
  await until("la foto en la Biblioteca", () => true, 120);
  await page.waitForFunction(() => document.querySelector(".nativity-stay [role=status]"), null, { timeout: 5000 }).catch(() => {});
  for (let i = 0; i < 12; i++) await until("", () => true, 120);
  assert.equal(await page.evaluate(() => Game.state.nativityShow.photo.status), "saved");
  if (process.env.FOTO) await page.screenshot({ path: process.env.FOTO + "-foto.png" });
  await page.locator(".nativity-stay .btn.secondary").click();
  await until("abajo, en la villa", (s) => !s.phase && s.walking && !s.intro, 250);
  // «Ver nacimiento»: la pantalla de carga de una vez, sin negro ni esperas, y «Saltar» lleva al final
  await page.evaluate((at) => { const a = Game.state.parkWalk.actor; a.x = at.x; a.y = at.y; }, crib);
  await until("", () => true, 120);
  const from = seen.length;
  await page.locator("button", { hasText: /Ver nacimiento|Watch the nativity/i }).first().click();
  await until("otra vez la función", (s) => s.phase === "show" && !s.cover && s.time > 0.8, 120);
  const again = seen.slice(from).filter((s) => s.phase);
  assert.ok(again.every((s) => !(s.curtain > 0.05)), "sin pantalla negra al volver a verla");
  assert.ok(again.filter((s) => s.phase === "load").every((s) => s.cover), "la carga siempre va tapada");
  await page.locator(".nativity-skip").click();
  const end = await until("«Saltar» lleva al Faro", (s) => s.phase === "stay", 60);
  assert.ok(end.time < 31, "llega antes de las últimas campanas");
  assert.equal(await page.locator(".nativity-stay .btn").count(), 2, "con la foto y la vuelta");
  await page.locator(".nativity-stay .btn.secondary").click();
  await until("de vuelta en la villa", (s) => !s.phase && s.walking, 250);
  assert.deepEqual(errors, []);
  console.log("El estreno: una sola carga, la función y a pasear.");
} catch (e) { console.error(e.message, errors.slice(0, 3), await page.evaluate(() => window.awake)); process.exitCode = 1; } finally { await browser.close(); }
