// EL CIELO, A UNA HORA Y MIRANDO HACIA UN RUMBO: una captura de la vista 3D desde el suelo del puerto.
//   node tools/shot-sky.mjs <out.png> <url> [hora=0.25] [rumbo=270] [cabeceo=18] [tormenta=0] [fecha] [luna 0..1]
// `hora` es 0..1 del día del juego (`simulation.json → day`), `rumbo` en grados de brújula (0 norte, 90 este,
// 270 oeste: el golfo), `cabeceo` hacia arriba. `tormenta` 0..1 es su fuerza; `fecha` AAAA-MM-DD mueve el sol por
// el analema; `luna` es la fase (0 nueva, 0,5 llena). Va contra el servidor de desarrollo, con `?capture3d`.
import { chromium } from "playwright";
import { onboard } from "./lib/onboarded.mjs";
const [out, url, hour = "0.25", heading = "270", pitch = "18", storm = "0", date = "", moon = ""] = process.argv.slice(2);
const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
await onboard(page);
await page.goto(`${url}?capture3d${date ? `&skyDate=${date}` : ""}`, { waitUntil: "load" });
await page.waitForFunction(() => window.Game?.state && window.WORLD2D, null, { timeout: 60000 });
await page.waitForTimeout(1500);
await page.evaluate(async ({ hour, heading, pitch, storm, moon }) => {
  const G = window.Game, st = G.state, W = window.WORLD2D;
  const at = W.geoToWorld(9.97905, -84.83655);           // el Parque Mora y Cañas
  G.setAttract(false);
  G.startExplore({ weather: "sunny", x: at.x, y: at.y });
  st.storyTip = null;
  // la fase de la luna sale de los días corridos: se adelanta el reloj los días que hagan falta
  G.setDayClock(+hour + (moon === "" ? 0 : Math.round(+moon * 8)));
  if (+storm > 0) G.forceStorm({ severity: +storm, hold: true });
  const a = (+heading - 90) * Math.PI / 180, p = +pitch * Math.PI / 180, ppm = W.PX_PER_M, z = W.groundZAt(at.x, at.y);
  const eye = [at.x, at.y, z + 1.7], reach = 60 * ppm;
  G.setCaptureView({ eye, aim: [eye[0] + Math.cos(a) * Math.cos(p) * reach, eye[1] + Math.sin(a) * Math.cos(p) * reach, eye[2] + Math.sin(p) * 60], blend: 1 });
}, { hour, heading, pitch, storm, moon });
await page.waitForTimeout(9000);
// sólo el cielo: fuera la interfaz y la pasada de pantalla del lienzo
await page.addStyleTag({ content: "body *:not(canvas):not(:has(canvas)) { display: none !important } body *:not(canvas) { background: none !important; backdrop-filter: none !important } body *::before, body *::after { display: none !important }" });
await page.waitForTimeout(300);
await page.screenshot({ path: out });
await browser.close();
if (errors.length) { console.error(`[sky] errores: ${errors.slice(0, 6).join(" | ")}`); process.exit(1); }
console.log(`[sky] ${out}`);
