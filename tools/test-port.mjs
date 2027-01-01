import assert from "node:assert/strict";
import test from "node:test";
import { acceptVisit, achievements, earned, levelOf, observe, passport, redeem, stamps, stopVisit, target } from "../src/domain/port.js";
import { FLOOR_M } from "../src/domain/faro.js";
import { createSession } from "../src/app/sessionMetrics.js";

const visit = (book, id, meters, heightM) => observe(book, { type: "visit", id, meters, heightM }, 101);
const restore = book => passport(JSON.parse(JSON.stringify({ port: book })));

test("el faro exige el piso superior, entrega una sola vez incluso tras recargar", () => {
  let book = passport({});
  assert.equal(visit(book, "faro", 1.5, FLOOR_M), null);
  assert.ok(acceptVisit(book, "faro", 100));
  assert.equal(acceptVisit(book, "faro"), false);
  assert.equal(visit(book, "faro", 11), null);
  assert.equal(book.entries.faro.status, "in_progress");
  book = restore(book);
  assert.equal(target(book).id, "faro");
  for (const invalid of [NaN, -1, Infinity, "0"]) assert.equal(visit(book, "faro", invalid), null);
  assert.equal(visit(book, "catedral", 4), null);
  for (const z of [undefined, null, NaN, 0, FLOOR_M - .01, FLOOR_M + 1]) {
    assert.equal(visit(book, "faro", 1.5, z), null);
  }
  assert.equal(visit(book, "faro", 6, FLOOR_M), null);
  const id = visit(book, "faro", 1.5, FLOOR_M);
  assert.equal(book.entries.faro.status, "completed");
  assert.equal(redeem(book, id + "-wrong"), null);
  assert.deepEqual(redeem(book, id).reward, { xp: 50, coins: 20 });
  book = restore(book);
  assert.equal(redeem(book, id), null);
  assert.equal(visit(book, "faro", 1.5, FLOOR_M), null);
  assert.equal(acceptVisit(book, "faro"), false);
  assert.ok(earned(book, "faro"));
  assert.equal(book.xp, 50);
  assert.equal(book.active, null);
});

test("cancelar, cambiar la meta y reintentar no permiten cobrar intentos viejos", () => {
  const book = passport({});
  assert.ok(!acceptVisit(book, "unknown"));
  acceptVisit(book, "balneario");
  const old = book.entries.balneario.instanceId;
  acceptVisit(book, "faro");
  assert.equal(book.entries.balneario.status, "cancelled");
  assert.ok(stopVisit(book, "failed"));
  assert.equal(book.entries.faro.status, "failed");
  assert.equal(visit(book, "faro", 1), null);
  acceptVisit(book, "balneario");
  assert.notEqual(old, book.entries.balneario.instanceId);
  const id = visit(book, "balneario", 25);
  assert.equal(redeem(book, old), null);
  assert.ok(redeem(book, id));
});

test("el pasaporte mantiene los logros separados del objetivo y del saldo anterior", () => {
  const progress = { coins: 123, gifts: ["isle-relic"], clearedStages: ["s1"] };
  const book = passport(progress);
  assert.equal(book.xp, 25);
  assert.equal(observe(book, { id: "s4", type: "achievement" }), null);
  assert.ok(acceptVisit(book, "faro"));
  for (const def of achievements) {
    const event = { id: def.id, type: "achievement" };
    const attempt = observe(book, event);
    if (attempt) assert.equal(redeem(book, attempt).reward.coins, 0);
    assert.equal(observe(book, event), null);
  }
  assert.equal(target(book).id, "faro");
  assert.equal(book.xp, 325);
  assert.equal(progress.coins, 123);
  assert.deepEqual(progress.clearedStages, ["s1"]);
  assert.deepEqual(progress.gifts, ["isle-relic"]);
});

test("la nueva libreta renueva los sellos sin quitar logros, saldo ni otros avances", () => {
  const earnedEntry = { status: "rewarded", completedAt: 123, version: 1 };
  const progress = { port: { version: 1, active: "faro", xp: 100, entries: {
    faro: { ...earnedEntry, id: "faro" }, delivery: { ...earnedEntry, id: "delivery" },
  } }, coins: 220, clearedStages: ["s1"] };
  const book = passport(progress);
  assert.equal(book.version, 2);
  assert.equal(book.active, null);
  assert.equal(book.entries.faro, undefined);
  assert.equal(book.intro, undefined);
  assert.ok(earned(book, "delivery"));
  assert.equal(book.xp, 50);
  assert.equal(progress.coins, 220);
  assert.deepEqual(progress.clearedStages, ["s1"]);
  assert.ok(acceptVisit(book, "faro"));
  assert.ok(redeem(book, visit(book, "faro", 1, FLOOR_M)));
  assert.ok(earned(restore(book), "faro"));
});

test("los cinco sellos tienen metas diferentes y suben dos niveles", () => {
  const book = passport({});
  assert.equal(levelOf(book.xp), 1);
  for (const { id, radiusM, heightM } of stamps) {
    assert.ok(acceptVisit(book, id));
    assert.equal(visit(book, id, radiusM + 1, heightM), null);
    assert.ok(redeem(book, visit(book, id, radiusM, heightM)));
  }
  assert.equal(levelOf(book.xp), 3);
});

test("las métricas locales distinguen la bienvenida, ajustes y conducción guiada", () => {
  const session = createSession({});
  session.port("view"); session.port("start"); session.port("stop");
  session.port("start"); session.port("finish"); session.port("finish");
  session.port("achievement"); session.screen("tutbrief");
  const { events } = session.end();
  assert.deepEqual(events.filter(e => e.name === "activity_viewed").map(e => e.activity), ["welcome", "driving_setup"]);
  assert.equal(events.filter(e => e.name === "activity_completed").length, 1);
  assert.equal(events.filter(e => e.name === "activity_cancelled").length, 1);
  assert.equal(events.filter(e => e.name === "achievement_unlocked").length, 1);
  assert.ok(!events.some(e => e.name.includes("tutorial")));
});

test("el motor real guarda sello y saldo juntos y respeta la pausa, la recarga y la desconexión", async () => {
  const { createServer } = await import("vite");
  const vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false },
    appType: "custom", logLevel: "error", optimizeDeps: { noDiscovery: true, include: [] } });
  const storage = new Map(), previous = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  const writes = [];
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: {
    getItem: k => storage.get(k) ?? null,
    setItem(k, value) { storage.set(k, value); if (k === "churchill_progress_v1") writes.push(JSON.parse(value)); },
  } });
  try {
    const { state } = await vite.ssrLoadModule("/src/game/state.js");
    const { loadProgress } = await vite.ssrLoadModule("/src/game/progress.js");
    const { WORLD2D: world } = await vite.ssrLoadModule("/src/world2d/index.js");
    const { checkVisit, achievement, finishIntro } = await vite.ssrLoadModule("/src/game/port.js");
    const { faroLevel, fromFaro, inviteToDrive } = await vite.ssrLoadModule("/src/game/faroWalk.js");
    const { LIGHTHOUSE } = await vite.ssrLoadModule("/src/domain/stairLifts.js");
    const [x, y] = fromFaro(...LIGHTHOUSE.top);
    const walk = { place: "faro", phase: "walking", actor: { x, y }, host: {}, greeting: "hello", towerZ: faroLevel() };
    Object.assign(state, { progress: loadProgress(), mode: "explore", exploreRealm: "ciudad", running: true,
      paused: true, parkWalk: null, p: { x, y } });
    state.progress.coins = 5;
    checkVisit();
    state.paused = false;
    checkVisit();
    assert.equal(writes.length, 0, "pasar en vehículo no cuenta");
    state.parkWalk = walk;
    checkVisit();
    assert.equal(writes.length, 0, "tampoco cuenta el saludo");
    walk.greeting = null;
    checkVisit();
    assert.equal(writes.at(-1).port.entries.faro.status, "in_progress");
    walk.towerZ = null;
    checkVisit();
    assert.equal(writes.at(-1).port.entries.faro.status, "cancelled");
    walk.towerZ = faroLevel() + FLOOR_M - .1;
    checkVisit();
    assert.equal(state.progress.coins, 5);
    walk.lift = {};
    walk.towerZ = faroLevel() + LIGHTHOUSE.top[2];
    checkVisit();
    assert.equal(state.progress.coins, 5, "esperar a que se detenga la plataforma");
    delete walk.lift;
    state.paused = true;
    checkVisit();
    assert.equal(state.progress.coins, 5);
    state.paused = false;
    const prior = writes.length;
    checkVisit();
    assert.equal(state.portPrize.item.id, "faro");
    assert.equal(writes.length, prior + 1);
    const last = writes.at(-1);
    assert.equal(last.coins, 25);
    assert.equal(last.port.entries.faro.status, "rewarded");
    assert.equal(last.port.intro, "drive");
    assert.equal(state.portPrize.photo.date, last.port.entries.faro.completedAt);
    inviteToDrive(walk);
    assert.equal(walk.greeting, "drive");
    assert.equal(walk.host.id, "piri");
    assert.equal(walk.host.z, walk.towerZ);
    assert.equal(walk.host.x, state.portPrize.photo.actor.x);
    assert.equal(walk.host.y, state.portPrize.photo.actor.y);
    assert.deepEqual(walk.actor, { x, y });
    state.progress = loadProgress();
    assert.equal(state.progress.port.intro, "drive");
    finishIntro();
    assert.equal(loadProgress().port.intro, "done");
    walk.greeting = null;
    state.portPrize = null;
    checkVisit();
    assert.equal(state.portPrize, null, "no hay otra animación después de recargar");
    walk.revisit = true;
    const count = writes.length;
    walk.towerZ = faroLevel();
    checkVisit();
    assert.equal(walk.greeting, null);
    walk.towerZ = faroLevel() + FLOOR_M;
    checkVisit();
    assert.equal(walk.greeting, "drive");
    assert.equal(state.portPrize, null);
    assert.equal(writes.length, count, "practicar no puede cambiar el progreso ni el saldo");
    assert.equal(state.progress.coins, 25);
    assert.equal(state.progress.port.xp, 50);
    assert.equal(state.progress.port.entries.faro.completedAt, last.port.entries.faro.completedAt);
    state.parkWalk = null;
    state.p = world.landmarkById("balneario");
    checkVisit();
    assert.equal(state.portPrize.item.id, "balneario");
    state.portPrize = null;
    checkVisit();
    achievement("delivery"); achievement("delivery");
    state.progress = loadProgress();
    assert.equal(state.progress.port.xp, 150);
    assert.equal(state.progress.coins, 45);
  } finally {
    if (previous) Object.defineProperty(globalThis, "localStorage", previous);
    else delete globalThis.localStorage;
    await vite.close();
  }
});
