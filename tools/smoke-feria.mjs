// LOS JUEGOS ESTORBAN, Y REBOTAN — medido, no mirado.
//
//   node tools/smoke-feria.mjs [devUrl]
//
// Conducir contra un carrusel tiene que hacer DOS cosas y una sola no basta:
// sacar al carro (o se queda vibrando adentro, que es peor que atravesarlo) y
// DEVOLVERLE velocidad (o es una pared, y una pared no es un bumper). Las dos
// se miden sobre la misma embestida.
import { chromium } from "playwright";
const url = process.argv[2] || "http://localhost:8734/";
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 900, height: 560 } });
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
await page.goto(url, { waitUntil: "domcontentloaded" });
await page.waitForFunction(() => window.Game?.state, null, { timeout: 30000 });
await page.evaluate(() => { window.Game.setAttract(false); window.Game.startExplore(); });
await page.waitForTimeout(800);

await page.evaluate(async () => {
  const { WORLD2D: W } = await import("/src/world2d/index.js");
  const ACTORS = (await import("/src/assets/actors.json", { with: { type: "json" } })).default;
  // Por nombre, nunca por número: las clases de superficie son append-only y el
  // artefacto generado es la única copia que no se despega.
  const { SURFACE } = await import("/src/domain/vocabulary.generated.js");
  const rides = (W.ATTRACTIONS || []).filter((a) => a.kind !== "dj" && a.kind !== "chinamo");
  window.__feria = { rides: rides.length };
  if (!rides.length) return;
  const cfg = ACTORS.attraction;
  // …PERO PRIMERO, QUE EL SUELO EXISTA. `surfaceAt` contesta 0 —AGUA— para un
  // tile que todavía no ha llegado, así que preguntarle por el campo ferial con
  // el carro en el arranque de Recorrer devuelve «agua» para los doce juegos y
  // la prueba falla anunciando que la feria está sobre una pared. Es
  // exactamente el modo de fallo que `smoke_crossing` ya documenta, y se cura
  // igual: llevar el carro allá y ESPERAR a que el tile sea residente.
  const p0 = window.Game.state.p;
  p0.x = rides[0].x; p0.y = rides[0].y; p0.vx = 0; p0.vy = 0; p0.speed = 0;
  for (let i = 0; i < 240; i++) {
    W.ensureView(p0.x - 700, p0.y - 700, p0.x + 700, p0.y + 700, 1);
    if (rides.every((a) => W.tileResident(a.x, a.y))) break;
    await new Promise((r) => requestAnimationFrame(r));
  }
  if (!rides.every((a) => W.tileResident(a.x, a.y))) {
    window.__feria = { rides: rides.length, notStreamed: true };
    return;
  }
  // ELEGIR UN JUEGO AL QUE SE PUEDA LLEGAR. Un juego puede estar parado sobre
  // suelo que es PARED para un carro —el malecón lo es— y entonces la embestida
  // se detiene contra el suelo y no contra el juego: la prueba mediría otra
  // cosa y fallaría por la razón equivocada. Así que se busca uno con calle
  // alrededor, y si no hay ninguno se dice, en vez de reportar un rebote roto.
  const DRIVE = new Set([SURFACE.ROAD, SURFACE.PASEO, SURFACE.BRIDGE,
                         SURFACE.BARRO, SURFACE.GRAVEL, SURFACE.BEACH]);
  let A = null, rr = 0;
  for (const cand of rides) {
    const r = (cand.r || 24) * cfg.radiusScale;
    const ok = [-1, 1].some((sx) => {
      for (let d = r + 12; d <= r + 60; d += 8) {
        if (!DRIVE.has(W.surfaceAt(cand.x + sx * d, cand.y))) return false;
      }
      return true;
    });
    if (ok) { A = cand; rr = r; break; }
  }
  if (!A) { window.__feria = { rides: rides.length, unreachable: true }; return; }
  const p = window.Game.state.p;
  // Embestida frontal desde el oeste. El lazo corre en rAF, así que se prepara
  // el carro y se dejan correr CUADROS DE VERDAD — no hay `Game.step`, y
  // fabricar uno para la prueba sería medir un motor que el juego no usa.
  p.x = A.x - rr - 45; p.y = A.y; p.a = 0;
  p.vx = 220; p.vy = 0; p.speed = 220;
  const rec = { rides: rides.length, minD: Infinity, vx: [], A, rr,
                restitution: cfg.restitution, kind: A.kind, r: A.r };
  window.__feria = rec;
  const tick = () => {
    const d = Math.hypot(p.x - A.x, p.y - A.y);
    if (d < rec.minD) rec.minD = d;
    rec.vx.push(p.vx);
    if (rec.vx.length < 90) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
});
// por cuadros y no por reloj: en una máquina lenta 2,2 s eran UN cuadro, y la embestida no había llegado
await page.waitForFunction(() => { const r = window.__feria; return r && (!r.vx || r.vx.length >= 45 || r.vx.some((v) => v < 0)); }, null, { timeout: 150000 });
const out = await page.evaluate(() => {
  const r = window.__feria;
  if (!r) return { rides: 0 };
  if (r.notStreamed) return { rides: r.rides, notStreamed: true };
  if (r.unreachable) return { rides: r.rides, unreachable: true };
  if (!r.vx) return { rides: 0 };
  return { rides: r.rides, kind: r.kind, r: r.r, rr: +r.rr.toFixed(1),
           minD: +r.minD.toFixed(1), minVx: +Math.min(...r.vx).toFixed(1),
           restitution: r.restitution, frames: r.vx.length };
});

// LA TARIMA DEL DJ ES UN RECTÁNGULO, NO UN DISCO. Chocaba como un disco de 47 px contra un tablado de
// 130 x 91: por los costados el centro del carro entraba 11 px DENTRO del tablado. Se embiste desde los
// dos costados y desde el frente, con la MISMA geometría con la que se dibuja (`feriaAssets.json →
// dj.view3d.deckK` + `originK`, girada por el rumbo y el `facing` del arte), y se mide cuánto entra.
const dj = await page.evaluate(async () => {
  const { WORLD2D: W } = await import("/src/world2d/index.js");
  const ACTORS = (await import("/src/assets/actors.json", { with: { type: "json" } })).default;
  const FERIA = (await import("/src/render/c2d/feriaAssets.json", { with: { type: "json" } })).default;
  const A = (W.ATTRACTIONS || []).find((a) => a.kind === "dj");
  if (!A) return null;
  const V = FERIA.dj.view3d, r = (A.r || 24) * (ACTORS.attraction.scaleByKind?.dj ?? 1);
  const off = { "+x": 0, "+y": -Math.PI / 2, "-x": Math.PI, "-y": Math.PI / 2 }[FERIA.dj.facing || "+x"];
  const rot = (A.ang || 0) + off, c = Math.cos(rot), s = Math.sin(rot);
  const [ou, ov] = (V.originK || [0, 0]).map((k) => k * r), [k0, k1, k2, k3] = V.deckK.map((k) => k * r);
  const toW = (u, v) => [A.x + (u + ou) * c - (v + ov) * s, A.y + (u + ou) * s + (v + ov) * c];
  const toL = (x, y) => { const dx = x - A.x, dy = y - A.y; return [dx * c + dy * s - ou, -dx * s + dy * c - ov]; };
  const p = window.Game.state.p;
  for (let i = 0; i < 240; i++) {
    W.ensureView(A.x - 700, A.y - 700, A.x + 700, A.y + 700, 1);
    if (W.tileResident(A.x, A.y)) break;
    await new Promise((r) => requestAnimationFrame(r));
  }
  const legs = { izquierda: [k0 - 50, (k1 + k3) / 2, 1, 0], derecha: [k2 + 50, (k1 + k3) / 2, -1, 0], frente: [0, k3 + 50, 0, -1] };
  const out = {};
  for (const [name, [u, v, du, dv]] of Object.entries(legs)) {
    const [x, y] = toW(u, v), dx = du * c - dv * s, dy = du * s + dv * c;
    p.x = x; p.y = y; p.a = Math.atan2(dy, dx); p.vx = dx * 220; p.vy = dy * 220; p.speed = 220;
    let deepest = -Infinity;
    for (let f = 0; f < 70; f++) {
      await new Promise((r) => requestAnimationFrame(r));
      const [lu, lv] = toL(p.x, p.y);
      deepest = Math.max(deepest, Math.min(lu - k0, k2 - lu, lv - k1, k3 - lv));   // >0: el centro, dentro del tablado
    }
    out[name] = +deepest.toFixed(1);
  }
  return out;
});
await browser.close();
if (!dj) { console.error("[feria] FAIL — el mundo no trae la tarima del DJ"); process.exit(1); }
console.log(`[feria] tarima del DJ: lo más adentro que llegó el centro del carro (px, <0 = afuera) — `
  + Object.entries(dj).map(([k, v]) => `${k} ${v}`).join(" · "));
const breach = Object.entries(dj).filter(([, v]) => v > 0);
if (breach.length) {
  console.error(`[feria] FAIL — se mete a la tarima del DJ por: ${breach.map(([k, v]) => `${k} (${v}px)`).join(", ")}`);
  process.exit(1);
}
if (errors.length) { console.error(`[feria] page errors: ${errors.join(" | ")}`); process.exit(1); }
if (!out.rides) { console.error("[feria] FAIL — the world has no rides to hit"); process.exit(1); }
if (out.notStreamed) {
  console.error("[feria] FAIL — los tiles del campo ferial no llegaron: la medición "
    + "habría sido sobre agua, que es lo que `surfaceAt` contesta por un tile ausente.");
  process.exit(1);
}
if (out.unreachable) {
  console.error(`[feria] FAIL — ninguno de los ${out.rides} juegos tiene calle alrededor: `
    + `el campo ferial está sobre suelo que es pared para un carro. `
    + `Si el mundo todavía no se reconstruyó tras mover la feria a la calzada, eso es esto.`);
  process.exit(1);
}
console.log(`[feria] ${out.rides} juegos; embestí ${out.kind} (r=${out.r}, colisión ${out.rr}px)`);
console.log(`[feria]   acercamiento máximo ${out.minD}px  ·  vx mínima ${out.minVx} en ${out.frames} cuadros (entré a +220)`);
const inside = out.minD < out.rr - 2;
const bounced = out.minVx < -20;
if (inside) { console.error(`[feria] FAIL — entró ${(out.rr - out.minD).toFixed(1)}px DENTRO del juego`); process.exit(1); }
if (!bounced) { console.error(`[feria] FAIL — no rebotó: vx mínima ${out.minVx}, esperaba negativa`); process.exit(1); }
console.log(`[feria] ok — no lo atraviesa y sale rebotado (restitución ${out.restitution})`);
