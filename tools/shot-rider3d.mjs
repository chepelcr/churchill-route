// EL CHOFER EN 3D, DE COSTADO: el jugador sentado en cada vehículo de tierra, visto con la cámara de
// grabación a pocos metros (pies, manubrio, asiento). Una foto por vehículo.
//   node tools/shot-rider3d.mjs <outdir> http://localhost:8736/ [vehículos=bici,scooter,…] [side=1]
// RIDER_D=2.5 acerca la cámara (metros al costado); RIDER_F=3 la corre adelante (tres cuartos); RIDER_H=6 la sube.
// Contra un SERVIDOR FRESCO, como toda hoja que importa módulos fuente.
import { chromium } from "playwright";
import { onboard } from "./lib/onboarded.mjs";
const [outDir = ".", url = "http://localhost:8736/", list = "bici,scooter,tuktuk,cart,pickup,turbo", sideArg = "1"] = process.argv.slice(2);
const browser = await chromium.launch({ executablePath: process.env.PW_CHROME || undefined, args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const page = await browser.newPage({ viewport: { width: 900, height: 640 } });
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
await onboard(page);
await page.goto(`${url}?editorPlay=1&capture3d&render=3d`, { waitUntil: "load" });
await page.waitForFunction(() => window.Game?.state && window.WORLD2D, null, { timeout: 60000 });
await page.waitForTimeout(1500);
for (const key of list.split(",")) {
  await page.evaluate((key) => {
    const G = window.Game;
    G.setAttract(false);
    G.setVehicle(key);
    G.startExplore({ weather: "sunny" });
    // sin comprarlo: la hoja quiere VER cada vehículo, no la tienda
    G.state.vehicleKey = key; G.state.veh = G.VEHICLES[key];
    G.state.storyTip = null;
  }, key);
  await page.waitForTimeout(2500);
  await page.evaluate(({ side, dist, fwd, up }) => {
    const G = window.Game, p = G.state.p, ppm = window.WORLD2D.PX_PER_M || 3.125;
    G.state.paused = true;
    const a = p.a || 0, nx = -Math.sin(a) * side, ny = Math.cos(a) * side;
    const z = window.WORLD2D.groundZAt ? window.WORLD2D.groundZAt(p.x, p.y) : 0;
    const fx = Math.cos(a), fy = Math.sin(a);
    G.setCaptureView({ eye: [p.x + (nx * dist + fx * fwd) * ppm, p.y + (ny * dist + fy * fwd) * ppm, z + up], aim: [p.x, p.y, z + 0.75], blend: 1 });
  }, { side: +sideArg, dist: +(process.env.RIDER_D || 4.6), fwd: +(process.env.RIDER_F || 0.6), up: +(process.env.RIDER_H || 1.3) });
  await page.waitForTimeout(2500);
  const path = `${outDir}/rider-${key}.png`;
  await page.screenshot({ path });
  console.log(`[rider3d] ${path}`);
}
await browser.close();
if (errors.length) { console.error(`[rider3d] page errors: ${errors.join(" | ")}`); process.exit(1); }
