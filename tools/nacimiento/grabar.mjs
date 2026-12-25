// GRABA EL REEL DEL NACIMIENTO, en el juego de verdad: entra por el código QR (`?qr=feliz-navidad`) y toma la función cuadro por cuadro.
//
//   node tools/nacimiento/grabar.mjs <carpeta> [desde s] [hasta s] [ancho] [url de vite preview]
//
// Contra un build de ensayo (`GITHUB_REF=refs/heads/development pnpm build`, `pnpm preview --port 8799`). El reloj de la
// página lo mueve esta herramienta, un treintavo por cuadro. Cada tramo se puede grabar aparte y a la vez: el cuadro se
// llama por su número en la función. `montar.mjs` los junta con la música.
import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";
import { onboard } from "../lib/onboarded.mjs";

const [dest, from = "0", to = "32", width = "1080", url = "http://localhost:8799/"] = process.argv.slice(2), FPS = 30, DT = 1000 / FPS;
fs.mkdirSync(dest, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM, args: ["--enable-unsafe-swiftshader"] });
const page = await browser.newPage({ viewport: { width: 540, height: 960 }, deviceScaleFactor: +width / 540, locale: "es-CR", timezoneId: "America/Costa_Rica" });
let failed = false;
page.on("pageerror", (e) => { failed = true; console.error(String(e.stack || e).slice(0, 600)); });
await onboard(page);
await page.addInitScript(() => {
  localStorage.setItem("churchill_lang_v1", "es");
  // sin audio, el reloj de la función es el del juego
  window.AudioContext = window.webkitAudioContext = undefined;
  let seed = 15378; Math.random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  const seen = new WeakSet();
  window.stepCss = (dt) => { for (const a of document.getAnimations()) { if (!seen.has(a)) { seen.add(a); a.pause(); a.currentTime = 0; } else a.currentTime += dt; } };
});
await page.clock.install({ time: new Date("2026-12-24T20:05:00-06:00") });
const cdp = await page.context().newCDPSession(page), began = Date.now(), secs = () => ((Date.now() - began) / 1000).toFixed(0) + " s";
const step = async (dt) => { await page.clock.fastForward(dt); await page.evaluate((dt) => window.stepCss(dt), dt); };
const look = () => page.evaluate(() => {
  const S = window.Game?.state.nativityShow;
  return { screen: document.body.dataset.gameScreen, phase: S?.phase, time: S?.time };
});
await page.goto(url + "?qr=feliz-navidad&nacimiento", { waitUntil: "commit" });
// EL RELOJ DE LA PÁGINA SE DETIENE, como en `feria-reel/entrada-qr.mjs`: sin esto sigue corriendo solo mientras se toma cada
// cuadro, la función se adelanta y se devuelve, y la cámara tiembla
await page.clock.pauseAt(new Date("2026-12-24T20:05:05-06:00"));
let s = {}, was;
for (;;) {
  // cargando detrás del telón sólo importa el tiempo: pasos largos, menos cuadros que pintar
  await step(s.phase === "load" || s.screen !== "playing" ? 700 : 150); s = await look();
  const now = s.screen + " " + s.phase;
  if (now !== was) console.log(was = now, secs());
  if (s.phase === "show") break;
  await new Promise((r) => setTimeout(r, 40));
  if (Date.now() - began > 1200e3) { console.error("no llegó a la función", s); process.exit(1); }
}
await page.addStyleTag({ content: ".nativity-skip,.nativity-stay{display:none}" });
const first = Math.round(+from * FPS), last = Math.round(+to * FPS);
for (let n = first - 2; n < last; n++) {
  // el tramo entra en su segundo, y las luces de la villa van con la función: los tramos empatan
  await page.evaluate((t) => { const st = window.Game.state; if (st.nativityShow) { st.nativityShow.time = t; st.nativityShow.probe = t + 1 / 30; } st.villaClock = 100 + t; }, Math.max(0, (n - 1) / FPS));
  await step(DT);
  // en un tramo que empieza a media función, el texto que ya estaba no vuelve a aparecer
  if (n < first) { if (first) await page.evaluate(() => document.getAnimations().forEach((a) => { if (a.animationName === "nativity-in") a.currentTime = 900; })); continue; }
  const { data } = await cdp.send("Page.captureScreenshot", { format: "jpeg", quality: 94, clip: { x: 0, y: 0, width: 540, height: 960, scale: +width / 540 } });
  fs.writeFileSync(path.join(dest, `${String(n).padStart(4, "0")}.jpg`), Buffer.from(data, "base64"));
  if (n % 60 === 0) console.log("cuadro", n, secs());
}
await browser.close();
process.exit(failed ? 1 : 0);
