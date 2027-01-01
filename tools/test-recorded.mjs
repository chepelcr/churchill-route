// LAS CANCIONES GRABADAS (`src/audio/recorded.js`, `djSet.js`): que la grabación corra de corrido y a tempo, que dos del mismo tempo se pisen,
// que la que termina en su golpe no se mezcle, que mientras viene el set espere y que si no llega la toque el sintetizador.
//   node --test tools/test-recorded.mjs
import assert from "node:assert/strict";
import test from "node:test";
import { createDjSet, songBars } from "../src/audio/djSet.js";
import { createShelf } from "../src/audio/recorded.js";
import AUDIO from "../src/assets/audio.json" with { type: "json" };

/** Un AudioContext de mentira: el reloj se mueve a mano y cada fuente anota qué tajada tocó y cuándo. */
function fake() {
  const log = { tapes: [], synth: 0 };
  const param = () => new Proxy({ value: 0 }, { get: (o, k) => (k in o ? o[k] : () => {}), set: (o, k, v) => ((o[k] = v), true) });
  const node = (extra = {}) => new Proxy({ connect() {}, disconnect() {}, start() {}, stop() {}, ...extra }, { get: (o, k) => (k in o ? o[k] : (o[k] = param())), set: (o, k, v) => ((o[k] = v), true) });
  const ctx = {
    currentTime: 0, log,
    createGain: () => node(), createDelay: () => node(), createBiquadFilter: () => node(), createDynamicsCompressor: () => node(), createStereoPanner: () => node(),
    createOscillator: () => node({ start() { log.synth++; } }),
    createBufferSource() { const n = node({ start(t, from, len) { if (n.buffer?.id) log.tapes.push({ id: n.buffer.id, t, from, len }); } }); return n; },
  };
  return ctx;
}
const DJ = AUDIO.voices.dj, all = [...DJ.party.songs, ...AUDIO.radio.songs], byId = (id) => all.find((s) => s.id === id);
const barS = (s) => 240 / (s.bpm || DJ.bpm), tape = (s) => ({ id: s.id, duration: songBars(s) * barS(s) + 2.4 });
async function play(songs, seconds, load = async (s) => tape(s)) {
  const ctx = fake(), shelf = createShelf(load, () => ctx.currentTime * 1000), set = createDjSet(ctx, {}, {}, { ...DJ, songs }, 0, shelf);
  for (; ctx.currentTime < seconds; ctx.currentTime += 0.1) { set.tick(true); await Promise.resolve(); await new Promise((r) => setImmediate(r)); }
  return { ctx, set, shelf };
}

test("la grabación corre entera, compás tras compás y sin huecos", async () => {
  const s = byId("marimba_del_paseo"), { ctx } = await play([s, byId("luna_de_chacarita")], songBars(s) * barS(s) + 3);
  const mine = ctx.log.tapes.filter((t) => t.id === s.id);
  assert.equal(mine.length, songBars(s));
  mine.forEach((t, i) => { assert.ok(Math.abs(t.from - i * barS(s)) < 1e-6); if (i) assert.ok(Math.abs(t.t - mine[i - 1].t - barS(s)) < 1e-6, `compás ${i}`); });
  assert.ok(mine.at(-1).len > barS(s) + 1, "la última deja sonar su cola");
  const next = ctx.log.tapes.find((t) => t.id === "luna_de_chacarita");
  assert.ok(Math.abs(next.t - mine.at(-1).t - barS(s)) < 1e-6, "termina en su golpe y la otra arranca después");
  assert.equal(next.from, 0);
  assert.equal(ctx.log.synth, 0);
});

test("dos cumbias del mismo tempo se pisan los compases de la mezcla", async () => {
  const [a, b] = ["guacharaca", "zancada"].map(byId), { ctx } = await play([a, b], songBars(a) * barS(a) + 2);
  const A = ctx.log.tapes.filter((t) => t.id === a.id), B = ctx.log.tapes.filter((t) => t.id === b.id);
  assert.equal(B[0].t, A[songBars(a) - DJ.mixBars].t);
  B.slice(0, 9).forEach((t, i) => assert.ok(Math.abs(t.from - i * barS(b)) < 1e-6));
});

test("mientras la primera viene el set espera; si no llega, la toca el sintetizador", async () => {
  let bring; const s = byId("guacharaca"), slow = new Promise((r) => (bring = r));
  const ctx = fake(), shelf = createShelf(() => slow), set = createDjSet(ctx, {}, {}, { ...DJ, songs: [s] }, 0, shelf);
  for (; ctx.currentTime < 3; ctx.currentTime += 0.1) set.tick(true);
  assert.equal(ctx.log.tapes.length + ctx.log.synth, 0);
  bring(tape(s)); await new Promise((r) => setImmediate(r));
  set.tick(true);
  assert.equal(ctx.log.tapes[0].from, 0);
  const bad = await play([s], 5, async () => { throw Error("sin red"); });
  assert.ok(bad.ctx.log.synth > 20);
  assert.equal(bad.ctx.log.tapes.length, 0);
});

test("no quedan abiertas más de dos canciones", async () => {
  const songs = AUDIO.stations.tropical.playlist.map(byId), s = songs[0], { shelf } = await play(songs, (songBars(s) + 4) * barS(s));
  assert.ok(shelf.held.length <= 2, shelf.held.join());
  assert.ok(!shelf.held.includes(s.id));
});
