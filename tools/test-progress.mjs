// EL ORDEN DE LOS NIVELES Y LAS VALLAS DE RECORRER (`game/progress.js`), con el mundo publicado: se gana nivel por nivel
// y se mira qué abre cada uno. Vite carga los módulos porque el mundo se importa con `import.meta.glob`.
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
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
