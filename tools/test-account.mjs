// LA CUENTA (`src/account/`) contra un Cognito, una API de Tsuru y una base del juego de mentira: entrar por cada camino, renovar,
// jugar sin conexión, dos aparatos y llevar la partida. Lo de verdad del otro lado se prueba en sus repositorios.
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "vite";

let vite, C, P, L;
before(async () => {
  vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: "custom", logLevel: "error", optimizeDeps: { noDiscovery: true, include: [] } });
  C = await vite.ssrLoadModule("/src/account/cognito.js"); P = await vite.ssrLoadModule("/src/account/player.js"); L = await vite.ssrLoadModule("/src/account/levels.js");
});
after(() => vite.close());

const store = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), m }; };
const jwt = (o) => `x.${Buffer.from(JSON.stringify(o)).toString("base64url")}.x`;
const res = (status, body) => ({ ok: status < 400, status, json: async () => body });
const tick = () => new Promise((r) => setTimeout(r, 5));

function pool() {
  const S = { calls: [], down: false, people: { "ana@x.cr": { sub: "ana", password: "Clave#123", ok: true } }, revoked: false, n: 0, now: 1_000_000 };
  const tokens = (mail) => ({ AuthenticationResult: { IdToken: jwt({ sub: S.people[mail].sub, email: mail, n: ++S.n }), RefreshToken: "r:" + mail, ExpiresIn: 3600 } });
  const no = (type, message = "") => res(400, { __type: "x#" + type, message });
  S.fetch = async (_url, { headers, body }) => {
    if (S.down) throw new TypeError("red");
    const op = headers["X-Amz-Target"].split(".")[1], b = JSON.parse(body), A = b.AuthParameters || {}, who = S.people[A.USERNAME || b.ChallengeResponses?.USERNAME || b.Username];
    S.calls.push([op, b]);
    if (op === "InitiateAuth" && b.AuthFlow === "REFRESH_TOKEN_AUTH") return S.revoked ? no("NotAuthorizedException") : res(200, { AuthenticationResult: { ...tokens(A.REFRESH_TOKEN.slice(2)).AuthenticationResult, RefreshToken: undefined } });
    if (op === "SignUp") { if (S.people[b.Username]) return no("UsernameExistsException"); S.people[b.Username] = { sub: "new", password: b.Password, ok: false }; return res(200, {}); }
    if (op === "ConfirmSignUp") { if (b.ConfirmationCode !== "123456") return no("CodeMismatchException"); who.ok = true; return res(200, { Session: "s" }); }
    if (op === "RevokeToken" || op === "ForgotPassword") return res(200, {});
    if (!who) return no("NotAuthorizedException");
    if (!who.ok) return no("UserNotConfirmedException");
    if (op === "InitiateAuth") {
      if (b.AuthFlow === "CUSTOM_AUTH") return res(200, { ChallengeName: "CUSTOM_CHALLENGE", Session: "c", ChallengeParameters: { USERNAME: A.USERNAME } });
      if (b.Session) return res(200, tokens(A.USERNAME));
      if (A.PREFERRED_CHALLENGE === "PASSWORD") return A.PASSWORD === who.password ? res(200, tokens(A.USERNAME)) : no("NotAuthorizedException");
      return res(200, { ChallengeName: "EMAIL_OTP", Session: "o" });
    }
    const R = b.ChallengeResponses;
    if (b.ChallengeName === "EMAIL_OTP") return R.EMAIL_OTP_CODE === "654321" ? res(200, tokens(R.USERNAME)) : no("CodeMismatchException");
    if (R.ANSWER === "__request_link__") return res(200, { ChallengeName: "CUSTOM_CHALLENGE", Session: "d" });
    return R.ANSWER === "buen-pase" ? res(200, tokens(R.USERNAME)) : no("NotAuthorizedException");
  };
  S.open = (storage = store()) => C.cognito({ clientId: "game", region: "us-east-1", fetch: S.fetch, storage, now: () => S.now });
  return S;
}
const code = (c) => (e) => e.code === c;

test("contraseña, código y enlace abren la misma cuenta, y la sesión sobrevive a recargar", async () => {
  const S = pool(), box = store(), a = S.open(box);
  await assert.rejects(a.password("ana@x.cr", "mala"), code("credentials"));
  assert.equal((await a.password("ana@x.cr", "Clave#123")).sub, "ana");
  assert.equal(S.open(box).session.sub, "ana");
  assert.ok(!JSON.stringify([...box.m]).includes("Clave#123"), "la contraseña no se guarda");
  const asked = await a.askCode("ana@x.cr");
  await assert.rejects(a.code(asked, "000000"), code("code")); assert.equal((await a.code(asked, "654321")).sub, "ana");
  await assert.rejects(a.link("ana@x.cr", "gastado"), code("link")); assert.equal((await a.link("ana@x.cr", "buen-pase")).sub, "ana");
});
test("pedir un enlace no revela quién tiene cuenta, y lleva el sitio al que vuelve", async () => {
  const S = pool(), a = S.open();
  await a.askLink("ana@x.cr", "https://juego"); assert.deepEqual(S.calls.at(-1)[1].ClientMetadata, { mode: "request", redirect: "https://juego" });
  await a.askLink("nadie@x.cr", "https://juego"); await a.forgot("nadie@x.cr");
  assert.deepEqual(C.readLink("#u=ana&t=pase"), { username: "ana", token: "pase" }); assert.equal(C.readLink("#otra"), null); assert.equal(C.readLink(""), null);
});
test("crear la cuenta, confirmarla y quedar adentro sin repetir la contraseña", async () => {
  const S = pool(), a = S.open(), who = { email: "beto@x.cr", password: "Nueva#123", firstName: "Beto", lastName: "Mora", locale: "es" };
  await a.signUp(who); await assert.rejects(a.password(who.email, who.password), code("unconfirmed"));
  await assert.rejects(a.confirm(who.email, "111111"), code("code")); assert.equal((await a.confirm(who.email, "123456")).email, who.email);
  await assert.rejects(a.signUp(who), code("exists"));
  assert.ok(C.passwordOk("Nueva#123")); for (const bad of ["cort#1A", "sinmayus#123", "SINMINUS#123", "SinNumero#", "SinSimbolo123", "Con espacio#1"]) assert.ok(!C.passwordOk(bad), bad);
});
test("el token se renueva una sola vez aunque lo pidan varios, y sin red no se pierde la sesión", async () => {
  const S = pool(), a = S.open(); await a.password("ana@x.cr", "Clave#123");
  const first = await a.token(); assert.equal(await a.token(), first);
  S.now += 3590_000; const before = S.calls.length, got = await Promise.all([a.token(), a.token(), a.token()]);
  assert.equal(S.calls.length, before + 1); assert.notEqual(got[0], first); assert.equal(got[0], got[2]);
  S.now += 3590_000; S.down = true; await assert.rejects(a.token(), code("offline")); assert.equal(a.session.sub, "ana");
  S.down = false; S.revoked = true; await assert.rejects(a.token(), code("signedOut")); assert.equal(a.session.sub, "ana", "se sigue jugando");
  await a.signOut(); assert.equal(a.session, null);
});

// ---- la cuenta por dentro
function cloud() {
  const S = { down: false, status: 0, player: null, progress: null, avatar: {}, avatarVersion: 0, puts: 0 };
  const list = (a, b) => [...new Set([...(a || []), ...(b || [])])].sort();
  const RPC = {
    my_game: () => ({ player: S.player, progress: S.progress }),
    save_player: ({ name, age, known }) => { const ok = !S.player || S.player.revision === known; if (ok) S.player = { name, age, revision: (S.player?.revision || 0) + 1 }; return { ...RPC.my_game(), saved: ok }; },
    save_progress: ({ run }) => { const g = S.progress || {}; S.progress = { cleared: list(g.cleared, run.cleared), unlocked: list(g.unlocked, run.unlocked), best: Math.max(g.best || 0, run.best), crossings: L.mergeCrossings(g.crossings, run.crossings), port: { ...run.port, ...g.port } }; return RPC.my_game(); },
  };
  S.fetch = async (url, { method, headers, body }) => {
    if (S.down) throw new TypeError("red");
    assert.equal(headers.Authorization, "Bearer t");
    const b = body && JSON.parse(body), fn = url.split("/rest/rpc/")[1];
    if (fn) { assert.equal(headers.apikey, "k"); return S.status ? res(S.status, {}) : res(200, structuredClone(RPC[fn](b))); }
    if (method === "PUT") { S.puts++; if (S.status) return res(S.status, {}); if (b.expected_avatar_version !== S.avatarVersion) return res(409, {}); S.avatar = b.avatar; S.avatarVersion++; }
    return res(200, { avatar: S.avatar, avatar_version: S.avatarVersion });
  };
  return S;
}
function device(S, box = store(), progress = {}) {
  const D = { box, progress, seen: [], wallet: { version: 3, pending: 0, owed: 0, async sync() {}, settle() {}, close() {}, async bring(g, id) { D.brought = [g, id]; return true; } } };
  D.net = P.services({ auth: { token: async () => "t" }, api: "https://api", game: "https://db", gameKey: "k", fetch: S.fetch });
  D.player = P.accountPlayer({ session: { sub: "ana", email: "ana@x.cr" }, net: D.net, token: async () => "t", events: "https://ev/event", progress: () => D.progress, onProfile: (p) => D.seen.push(p), storage: box, later: () => 0, stop() {},
    wallet: () => D.wallet, live: (o) => { D.live = o; return { again() {}, close() { D.live = null; } }; } });
  return D;
}

test("lo que cambia sin conexión queda en el aparato y sale al volver, también después de cerrar el juego", async () => {
  const S = cloud(), box = store(), D = device(S, box, { clearedStages: ["s1"], unlocked: [], best: 90 });
  await D.player.sync(); assert.ok(D.player.isNew); assert.deepEqual(S.progress.cleared, ["s1"]);
  S.down = true; D.player.edit({ name: "Ana", age: 9, avatar: { v: 2, a: 1 } }); await tick();
  assert.equal(D.player.profile().name, "Ana"); assert.equal(D.player.pending, 2); assert.equal(D.player.problem.code, "offline"); D.player.close();
  const E = device(S, box, D.progress); assert.equal(E.player.profile().name, "Ana");
  S.down = false; await E.player.sync();
  assert.deepEqual(S.player, { name: "Ana", age: 9, revision: 1 }); assert.deepEqual(S.avatar, { v: 2, a: 1 }); assert.equal(E.player.pending, 0); assert.equal(E.player.problem, null);
});
test("dos aparatos: los niveles se juntan y la última edición de la persona vale", async () => {
  const S = cloud(), A = device(S, store(), { clearedStages: ["s1"], best: 50, crossings: { t: { bestTime: 90, bestFish: 1 } } }), B = device(S, store(), { clearedStages: ["s2"], best: 80, crossings: { t: { bestTime: 70, bestFish: 0 } } });
  await A.player.sync(); await B.player.sync(); await A.player.sync();
  for (const D of [A, B]) assert.deepEqual([D.progress.clearedStages.toSorted(), D.progress.best, D.progress.crossings.t.bestTime, D.progress.crossings.t.bestFish], [["s1", "s2"], 80, 70, 1]);
  A.player.edit({ name: "Uno", avatar: { a: 1 } }); await A.player.sync();
  B.player.edit({ name: "Dos", avatar: { b: 2 } }); await B.player.sync(); await B.player.sync();
  assert.equal(S.player.name, "Dos"); assert.deepEqual(S.avatar, { b: 2 }); assert.equal(B.player.pending, 0);
  await A.player.sync(); assert.equal(A.player.profile().name, "Dos"); assert.deepEqual(A.seen.at(-1).avatar, { b: 2 });
});
const book = (entries, xp) => ({ version: 2, sequence: 9, active: null, xp, entries: Object.fromEntries(Object.entries(entries).map(([id, completedAt]) => [id, { id, version: 1, status: "rewarded", completedAt }])) });
test("el pasaporte viaja con la cuenta: dos aparatos juntan sellos y secretos, con su XP y sin pagar monedas", async () => {
  const S = cloud(), A = device(S, store(), { coins: 7, port: book({ faro: 100, s1: 200 }, 75) }), B = device(S, store(), { coins: 3, port: book({ faro: 900, catedral: 300 }, 100) }), C2 = device(S, store(), {});
  await A.player.sync(); await B.player.sync(); await A.player.sync(); await C2.player.sync();
  for (const D of [A, B, C2]) { assert.deepEqual(Object.keys(D.progress.port.entries).toSorted(), ["catedral", "faro", "s1"]); assert.equal(D.progress.port.xp, 125); assert.equal(D.player.pending, 0); }
  assert.deepEqual([A.progress.coins, B.progress.coins], [7, 3]);
  assert.equal(B.progress.port.entries.faro.completedAt, 900, "su fecha no cambia: de ella cuelga su foto"); assert.equal(C2.progress.port.entries.faro.completedAt, 100);
});
test("una base que todavía no guarda el pasaporte no quita nada", async () => {
  const S = cloud(), A = device(S, store(), { port: book({ faro: 100 }, 50) }); S.progress = { cleared: ["s1"], unlocked: [], best: 0, crossings: {} };
  await A.player.sync(); delete S.progress.port; await A.player.sync(); assert.ok(A.progress.port.entries.faro); assert.equal(A.player.pending, 0);
});
test("los avisos en vivo sólo consultan cuando de verdad hay algo nuevo", async () => {
  const S = cloud(), D = device(S); await D.player.sync(); D.player.listen(); assert.equal(D.live.owner, "ana");
  S.avatar = { c: 3 }; S.avatarVersion = 5; D.live.onChange({ wallet: 3 }); await tick(); assert.equal(D.player.avatarVersion, 0);
  D.live.onChange({ avatar: 5 }); await tick(); await tick(); assert.deepEqual(D.player.profile().avatar, { c: 3 });
  D.player.close(); assert.equal(D.live, null);
});
test("algo que el servidor no acepta no tranca lo demás", async () => {
  const S = cloud(), D = device(S); await D.player.sync(); S.status = 422; D.player.edit({ avatar: { malo: 1 } }); await tick(); S.status = 0;
  await D.player.sync(); D.player.edit({ avatar: { bueno: 1 } }); await D.player.sync(); await D.player.sync(); assert.deepEqual(S.avatar, { bueno: 1 });
});
test("llevar la partida: las monedas van a la billetera y los niveles se suman; la del aparato no cambia", async () => {
  const S = cloud(), D = device(S), guest = { coins: 40, clearedStages: ["s3"], unlocked: ["centro"], best: 7, saveId: "abc" }, copy = structuredClone(guest);
  await D.player.sync(); assert.ok(!P.worthBringing({ coins: 0, owned: ["bici"] }, ["bici"])); assert.ok(P.worthBringing(guest, []));
  await D.player.bring(guest, "abc"); D.player.answered("abc"); await tick(); await tick();
  assert.deepEqual(D.brought, [guest, "abc"]); assert.deepEqual(D.progress.clearedStages, ["s3"]); assert.deepEqual(S.progress.cleared, ["s3"]); assert.deepEqual(guest, copy);
  assert.ok(device(S, D.box).player.asked("abc"), "no se vuelve a preguntar");
});
