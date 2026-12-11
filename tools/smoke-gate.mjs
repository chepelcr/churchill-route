// LOS PORTONES QUE SE ABREN SOLOS — los tres de la Clínica San Rafael (Calle 13, Avenida 2 y el amarillo del Paseo), manejados de verdad.
//
//   node tools/smoke-gate.mjs [url]          # contra `vite preview` (:8799), como las de producción
//
// Lo que mide y una captura no puede (`src/game/gates.js`):
//   * cerrado ES PARED: una hoja cerrada empuja al carro fuera de ella;
//   * llegar de afuera lo ABRE, y abierto se pasa;
//   * adentro, pasado `closeM`, se CIERRA detrás;
//   * desde adentro, acercarse lo vuelve a abrir.
//
// Y AFIRMA EL LUGAR además del hecho: el portón se pregunta a la parcela que el mundo emite
// (`hist_sanrafael.gates`), y se comprueba que su boca es piso manejable (bulevar) que llega al asfalto
// de su calle — la cicatriz de este repo es un smoke que siguió pasando sobre un sitio que ya no existía.
//
// Playwright NO es dependencia del juego: si no está, esto sale 0 con una nota.
import { onboard } from "./lib/onboarded.mjs";
const url = process.argv[2] || "http://localhost:8799/";
let chromium;
try { ({ chromium } = await import("playwright")); }
catch { console.log("[gate] playwright not installed — skipped (npm i -D playwright)"); process.exit(0); }

const browser = await chromium.launch(process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {});
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on("pageerror", (e) => errors.push((e.stack || e.message).split("\n").slice(0, 4).join("\n   ")));
let bad = 0;
const fail = (m) => { console.log("[gate] FAIL — " + m); bad++; };

await onboard(page); // la intro y la bienvenida, hechas (tools/lib/onboarded.mjs)
await page.addInitScript(() => {
  localStorage.setItem("churchill_intro_seen_v1", "1");
  localStorage.setItem("churchill_lang_v1", "es");
});
await page.goto(url, { waitUntil: "load" });
await page.waitForFunction(() => window.Game?.state && window.WORLD2D, null, { timeout: 90000 });
await page.waitForTimeout(1500);

const GATES = ["hist_sanrafael:c13", "hist_sanrafael:av2", "hist_sanrafael:paseo"];
for (const id of GATES) {
const r = await page.evaluate(async (id) => {
  const G = window.Game, S = G.state, W = window.WORLD2D;
  const sleep = (ms) => new Promise((res) => setTimeout(res, ms));
  const o = {};
  if (!window.__gateRun) { window.__gateRun = true; G.startExplore({ realm: "ciudad" }); await sleep(500); }
  const gate = G.gates.list().find((g) => g.id === id);
  if (!gate) return { noGate: true, ids: G.gates.list().map((g) => g.id) };
  const ppm = W.PX_PER_M, K = gate.K;
  const at = (m) => [gate.mx + gate.inx * m * ppm, gate.my + gate.iny * m * ppm];
  const put = async (m, wait) => {
    const [x, y] = at(m);
    // el carro MIRA A LO LARGO DE LA BOCA: atravesado no cabe (mide 8 m de largo) y la física lo devuelve
    S.p.x = x; S.p.y = y; S.p.vx = 0; S.p.vy = 0; S.p.a = Math.atan2(gate.iny, gate.inx);
    S.cam.x = x; S.cam.y = y;
    await sleep(wait);
    return G.gates.open(gate.id);
  };
  // EL LUGAR: los tiles del portón cargados, la boca es bulevar y afuera está el asfalto de su calle
  S.paused = true;
  [S.cam.x, S.cam.y] = at(0);
  await W.ready?.();
  for (let k = 0; k < 40 && !W.tileResident?.(gate.mx, gate.my); k++) await sleep(100);
  o.inside = W.surfaceAt(...at(2));
  o.mouth = W.surfaceAt(...at(-2));
  o.road = [3, 5, 7, 9, 12, 15].some((m) => W.surfaceAt(...at(-m)) === 3);
  // El portón tiene un solo panel, del ancho de la boca y paralelo al riel.
  const closed = G.gates.leaves(gate, 0);
  const L = closed[0], M = G.gates.leaves(gate, 0.5)[0], E = G.gates.leaves(gate, 1)[0];
  const fake = { x: (L.hx + L.ex) / 2, y: (L.hy + L.ey) / 2, vx: gate.inx * 50, vy: gate.iny * 50 };
  o.panelCount = closed.length;
  o.slideM = ((E.hx - L.hx) * gate.dx + (E.hy - L.hy) * gate.dy) / ppm;
  o.parallel = [L, M, E].every((p) => Math.abs(p.ex - p.hx - gate.dx * gate.span) < 0.01
    && Math.abs(p.ey - p.hy - gate.dy * gate.span) < 0.01);
  o.onRail = Math.hypot(M.hx - (L.hx + E.hx) / 2, M.hy - (L.hy + E.hy) / 2) < 0.01;
  o.closedAtStart = G.gates.open(gate.id);
  o.pushed = G.gates.collide(fake);
  o.pushOut = Math.hypot(fake.x - (L.hx + L.ex) / 2, fake.y - (L.hy + L.ey) / 2) / ppm;
  S.paused = false;
  o.far = await put(-K.closeM - 10, 1500);             // afuera, lejos: cerrado
  o.near = await put(-K.openM + 3, (K.secs + 0.8) * 1000);   // afuera, cerca: abre
  o.clearMouth = !G.gates.collide({ x: (L.hx + L.ex) / 2, y: (L.hy + L.ey) / 2, vx: 0, vy: 0 });
  o.through = await put(4, 600);                        // pasando: sigue abierto
  // adentro, lejos: se cierra detrás. A closeM + 3 y no más: la calle del portón amarillo dobla a los 22 m y el
  // carro del juego (8 m de largo) puesto en la esquina choca con el césped y la física lo devuelve al portón
  o.behind = await put(K.closeM + 3, (K.secs + 1.0) * 1000);
  o.back = await put(K.openM - 3, (K.secs + 0.8) * 1000);    // adentro, cerca: abre otra vez
  // y se deja lejos, para que el siguiente portón arranque cerrado
  await put(K.closeM + 3, (K.secs + 1.0) * 1000);
  o.K = { openM: K.openM, closeM: K.closeM, secs: K.secs, span: gate.span / ppm };
  return o;
}, id);

if (r.noGate) fail(`el mundo no trae el portón ${id} (portones: ${JSON.stringify(r.ids)})`);
else {
  console.log("[gate]", id, JSON.stringify(r));
  if (r.inside !== 7) fail(`${id}: adentro de la boca no hay bulevar (clase ${r.inside})`);
  if (!r.road) fail(`${id}: afuera de la boca no aparece el asfalto de su calle`);
  if (!(r.closedAtStart < 0.01)) fail(`${id}: el portón no arranca cerrado (${r.closedAtStart})`);
  if (r.panelCount !== 1 || !r.parallel || !r.onRail || Math.abs(r.slideM) < r.K.span) fail(`${id}: no se desliza un panel entero en el riel`);
  if (!r.pushed || r.pushOut < 0.2) fail(`${id}: el panel cerrado no empuja al carro`);
  if (!r.clearMouth) fail(`${id}: el panel todavía toca al carro en la boca abierta`);
  if (!(r.far < 0.05)) fail(`${id}: lejos de afuera debería estar cerrado (${r.far})`);
  if (!(r.near > 0.95)) fail(`${id}: al llegar de afuera no abrió (${r.near})`);
  if (!(r.through > 0.95)) fail(`${id}: pasando por la boca se cerró (${r.through})`);
  if (!(r.behind < 0.05)) fail(`${id}: adentro y lejos no se cerró detrás (${r.behind})`);
  if (!(r.back > 0.95)) fail(`${id}: desde adentro no volvió a abrir (${r.back})`);
}
}
// LAS CALLES DE ADENTRO UNEN LOS DOS PORTONES, Y CABE EL CARRO: un recorrido por el piso manejable, de la boca de
// Calle 13 a la de Avenida 2, sobre celdas que tienen libre todo el ancho del carro alrededor (no sólo su centro)
const route = await page.evaluate(async () => {
  const G = window.Game, S = G.state, W = window.WORLD2D;
  const sleep = (ms) => new Promise((res) => setTimeout(res, ms));
  const [a, b] = ["hist_sanrafael:c13", "hist_sanrafael:av2"].map((id) => G.gates.list().find((g) => g.id === id));
  const ppm = W.PX_PER_M, step = 4, halfW = Math.round(2.6 * ppm / step);   // medio carro del juego, en celdas
  const x0 = Math.min(a.mx, b.mx) - 120, x1 = Math.max(a.mx, b.mx) + 420, y0 = Math.min(a.my, b.my) - 60, y1 = Math.max(a.my, b.my) + 120;
  S.paused = true;
  for (const [x, y] of [[x0, y0], [x1, y0], [x0, y1], [x1, y1], [(x0 + x1) / 2, (y0 + y1) / 2]]) {
    S.cam.x = x; S.cam.y = y; await W.ready?.(); for (let k = 0; k < 30 && !W.tileResident?.(x, y); k++) await sleep(100);
  }
  const cols = Math.ceil((x1 - x0) / step), rows = Math.ceil((y1 - y0) / step);
  const ok = new Uint8Array(cols * rows);
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const s = W.surfaceAt(x0 + c * step, y0 + r * step); ok[r * cols + c] = s === 7 || s === 3 ? 1 : 0; }
  const fit = new Uint8Array(cols * rows);
  for (let r = halfW; r < rows - halfW; r++) for (let c = halfW; c < cols - halfW; c++) {
    let good = 1;
    for (let dr = -halfW; dr <= halfW && good; dr++) for (let dc = -halfW; dc <= halfW; dc++) if (!ok[(r + dr) * cols + c + dc]) { good = 0; break; }
    fit[r * cols + c] = good;
  }
  const cell = (g, m) => [Math.round((g.mx + g.inx * m * ppm - x0) / step), Math.round((g.my + g.iny * m * ppm - y0) / step)];
  const [sc, sr] = cell(a, 6), [tc, tr] = cell(b, 6);
  const seen = new Uint8Array(cols * rows), q = [sr * cols + sc];
  seen[q[0]] = 1;
  while (q.length) { const i = q.shift(); const r = Math.floor(i / cols), c = i % cols;
    for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const j = (r + dr) * cols + c + dc; if (r + dr >= 0 && r + dr < rows && c + dc >= 0 && c + dc < cols && fit[j] && !seen[j]) { seen[j] = 1; q.push(j); } } }
  S.paused = false;
  return { startFits: !!fit[sr * cols + sc], endFits: !!fit[tr * cols + tc], reached: !!seen[tr * cols + tc] };
});
console.log("[gate] ruta de adentro", JSON.stringify(route));
if (!route.reached) fail(`el carro no pasa por las calles de adentro de un portón al otro (${JSON.stringify(route)})`);

if (errors.length) fail("errores de la página:\n   " + errors.join("\n   "));
await browser.close();
console.log(bad ? `[gate] ${bad} fallo(s)` : "[gate] OK — los tres portones abren al llegar, son pared cerrados, se cierran detrás y abren desde adentro");
process.exit(bad ? 1 : 0);
