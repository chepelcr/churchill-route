// LOS SECRETOS DE FUERA DE LA ISLA (`src/game/secrets.js`): cada uno se gana haciendo lo suyo, una sola vez. Cada secreto tiene nombre y pista en los dos idiomas, y la pista no dice el nombre.
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createServer } from "vite";
import { achievements, earned } from "../src/domain/port.js";

let vite, state, S, F, A, loadProgress;
before(async () => {
  const store = new Map();
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) } });
  vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: "custom", logLevel: "error", optimizeDeps: { noDiscovery: true, include: [] } });
  const load = (p) => vite.ssrLoadModule(p);
  ({ state } = await load("/src/game/state.js")); S = await load("/src/game/secrets.js"); F = await load("/src/game/ferries.js"); A = await load("/src/game/towerWalk.js"); ({ loadProgress } = await load("/src/game/progress.js"));
 
});
after(() => { delete globalThis.localStorage; return vite.close(); });
const look = (over) => { Object.assign(state, { progress: loadProgress(), running: true, paused: false, over: false, attract: false, arriving: false, tutorial: null, portPrize: null, passageMuelle: null, inMunicipalTunnel: false, zM: 0, p: { x: 0, y: 0 }, parkWalk: null }, over); S.checkSecrets(); return Object.keys(state.progress.port?.entries || {}); };

test("cada uno se gana haciendo lo suyo", () => {
  const shores = F.esteroMuelles(); assert.ok(shores[1].y < shores[0].y, "la otra orilla queda al norte");
  const tank = (dz) => ({ place: "mora", towerZ: A.towerLevel(A.TANK_AT) + A.TANK_AT.D.FLOOR_M + dz });
  const wins = [
    ["s6", { parkWalk: { play: { kind: "sunset", t: 6 } } }, { parkWalk: { play: { kind: "sunset", t: 1 } } }],
    ["s7", { parkWalk: { dance: { arms: "a" } } }, { parkWalk: {} }],
    ["s8", { parkWalk: { play: { kind: "jump", note: { n: 2 } } } }, { parkWalk: { play: { kind: "jump", note: { n: 1 } } } }],
    ["s9", { inMunicipalTunnel: true, zM: -4 }, { inMunicipalTunnel: true, zM: -0.5 }],
    ["s10", { parkWalk: tank(0) }, { parkWalk: tank(-1) }],
    ["s11", { passageMuelle: 1 }, { passageMuelle: 0 }],
  ];
  for (const [id, yes, no] of wins) {
    assert.deepEqual(look(no), [], id + " no sale solo");
    localStorage.setItem("churchill_progress_v1", "{}");
    assert.deepEqual(look(yes), [id]); assert.equal(state.portPrize.item.id, id);
    state.portPrize = null; S.checkSecrets(); assert.equal(state.portPrize, null, "una sola vez");
    localStorage.setItem("churchill_progress_v1", "{}");
  }
  for (const quiet of [{ attract: true }, { paused: true }, { tutorial: {} }, { portPrize: { item: { type: "visit" } } }]) assert.deepEqual(look({ ...wins[1][1], ...quiet }), []);
});

test("todos tienen nombre y pista, y la pista no los delata", () => {
  for (const lang of ["es", "en"]) {
    const text = JSON.parse(readFileSync(new URL(`../src/i18n/${lang}.json`, import.meta.url), "utf8"));
    for (const { id, title } of achievements) {
      assert.ok(text[title] && text["secret." + id], `${lang} ${id}`);
      assert.ok(!text["secret." + id].toLowerCase().includes(text[title].toLowerCase()), `${lang} ${id}`);
    }
  }
  assert.ok(!earned({ entries: {} }, "s6"));
});
