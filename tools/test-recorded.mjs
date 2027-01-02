// LAS CANCIONES GRABADAS (`src/audio/recorded.js`, `djSet.js`): que la grabación corra de corrido y a tempo, que dos del mismo tempo se pisen,
// que la que termina en su golpe no se mezcle, que mientras viene el set espere y que si no llega la toque el sintetizador.
//   node --test tools/test-recorded.mjs
import assert from "node:assert/strict";
import test from "node:test";
import { createDjSet, songAt, songBars } from "../src/audio/djSet.js";
import { createPlaylist, createShelf } from "../src/audio/recorded.js";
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

test("la que sólo existe grabada se salta si no llega: la tarima no se queda callada", async () => {
  const songs = ["el_ano_viejo", "guacharaca"].map(byId), { ctx, set } = await play(songs, 4, async (s) => { if (s.id === "el_ano_viejo") throw Error("sin red"); return tape(s); });
  assert.equal(ctx.log.tapes[0].id, "guacharaca");
  assert.equal(set.playing.song.id, "guacharaca");
});

test("el golpe corre parejo de una canción a la otra, y las dos cuentas coinciden", async () => {
  const songs = ["el_torito", "la_avispa", "el_ano_viejo"].map(byId), dj = { ...DJ, songs };
  // con el reloj solo: cada una a su tempo, sin devolverse nunca, y cada canción en el primer tiempo de una frase de baile
  let was = -Infinity; const firsts = {};
  for (let t = 0; t < 700; t += 0.05) {
    const b = songAt(dj, t);
    assert.ok(b.beats >= was - 1e-6, `${b.song.id} se devuelve en ${t}`);
    was = b.beats; firsts[b.song.id] ??= b.beats - b.at + (b.song.pickup || 0);
  }
  for (const [id, b] of Object.entries(firsts)) assert.ok(Math.abs(b / 16 - Math.round(b / 16)) < 1e-6, `${id} empieza en ${b}`);
  assert.equal(songAt(dj, 10).rhythm, "tambito");
  // y con la banda sonando: el golpe es el de la grabación
  const { ctx, set } = await play(songs, 30), p = set.playing, t0 = ctx.log.tapes[0].t;
  assert.equal(p.song.id, "el_torito");
  assert.ok(Math.abs(p.beats - (ctx.currentTime - t0) * 126 / 60) < 0.02, p.beats);
});

test("la tarima da la vuelta completa a las cinco del Faro y vuelve a El Año Viejo", async () => {
  const songs = DJ.orchestra.playlist.map(byId), ctx = fake();
  const shelf = createShelf(async (s) => tape(s), () => ctx.currentTime * 1000);
  const set = createDjSet(ctx, {}, {}, { ...DJ, songs, restS: DJ.orchestra.restS }, 0, shelf);
  const heard = [];
  for (; ctx.currentTime < 800 && heard.length < 6; ctx.currentTime += 0.25) {
    set.tick(true);
    await new Promise((r) => setImmediate(r));
    const id = ctx.log.tapes.at(-1)?.id;
    if (id && heard.at(-1) !== id) heard.push(id);
  }
  assert.deepEqual(heard, ["el_ano_viejo", "el_torito", "la_pollera_colora", "sopa_de_caracol", "la_avispa", "el_ano_viejo"]);
  assert.equal(ctx.log.synth, 0);
  set.close();
});

test("los parlantes del Faro alternan las suyas, y la pausa las deja donde iban", async () => {
  const songs = AUDIO.villa.faro.playlist.map(byId), ctx = fake(), srcs = [];
  const make = ctx.createBufferSource; ctx.createBufferSource = () => { const n = make(); srcs.push(n); return n; };
  const list = createPlaylist(ctx, {}, songs, createShelf(async (s) => tape(s), () => ctx.currentTime * 1000)), turn = () => new Promise((r) => setImmediate(r));
  const heard = [];
  for (let i = 0; i <= songs.length; i++) {
    for (let k = 0; k < 5 && !list.play(); k++) await turn();
    heard.push(list.song.id);
    ctx.currentTime += list.seconds + tape(list.song).duration;
    srcs.at(-1).onended();
    assert.equal(list.song, null);
  }
  assert.deepEqual(heard, [...AUDIO.villa.faro.playlist, AUDIO.villa.faro.playlist[0]]);
  for (let k = 0; k < 5 && !list.play(); k++) await turn();
  const id = list.song.id, n = srcs.length;
  ctx.currentTime += 20; list.pause(0.6); srcs.at(-1).onended();      // la pausada también avisa que terminó: no cuenta
  ctx.currentTime += 60; list.play();
  assert.equal(list.song.id, id); assert.equal(srcs.length, n + 1);
  assert.ok(Math.abs(list.seconds - 20) < 1e-6);
});
