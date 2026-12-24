// GRABA LA ENTRADA POR EL CÓDIGO QR, en el juego de verdad y con su interfaz: la invitación, la carga y la bajada a la feria.
//
//   node tools/feria-reel/entrada-qr.mjs <carpeta> [url de vite preview] [ancho] [segundos a pie]
//
// El reloj de la página lo mueve esta herramienta (`page.clock`), un treintavo por cuadro, así que lo que se tarde en pintar no se nota.
// Deja dos carpetas: `invitacion` (la invitación mientras carga) y `feria`. `montar-qr.mjs` las junta.
import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";
import { onboard } from "../lib/onboarded.mjs";

const [dest, url = "http://localhost:8799/", width = "540", onFootS = "5"] = process.argv.slice(2), FPS = 30, DT = 1000 / FPS;
const browser = await chromium.launch({ args: ["--enable-unsafe-swiftshader"] });
// 540 puntos de ancho, como un teléfono grande; a doble densidad salen 1080 px
const page = await browser.newPage({ viewport: { width: 540, height: 960 }, deviceScaleFactor: +width / 540, locale: "es-CR", timezoneId: "America/Costa_Rica" });
let failed = false;
page.on("pageerror", (e) => { failed = true; console.error(String(e.stack || e).slice(0, 600)); });
await onboard(page);
await page.addInitScript(() => {
  let seed = 15378; Math.random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  const seen = new WeakSet();
  // las animaciones de CSS no siguen el reloj de la página: se llevan a mano
  window.stepCss = (dt) => { for (const a of document.getAnimations()) { if (!seen.has(a)) { seen.add(a); a.pause(); a.currentTime = 0; } else a.currentTime += dt; } };
});
await page.clock.install({ time: new Date("2026-12-23T19:30:00-06:00") });
const cdp = await page.context().newCDPSession(page), pause = (ms) => new Promise((r) => setTimeout(r, ms));
const look = () => page.evaluate(() => {
  const w = window.Game?.state.parkWalk;
  return { screen: document.body.dataset.gameScreen, intro: w?.intro ? w.intro.elapsed / w.intro.duration : null };
});
// `fastForward` dispara cada temporizador una vez: un cuadro del juego por paso (`runFor` haría dos). Mientras arranca, a zancadas
const step = async (dt) => { await page.clock.fastForward(dt); await page.evaluate((dt) => window.stepCss(dt), dt); };
const counts = {}, LOADING = 150;   // lo que `montar-qr.mjs` usa de la carga, y un poco más
const shoot = async (part) => {
  const n = counts[part] = (counts[part] ?? -1) + 1, dir = path.join(dest, part); if (!n) { fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true }); }
  const { data } = await cdp.send("Page.captureScreenshot", { format: "jpeg", quality: 93 });
  fs.writeFileSync(path.join(dir, `${String(n).padStart(4, "0")}.jpg`), Buffer.from(data, "base64"));
};
await page.goto(url + "?qr=urtech", { waitUntil: "commit" });
await page.clock.pauseAt(new Date("2026-12-23T19:30:05-06:00")).catch(() => {});
const began = Date.now(); let foot = 0, s, was;
for (;;) {
  await step(counts.invitacion == null ? 200 : DT); s = await look();
  if (was !== s.screen) console.log(was = s.screen, ((Date.now() - began) / 1000).toFixed(0), "s");
  if (s.screen === "launch") { if ((counts.invitacion ?? 0) < LOADING) await shoot("invitacion"); else await pause(60); }
  else if (s.screen === "playing") {
    await shoot("feria");
    if (counts.feria % 30 === 0) console.log("feria", counts.feria, s.intro?.toFixed(2), ((Date.now() - began) / 1000).toFixed(0), "s");
    // ya abajo: un respiro y a correr hacia la feria
    if (s.intro == null) { if (++foot === 20) await page.evaluate(() => window.Game.setParkWalkStick(0.12, -1.5)); if (foot >= +onFootS * FPS) break; }
  } else await pause(60);
  if (Date.now() - began > 5400e3) { console.error("no llegó a la feria", s); failed = true; break; }
}
console.log(counts, ((Date.now() - began) / 1000).toFixed(0), "s");
await browser.close();
process.exit(failed ? 1 : 0);
