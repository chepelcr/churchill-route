import assert from "node:assert/strict";
import { test } from "node:test";
import { createServer } from "vite";
import { cohort, createSession, forgetCohort } from "../src/app/sessionMetrics.js";

function memory() {
  const values = new Map();
  return { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value),
    removeItem: key => values.delete(key) };
}

test("cohortes a medianoche de Costa Rica, sin mezclar la partida ni mantener el código después de D30", () => {
  const first = crypto.randomUUID(), next = crypto.randomUUID();
  const db = memory(), date = Date.parse("2026-12-31T05:59:59Z");
  db.setItem("churchill_progress_v1", "conservar");
  assert.deepEqual(cohort(db, date, first), { installation: first, cohort: "2026-12-30", day: 0 });
  assert.equal(cohort(db, date + 1000, next).day, 1);
  assert.equal(cohort(db, date + 30 * 86400000, next).installation, first);
  assert.equal(cohort(db, date + 31 * 86400000, next).installation, next);
  forgetCohort(db);
  assert.equal(db.getItem("churchill_progress_v1"), "conservar");
  assert.equal(db.getItem("churchill_fase0_v1"), null);
  assert.equal(cohort(null, date, next).installation, null);
});

test("la pausa y el segundo plano no alargan la duración activa ni reducen los FPS", () => {
  let t = 0;
  const s = createSession({}, () => t);
  const frame = () => s.frame("explore", "mixed");
  s.screen("playing"); frame();
  for (let i = 0; i < 100; i++) { t += 50; frame(); }
  s.screen("paused"); t += 10000; s.screen("playing");
  s.visibility(true); t += 19000; frame(); s.visibility(false);
  t += 1000; frame();
  const report = s.end();
  assert.equal(report.events.filter(e => e.name === "world_ready").length, 1);
  assert.equal(report.events.find(e => e.name === "performance_sample").fps, 20);
  assert.equal(report.events.at(-1).activeMs, 6000);
  assert.equal(report.events.at(-1).ms, 35000);
  assert.equal(report.events.filter(e => e.name === "heartbeat").length, 1);
  assert.deepEqual(s.end(), report);
});

test("una ayuda en la partida deja en pausa el reloj sin duplicar pantallas ni pedidos", () => {
  let t = 0;
  const s = createSession({}, () => t);
  s.screen("playing"); s.pickup();
  t += 500; s.screen("playing", true);
  t += 6000; s.frame("arcade", "2d");
  t += 2000; s.screen("playing", false);
  t += 750; s.delivery(false);
  const { events } = s.end();
  assert.equal(events.at(-1).activeMs, 1250);
  for (const name of ["screen_viewed", "activity_started", "activity_completed"]) {
    assert.equal(events.filter(e => e.name === name).length, 1);
  }
  assert.ok(!events.some(e => e.name === "world_ready"));
});

test("tutorial, entregas, salidas de la feria y visitas conservan intentos separados", () => {
  const s = createSession({});
  s.screen("tutbrief"); s.tutorial(); s.screen("playing"); s.frame("tutorial", "2d");
  s.step(0, 2); s.step(1, 2);
  s.pickup(); s.delivery(true); s.pickup();
  s.money("reward", 10, false, true, "pickup");
  s.money("reward", 50, false, true, "delivery");
  s.delivery(false); s.delivery(false);
  s.ride(); s.arrival(true); s.arrival(false); s.ride(); s.arrival(false);
  s.visit(); s.visit(); s.discovery(); s.error(true);
  const { events } = s.end();
  assert.deepEqual(events.filter(e => e.name === "reward_granted").map(e => e.attempt), [undefined, 3]);
  assert.deepEqual(events.filter(e => e.name === "activity_completed").map(e => e.attempt), [1, 3, 5]);
  assert.deepEqual(events.filter(e => e.name === "activity_cancelled").map(e => e.reason), ["spoiled", "early_exit"]);
  for (const key of ["ride_completed", "island_visited", "discovery", "client_error"]) {
    assert.equal(events.filter(e => e.name === key).length, 1);
  }
});

test("salir del tutorial no cuenta como éxito y los errores repetidos tienen límite", () => {
  const s = createSession({});
  s.tutorial(); s.screen("playing"); s.frame("tutorial", "2d"); s.quit(true);
  for (let n = 0; n < 2100; n++) s.error(false);
  const { events, dropped } = s.end();
  assert.equal(events.length, 2000);
  assert.ok(dropped > 0);
  assert.ok(events.some(e => e.name === "tutorial_skipped"));
  assert.ok(!events.some(e => e.name === "activity_completed"));
  assert.equal(events.at(-1).name, "session_ended");
});

test("una recompensa guardada sobrevive a la recarga, los fallos de escritura no cuentan como cobros", async () => {
  const vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false },
    appType: "custom", logLevel: "error", optimizeDeps: { noDiscovery: true, include: [] } });
  const previous = globalThis.localStorage;
  try {
    globalThis.localStorage = memory();
    const { state } = await vite.ssrLoadModule("/src/game/state.js");
    const { setStudy } = await vite.ssrLoadModule("/src/app/phaseZero.js");
    const { economy } = await vite.ssrLoadModule("/src/game/economy.js");
    const { loadProgress } = await vite.ssrLoadModule("/src/game/progress.js");
    const s = createSession({});
    setStudy(s);
    state.progress = loadProgress();
    const initial = economy.coins;
    assert.equal(economy.claimGift("test-only", { coins: 500 }), true);
    state.progress = loadProgress();
    assert.equal(economy.coins, initial + 500);
    assert.equal(economy.claimGift("test-only", { coins: 500 }), false);
    assert.ok(economy.buyBoost("icepack"));
    state.progress = loadProgress();
    assert.equal(economy.boostCount("icepack"), 1);
    globalThis.localStorage.setItem = () => { throw Error("quota"); };
    economy.addCoins(50, "delivery");
    const { events } = s.end();
    assert.equal(events.filter(e => e.name === "reward_granted").length, 1);
    assert.equal(events.filter(e => e.name === "purchase_completed").length, 1);
    assert.equal(events.at(-2).category, "storage");
    assert.ok(!JSON.stringify(events).includes("test-only"));
  } finally {
    if (previous === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = previous;
    await vite.close();
  }
});
