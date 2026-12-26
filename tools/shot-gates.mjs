// LOS PORTONES DE LOS JUEGOS, abiertos, vistos desde afuera: node tools/shot-gates.mjs <carpeta> http://localhost:8736/ [juego:in|out,…] (servidor FRESCO)
import { chromium } from "playwright";
import { onboard } from "./lib/onboarded.mjs";
const [, , dir, url, which = "rueda:in,pulpo:in,chocones:in,iriria:in,teleferico:in"] = process.argv;
const b = await chromium.launch(), page = await b.newPage({ viewport: { width: 640, height: 400 } }); page.on("pageerror", (e) => console.log("ERR", String(e).slice(0, 200)));
await onboard(page); await page.addInitScript(() => { localStorage.setItem("churchill_nativity_v1", "navidad-mora-2026"); window.AudioContext = window.webkitAudioContext = undefined; });
await page.goto(url); await page.waitForFunction(() => window.Game?.state && window.WORLD2D, null, { timeout: 60000 });
await page.evaluate(async () => {
  const W = WORLD2D, F = W.FERIA[0]; Game.setAttract(false); Game.startExplore({ x: F.entrance.x, y: F.entrance.y - 60 }); await W.ready(F.cx, F.cy, 1600, 1200);
  const [P, V, R, { gatesOf }, D] = await Promise.all(["game/parkWalk", "game/feriaVisit", "game/feriaRides", "game/feriaGates", "game/daynight"].map((m) => import(`/src/${m}.js`)));
  D.setDayCycle(true, 0.3, 0.5); P.startDirectWalk({ place: "feria" }); const w = Game.state.parkWalk; w.phase = "walking"; w.progress = 1; window.__g = { V, R, gatesOf };
});
// sólo la escena, por encima de la portada
await page.addStyleTag({ content: "#game-perspective { position: fixed !important; inset: 0; z-index: 99999 !important; }" });
await page.evaluate(() => { const c = document.getElementById("game-perspective"); document.body.append(c); });
await page.waitForTimeout(8000);
for (const it of which.split(",")) {
  const [kind, key] = it.split(":");
  await page.evaluate(([kind, key]) => {
    const { V, R, gatesOf } = __g, W = WORLD2D, A = W.ATTRACTIONS.find((q) => q.kind === kind && R.rideAt(q)?.ride), ride = R.rideAt(A), M = R.motionOf(A, ride.V, 0, 0), g = gatesOf(ride.V)[key], w = Game.state.parkWalk, at = V.toWorld(ride, [g.p[0] + g.n[0] * 5 + g.n[1] * 1.6, g.p[1] + g.n[1] * 5 - g.n[0] * 1.6, 0]), to = V.toWorld(ride, [...g.p, 0]);
    M.gates = new Proxy({}, { get: () => ({ k: 1, on: true }), set: () => true });
    w.actor.x = at[0]; w.actor.y = at[1]; w.isleZ = null; w.cam = null; w.lookYaw = w.cameraFacing = Math.atan2(to[1] - at[1], to[0] - at[0]); w.cameraPitch = 0.3;
  }, [kind, key]);
  await page.waitForTimeout(3500); await page.screenshot({ path: `${dir}/porton-${kind}-${key}.png` });
}
await b.close();
