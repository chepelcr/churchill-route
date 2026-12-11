// EL CALCO SOBRE EL JUEGO — la prueba de que un edificio calcado ocupa lo que ocupa en la foto.
//
//   node tools/shot-trace-overlay.mjs <devUrl> <lineas.json> <salida.png> <x> <y> [zoomK]
//
// `lineas.json` son las líneas del calco ya en px de MUNDO, cada una con la altura a la que va (`h`, metros):
// las escribe el generador del lugar (`gen_municipalidad_body.py --overlay` → `logs/<id>/roofLines-world.json`).
// Se pintan sobre la captura del juego con la MISMA cámara (`camera.js → worldToScreen`) y el MISMO pinhole que el
// pintor (`depth.js → parallaxOffset`: corrimiento = excentricidad · altura / alturaDeCámara, con su tope), así una
// línea del techo cae sobre el techo pintado y no sobre su huella en el piso. Lo que no calza, se ve.
import { chromium } from "playwright";
import { readFileSync } from "node:fs";
import { onboard } from "./lib/onboarded.mjs";

const [url, linesPath, out, xs, ys, zk] = process.argv.slice(2);
const lines = JSON.parse(readFileSync(linesPath, "utf8"));
const PAR = JSON.parse(readFileSync("src/assets/effects.json", "utf8")).parallax;   // el pinhole del pintor
const X = Number(xs), Y = Number(ys), ZK = Number(zk || 1);
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1.25 });
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
await onboard(page); // la intro y la bienvenida, hechas (tools/lib/onboarded.mjs)
await page.addInitScript(() => { localStorage.setItem("churchill_intro_seen_v1", "1"); localStorage.setItem("churchill_lang_v1", "es"); });
await page.goto(`${url}${url.includes("?") ? "&" : "?"}editorPlay=1&x=${X}&y=${Y}`, { waitUntil: "load" });
await page.waitForFunction(() => window.Game?.state && window.WORLD2D, null, { timeout: 90000 });
await page.waitForTimeout(1500);
await page.evaluate(async ({ X, Y, ZK }) => {
  const G = window.Game, st = G.state, W = window.WORLD2D;
  G.setAttract(false); G.startExplore({ weather: "sunny" });
  await new Promise((r) => setTimeout(r, 900));
  const dn = await import("/src/game/daynight.js"); dn.setDayCycle(true, 0.3);
  st.p.x = -9999; st.p.y = -9999;
  for (const el of document.querySelectorAll("body > *:not(canvas), #root > *:not(canvas)")) if (!el.querySelector("canvas")) el.style.display = "none";
  await new Promise((r) => setTimeout(r, 1200));
  st.paused = true; st.storyTip = null;
  st.cam.x = X; st.cam.y = Y; st.cam.rot = 0; st.cam.zoom *= ZK; st.cam.shake = 0;
  W.update(X, Y); await W.ready(X, Y, 1600, 1100);
}, { X, Y, ZK });
await page.waitForTimeout(1500);
await page.evaluate(async ({ lines, E }) => {
  const st = window.Game.state, cam = st.cam;
  const ppm = window.WORLD2D.PX_PER_M, vw = cam.vw || innerWidth, vh = cam.vh || innerHeight;
  const cv = document.createElement("canvas");
  cv.width = innerWidth; cv.height = innerHeight;
  Object.assign(cv.style, { position: "fixed", left: 0, top: 0, zIndex: 99999, pointerEvents: "none" });
  document.body.appendChild(cv);
  const g = cv.getContext("2d");
  const COL = { contorno: "#ffe600", pliegue: "#ff00ff", escalon: "#00ffff", borde: "#ff8c00", camino: "#ff3c3c" };
  const P = (x, y, h) => {
    let dx = (x - cam.x) * h / E.cameraHeightM, dy = (y - cam.y) * h / E.cameraHeightM;
    const len = Math.hypot(dx, dy), cap = E.maxOffsetPx || 0;
    if (cap > 0 && len > cap) { dx *= cap / len; dy *= cap / len; }
    return [vw / 2 + cam.zoom * (x + dx - cam.x), vh / 2 + cam.zoom * (y + dy - cam.y)];
  };
  g.lineWidth = 2;
  for (const L of lines) {
    g.strokeStyle = COL[L.kind] || "#fff";
    g.beginPath();
    L.pts.forEach(([x, y], i) => { const [sx, sy] = P(x, y, L.h); i ? g.lineTo(sx, sy) : g.moveTo(sx, sy); });
    g.stroke();
  }
}, { lines, E: PAR });
await page.waitForTimeout(300);
await page.screenshot({ path: out });
await browser.close();
if (errors.length) console.log("[trace-overlay] errores:", errors);
console.log(`[trace-overlay] ${out}`);
