// EL ORDEN DE LOS NIVELES Y LAS VALLAS DE RECORRER (`game/progress.js`), con el mundo publicado: se gana nivel por nivel
// y se mira qué abre cada uno. Vite carga los módulos porque el mundo se importa con `import.meta.glob`.
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { closureEdges, closureReach, closureX } from "../src/domain/closures.js";
import { createServer } from "vite";

let vite, P, W, state;
before(async () => {
  vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: "custom", logLevel: "error", optimizeDeps: { noDiscovery: true, include: [] } });
  P = await vite.ssrLoadModule("/src/game/progress.js");
  W = (await vite.ssrLoadModule("/src/world2d/index.js")).WORLD2D;
  state = (await vite.ssrLoadModule("/src/game/state.js")).state;
});
after(() => vite.close());

const save = (n) => {
  const won = W.STAGES.slice(0, n);
  state.progress = { unlocked: ["faro", "carmen", ...won.map((s) => s.unlock).filter(Boolean)], clearedStages: won.map((s) => s.id) };
  state.mode = "explore";
  P.rebuildBarriers();
  return state.barriers;
};
const points = (s) => [...s.kiosks.map((id) => W.landmarkById(id)), ...s.customers.map((id) => W.customerById(id))];

test("cada nivel se abre ganando el anterior, y ninguno antes", () => {
  for (let n = 0; n < W.STAGES.length; n++) {
    save(n);
    W.STAGES.forEach((s, i) => assert.equal(P.isStageLocked(i), i > n, `con ${n} ganados, el nivel ${s.num}`));
  }
});

test("con el agua cerrada no hay Travesía, y los números no dejan hueco", () => {
  assert.ok(!W.STAGES.some((s) => s.kind === "crossing"));
  assert.deepEqual(W.STAGES.map((s) => s.num), W.STAGES.map((_, i) => i + 1));
});

test("lo que ya se había ganado no se vuelve a cerrar al meter un nivel en medio", () => {
  save(0);
  state.progress.clearedStages = ["s1", "s2", "s3", "s4"];
  const locked = Object.fromEntries(W.STAGES.map((s, i) => [s.id, P.isStageLocked(i)]));
  assert.deepEqual(locked, { s1: false, s2: false, s9: false, s3: false, s4: false, s5: false, s6: true, s7: true });
});

test("en Recorrer se llega a todo nivel que ya se puede jugar, y cada valla dice el nivel que la quita", () => {
  for (let n = 0; n <= W.STAGES.length; n++) {
    const walls = save(n), first = Math.min(...walls.map((b) => b.x));
    for (const [i, s] of W.STAGES.entries()) if (!P.isStageLocked(i)) for (const p of points(s)) assert.ok(p.x < first, `con ${n} ganados, una valla tapa ${p.id}`);
    for (const b of walls) {
      assert.ok(b.requiredStage > n, `la valla de ${b.district} pide el nivel ${b.requiredStage} con ${n} ganados`);
      assert.ok(!save(b.requiredStage).some((x) => x.district === b.district), `ganado el ${b.requiredStage}, ${b.district} sigue cerrado`);
      if (b.requiredStage > 1) assert.ok(save(b.requiredStage - 1).some((x) => x.district === b.district), `${b.district} se abría antes del ${b.requiredStage}`);
    }
  }
  assert.deepEqual(save(W.STAGES.filter((s) => s.customers?.length).at(-1).num), [], "con el último reparto ganado, el mapa entero");
});

// Las cuatro vallas a las que se llega manejando: la primera de cada tramo de la partida
test("cada valla cruza su calle a media cuadra: lejos de las esquinas y sin correr a lo largo de ninguna", () => {
  const dir = new URL("../src/world2d/tiles/", import.meta.url), roads = new Map();
  for (const f of readdirSync(dir)) for (const r of JSON.parse(readFileSync(new URL(f, dir), "utf8")).roads || []) roads.set(r.pts.join() + r.w, r);
  const segs = [...roads.values()].flatMap((r) => r.pts.slice(0, -2).flatMap((_, i) => (i % 2 ? [] : [[r, ...r.pts.slice(i, i + 4)]])));
  const far = (x, y, [, a, b, c, d]) => { const t = Math.max(0, Math.min(1, ((x - a) * (c - a) + (y - b) * (d - b)) / ((c - a) ** 2 + (d - b) ** 2 || 1))); return Math.hypot(x - a - t * (c - a), y - b - t * (d - b)); };
  const first = new Map();
  for (let n = 0; n < W.STAGES.length; n++) { const b = [...save(n)].sort((p, q) => p.x - q.x)[0]; if (b) first.set(b.district, b); }
  assert.ok(first.size >= 4);
  for (const [id, b] of first) {
    let n = 0;
    for (const [ax, ay, bx, by] of closureEdges(b.line, 0, W.DISTRICTS[0].y1)) for (const s of segs) {
      const [r, x0, y0, x1, y1] = s, den = (x1 - x0) * (by - ay) - (y1 - y0) * (bx - ax);
      if (!den) continue;
      const k = ((ax - x0) * (by - ay) - (ay - y0) * (bx - ax)) / den, u = ((ax - x0) * (y1 - y0) - (ay - y0) * (x1 - x0)) / den;
      if (k < 0 || k > 1 || u < 0 || u > 1) continue;
      n++;
      const x = x0 + (x1 - x0) * k, y = y0 + (y1 - y0) * k, square = Math.abs(den) / Math.hypot(x1 - x0, y1 - y0) / Math.hypot(bx - ax, by - ay);
      assert.ok(square > 0.4, `${id}: la valla corre a lo largo de ${r.name} en ${x | 0},${y | 0}`);
      for (const q of segs) if (q[0].name !== r.name || q[0].w !== r.w) { const gap = far(x, y, q) - q[0].w / 2 - r.w / 2; assert.ok(gap > 12, `${id}: la valla de ${r.name} queda en la esquina con ${q[0].name} (${gap.toFixed(0)} px)`); }
    }
    assert.ok(n, `${id} no cierra ninguna calle`);
  }
});

test("la trompa toca la valla y no la atraviesa, y la raya sigue recta más allá de sus puntas", () => {
  const line = [[10, 0], [20, 100]];
  assert.deepEqual([-50, 50, 900].map((y) => closureX(line, y)), [10, 15, 20]);
  assert.ok(closureReach(26, 17, 0) > 13 && closureReach(26, 17, Math.PI / 2) < 13);
});
