// EL CÓDIGO QR DE LA FERIA, DE PUNTA A PUNTA (`src/app/launch.js`): `node tools/smoke-launch.mjs http://localhost:8799/ [carpeta]`,
// contra `vite preview`. Una persona nueva crea su nombre y su personaje y cae en la feria, sin mensajes ni tutorial,
// vista desde arriba y con un pase por juego; el pase se gasta al montarse y lo que queda sigue ahí al volver; volver
// a escanear no recarga; un código que no existe abre lo de siempre: la portada, o la bienvenida del Faro si todavía no tiene ese sello.
import { chromium } from "playwright";
import fs from "node:fs";

const url = process.argv[2] || "http://localhost:8799/", dir = process.argv[3];
const browser = await chromium.launch({ args: ["--enable-unsafe-swiftshader"] });
const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
let bad = 0;
const check = (ok, what) => { console.log(ok ? "  ok " : "FALLA", what); if (!ok) bad++; };
page.on("pageerror", (e) => check(false, "error de página: " + String(e.stack || e).slice(0, 400)));
const at = (screen, timeout = 60000) => page.waitForFunction((s) => document.body.dataset.gameScreen === s, screen, { timeout });
const passes = () => page.evaluate(() => [...window.Game.state.progress.ridePasses]);
const shot = async (name) => { if (dir) { fs.mkdirSync(dir, { recursive: true }); await page.screenshot({ path: `${dir}/${name}.jpg`, type: "jpeg", quality: 85 }); } };

await page.goto(url + "?qr=urtech", { waitUntil: "commit" });
await at("profile");
check(true, "una persona nueva va derecho a su perfil, sin los mensajes del puerto");
await page.locator(".profile-name-input:not(.profile-age-input)").fill("Ana");
await page.locator(".profile-main .btn.gold").click();
await at("avatar");
await page.waitForTimeout(600);
await page.locator(".avatar-foot .btn.gold").click();
await at("launch"); await page.waitForTimeout(700); await shot("0-invitacion");
await at("playing", 100000);
const start = await page.evaluate(() => { const w = window.Game.state.parkWalk; return { place: w?.place, intro: w?.intro, tutorial: window.Game.state.tutorial }; });
check(start.place === "feria" && !start.tutorial, "de ahí a la feria, sin tutorial");
check(start.intro?.heightM > 100 && start.intro.elapsed < start.intro.duration, "la cámara abre desde arriba");
for (let i = 1; i <= 6; i++) { await shot(`1-entrada-${i}`); await page.waitForTimeout(900); }
const given = await passes(), rides = await page.evaluate(() => window.WORLD2D.ATTRACTIONS.filter((a) => a.kind !== "dj" && a.kind !== "tombola" && a.kind !== "argollas" && a.kind !== "tiro").length);
check(given.length >= 10 && given.length <= rides, `un pase por juego: ${given.length}`);
check(!new URL(page.url()).searchParams.has("qr"), "el código se quita de la barra al usarse");

// montarse gasta ese pase y ninguna moneda
await page.waitForFunction(() => !window.Game.state.parkWalk.intro, null, { timeout: 240000 });
await page.evaluate(() => {
  const { WORLD2D: W, Game: { state: s } } = window, A = W.ATTRACTIONS.find((a) => a.kind === "carrusel"), w = s.parkWalk;
  s.progress.coins = 0; w.actor.x = A.x; w.cam = null;
});
const button = page.locator(".park-walk-prompt .park-action").first();
let found = false;
for (const [dx, dy] of [[0, -1], [0, 1], [1, 0], [-1, 0], [0.7, -0.7], [-0.7, -0.7], [0.7, 0.7], [-0.7, 0.7]]) for (const r of [7, 8.5, 10]) {
  if (found) break;
  await page.evaluate(([dx, dy, r]) => { const W = window.WORLD2D, A = W.ATTRACTIONS.find((a) => a.kind === "carrusel"), k = 3.125; Object.assign(window.Game.state.parkWalk.actor, { x: A.x + dx * r * k, y: A.y + dy * r * k }); }, [dx, dy, r]);
  await page.waitForTimeout(350);
  found = await button.isVisible().catch(() => false);
}
check(found, "junto a la entrada se ofrece montarse"); await shot("2-pase");
if (found) {
  await button.click(); await page.waitForTimeout(500);
  const left = await passes(), coins = await page.evaluate(() => window.Game.state.progress.coins);
  check(left.length === given.length - 1 && coins === 0, "montarse gasta un pase y ninguna moneda");
}

// volver a escanear lleva a la feria, y los pases son los que quedaban
const before = await passes();
await page.goto(url + "?qr=urtech", { waitUntil: "commit" });
await at("launch", 90000); await at("playing", 100000);
check(JSON.stringify(await passes()) === JSON.stringify(before), "volver a escanear conserva los pases y no los recarga");

await page.goto(url + "?qr=no-existe", { waitUntil: "commit" });
const usual = await page.waitForFunction(() => { const s = document.body.dataset.gameScreen; return s === "launch" || s === "title" ? s : window.Game?.state?.parkWalk?.place; }, null, { timeout: 120000 }).then((h) => h.jsonValue());
check(usual === "title" || usual === "faro", `un código que no existe abre lo de siempre: ${usual}`);
await browser.close();
if (bad) process.exit(1);
