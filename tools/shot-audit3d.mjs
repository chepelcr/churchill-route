// QUÉ SIGUE EN 2D: para cada lugar, la vista del juego entera (`*-3d.png`) y la capa del lienzo SOLA, sin la escena
// 3D (`*-2d.png`). Lo que en la segunda todavía se levanta —paredes, techos, copas— es lo que falta pasar a 3D.
//   node tools/shot-audit3d.mjs <carpeta> [url=http://localhost:8734/] [zoom=1.6]
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";
import { onboard } from "./lib/onboarded.mjs";
const [dir, url = "http://localhost:8734/", zoom = "1.6"] = process.argv.slice(2);
mkdirSync(dir, { recursive: true });
// lugares por lo que son, nunca por píxel: un hito por su id, una parcela por su uso
const PLACES = [
  ["mercado", { lm: "mercado" }], ["catedral", { lm: "catedral" }], ["faro", { lm: "faro" }],
  ["paseo", { lm: "kios_paseo2" }], ["escuela", { use: "school" }], ["gasolinera", { use: "fuel" }],
  ["iglesia", { use: "church", nth: 3 }], ["estadio", { lm: "estadio" }], ["parque-mora", { ll: [9.97905, -84.83655] }],
];
const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const page = await browser.newPage({ viewport: { width: 1100, height: 700 } });
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
await onboard(page);
await page.goto(`${url}?editorPlay=1&render=3d`, { waitUntil: "load" });
await page.waitForFunction(() => document.body.dataset.gameScreen === "playing", null, { timeout: 60000 });
await page.addStyleTag({ content: "body *:not(canvas):not(:has(canvas)) { display: none !important } body *:not(canvas) { background: none !important }" });
for (const [name, where] of PLACES) {
  const at = await page.evaluate(async ({ where, zoom }) => {
    const W = window.WORLD2D, G = window.Game, s = G.state;
    let p = null;
    if (where.lm) p = W.LANDMARKS.find((l) => l.id === where.lm);
    else if (where.use) p = W.PARCELS.filter((q) => q.use === where.use)[where.nth || 0];
    else if (where.ll) p = W.geoToWorld(...where.ll);
    if (!p) return null;
    const x = p.x ?? (p.x0 + p.x1) / 2, y = p.y ?? (p.y0 + p.y1) / 2;
    G.setDayClock?.(0.18);
    Object.assign(s.p, { x, y, vx: 0, vy: 0, speed: 0 });
    Object.assign(s.cam, { x, y });
    await W.ensureView(x - 900, y - 900, x + 900, y + 900, 1);
    s.cam.zoom = +zoom;
    return { x: Math.round(x), y: Math.round(y) };
  }, { where, zoom });
  if (!at) { console.log(`[audit] ${name}: no está en el mundo`); continue; }
  await page.waitForTimeout(3500);
  await page.screenshot({ path: `${dir}/${name}-3d.png` });
  await page.evaluate(() => { const l = document.querySelector("#game-perspective"); if (l) l.style.opacity = "0"; });
  await page.waitForTimeout(150);
  await page.screenshot({ path: `${dir}/${name}-2d.png` });
  await page.evaluate(() => { const l = document.querySelector("#game-perspective"); if (l) l.style.opacity = ""; });
  console.log(`[audit] ${name} ${at.x},${at.y}`);
}
await browser.close();
if (errors.length) { console.error(`[audit] errores: ${errors.slice(0, 5).join(" | ")}`); process.exit(1); }
