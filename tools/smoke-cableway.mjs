// EL TELEFÉRICO DE PUNTA A PUNTA: se paga abajo, se baja uno en la terminal de la isla, camina, paga otra vez en su portón y vuelve
// a la feria. La cámara, siempre con aire. El reloj va a mano.
// Contra un servidor FRESCO (importa módulos fuente): node tools/smoke-cableway.mjs http://localhost:8736/
import { chromium } from "playwright";
import { onboard } from "./lib/onboarded.mjs";

const url = process.argv[2] || "http://localhost:8736/", browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 640, height: 360 } }), errors = [];
page.on("pageerror", (e) => errors.push(String(e.stack || e)));
await onboard(page); await page.goto(url, { waitUntil: "load" });
await page.waitForFunction(() => window.Game?.state && window.WORLD2D, null, { timeout: 60000 });
const out = await page.evaluate(async () => {
  const W = WORLD2D, F = W.FERIA[0], s = Game.state, ppm = W.PX_PER_M, bad = [], log = [];
  Game.setAttract(false); Game.startExplore({ x: F.entrance.x, y: F.entrance.y - 60 });
  const [{ updateParkWalk, feriaFooting }, V, { newGait }, { economy }, R, { floorAt }] = await Promise.all(["parkWalk", "feriaVisit", "gait", "economy", "feriaRides", "feriaTrip"].map((m) => import(m === "gait" ? "/src/avatar/index.js" : `/src/game/${m}.js`)));
  await W.ready((F.x0 + F.x1) / 2, (F.y0 + F.y1) / 2, 1600, 1200);
  s.paused = true; s.p.x = F.x0 - 400;
  const A = W.ATTRACTIONS.find((a) => a.kind === "teleferico"), ride = R.rideAt(A), at = V.toWorld(ride, [-2.6, -7.6, 0]);
  let clock = 1000; R.motionOf(A, ride.V, clock, 0);
  const walk = { place: "feria", phase: "walking", progress: 1, actor: { x: at[0], y: at[1], ang: 0, ph: 0 }, footHeightM: 0, stride: 0, gait: 0, vx: 0, vy: 0, gaitState: newGait(), cameraFacing: 0, cameraPitch: 0.2, lookYaw: 0, lookPitch: 0.2 };
  const level = floorAt(A.x, A.y), z = () => floorAt(walk.actor.x, walk.actor.y) + walk.footHeightM - level, tick = () => { clock += 1 / 30; R.motionOf(A, ride.V, clock, 0); LIFE.advanceFeriaLife(1 / 30, feriaFooting, walk.actor); updateParkWalk(1 / 30); };
  const LIFE = await import("/src/game/feriaLife.js");
  let feet = null; const run = (until, name) => { let i = 0; for (; i < 7000 && !until(); i++) { tick(); const n = [walk.actor.x / ppm, walk.actor.y / ppm, z()]; if (feet && Math.hypot(...n.map((x, k) => x - feet[k])) > 0.45) bad.push(`brincó: ${name} (${walk.visit?.stage}) ${n.map((x, k) => (x - feet[k]).toFixed(2))}`); feet = n; } if (!until()) bad.push(`no terminó: ${name}`); log.push([name, +(i / 30).toFixed(1), +z().toFixed(1)]); };
  s.parkWalk = walk; s.paused = false; economy.addCoins(100);
  const c0 = economy.coins; if (!V.mountRide(walk, feriaFooting)) bad.push("no se montó");
  run(() => !walk.visit, "a la terminal"); const TOP = ride.V.top, high = TOP.standZ;
  if (c0 - economy.coins !== V.RIDES.price) bad.push(`la ida cobró ${c0 - economy.coins}`);
  if (Math.abs(z() - high) > 0.3) bad.push(`en la terminal quedó a ${z()}`); if (!feriaFooting(walk.actor.x, walk.actor.y)) bad.push("no se pisa la terminal");
  // camina hasta el portón de entrada, y paga otra vez
  feet = null; for (let i = 0; i < 40; i++) tick(); feet = null;
  const p0 = [walk.actor.x, walk.actor.y]; Game.setParkWalkStick(0, -1); for (let i = 0; i < 60; i++) tick(); Game.setParkWalkStick(0, 0); feet = null;
  if (z() < high - 3) bad.push(`se cayó: ${z()}`); const moved = Math.hypot(walk.actor.x - p0[0], walk.actor.y - p0[1]) / ppm; if (moved < 0.5) bad.push(`en la terminal no camina (${moved.toFixed(1)} m)`);
  const g = V.toWorld(ride, [TOP.gates.in[0] + 1.3, TOP.gates.in[1], 0]); [walk.actor.x, walk.actor.y] = g; walk.footHeightM = level + high - floorAt(...g); for (let i = 0; i < 40; i++) tick(); feet = null;
  const o = V.rideOffer(walk); if (o?.id !== A.id) bad.push(`en la terminal no se ofrece: ${o?.id}, a ${z()}`);
  const c1 = economy.coins; if (!V.mountRide(walk, feriaFooting)) bad.push("no se montó en la terminal"); run(() => !walk.visit, "de vuelta");
  if (c1 - economy.coins !== V.RIDES.price) bad.push(`la vuelta cobró ${c1 - economy.coins}`); if (z() > 0.5 || !feriaFooting(walk.actor.x, walk.actor.y)) bad.push("no quedó en la feria");
  return { bad: [...new Set(bad)], log };
});
await browser.close();
console.log(JSON.stringify(out.log)); for (const b of [...out.bad, ...errors]) console.log("✗", b);
console.log(out.bad.length || errors.length ? "✗ TELEFÉRICO" : "✓ TELEFÉRICO"); process.exit(out.bad.length || errors.length ? 1 : 0);
