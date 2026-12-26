// ¿LA SOMBRA DE UNA ESCENA SIGUE AL SOL? Medido, no mirado.
//
// Dibuja la catedral con el PINTOR DE VERDAD (drawParcels) a cuatro horas y
// mide dónde cae su tinta de sombra. Resuelve la URL viva de `daynight.js`
// igual que shot-parcels resuelve la de `gfx.js`: con HMR encima, importar la
// ruta lisa acuña una SEGUNDA instancia y el reloj que se mueve no es el que
// el pintor lee.
import { chromium } from "playwright";
const url = process.argv[2] || "http://localhost:8736/";
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM });
const page = await browser.newPage({ viewport: { width: 400, height: 300 } });
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
await page.goto(url, { waitUntil: "domcontentloaded" });
await page.waitForFunction(() => document.fonts.size > 0, null, { timeout: 20000 });

const out = await page.evaluate(async () => {
  const landmarksUrl = new URL("/src/render/c2d/landmarks.js", location.href);
  const landmarksSrc = await fetch(landmarksUrl).then((r) => r.text());
  const shadowsSpec = landmarksSrc.match(/from\s+["']([^"']*\/c2d\/shadows\.js[^"']*)["']/)?.[1];
  if (!shadowsSpec) throw new Error("could not resolve the live shadow module");
  const shadowsUrl = new URL(shadowsSpec, landmarksUrl);
  const shadowsSrc = await fetch(shadowsUrl).then((r) => r.text());
  const solarSpec = shadowsSrc.match(/from\s+["']([^"']*\/render\/sun\.js[^"']*)["']/)?.[1];
  if (!solarSpec) throw new Error("could not resolve the live solar module");
  const solarUrl = new URL(solarSpec, shadowsUrl);
  const solarSrc = await fetch(solarUrl).then((r) => r.text());
  const dnSpec = solarSrc.match(/from\s+["']([^"']*\/game\/daynight\.js[^"']*)["']/)?.[1];
  if (!dnSpec) throw new Error("could not resolve the live daynight module");
  const gfxSpec = landmarksSrc.match(/from\s+["']([^"']*\/c2d\/gfx\.js[^"']*)["']/)?.[1];
  const worldSpec = landmarksSrc.match(/from\s+["']([^"']*\/world2d\/index\.js[^"']*)["']/)?.[1];
  if (!gfxSpec || !worldSpec) throw new Error("could not resolve live landmark dependencies");
  const [dn, landmarks, gfx, { WORLD2D }] = await Promise.all([
    import(new URL(dnSpec, solarUrl).href), import(landmarksUrl.href),
    import(new URL(gfxSpec, landmarksUrl).href),
    import(new URL(worldSpec, landmarksUrl).href),
  ]);
  const sky = await import("/src/game/sky.js");
  const cv = document.createElement("canvas");
  cv.width = 300; cv.height = 260;
  document.body.replaceChildren(cv);
  gfx.setupCanvas(cv);
  const g = cv.getContext("2d");

  const ANG = 0.22, HW = 68, HH = 48, cx = 150, cy = 120;
  const ca = Math.cos(ANG), sa = Math.sin(ANG), poly = [];
  for (const [u, v] of [[-HW, -HH], [HW, -HH], [HW, HH], [-HW, HH]])
    poly.push(cx + u * ca - v * sa, cy + u * sa + v * ca);
  const xs = poly.filter((_, k) => k % 2 === 0), ys = poly.filter((_, k) => k % 2 === 1);
  const P = { id: "p_cat", use: "cathedral", name: "Catedral", cx, cy, ang: ANG, hw: HW, hh: HH,
              poly, x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
  const prev = WORLD2D.PARCELS;
  Object.defineProperty(WORLD2D, "PARCELS", { value: [P], configurable: true });

  const GROUND = [207, 178, 122], INK = (await fetch("/src/assets/effects.json").then((r) => r.json())).sunShadow.color.split(",").map(Number);
  const rows = [];
  // tres horas de SOL y una de noche (la noche es 0,60–0,88 en `simulation.json`; el último tercio del
  // atardecer ya se va apagando hacia ella, por eso no se muestrea): de noche no hay
  // sol que tire sombra (`sunShadow.phaseLight`), así que ahí la catedral no puede dejar tinta
  for (const u of [0.06, 0.25, 0.44, 0.74]) {
    dn.setDayCycle(true, u);
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = "#cfb27a"; g.fillRect(0, 0, cv.width, cv.height);
    landmarks.drawParcels({ x0: -1e5, y0: -1e5, x1: 1e5, y1: 1e5 });
    const d = g.getImageData(0, 0, cv.width, cv.height).data;
    let sx = 0, sy = 0, n = 0;
    for (let i = 0; i < d.length; i += 4) {
      const r = d[i], gg = d[i + 1], bb = d[i + 2];
      // la sombra es la tinta de todas (`sunShadow.color`) sobre el suelo de prueba, con la fuerza de la hora: el píxel tiene que caer en la
      // mezcla exacta de los dos
      const a = (GROUND[0] - r) / (GROUND[0] - INK[0]);
      if (a > 0.08 && a < 0.6 && [gg, bb].every((v, k) => Math.abs(v - (GROUND[k + 1] + (INK[k + 1] - GROUND[k + 1]) * a)) < 3)) {
        const px = (i / 4) % cv.width, py = Math.floor((i / 4) / cv.width);
        sx += px; sy += py; n++;
      }
    }
    const sun = sky.sunPosition();
    rows.push({ u, sunX: +sun.x.toFixed(3), alt: +sun.z.toFixed(3),
                cx: n ? +(sx / n).toFixed(1) : null, cy: n ? +(sy / n).toFixed(1) : null, px: n });
  }
  Object.defineProperty(WORLD2D, "PARCELS", { value: prev, configurable: true });
  return rows;
});
await browser.close();
if (errors.length) { console.error("[sweep] page errors:", errors.join(" | ")); process.exit(1); }
for (const r of out)
  console.log(`  u=${r.u}  sun.x=${String(r.sunX).padStart(7)} alt=${r.alt}  ink centroid (${r.cx}, ${r.cy})  ${r.px}px`);
const day = out.filter((r) => r.u < 0.6), night = out.filter((r) => r.u >= 0.6);
const cxs = day.map((r) => r.cx).filter((v) => v != null);
if (cxs.length < day.length) { console.error("[sweep] FAIL — the scene drew no shadow ink at some daylight hour"); process.exit(1); }
if (night.some((r) => r.px > 0)) { console.error("[sweep] FAIL — the scene still throws a shadow at night"); process.exit(1); }
const sweep = Math.max(...cxs) - Math.min(...cxs);
console.log(sweep > 2
  ? `[sweep] ok — la sombra de la catedral barre ${sweep.toFixed(1)} px a lo largo del día`
  : `[sweep] FAIL — sólo barrió ${sweep.toFixed(1)} px`);
process.exit(sweep > 2 ? 0 : 1);
