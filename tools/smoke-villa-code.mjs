// EL CÓDIGO «feliz-navidad», DE PUNTA A PUNTA: node tools/smoke-villa-code.mjs [url] [carpeta]
//
// Contra `vite preview`. Una persona nueva hace su perfil y cae en la villa con su vuelta gratis; en el carrusel escoge un
// venado, no paga, y la segunda vuelta ya cuesta. Con carpeta, deja fotos de quien monta.
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { mkdirSync, readFileSync } from "node:fs";
// dónde se aborda sale del catálogo de la temporada, nunca de un píxel escrito a mano
const { assets, placements } = JSON.parse(readFileSync(new URL("../tests/fixtures/villa-mora-v4.json", import.meta.url))).seasons[0].pack;
const kind = assets.find((a) => a.kind === "carousel"), spot = placements.find((p) => p.asset === kind.id);
const [url = "http://localhost:8799/", dir] = process.argv.slice(2);
if (dir) mkdirSync(dir, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM, args: ["--enable-unsafe-swiftshader"] });
const page = await browser.newPage({ viewport: { width: 720, height: 405 }, locale: "es-CR" }), errors = [], began = Date.now();
page.on("pageerror", (e) => errors.push(e.stack || e.message));
page.setDefaultTimeout(150000);
const ok = (what) => console.log("  ok ", what, ((Date.now() - began) / 1000).toFixed(0) + " s"), at = (s) => page.waitForFunction((s) => document.body.dataset.gameScreen === s, s);
try {
  await page.addInitScript(() => localStorage.setItem("churchill_lang_v1", "es"));
  await page.goto(url + "?qr=feliz-navidad", { waitUntil: "commit" });
  await at("profile"); ok("una persona nueva hace primero su perfil");
  await page.locator(".profile-name-input:not(.profile-age-input)").fill("Navidad");
  await page.locator(".profile-main .btn.gold").click();
  await at("avatar"); await page.waitForTimeout(600); await page.locator(".avatar-foot .btn.gold").click();
  await at("playing"); ok("de ahí, a la villa");
  await page.waitForFunction(() => { const s = Game.state, w = s.parkWalk; if (w?.intro) w.intro.elapsed = Math.max(w.intro.elapsed, w.intro.duration - 0.2); return w && !w.intro && !s.arriving; });
  assert.ok(await page.evaluate(() => Game.state.progress.carouselPass), "trae su pase");
  await page.evaluate(([u0, v0, deg, outM]) => {
    const W = window.WORLD2D, S = W.CENTRO.places.find((p) => p.id === "mora"), a = deg * Math.PI / 180, u = u0 + Math.sin(a) * outM, v = v0 - Math.cos(a) * outM, c = Math.cos(S.ang), s = Math.sin(S.ang), w = Game.state.parkWalk;
    window.__coins = Game.state.progress.coins; w.checkPath = false; Object.assign(w.actor, { x: S.ox + (u * c - v * s) * W.PX_PER_M, y: S.oy + (u * s + v * c) * W.PX_PER_M });
  }, [spot.u, spot.v, spot.angle, kind.widthM * spot.scale / 2 + 1.15]);
  const mount = page.locator(".park-action", { hasText: "pase gratis" });
  await mount.waitFor(); await mount.click(); ok("el carrusel ofrece la vuelta gratis");
  await page.locator(".villa-seats button", { hasText: "canela" }).first().click();
  await page.waitForFunction(() => Game.state.parkWalk.visit?.ride);
  const [coins, before, pass] = await page.evaluate(() => [Game.state.progress.coins, window.__coins, Game.state.progress.carouselPass]);
  assert.equal(coins, before, "no costó monedas"); assert.ok(!pass, "el pase se gastó"); ok("montó sin pagar");
  await page.waitForFunction(() => { const v = Game.state.parkWalk.visit; if (!v.pending && v.elapsed < 8) v.elapsed = 8; return v.elapsed > 8.2; });
  assert.ok(!await page.evaluate(() => Game.state.storyTip), "el aviso del regalo no tapa la vuelta");
  if (dir) {
    await page.addStyleTag({ content: "#root{visibility:hidden}" });
    for (const [i, turn] of [1.4, 2.6].entries()) {
      await page.evaluate((turn) => { const w = Game.state.parkWalk; w.lookYaw = (w.actor.ang || 0) + turn; w.lookPitch = -0.1; }, turn);
      await page.waitForTimeout(4000); await page.screenshot({ path: `${dir}/venado${i}.png` });
    }
  }
  assert.deepEqual(errors, []); console.log("El código «feliz-navidad» funciona.");
} catch (e) { console.error(e.message.slice(0, 900), errors.slice(0, 3)); if (dir) await page.screenshot({ path: `${dir}/fallo.png` }).catch(() => {}); process.exitCode = 1; } finally { await browser.close(); }
