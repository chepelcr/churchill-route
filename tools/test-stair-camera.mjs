// LAS DOS TORRES CON EL MOTOR DE VERDAD: el Faro y el tanque se suben y se bajan caminando y en la plataforma, y la cámara nunca queda
// debajo de las gradas, adentro del eje ni del otro lado de la pared (`game/towerWalk.js → stairPose`).
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "vite";

let vite, T, P, L, state, input, W;
before(async () => {
  const store = new Map(); Object.defineProperty(globalThis, "localStorage", { configurable: true, value: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) } });
  vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: "custom", logLevel: "error", optimizeDeps: { noDiscovery: true, include: [] } });
  const load = (p) => vite.ssrLoadModule(p);
  T = await load("/src/game/towerWalk.js"); P = await load("/src/game/parkWalk.js"); L = await load("/src/game/stairLifts.js"); ({ state } = await load("/src/game/state.js")); ({ input } = await load("/src/game/input.js")); W = (await load("/src/world2d/index.js")).WORLD2D;
  for (const A of [T.FARO_AT, T.TANK_AT]) { const f = A.spot(); await W.ready(f.x, f.y, 600, 600); }
});
after(() => { delete globalThis.localStorage; return vite.close(); });

const put = (A, u, v, z, chair = false) => {
  const [x, y] = T.fromTower(A, u, v), base = T.towerLevel(A);
  state.player = { avatar: { wheelchair: { enabled: chair } } };
  state.parkWalk = { place: A.id === "faro" ? "faro" : "mora", phase: "walking", direct: true, actor: { x, y, ang: 0, ph: 0 }, vx: 0, vy: 0, stride: 0, towerZ: A.D.covers(u, v, z) ? base + z : null, footHeightM: base + z - W.groundZAt(x, y), cameraFacing: 0, lookYaw: 0, cameraPitch: 0, lookPitch: 0 };
  return state.parkWalk;
};
const local = (A, w) => [...T.toTower(A, w.actor.x, w.actor.y), (w.towerZ ?? T.towerLevel(A)) - T.towerLevel(A)];
/** La cámara del caracol: sobre el peldaño que tiene debajo, con aire hasta el de arriba, fuera del eje y de la pared. */
function eyeFits(A, w, top, zoom) {
  const pose = T.stairPose(w, top, zoom); if (!pose) return 0;
  const D = A.D, [u, v] = T.toTower(A, pose.eye[0], pose.eye[1]), z = pose.eye[2] - T.towerLevel(A), r = Math.hypot(u, v), feet = local(A, w)[2], a = D.turnAt(u, v) / 2 / Math.PI;
  const floors = [0, ...Array.from({ length: D.stairs.turns }, (_, k) => (k + a) * D.PITCH_M), ...(a * 2 * Math.PI <= D.wellTurn ? [D.FLOOR_M] : [])];
  const under = Math.max(...floors.filter((f) => f <= z)), over = Math.min(D.top.topM, ...floors.filter((f) => f > z)), want = feet - (w.stairDir || 1) * 1.45 * D.PITCH_M / 2 / Math.PI;
  const at = `${A.id}: pies a ${feet.toFixed(2)}, ojo a ${z.toFixed(2)}, peldaño ${under.toFixed(2)}, techo ${over.toFixed(2)}, alto ${top}`;
  assert.ok(z - under > 0.9, at); assert.ok(over - z > 0.15, at); assert.ok(under >= Math.min(feet, want) - 0.6, "ve la misma vuelta: " + at);
  assert.ok(r > D.stairs.coreRM + 0.5 && r < D.innerR(Math.max(0, z)) - 0.2, at); return 1;
}
for (const name of ["FARO_AT", "TANK_AT"]) test(`${name}: se sube y se baja caminando, con la cámara siempre adentro`, () => {
  const A = T[name], D = A.D, door = D.doorPoint;
  let w = put(A, 1.9, door[1], 0), seen = 0; const on = (a, r) => [Math.cos(D.angleOf(a)) * r, Math.sin(D.angleOf(a)) * r];
  const go = (target, n = 400) => { for (let i = 0; i < n; i++) { const [u, v] = local(A, w), d = Math.hypot(target[0] - u, target[1] - v); if (d < 0.25) return; w.cameraFacing = w.lookYaw = Math.atan2(target[1] - v, target[0] - u) + A.ang; P.updateParkWalk(1 / 60); } assert.fail(`no llegó a ${target} desde ${local(A, w)}`); };
  const ride = (end) => { input.up = 1; for (let i = 0; i < 3000; i++) { P.updateParkWalk(1 / 60); for (const [top, zoom] of [[2.1, 1], [2.9, 1], [3.5, 0.6], [2.9, 2]]) seen += eyeFits(A, w, top, zoom); if (end(local(A, w)[2])) break; } assert.ok(end(local(A, w)[2]), `quedó a ${local(A, w)[2]}`); };
  input.up = 1; go(on(-0.25, D.pathRM)); w.cameraFacing = w.lookYaw = D.angleOf(0) + A.ang + Math.PI / 2; ride((z) => z >= D.FLOOR_M - 0.001);
  go(on(0.7, D.pathRM)); go(on(-0.02 + 0.1, D.pathRM)); w.cameraFacing = w.lookYaw = D.angleOf(0) + A.ang - Math.PI / 2; w.stairForward = w.stairDir = null; ride((z) => z <= 0.001);
  input.up = 0; assert.ok(seen > 2000, `${seen} cuadros`);
});
for (const name of ["FARO_AT", "TANK_AT"]) test(`${name}: la plataforma sube y baja la silla, y a pie no se ofrece`, () => {
  const A = T[name], D = A.D, [u, v] = A.L.bottom; put(A, u, v, 0); assert.equal(L.liftOffer(state.parkWalk), undefined);
  const w = put(A, u, v, 0, true); P.updateParkWalk(1 / 60);
  for (const z of [D.FLOOR_M, 0]) { const offer = L.liftOffer(w); assert.ok(offer); offer.run(); let n = 0, last = local(A, w)[2]; while (w.lift && n++ < 4000) { P.updateParkWalk(1 / 60); const h = local(A, w)[2]; assert.ok(Math.abs(h - last) < 0.12); last = h; } assert.ok(Math.abs(last - z) < 0.001, `${last}`); }
});
test("la verja del tanque se cruza a pie y en silla, y las otras no", () => {
  const A = T.TANK_AT, D = A.D;
  for (const chair of [false, true]) {
    const w = put(A, 7, D.doorPoint[1], 0, chair); w.towerZ = null; w.cameraFacing = w.lookYaw = A.ang + Math.PI; input.up = 1; for (let i = 0; i < 260 && local(A, w)[0] > 2; i++) P.updateParkWalk(1 / 60);
    assert.ok(local(A, w)[0] <= 2, `se quedó en ${local(A, w)}`); assert.ok(T.tankGate(w.actor, T.towerLevel(A)) > 0.99);
    const o = put(A, 7, -D.doorPoint[1], 0, chair); o.towerZ = null; o.cameraFacing = o.lookYaw = A.ang + Math.PI; for (let i = 0; i < 260; i++) P.updateParkWalk(1 / 60); assert.ok(local(A, o)[0] > 4.2, `entró por la cerrada: ${local(A, o)}`);
  }
  input.up = 0; state.parkWalk = null;
});
