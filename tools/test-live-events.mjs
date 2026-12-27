// LOS AVISOS EN VIVO contra un AppSync de mentira: conectarse, oír, reconectar, sesión vencida y servidor mudo.
import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { liveEvents } from "../src/game/liveEvents.js";

let sockets, timers, log, live;
class Socket { constructor(url, protocols) { Object.assign(this, { url, protocols, sent: [], closed: false }); sockets.push(this); } send(m) { this.sent.push(JSON.parse(m)); } close() { this.closed = true; } say(m) { this.onmessage?.({ data: JSON.stringify(m) }); } }
const tick = () => new Promise((r) => setImmediate(r));
const fire = async (ms) => { const [id, t] = [...timers].find(([, x]) => x.ms === ms) || []; assert.ok(t, "hay un reloj de " + ms); timers.delete(id); t.fn(); await tick(); };
const start = async (more = {}) => { live = liveEvents({ endpoint: "https://ev.test/event", owner: "ana", token: async () => "TOK", onChange: (c) => log.push(c), onOpen: () => log.push("abierto"), Socket, later: (fn, ms) => { const id = {}; timers.set(id, { fn, ms }); return id; }, stop: (id) => timers.delete(id), ...more }); await tick(); };
const join = (s) => { s.onopen(); s.say({ type: "connection_ack", connectionTimeoutMs: 5000 }); s.say({ type: "subscribe_success", id: "account" }); };
beforeEach(() => { sockets = []; timers = new Map(); log = []; });

test("se suscribe sólo a lo suyo, con su token, y oye qué cambió", async () => {
  await start(); const [s] = sockets; join(s);
  assert.equal(s.url, "wss://ev.test/event/realtime"); assert.deepEqual(JSON.parse(atob(s.protocols[1].slice(7).replace(/-/g, "+").replace(/_/g, "/"))), { host: "ev.test", Authorization: "TOK" });
  assert.deepEqual(s.sent.map((m) => [m.type, m.channel]), [["connection_init", undefined], ["subscribe", "/churchill/ana"]]);
  s.say({ type: "ka" }); s.say({ type: "data", id: "account", event: JSON.stringify({ changed: { wallet: 7 } }) }); s.onmessage({ data: "basura" });
  assert.deepEqual(log, ["abierto", { wallet: 7 }]);
});
test("si se cae vuelve cada vez más despacio, y al conectar consulta otra vez", async () => {
  await start(); sockets[0].onclose(); await fire(1000); sockets[1].onclose(); await fire(3000); join(sockets[2]);
  assert.deepEqual(log, ["abierto"]); sockets[2].onclose(); await fire(1000); join(sockets[3]); assert.deepEqual(log, ["abierto", "abierto"]);
});
test("un servidor mudo cuenta como caído", async () => { await start(); join(sockets[0]); await fire(5000); assert.ok(sockets[0].closed); await fire(1000); assert.equal(sockets.length, 2); });
test("con la sesión vencida no insiste de seguido, y al renovarla entra", async () => {
  let ok = false; await start({ token: async () => { if (!ok) throw Error("vencida"); return "NUEVO"; } });
  assert.equal(sockets.length, 0); ok = true; live.again(); await fire(0); assert.equal(sockets.length, 1);
});
test("al salir de la cuenta no queda nada abierto", async () => { await start(); join(sockets[0]); live.close(); assert.ok(sockets[0].closed); assert.equal(timers.size, 0); });
