// LO QUE CUESTA UN CUADRO en la feria, en la isla y montado en un juego, sin contar cuánto tarda la tarjeta (aquí se dibuja por software):
// triángulos y órdenes de dibujo por pasada (el lienzo donde cae cada una) y los milisegundos de JavaScript, con las órdenes de dibujo apagadas.
// Un lugar es `feria`, un sendero de la isla, un juego (`iriria`, `rueda`…: montado) o `@dj`, `@teleferico`…: de pie, a 11 m de él. `--quien`: de quién son los triángulos de cada pasada.
// Contra un servidor FRESCO (importa módulos fuente): node tools/bench-frame.mjs http://localhost:8736/ [lugar,lugar] [hora] [funciones a listar]
import { chromium } from "playwright";
import { onboard } from "./lib/onboarded.mjs";

const url = process.argv[2] || "http://localhost:8736/", places = (process.argv[3] || "feria,sabana,cueva,cumbre,iriria").split(","), hour = +(process.argv[4] || 0.74), top = +(process.argv[5] || 0);
const PAINT = "feriaRigs feriaRides iriria isleWater teleferico tuca tazas djStage feriaLights christmasCarousel holidaySeats feriaGates isleFlora isleCave isleTrails attractions furniture3d entities flora gulls clouds feriaDeck faroPlay lightModel nightlights lights collector ground water sea lights3d lampField sky3d beams mirror feriaLife isleLife crowd parkWalk feriaRides physics".split(" ").map((f) => f + ".js");
const who = process.argv.includes("--quien");
const browser = await chromium.launch(), page = await browser.newPage({ viewport: { width: 844, height: 390 } });
page.on("pageerror", (e) => console.log("ERR", String(e.stack || e).slice(0, 300)));
await onboard(page);
await page.addInitScript(() => {
  const P = WebGL2RenderingContext.prototype, B = window.__bench = { by: {}, mute: true, at: "?", frames: 0 }; let vp = "", fb = null, n = 0; const ids = new WeakMap();
  const add = (tris) => { const k = `${fb ? "destino" : "pantalla"} ${vp}${B.who ? " " + B.at : ""}`, e = (B.by[k] ??= [0, 0]); e[0]++; e[1] += tris; };
  const { viewport, bindFramebuffer, getExtension } = P;
  P.viewport = function (x, y, w, h) { vp = `${w}x${h}`; return viewport.call(this, x, y, w, h); };
  P.bindFramebuffer = function (t, f) { fb = f; return bindFramebuffer.call(this, t, f); };
  for (const [name, k] of [["drawElements", 1], ["drawArrays", 2], ["drawElementsInstanced", 1], ["drawArraysInstanced", 2]]) { const o = P[name]; P[name] = function (...a) { add(a[k] / 3 * (name.endsWith("Instanced") ? a[k + (k === 1 ? 3 : 1)] : 1)); if (!B.mute) return o.apply(this, a); }; }
  P.getExtension = function (id) { const E = getExtension.call(this, id); if (E && id === "WEBGL_multi_draw" && !E.__b) { E.__b = 1; const o = E.multiDrawElementsWEBGL.bind(E); E.multiDrawElementsWEBGL = (m, c, co, t, s, so, d) => { let v = 0; for (let i = 0; i < d; i++) v += c[co + i]; add(v / 3); if (!B.mute) o(m, c, co, t, s, so, d); }; } return E; };
});
await page.goto(url, { waitUntil: "load" });
await page.waitForFunction(() => window.Game?.state && window.WORLD2D, null, { timeout: 60000 });
await page.evaluate(async (hour) => {
  const W = WORLD2D, F = W.FERIA[0], s = Game.state;
  Game.setAttract(false); Game.startExplore({ x: F.entrance.x, y: F.entrance.y - 60 }); await W.ready(F.cx, F.cy, 1600, 1200);
  const [P, K, I, V, D, A, T] = await Promise.all(["/src/game/parkWalk.js", "/src/game/isleWalk.js", "/src/domain/isle.js", "/src/game/feriaVisit.js", "/src/game/daynight.js", "/src/render/c2d/feriaAssets.json?import", "/src/game/tuning.js"].map((m) => import(m)));
  const [R, L, { gatesOf }, { economy }] = await Promise.all(["/src/game/feriaRides.js", "/src/game/feriaLife.js", "/src/game/feriaGates.js", "/src/game/economy.js"].map((m) => import(m)));
  economy.addCoins(500); let clock = performance.now() / 1000; const rides = W.ATTRACTIONS.filter((A) => R.rideAt(A));
  const mount = async (kind) => {
    const A = W.ATTRACTIONS.find((q) => q.kind === kind && R.rideAt(q)?.ride), ride = R.rideAt(A), g = gatesOf(ride.V).in, [x, y] = V.toWorld(ride, [g.p[0] + g.n[0] * 1.2, g.p[1] + g.n[1] * 1.2, 0]), w = s.parkWalk;
    Object.assign(w.actor, { x, y }); w.isleZ = null; w.footHeightM = 0; if (!V.mountRide(w, P.feriaFooting)) throw Error("no se montó en " + kind);
    for (let i = 0; i < 9000 && w.visit?.stage !== "ride"; i++) { clock += 1 / 30; for (const A of rides) R.motionOf(A, R.rideAt(A).V, clock, 0); L.advanceFeriaLife(1 / 30, P.feriaFooting, w.actor); P.updateParkWalk(1 / 30); const sides = V.sideChoice?.(w.visit); if (sides) V.chooseSide(w, sides[0]); }
    return w.visit?.stage;
  };
  window.__m = { mount, P, K, V, D, hour, G: I.isleOf(A.default.iriria.view3d) }; P.startDirectWalk({ place: "feria" }); const w = s.parkWalk; w.phase = "walking"; w.progress = 1;
}, hour);
await page.waitForTimeout(7000);
const cdp = top ? await page.context().newCDPSession(page) : null; if (cdp) { await cdp.send("Profiler.enable"); await cdp.send("Profiler.setSamplingInterval", { interval: 400 }); }
for (const place of places) {
  await page.evaluate(async (place) => {
    const { K, G, D, hour } = __m, s = Game.state, w = s.parkWalk, a = w.actor, F = WORLD2D.FERIA[0]; D.setDayCycle(true, hour, 0.5);
    const t = G.trails.find((t) => t.id === place);
    if (t) { const i = Math.min(t.rows.length >> 1, 60), q = t.rows[i], n = t.rows[i + 4]; [a.x, a.y] = K.fromIsle(...q.p); w.isleZ = K.isleLevel() + q.p[2]; w.footHeightM = 0; w.cam = null; w.lookYaw = w.cameraFacing = Math.atan2(n.p[1] - q.p[1], n.p[0] - q.p[0]); }
    else if (place[0] === "@") {   // de pie en el tablado, a 11 m de esa atracción y mirándola
      const A = WORLD2D.ATTRACTIONS.find((q) => q.kind === place.slice(1)), k = 11 * WORLD2D.PX_PER_M / Math.hypot(F.cx - A.x, F.cy - A.y);
      a.x = A.x + (F.cx - A.x) * k; a.y = A.y + (F.cy - A.y) * k; w.isleZ = null; w.cam = null; w.lookYaw = w.cameraFacing = Math.atan2(A.y - a.y, A.x - a.x);
    }
    else if (place !== "feria") { const st = await __m.mount(place); if (st !== "ride") throw Error(place + ": " + st);
    } else { a.x = F.entrance.x; a.y = F.entrance.y + 30; w.isleZ = null; w.cam = null; w.lookYaw = w.cameraFacing = Math.atan2(F.cy - a.y, F.cx - a.x); }
  }, place);
  await page.waitForTimeout(3500);
  await page.evaluate((who) => {
    const B = __bench, R = __three.renderer; B.mute = true; B.who = who;
    if (who && !R.__b) { R.__b = 1; const o = R.renderBufferDirect; R.renderBufferDirect = function (c, s, g, m, obj, gr) { let n = obj, name = ""; while (n && !(name = n.name)) n = n.parent; B.at = (name || obj.type).replace(/-?[\d.]+/g, "#").slice(0, 34); return o.call(this, c, s, g, m, obj, gr); }; }
  }, who); await page.waitForTimeout(800);
  if (cdp) await cdp.send("Profiler.start");
  const r = await page.evaluate(async () => {
    const B = __bench; let n = 0, sum = 0; const N = 40, raf = window.requestAnimationFrame, next = () => new Promise((f) => raf(f)); await next(); B.by = {}; const list = [];
    for (; n < N; n++) { const t = performance.now(); await next(); list.push(performance.now() - t); }
    list.sort((p, q) => p - q); return { med: list[N >> 1], worst: list[N - 2], by: Object.entries(B.by).map(([k, [c, t]]) => [k, Math.round(c / N), Math.round(t / N)]).sort((p, q) => q[2] - p[2]).slice(0, B.who ? 46 : 5) };
  });
  console.log(`\n${place}: cuadro ${r.med.toFixed(1)} ms (el peor ${r.worst.toFixed(1)})`); for (const [k, c, t] of r.by) console.log(`  ${k.padEnd(who ? 58 : 24)} ${String(c).padStart(5)} órdenes ${String(t).padStart(9)} triángulos`);
  if (cdp) {
    const { profile: P } = await cdp.send("Profiler.stop"), by = new Map(P.nodes.map((n) => [n.id, n])), par = new Map(), self = new Map(), tot = new Map(); for (const n of P.nodes) for (const k of n.children || []) par.set(k, n.id);
    P.samples.forEach((id, i) => { const d = P.timeDeltas[i] / 1000 / 40, seen = new Set(); let first = true; for (let q = id; q; q = par.get(q)) { const f = by.get(q).callFrame, k = `${f.functionName || "?"} ${f.url.split("/").pop().split("?")[0]}:${f.lineNumber + 1}`; if (first) self.set(k, (self.get(k) || 0) + d); first = false; if (!seen.has(k)) { seen.add(k); tot.set(k, (tot.get(k) || 0) + d); } } });
    // de quién es lo que se arma en cada cuadro: el tiempo de `geometry.js` y `rigMesh.js`, a cuenta del pintor que lo pidió
    const file = (id) => by.get(id).callFrame.url.split("/").pop().split("?")[0], owner = new Map();
    P.samples.forEach((id, i) => { let q = id, hit = false; for (; q; q = par.get(q)) { const f = file(q); if (f === "geometry.js" || f === "rigMesh.js") hit = true; else if (hit && f !== "collector.js" && f !== "parts.js" && f !== "?" && !f.includes("chunk")) break; } if (hit) { const c = q && by.get(q).callFrame, k = c ? `${c.functionName || "?"} ${file(q)}:${c.lineNumber + 1}` : "?"; owner.set(k, (owner.get(k) || 0) + P.timeDeltas[i] / 40000); } });
    for (const [n, m] of [["lo que se arma cada cuadro", owner], ["propio", self], ["con lo que llama", tot], ["por pintor", new Map([...tot].filter(([k]) => PAINT.some((f) => k.includes(` ${f}:`))))]]) { console.log(`  — ${n}`); for (const [k, v] of [...m].sort((p, q) => q[1] - p[1]).slice(0, top)) console.log(`    ${v.toFixed(2).padStart(7)} ms ${k}`); }
  }

}
await browser.close();
