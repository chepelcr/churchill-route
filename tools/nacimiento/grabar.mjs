// GRABA EL REEL DE UNA FUNCIÓN, en el juego de verdad, cuadro por cuadro: el nacimiento, entrando por su código QR
// (`?qr=feliz-navidad`), o con ANO=1 el Año Nuevo en el Faro, entrando por la invitación de la portada.
//
//   node tools/nacimiento/grabar.mjs <carpeta> [desde s] [hasta s] [ancho] [url de vite preview]
//   TRAMOS=0-6.56,26.06-36.6 graba sólo esos pedazos (los del reel de Año Nuevo); FPS=60, a sesenta cuadros por segundo.
//   VISTA=960x540, la pantalla acostada, para revisar cómo se ve jugando.
//
// Contra un build de ensayo (`GITHUB_REF=refs/heads/development pnpm build`, `pnpm preview --port 8799`). El reloj de la
// página lo mueve esta herramienta, un treintavo por cuadro. Cada tramo se puede grabar aparte y a la vez: el cuadro se
// llama por su número en la función. `montar.mjs` los junta con la música.
import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";
import { onboard } from "../lib/onboarded.mjs";

const [dest, from = "0", to = "32", width = "1080", url = "http://localhost:8799/"] = process.argv.slice(2), FPS = +(process.env.FPS || 30), DT = 1000 / FPS, ANO = !!process.env.ANO;
// CADA=60: uno de cada sesenta, para revisar la función sin grabarla entera
const each = +(process.env.CADA || 1), [wide, tall] = (process.env.VISTA || "540x960").split("x").map(Number), view = { width: wide, height: tall };
fs.mkdirSync(dest, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM, args: ["--enable-unsafe-swiftshader"] });
const page = await browser.newPage({ viewport: view, deviceScaleFactor: +width / view.width, locale: "es-CR", timezoneId: "America/Costa_Rica" });
let failed = false;
page.on("pageerror", (e) => { failed = true; console.error(String(e.stack || e).slice(0, 600)); });
await onboard(page, { nativity: true });
await page.addInitScript((fps) => {
  localStorage.setItem("churchill_lang_v1", "es");
  // a los cuadros que se graban: con el tope en 60 y grabando a 30, el juego creía que el aparato iba lento y bajaba la nitidez (`three/pace.js`)
  localStorage.setItem("churchill_tuning_v1", JSON.stringify({ resolution: "alta", frameRate: fps }));
  // sin audio, el reloj de la función es el del juego
  window.AudioContext = window.webkitAudioContext = undefined;
  let seed = 15378; Math.random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  const seen = new WeakSet();
  window.stepCss = (dt) => { for (const a of document.getAnimations()) { if (!seen.has(a)) { seen.add(a); a.pause(); a.currentTime = 0; } else a.currentTime += dt; } };
}, FPS > 30 ? 60 : 30);
await page.clock.install({ time: new Date(ANO ? "2026-12-31T20:05:00-06:00" : "2026-12-24T20:05:00-06:00") });
const cdp = await page.context().newCDPSession(page), began = Date.now(), secs = () => ((Date.now() - began) / 1000).toFixed(0) + " s";
const step = async (dt) => { await page.clock.fastForward(dt); await page.evaluate((dt) => window.stepCss(dt), dt); };
const look = () => page.evaluate(() => {
  const S = window.Game?.state.nativityShow;
  return { screen: document.body.dataset.gameScreen, phase: S?.phase, time: S?.time };
});
await page.goto(url + (ANO ? "?ano" : "?qr=feliz-navidad&nacimiento"), { waitUntil: "commit" });
let s = {}, was;
for (;;) {
  // cargando detrás del telón sólo importa el tiempo: pasos largos, menos cuadros que pintar
  await step(s.phase === "load" || s.screen !== "playing" ? 3000 : 150); s = await look();
  // al Año Nuevo se entra por su tarjeta en Recorrer
  if (ANO && ["title", "realmpick"].includes(s.screen)) await page.evaluate((to) => document.querySelector(to)?.click(), s.screen === "title" ? '[data-mode="explore"]' : '[data-realm="faro"]');
  const now = s.screen + " " + s.phase;
  if (now !== was) console.log(was = now, secs());
  if (s.phase === "show") break;
  await new Promise((r) => setTimeout(r, 40));
  if (Date.now() - began > 1200e3) { console.error("no llegó a la función", s); process.exit(1); }
}
// LIMPIO=1: sin el saludo escrito, para usar el cuadro de fondo en una imagen
await page.addStyleTag({ content: `.nativity-skip,.nativity-stay${process.env.LIMPIO ? ",.nativity-title,.nativity-line" : ""}{display:none}` });
// EL SEGUNDO LO PONE ESTA HERRAMIENTA, exacto en cada cuadro: sumándole lo que avanzaba el juego, un cuadro de más corría la cámara un pelo
await page.evaluate(() => { window.showAt = 0; Object.defineProperty(window.Game.state.nativityShow, "time", { get: () => window.showAt, set() {}, configurable: true }); });
const spans = (process.env.TRAMOS || `${from}-${to}`).split(",").map((s) => s.split("-").map((t) => Math.round(+t * FPS)));
for (const [first, last] of spans) for (let n = first - FPS; n < last; n += n < first ? 1 : each) {
  // un segundo antes, para que se vaya la pantalla de carga y la gente entre andando; y las luces de la villa van con la función: los tramos empatan
  await page.evaluate((t) => { window.showAt = t; window.Game.state.villaClock = 100 + t; }, Math.max(0, n / FPS));
  await step(DT);
  if (n < first) continue;
  const { data } = await cdp.send("Page.captureScreenshot", { format: "jpeg", quality: 96 });
  fs.writeFileSync(path.join(dest, `${String(n).padStart(4, "0")}.jpg`), Buffer.from(data, "base64"));
  if (n % 60 === 0 || each > 1) console.log("cuadro", n, secs());
}
await browser.close();
process.exit(failed ? 1 : 0);
