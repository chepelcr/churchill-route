// LAS MISIONES DENTRO DE HISTORIA (`src/game/missions.js`), sobre el mundo publicado: una tras otra, el puesto donde empieza la que sigue está
// de este lado de las vallas; parado ahí y sin pedido se ofrece; y el Churchill Perdido deja su sello una sola vez.
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "vite";

let vite, state, missions, progress, W, port;
before(async () => {
  const store = new Map();
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) } });
  vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: "custom", logLevel: "error", optimizeDeps: { noDiscovery: true, include: [] } });
  ({ state } = await vite.ssrLoadModule("/src/game/state.js"));
  missions = await vite.ssrLoadModule("/src/game/missions.js");
  progress = await vite.ssrLoadModule("/src/game/progress.js");
  port = await vite.ssrLoadModule("/src/game/port.js");
  W = (await vite.ssrLoadModule("/src/world2d/index.js")).WORLD2D;
});
after(() => { delete globalThis.localStorage; return vite.close(); });
const fresh = (over = {}) => Object.assign(state, { progress: progress.loadProgress(), mode: "explore", exploreRealm: "ciudad", story: true, running: true, carrying: null, parkWalk: null }, over);

test("las misiones se completan en orden desde Historia y ninguna empieza detrás de una valla", () => {
  fresh();
  const order = [];
  for (let m; (m = missions.nextMission());) {
    progress.rebuildBarriers();
    for (const b of state.barriers) assert.ok(m.at.x < b.x, `${m.stage.name} empieza detrás de la valla de ${b.district}`);
    const at = m.at.spawn ?? [m.at.x, m.at.y], p = { x: at[0], y: at[1], vx: 0, vy: 0 };
    missions.maintainMissionOffer(p);
    assert.equal(state.missionOffer, m.idx, m.stage.name);
    assert.ok(missions.keepsMission(m.at));
    order.push(m.stage.num);
    progress.markStageCleared(m.stage.id, 0);
    if (m.stage.unlock) state.progress.unlocked.push(m.stage.unlock);
  }
  assert.deepEqual(order, W.STAGES.filter((s) => s.kind !== "crossing").map((s) => s.num));
  progress.rebuildBarriers();
  assert.equal(state.barriers.length, 0);
});

test("se ofrece sólo en Historia, parado, cerca y sin pedido", () => {
  fresh(); state.progress.clearedStages = [];
  const { at, idx } = missions.nextMission(), [x, y] = at.spawn ?? [at.x, at.y], ask = (p, over) => { fresh(over); state.progress.clearedStages = []; missions.maintainMissionOffer({ x, y, vx: 0, vy: 0, ...p }); return state.missionOffer; };
  assert.equal(ask(), idx);
  assert.equal(ask({ vx: 200 }), null);
  assert.equal(ask({ x: x + 400 }), null);
  assert.equal(ask({}, { carrying: {} }), null);
  assert.equal(ask({}, { story: false }), null);
  assert.equal(ask({}, { mode: "story" }), null);
});

test("el Churchill Perdido deja su sello una sola vez, con su foto", () => {
  fresh({ parkWalk: {} }); state.portPrize = null;
  const coins = state.progress.coins, shot = { actor: { x: 1, y: 2, ang: 0 }, pose: {} };
  port.findStamp("churchill", shot);
  assert.equal(state.portPrize.item.id, "churchill");
  assert.equal(state.portPrize.photo.pose, shot.pose);
  assert.equal(state.progress.port.entries.churchill.status, "rewarded");
  assert.equal(state.progress.coins, coins, "las monedas las paga el hallazgo");
  state.portPrize = null;
  port.findStamp("churchill", shot);
  assert.equal(state.portPrize, null);
});
