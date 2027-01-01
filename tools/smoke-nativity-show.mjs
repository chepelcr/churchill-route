// EL NACIMIENTO EN VIVO, de punta a punta: node tools/smoke-nativity-show.mjs [url]
//
// Contra un build de ensayo (`GITHUB_REF=refs/heads/development pnpm build`, `pnpm preview --port 8799`). Alguien ya está en
// la villa cuando llega la hora: le sale el aviso, no pierde el control, toca «Vamos a ver», la función corre entera y
// vuelve a donde estaba. El reloj de la página lo mueve la prueba.
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { onboard } from "./lib/onboarded.mjs";

const url = process.argv[2] || "http://localhost:8799/";
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM, args: ["--enable-unsafe-swiftshader"] });
const page = await browser.newPage({ viewport: { width: 480, height: 270 } });
const errors = [];
page.on("pageerror", (e) => errors.push(e.stack || e.message));
await onboard(page, { nativity: true });
await page.addInitScript(() => { localStorage.setItem("churchill_lang_v1", "es"); window.AudioContext = window.webkitAudioContext = undefined; });
await page.clock.install({ time: new Date("2026-12-24T19:50:00-06:00") });
const began = Date.now();
const look = () => page.evaluate(() => {
  const s = window.Game?.state, w = s?.parkWalk;
  return { screen: document.body.dataset.gameScreen, phase: s?.nativityShow?.phase, time: s?.nativityShow?.time, intro: !!w?.intro, arriving: !!s?.arriving,
    at: w?.actor && [w.actor.x, w.actor.y], weather: s?.weather, call: !!document.querySelector(".nativity-call"), invite: !!document.querySelector("dialog.nativity-notice") };
});
async function until(what, ok, dt = 100, limitS = 240) {
  const t0 = Date.now();
  for (;;) {
    await page.clock.fastForward(dt);
    const s = await look();
    if (ok(s)) { console.log("  ok ", what, ((Date.now() - began) / 1000).toFixed(0) + " s"); return s; }
    if (Date.now() - t0 > limitS * 1000) throw Error(`no llegó: ${what} ${JSON.stringify(s)}`);
    await new Promise((r) => setTimeout(r, 15));
  }
}
try {
  // nace 10 minutos (de la página) después de abrir: alcanza para entrar, y se adelanta de un salto
  await page.goto(url + "?nacimiento=600", { waitUntil: "commit" });
  await until("la portada", (s) => s.screen === "title", 200);
  await page.locator('[data-mode="explore"]').click({ timeout: 90000 });
  await page.locator('[data-realm="villa"]').click({ timeout: 90000 });
  await until("en la villa, a pie", (s) => s.screen === "playing" && s.at && !s.intro && !s.arriving);
  let s = await look();
  assert.ok(!s.call && !s.phase, "antes de la hora no pasa nada");
  await page.clock.fastForward(600e3);
  s = await until("el aviso en vivo", (s) => s.call);
  assert.equal(s.phase, undefined, "el aviso no quita el control");
  const before = s;
  await page.locator(".nativity-call .btn.gold").click();
  await until("la función", (s) => s.phase === "show");
  await until("el final en el Faro", (s) => s.time > 27);
  assert.equal(await page.locator(".nativity-title").textContent(), "Feliz Navidad, Puntarenas");
  await until("se queda en el Faro", (s) => s.phase === "stay");
  await page.locator(".nativity-stay .btn.secondary").click();
  s = await until("de vuelta", (s) => !s.phase);
  assert.ok(Math.hypot(s.at[0] - before.at[0], s.at[1] - before.at[1]) < 60, "vuelve a donde estaba");
  assert.equal(s.weather, before.weather, "el cielo vuelve al suyo");

  assert.ok(await page.evaluate(() => localStorage.getItem("churchill_nativity_v1")), "queda como vista");
  assert.deepEqual(errors, []);
  console.log("El nacimiento en vivo: aviso, función y vuelta.");
} catch (e) { console.error(e.message, errors.slice(0, 3)); process.exitCode = 1; } finally { await browser.close(); }
