// LAS MISIONES DENTRO DE HISTORIA (`src/game/missions.js`), sobre el mundo publicado: una tras otra, el puesto donde empieza la que sigue está
// de este lado de las vallas; parado ahí y sin pedido se ofrece; la de penales empieza en el Lito Pérez y mientras le toca no se ofrece la tanda
// suelta; el aviso de cuál sigue se va solo; y el Churchill Perdido deja su sello una sola vez.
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
// los cuadros del mapa que pidió cada arranque terminan de llegar antes de cerrar
after(async () => { for (const id of ["kios_faro", "kios_paseo1", "estadio"]) { const k = W.landmarkById(id); await W.ready(k.x, k.y, 14000, 14000); } delete globalThis.localStorage; return vite.close(); });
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

test("la de penales empieza en el Lito Pérez, y mientras le toca ahí sólo sale ella", async () => {
  const M = await vite.ssrLoadModule("/src/game/matches.js"), { startStage } = await vite.ssrLoadModule("/src/game/modes.js");
  const at = M.pitchCorner("estadio"), p = { ...at, vx: 0, vy: 0 }, offers = () => { M.maintainPenaltyOffer(p); missions.maintainMissionOffer(p); return [state.missionOffer, state.penaltyOffer]; };
  const turn = (cleared, over) => { fresh({ tutorial: null, afloat: false, storyTip: "", penaltyHinted: false, ...over }); state.progress.clearedStages = cleared; return offers(); };
  const idx = W.STAGES.findIndex((s) => s.id === "s9");
  assert.ok(M.fieldDistM("estadio", at.x, at.y) < 3);
  assert.deepEqual(turn(["s1", "s2"]), [idx, false], "le toca: sólo la misión");
  assert.deepEqual(turn(["s1", "s2"], { carrying: {} }), [null, false], "con un pedido encima, ninguna");
  assert.deepEqual(turn(["s1"]), [null, true], "todavía no le toca: la tanda de siempre");
  assert.deepEqual(turn(["s1", "s2", "s9"]), [null, true], "ya ganada: la tanda de siempre");
  assert.deepEqual(turn(["s1", "s2"], { story: false }), [null, true], "en Recorrer, la tanda de siempre");
  // desde «Misiones» se aparece ahí mismo, con el botón a la vista
  startStage(idx, "scooter");
  assert.ok(Math.hypot(state.p.x - at.x, state.p.y - at.y) < 1);
  M.maintainPenaltyOffer(state.p); missions.maintainMissionOffer(state.p);
  assert.deepEqual([state.penaltyOffer, state.missionOffer, state.timeLeft], [true, null, null]);
});

test("el aviso de cuál sigue dura unos segundos y se va; el que lo reemplaza se queda", () => {
  fresh({ arriving: false }); state.progress.clearedStages = ["s1"];
  assert.ok(missions.tellMission()); const said = state.storyTip;
  missions.ageMissionTip(4); assert.equal(state.storyTip, said);
  missions.ageMissionTip(6); assert.equal(state.storyTip, null);
  missions.tellMission(); state.storyTip = "otra cosa"; missions.ageMissionTip(60); assert.equal(state.storyTip, "otra cosa");
  fresh({ story: false }); assert.equal(missions.tellMission(), false);
});

test("la primera misión enseña a manejar: el reloj espera, la primera entrega cuenta y después sigue la misión", async () => {
  const load = (p) => vite.ssrLoadModule(p), { startStage } = await load("/src/game/modes.js"), T = await load("/src/game/tutorial.js"), { deliverOrder } = await load("/src/game/delivery.js");
  const limit = W.STAGES[0].timeLimit, deliver = () => { state.carrying = { kioskId: "kios_faro", product: "churchill", customer: { name: "Ana", x: 0, y: 0 }, melt: 0, total: 60 }; deliverOrder(); };
  fresh(); state.progress.clearedStages = [];
  startStage(1, "scooter", { lesson: true }); assert.equal(state.tutorial, null, "sólo la primera");
  startStage(0, "scooter", { story: true });
  assert.ok(state.tutorial && state.timeLeft === null && state.stageTarget === 3);
  state.tutorial.step = 5; deliver(); T.tutorialTick(0.1);
  assert.equal(state.stageDeliveries, 1); assert.equal(state.timeLeft, null); assert.equal(T.tutorialStepKey(), "tut.done");
  T.tutorialTick(5);
  assert.equal(state.tutorial, null); assert.equal(state.timeLeft, limit); assert.ok(!state.over && T.tutorialDone());
  deliver(); deliver();
  assert.ok(state.over && state.won && state.taught && state.progress.clearedStages.includes("s1"));
  startStage(0, "scooter", { story: true }); assert.equal(state.tutorial, null, "ya aprendió"); assert.equal(state.timeLeft, limit); assert.ok(!state.taught);
  startStage(0, "scooter", { lesson: true }); assert.ok(state.tutorial, "se puede repetir");
  state.tutorial = null;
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
