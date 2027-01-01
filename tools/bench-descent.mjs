// tools/bench-descent.mjs — QUÉ CUESTA CADA CUADRO de la bajada a la feria y a la villa, y caminando adentro.
//
//   node tools/bench-descent.mjs [url] [--place=feria,villa] [--quality=alta] [--profile] [--size=480x270] [--json=salida.json]
//
// Contra `vite preview`. Aquí la tarjeta gráfica es un programa, así que los milisegundos del cuadro entero no dicen
// nada de un teléfono. Se cuenta lo que sí se parece en cualquier aparato:
//   js       milisegundos del hilo principal en el cuadro (mediana y percentil 95)
//   dibujos  llamadas de dibujo, y cuántas son de la sombra
//   tri      triángulos que se mandan a la tarjeta (miles)
//   sube     lo que se copia a la tarjeta en el cuadro (KB de búferes y de texturas)
//   sombr.   sombreadores enlazados: cada uno que aparezca a mitad de la bajada es un tirón
// `--profile` agrega en qué funciones se va el hilo principal.
import { writeFileSync } from "node:fs";
import { chromium } from "playwright";
import { onboard } from "./lib/onboarded.mjs";

const flags = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith("--")).map((a) => a.slice(2).split("=")));
const url = process.argv.slice(2).find((a) => !a.startsWith("--")) || "http://localhost:8799/";
const places = (flags.place || "feria,villa").split(","), quality = flags.quality || "alta";
const [width, height] = (flags.size || "480x270").split("x").map(Number), out = [];

const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM, args: ["--enable-unsafe-swiftshader"] });
try {
  for (const place of places) {
    const page = await browser.newPage({ viewport: { width, height } });
    page.setDefaultTimeout(200000);
    page.on("pageerror", (e) => console.log("ERROR", e.message));
    await onboard(page);
    await page.addInitScript((q) => {
      localStorage.setItem("churchill_lang_v1", "es");
      localStorage.setItem("churchill_tuning_v1", JSON.stringify({ resolution: q }));
      // la fecha, en temporada, sin tocar los relojes del juego (el de Playwright reemplaza también los cuadros)
      const Real = Date, off = Real.UTC(2026, 11, 15, 2, 30) - Real.now();
      window.Date = class extends Real { constructor(...a) { a.length ? super(...a) : super(Real.now() + off); } static now() { return Real.now() + off; } };
      window.AudioContext = window.webkitAudioContext = undefined;
      const N = (window.__n = { draws: 0, shadow: 0, tris: 0, shadowTris: 0, buf: 0, tex: 0, link: 0, js: 0, frames: [], on: false });
      const G = WebGL2RenderingContext.prototype; let target = null;
      const wrap = (k, fn) => { const o = G[k]; G[k] = function (...a) { fn(a, this); return o.apply(this, a); }; };
      const draw = (n) => { N.draws++; N.tris += n / 3; if (target) { N.shadow++; N.shadowTris += n / 3; } };
      wrap("bindFramebuffer", (a) => { target = a[1]; });
      wrap("drawArrays", (a) => draw(a[2])); wrap("drawElements", (a) => draw(a[1]));
      wrap("drawArraysInstanced", (a) => draw(a[2] * a[3])); wrap("drawElementsInstanced", (a) => draw(a[1] * a[4]));
      wrap("bufferData", (a) => { N.buf += a[1]?.byteLength || 0; }); wrap("bufferSubData", (a) => { N.buf += (a[4] || 0) * (a[2]?.BYTES_PER_ELEMENT || 1) || a[2]?.byteLength || 0; });
      for (const k of ["texImage2D", "texSubImage2D"]) wrap(k, (a) => { const s = a.at(-1); N.tex += s?.byteLength || (s?.width || 0) * (s?.height || 0) * 4; });
      wrap("linkProgram", () => { N.link++; });
      const raf = window.requestAnimationFrame.bind(window), KEYS = ["draws", "shadow", "tris", "shadowTris", "buf", "tex", "link", "js"];
      let last = null;
      window.requestAnimationFrame = (cb) => raf((t) => {
        if (t !== last) { last = t; if (N.on) N.frames.push(Object.fromEntries([["t", t], ...KEYS.map((k) => [k, N[k]])])); for (const k of KEYS) N[k] = 0; }
        const t0 = performance.now(); cb(t); N.js += performance.now() - t0;
      });
    }, quality);
    await page.route("**/v1/seasons/active*", (route) => route.fulfill({ status: 503 }));
    await page.goto(url);
    await page.locator('[data-mode="explore"]').waitFor();
    await page.addLocatorHandler(page.locator(".nativity-notice"), () => page.locator(".nativity-notice .btn").last().click());
    await page.waitForTimeout(8000);
    await page.locator('[data-mode="explore"]').click();
    await page.locator(`[data-realm="${place}"]`).waitFor();
    await page.evaluate((p) => document.querySelector(`[data-realm="${p}"]`).click(), place);
    await page.waitForFunction(() => window.Game?.state.parkWalk && !window.Game.state.arriving, null, { polling: 100 });
    // la bajada de verdad, tal como sale: aquí se ven los tirones
    await page.evaluate(() => { window.__n.frames = []; window.__n.on = true; });
    const cdp = await page.context().newCDPSession(page);
    if ("profile" in flags) { await cdp.send("Profiler.enable"); await cdp.send("Profiler.setSamplingInterval", { interval: 500 }); await cdp.send("Profiler.start"); }
    await page.waitForFunction(() => !window.Game.state.parkWalk.intro, null, { polling: 100 });
    const down = await page.evaluate(() => { const f = window.__n.frames; window.__n.frames = []; return f; });
    await page.waitForTimeout(6000);
    const still = await page.evaluate(() => window.__n.frames);
    const profile = "profile" in flags ? (await cdp.send("Profiler.stop")).profile : null;
    const row = { place, quality, down: sum(down), still: sum(still.slice(3)) };
    out.push(row);
    for (const [k, s] of [["bajada", row.down], ["abajo ", row.still]]) console.log(`${place} ${quality} ${k} · ${s.n} cuadros · js ${s.js50}/${s.js95}/${s.jsMax} ms · dibujos ${s.draws} (${s.shadow} de sombra) · tri ${s.tris}k (${s.shadowTris}k) · sube ${s.buf} KB + ${s.tex} KB (máx ${s.bufMax} + ${s.texMax}) · sombr. ${s.link}`);
    if (profile) report(profile, down.length + still.length);
    await page.close();
  }
} finally { await browser.close(); }
if (flags.json) writeFileSync(flags.json, JSON.stringify(out, null, 2) + "\n");

function sum(F) {
  const q = (k, p) => { const v = F.map((f) => f[k]).sort((a, b) => a - b); return v[Math.min(v.length - 1, Math.floor(p * v.length))] || 0; }, r = (v) => Math.round(v * 10) / 10;
  return { n: F.length, js50: r(q("js", 0.5)), js95: r(q("js", 0.95)), jsMax: r(q("js", 1)), draws: q("draws", 0.5), shadow: q("shadow", 0.5), tris: Math.round(q("tris", 0.5) / 1000), shadowTris: Math.round(q("shadowTris", 0.5) / 1000),
    buf: Math.round(q("buf", 0.5) / 1024), tex: Math.round(q("tex", 0.5) / 1024), bufMax: Math.round(q("buf", 1) / 1024), texMax: Math.round(q("tex", 1) / 1024), link: F.reduce((a, f) => a + f.link, 0) };
}
function report(P, frames) {
  const nodes = new Map(P.nodes.map((n) => [n.id, n])), up = new Map();
  for (const n of P.nodes) for (const c of n.children || []) up.set(c, n.id);
  const self = new Map(), total = new Map();
  P.samples.forEach((id, i) => {
    const dt = (P.timeDeltas[i + 1] ?? 0) / 1000, seen = new Set(), name = (n) => { const c = n.callFrame; return `${c.functionName || "(anónima)"} ${c.url.split("/").pop().slice(0, 22)}:${c.lineNumber + 1}:${c.columnNumber}`; };
    self.set(name(nodes.get(id)), (self.get(name(nodes.get(id))) || 0) + dt);
    for (let k = id; k != null; k = up.get(k)) { const s = name(nodes.get(k)); if (!seen.has(s)) { seen.add(s); total.set(s, (total.get(s) || 0) + dt); } }
  });
  for (const [title, M] of [["propio", self], ["total", total]]) { console.log(`— ${title}, ms por cuadro`); for (const [k, v] of [...M].sort((a, b) => b[1] - a[1]).slice(0, 60)) console.log(`${(v / frames).toFixed(2).padStart(8)}  ${k}`); }
}
