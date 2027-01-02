// LO QUE NO SE DIBUJA NO SE NOTA: con el reloj quieto pinta el mismo cuadro con los recortes de la escena 3D y sin ninguno, y
// compara los píxeles; y cuenta los triángulos, que la isla no vuelva a dibujarse entera.
// Contra un servidor FRESCO (importa módulos fuente): node tools/smoke-cull.mjs http://localhost:8736/ [feria|isla] [carpeta]
import { writeFileSync } from "node:fs";
import { chromium } from "playwright";
import { onboard } from "./lib/onboarded.mjs";

const url = process.argv[2] || "http://localhost:8736/", where = process.argv[3], shots = process.argv[4];
const browser = await chromium.launch(), page = await browser.newPage({ viewport: { width: 480, height: 270 } }), errors = [];
page.on("pageerror", (e) => errors.push(String(e.stack || e)));
await onboard(page);
await page.addInitScript(() => {
  const raf = window.requestAnimationFrame.bind(window), now = performance.now.bind(performance), H = window.__hold = { on: false, t: 0, next: null };
  performance.now = () => (H.on ? H.t : now());
  window.requestAnimationFrame = (f) => raf((t) => { if (H.on && f.name === "loop") H.next = f; else f(t); });
  const P = WebGL2RenderingContext.prototype; H.tris = 0;
  for (const [n, k] of [["drawElements", 1], ["drawArrays", 2], ["drawElementsInstanced", 1], ["drawArraysInstanced", 2]]) { const o = P[n]; P[n] = function (...a) { H.tris += a[k] / 3 * (n.endsWith("Instanced") ? a[k + (k === 1 ? 3 : 1)] : 1); return o.apply(this, a); }; }
});
await page.goto(url, { waitUntil: "load" });
await page.waitForFunction(() => window.Game?.state && window.WORLD2D, null, { timeout: 60000 });
let bad = 0;
for (const place of where ? [where] : ["feria", "isla"]) {
  await page.evaluate(async (place) => {
    const W = WORLD2D, F = W.FERIA[0], s = Game.state; __hold.on = false;
    Game.setAttract(false); Game.startExplore({ x: F.entrance.x, y: F.entrance.y - 60 }); Game.setDayClock(0.7);
    await W.ready(F.cx, F.cy, 1600, 1200);
    const [P, K, { isleOf }, { default: A }] = await Promise.all(["/src/game/parkWalk.js", "/src/game/isleWalk.js", "/src/domain/isle.js", "/src/render/c2d/feriaAssets.json?import"].map((m) => import(m)));
    P.startDirectWalk({ place: "feria" }); const w = s.parkWalk, a = w.actor; w.phase = "walking"; w.progress = 1;
    if (place === "isla") { const q = isleOf(A.iriria.view3d).trails.find((t) => t.id === "sabana").rows[8]; [a.x, a.y] = K.fromIsle(q.p[0], q.p[1]); w.isleZ = K.isleLevel() + q.p[2]; w.footHeightM = 0; w.cam = null; }
  }, place);
  // la isla entra por trozos y la gente se talla en otro hilo: hasta que no falte nada, dos cuadros del mismo instante no son iguales
  const settled = () => page.evaluate(async () => {
    const [{ stillsBusy }, { modelStats }, { groundWork }] = await Promise.all(["/src/render/three/stills.js", "/src/avatar/index.js", "/src/render/groundWork.js"].map((m) => import(m)));
    for (let t = performance.now() + 60000, calm = 0; calm < 20 && performance.now() < t;) { await new Promise((f) => setTimeout(f, 50)); calm = stillsBusy() || modelStats().pending || groundWork.left ? 0 : calm + 1; }
  });
  await page.waitForTimeout(4000); await settled();
  for (const yaw of [0, 1.6, 3.1, 4.7]) {
    await page.evaluate((yaw) => { const w = Game.state.parkWalk; w.lookYaw = w.cameraFacing = yaw; }, yaw); await page.waitForTimeout(300); await settled();
    const r = await page.evaluate(async (yaw) => {
      const H = __hold, s = Game.state, w = s.parkWalk; w.lookYaw = w.cameraFacing = yaw; s.paused = false; await new Promise((f) => setTimeout(f, 700)); s.paused = true;
      H.t = performance.now(); H.on = true; while (!H.next) await new Promise((f) => setTimeout(f, 20));
      const { render } = await import("/src/render/Renderer.js"), T = H.t / 1000;
      const step = async () => { await new Promise((f) => setTimeout(f, 5)); H.tris = 0; render(T); const n = H.tris, c = document.querySelector("#game-perspective"), o = document.createElement("canvas"); o.width = c.width; o.height = c.height; const g = o.getContext("2d"); g.drawImage(c, 0, 0); return { n, px: g.getImageData(0, 0, o.width, o.height).data, o }; };
      const diff = (P, Q) => { let n = 0, max = 0; for (let i = 0; i < P.length; i += 4) { const d = Math.max(Math.abs(P[i] - Q[i]), Math.abs(P[i + 1] - Q[i + 1]), Math.abs(P[i + 2] - Q[i + 2])); if (d > 2) n++; if (d > max) max = d; } return [n, max]; };
// la gente de lejos va con menos caras a propósito (`lod` del paquete): aquí se mide lo que falta, no el detalle
      const { TUNING } = await import("/src/avatar/index.js"); TUNING.lod.farM.fill(1e9);
      for (let i = 0; i < 4; i++) await step();
      const st = __three.collector, kept = []; Object.defineProperty(st, "mirrorViews", { configurable: true, get: () => 1, set() {} });   // con un espejo a la vista no se recorta a nadie
      let B, all = 0, cut = 0; const N = 8;   // las sombras se turnan entre cuadros (`shadowTurns`): se cuenta el promedio de varios
      for (let i = 0; i < N; i++) { __three.scene.traverse((o) => { if (o.frustumCulled) { kept.push(o); o.frustumCulled = false; } }); B = await step(); all += B.n / N; }
      // el de los recortes va después y pegado al otro: el suelo lejano se sigue pintando de a pocos entre un cuadro y otro
      for (const o of kept) o.frustumCulled = true; delete st.mirrorViews; st.mirrorViews = 0; const A = await step(), A2 = await step(); for (let i = 0; i < N; i++) cut += (await step()).n / N; H.on = false; const go = H.next; H.next = null; if (go) requestAnimationFrame(go); s.paused = false;
      return { tris: Math.round(cut), all: Math.round(all), noise: diff(A.px, A2.px), diff: diff(A.px, B.px), total: A.px.length / 4, a: A.o.toDataURL(), b: B.o.toDataURL() };
    }, yaw);
    const ok = r.diff[0] <= r.noise[0] + r.total * 0.0005 && r.tris < Math.max(r.all * 0.5, Math.min(r.all * 0.85, 1.2e6));   // la escena entera ya bajó a la mitad: con menos de 1,2 millones alcanza recortar algo
    if (!ok) bad++;
    console.log(`${ok ? "ok  " : "MAL "}${place} ${yaw}: ${r.tris} de ${r.all} triángulos; ${r.diff[0]} px distintos (máx ${r.diff[1]}; ruido ${r.noise}) de ${r.total}`);
    if (shots) for (const k of ["a", "b"]) writeFileSync(`${shots}/${place}-${yaw}-${k}.png`, Buffer.from(r[k].split(",")[1], "base64"));
  }
}
if (errors.length) { bad++; console.log(errors.slice(0, 3).join("\n")); }
console.log(bad ? `[recortes] ${bad} fallas` : "[recortes] OK"); await browser.close(); process.exit(bad ? 1 : 0);
