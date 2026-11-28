// EL PORTÓN QUE SE ABRE SOLO — el azul de la Clínica San Rafael en Calle 13, manejado de verdad.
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
// de Calle 13 — la cicatriz de este repo es un smoke que siguió pasando sobre un sitio que ya no existía.
//
// Playwright NO es dependencia del juego: si no está, esto sale 0 con una nota.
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

await page.addInitScript(() => {
  localStorage.setItem("churchill_intro_seen_v1", "1");
  localStorage.setItem("churchill_lang_v1", "es");
});
await page.goto(url, { waitUntil: "load" });
await page.waitForFunction(() => window.Game?.state && window.WORLD2D, null, { timeout: 90000 });
await page.waitForTimeout(1500);

const r = await page.evaluate(async () => {
  const G = window.Game, S = G.state, W = window.WORLD2D;
  const sleep = (ms) => new Promise((res) => setTimeout(res, ms));
  const o = {};
  G.startExplore({ realm: "ciudad" });
  await sleep(500);
  const gate = G.gates.list().find((g) => g.id === "hist_sanrafael:c13");
  if (!gate) return { noGate: true, ids: G.gates.list().map((g) => g.id) };
  const ppm = W.PX_PER_M, K = gate.K;
  const at = (m) => [gate.mx + gate.inx * m * ppm, gate.my + gate.iny * m * ppm];
  const put = async (m, wait) => {
    const [x, y] = at(m);
    S.p.x = x; S.p.y = y; S.p.vx = 0; S.p.vy = 0;
    S.cam.x = x; S.cam.y = y;
    await sleep(wait);
    return G.gates.open(gate.id);
  };
  // EL LUGAR: los tiles del portón cargados, la boca es bulevar y afuera está el asfalto de Calle 13
  S.paused = true;
  [S.cam.x, S.cam.y] = at(0);
  await W.ready?.();
  for (let k = 0; k < 40 && !W.tileResident?.(gate.mx, gate.my); k++) await sleep(100);
  o.inside = W.surfaceAt(...at(2));
  o.mouth = W.surfaceAt(...at(-2));
  o.road = [3, 5, 7, 9, 12, 15].some((m) => W.surfaceAt(...at(-m)) === 3);
  // CERRADO ES PARED: un carro puesto sobre la hoja cerrada sale empujado
  const L = G.gates.leaves(gate)[0];
  const fake = { x: (L.hx + L.ex) / 2, y: (L.hy + L.ey) / 2, vx: gate.inx * 50, vy: gate.iny * 50 };
  o.closedAtStart = G.gates.open(gate.id);
  o.pushed = G.gates.collide(fake);
  o.pushOut = Math.hypot(fake.x - (L.hx + L.ex) / 2, fake.y - (L.hy + L.ey) / 2) / ppm;
  S.paused = false;
  o.far = await put(-K.closeM - 10, 1500);             // afuera, lejos: cerrado
  o.near = await put(-K.openM + 3, (K.secs + 0.8) * 1000);   // afuera, cerca: abre
  o.through = await put(4, 600);                        // pasando: sigue abierto
  o.behind = await put(K.closeM + 8, (K.secs + 1.0) * 1000); // adentro, lejos: se cierra detrás
  o.back = await put(K.openM - 3, (K.secs + 0.8) * 1000);    // adentro, cerca: abre otra vez
  o.K = { openM: K.openM, closeM: K.closeM, secs: K.secs, span: gate.span / ppm };
  return o;
});

if (r.noGate) fail(`el mundo no trae el portón de Calle 13 (portones: ${JSON.stringify(r.ids)})`);
else {
  console.log("[gate]", JSON.stringify(r));
  if (r.inside !== 7) fail(`adentro de la boca no hay bulevar (clase ${r.inside})`);
  if (!r.road) fail("afuera de la boca no aparece el asfalto de Calle 13");
  if (!(r.closedAtStart < 0.01)) fail(`el portón no arranca cerrado (${r.closedAtStart})`);
  if (!r.pushed || r.pushOut < 0.2) fail("una hoja cerrada no empuja al carro: no es pared");
  if (!(r.far < 0.05)) fail(`lejos de afuera debería estar cerrado (${r.far})`);
  if (!(r.near > 0.95)) fail(`al llegar de afuera no abrió (${r.near})`);
  if (!(r.through > 0.95)) fail(`pasando por la boca se cerró (${r.through})`);
  if (!(r.behind < 0.05)) fail(`adentro y lejos no se cerró detrás (${r.behind})`);
  if (!(r.back > 0.95)) fail(`desde adentro no volvió a abrir (${r.back})`);
}
if (errors.length) fail("errores de la página:\n   " + errors.join("\n   "));
await browser.close();
console.log(bad ? `[gate] ${bad} fallo(s)` : "[gate] OK — abre al llegar, es pared cerrado, se cierra detrás y abre desde adentro");
process.exit(bad ? 1 : 0);
