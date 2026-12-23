// DAR LA VUELTA EN UNA CALLE ANGOSTA, y pasar a la calle de barro de El Cocal. Contra Vite dev (un servidor FRESCO:
// importa módulos fuente). Todos los vehículos de tierra, con la física de verdad y sin esperar al reloj:
//   1. en el eje de varias calles de servicio (las más angostas del mundo) gira media vuelta, a los dos lados, y sale
//      manejando hacia el otro lado, siempre sobre la calle;
//   2. entra del Paseo León Cortés a su tramo de barro por los dos carriles y avanza sin trabarse.
import { chromium } from "playwright";
import { onboard } from "./lib/onboarded.mjs";
const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const page = await browser.newPage({ viewport: { width: 500, height: 300 } });
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
await onboard(page);
await page.goto((process.argv[2] || "http://localhost:8734/") + "?render=2d", { waitUntil: "load" });
await page.waitForFunction(() => window.Game?.state && window.WORLD2D, null, { timeout: 60000 });
const report = await page.evaluate(async () => {
  const [{ update }, { SURFACE }, { traffic, pedestrians }] = await Promise.all([
    import("/src/game/physics.js"), import("/src/domain/vocabulary.generated.js"),
    import("/src/game/state.js")]);
  const G = window.Game, W = window.WORLD2D, st = G.state, bad = [], done = { turns: 0, runs: 0 };
  const keys = Object.keys(G.VEHICLES).filter((k) => G.VEHICLES[k].medium !== "water");
  // las teclas de verdad: `readInput` reescribe `input` cada cuadro
  const KEYS = { up: "ArrowUp", left: "ArrowLeft", right: "ArrowRight" };
  const held = {}, input = Object.defineProperties({}, Object.fromEntries(Object.entries(KEYS).map(([k, code]) => [k, { set(v) {
    if (!!v === !!held[k]) return;
    held[k] = v; window.dispatchEvent(new KeyboardEvent(v ? "keydown" : "keyup", { key: code, code, bubbles: true }));
  } }])));
  const release = () => { for (const k in KEYS) input[k] = 0; };
  const put = (key, x, y, a) => {
    release(); st.vehicleKey = key; st.veh = G.VEHICLES[key]; st.barriers = []; st.storyTip = null;
    Object.assign(st.p, { x, y, a, vx: 0, vy: 0, speed: 0, wallT: 0, tight: false, freeX: x, freeY: y, freeA: a });
  };
  const tick = () => { traffic.length = 0; pedestrians.length = 0; st.paused = false; update(1 / 60); st.paused = true; };
  // la cámara y los tiles sobre el lugar, con el lazo del juego en pausa
  const go = async (ll, r) => {
    const { x, y } = W.geoToWorld(ll[0], ll[1]);
    st.paused = true; st.cam.x = x; st.cam.y = y;
    await W.ensureView(x - r, y - r, x + r, y + r, 1);
    return [x, y];
  };
  G.setAttract(false); G.startExplore({ weather: "sunny" });
  const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

  // 1. LAS CALLES DE SERVICIO, por lugar: la que queda más cerca de cada punto
  for (const ll of [[9.97837, -84.8416], [9.97911, -84.74988], [9.9605, -84.73682], [9.98595, -84.71517], [9.98758, -84.63894]]) {
    const [cx, cy] = await go(ll, 1800);
    let best = null;
    for (const t of W.visibleTiles(cx - 1500, cy - 1500, cx + 1500, cy + 1500)) for (const r of t.roads) {
      if (r.cls !== "service") continue;
      for (let i = 0; i + 3 < r.pts.length; i += 2) {
        const [ax, ay, bx, by] = r.pts.slice(i, i + 4), L = Math.hypot(bx - ax, by - ay);
        if (L < 90) continue;
        const x = (ax + bx) / 2, y = (ay + by) / 2, d = Math.hypot(x - cx, y - cy);
        const a = Math.atan2(by - ay, bx - ax), nx = -Math.sin(a), ny = Math.cos(a);
        // que de verdad sea angosta: acera o solar a los dos lados, a todo el largo del ensayo
        const walls = [-40, -20, 0, 20, 40].every((s) => [-1, 1].every((q) =>
          [SURFACE.ACERA, SURFACE.LAND].includes(W.surfaceAt(x + Math.cos(a) * s + nx * q * (r.w / 2 + 7), y + Math.sin(a) * s + ny * q * (r.w / 2 + 7)))));
        if (walls && (!best || d < best.d)) best = { d, x, y, a, w: r.w };
      }
    }
    if (!best) { bad.push(`no hay calle de servicio cerca de ${ll}`); continue; }
    for (const key of keys) for (const side of ["left", "right"]) {
      put(key, best.x, best.y, best.a);
      const goal = best.a + Math.PI;
      let t = 0;
      while (Math.abs(wrap(goal - st.p.a)) > 0.15 && t < 240) { input[side] = 1; input.up = 1; tick(); t++; }
      release();
      if (t >= 240) { bad.push(`${key} no da la vuelta (${side}) en ${ll}: calle de ${best.w} px`); continue; }
      const x0 = st.p.x, y0 = st.p.y;
      for (let i = 0; i < 40; i++) { input.up = 1; const e = wrap(goal - st.p.a); input.left = e < -0.05 ? 1 : 0; input.right = e > 0.05 ? 1 : 0; tick(); }
      const out = (st.p.x - x0) * Math.cos(goal) + (st.p.y - y0) * Math.sin(goal);
      const c = W.surfaceAt(st.p.x, st.p.y);
      if (out < 25) bad.push(`${key} dio la vuelta pero no sale (${side}) en ${ll}: ${out.toFixed(0)} px`);
      else if ([SURFACE.LAND, SURFACE.ACERA, SURFACE.WATER].includes(c)) bad.push(`${key} quedó fuera de la calle en ${ll}`);
      else if (st.p.tight) bad.push(`${key} sigue maniobrando después de salir en ${ll}`);
      else done.turns++;
    }
  }

  // 2. LA ENTRADA DE EL COCAL: dónde se vuelve de barro el Paseo León Cortés
  const [mx, my] = await go([9.97736, -84.82505], 1600);
  const mud = [...new Set(W.visibleTiles(mx - 800, my - 800, mx + 800, my + 800).flatMap((t) => t.roads))]
    .find((r) => r.barro && /León Cortés/.test(r.name || ""));
  if (!mud) bad.push("no aparece el tramo de barro del Paseo León Cortés");
  else {
    const [ax, ay, bx, by] = mud.pts, a = Math.atan2(by - ay, bx - ax), nx = -Math.sin(a), ny = Math.cos(a);
    for (const key of keys) for (const lane of [-1, 0, 1]) {
      const off = lane * (mud.w / 2 - G.VEHICLES[key].h / 2 - 5);
      put(key, ax - Math.cos(a) * 60 + nx * off, ay - Math.sin(a) * 60 + ny * off, a);
      if ([SURFACE.LAND, SURFACE.ACERA].includes(W.surfaceAt(st.p.x, st.p.y))) { bad.push(`la largada de El Cocal no es calle (carril ${lane})`); continue; }
      let far = 0, slow = 0;
      for (let i = 0; i < 300 && far < 520; i++) {
        const e = wrap(a - st.p.a); input.up = 1; input.left = e < -0.03 ? 1 : 0; input.right = e > 0.03 ? 1 : 0;
        tick(); far = (st.p.x - ax) * Math.cos(a) + (st.p.y - ay) * Math.sin(a);
        if (i > 60 && st.p.speed < 40) slow++;
      }
      const drift = Math.abs((st.p.x - ax) * nx + (st.p.y - ay) * ny - off);
      if (far < 520 || slow) bad.push(`${key} se traba entrando a El Cocal por el carril ${lane}: ${far.toFixed(0)} px, ${slow} cuadros parado`);
      else if (drift > 9) bad.push(`${key} choca con algo que no se ve entrando a El Cocal (carril ${lane}): se corrió ${drift.toFixed(0)} px`);
      else done.runs++;
    }
  }
  release();
  return { bad, done };
});
await browser.close();
for (const b of report.bad) console.log("✗", b);
console.log(`[tight-turns] ${report.done.turns} vueltas en calle angosta, ${report.done.runs} entradas a El Cocal`);
if (errors.length || report.bad.length || !report.done.turns) { if (errors.length) console.error(errors.join("\n")); process.exit(1); }
