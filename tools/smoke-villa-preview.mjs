// Build de development. Simula el adaptador anterior durante la temporada, sin modificar el saldo.
import assert from "node:assert/strict";
import { chromium } from "playwright";
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM, args: ["--enable-unsafe-swiftshader"] });
try {
  const page = await browser.newPage({ viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true });
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  page.setDefaultTimeout(90000);
  await page.clock.setFixedTime(new Date("2026-12-14T02:30:00Z"));
  await page.addInitScript(() => localStorage.setItem("churchill_lang_v1", "es"));
  await page.route("**/v1/seasons/active*", route => route.fulfill({ status: 422, json: { detail: "Invalid season schema version" } }));
  await page.goto(new URL("?editorPlay=1&x=28731&y=18428&render=2d", process.argv[2]).href);
  await page.waitForFunction(() => window.Game?.parkWalkAvailable());
  await page.getByRole("button", { name: /bajarte/i }).tap();
  await page.waitForFunction(() => window.Game?.state.parkWalk?.phase === "walking");
  // El enlace abre el juego en el sendero. Acercar el avatar al mostrador
  // para probar la oferta sin que el lado de descenso dependa de la fila.
  await page.evaluate(() => {
    const walk = Game.state.parkWalk;
    Object.assign(walk.actor, { x: 28730.73, y: 18441.35 });
  });
  // primero sólo «Montarse»; las monturas aparecen al tocarlo, y «Volver» las guarda
  const mount = page.getByRole("button", { name: /montarse/i });
  await mount.waitFor({ timeout: 30000 });
  assert.equal(await page.locator(".villa-seats").count(), 0);
  await mount.tap();
  await page.locator(".villa-seats").waitFor({ timeout: 30000 });
  assert.equal(await page.locator(".villa-seats button").count(), 8);
  await page.getByRole("button", { name: /volver/i }).tap();
  await mount.waitFor({ timeout: 30000 });
  assert.equal(await page.locator(".villa-seats").count(), 0);
  assert.deepEqual(errors, []);
  console.log("Villa de desarrollo disponible sin el adaptador v4");
} finally {
  await browser.close();
}
