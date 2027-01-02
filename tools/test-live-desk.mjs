// LA ORQUESTA DE CERCA (`src/audio/unmix.js`, `liveDesk.js`, `game/djSound.js → stageSound`): que la grabación se reparta entre los músicos, que
// cada uno llegue por su lado y con la fuerza de su lugar, y que al alejarse la música pase a los parlantes sin un brinco.
//   node --test tools/test-live-desk.mjs
import "./lib/viteish.mjs";
import assert from "node:assert/strict";
import test from "node:test";
import { existsSync, readFileSync, statSync } from "node:fs";
import { BLOCK, Deck, LAG, openSheet } from "../src/audio/unmix.js";
import { recordedBar } from "../src/audio/recorded.js";
import { openMesa } from "../src/audio/liveDesk.js";
import AUDIO from "../src/assets/audio.json" with { type: "json" };
import EFFECTS from "../src/assets/effects.json" with { type: "json" };
import FERIA from "../src/render/c2d/feriaAssets.json" with { type: "json" };

const DJ = AUDIO.voices.dj, LIVE = DJ.live, SEATS = FERIA.dj.view3d.band.players.map((P) => P.id), RATE = 48000, { abs, cos, sin, sqrt, hypot, PI } = Math;
const all = [...DJ.party.songs, ...AUDIO.radio.songs], STAGE = DJ.orchestra.playlist.map((id) => all.find((s) => s.id === id));
const sheetOf = (song) => `public/${song.recording.replace(/\.\w+$/, ".mesa.bin")}`;

/** Una ficha de mentira: `n` músicos, cada uno dueño de sus bandas. */
function paper(hz, owner, seconds = 2, rate = 47) {
  const who = [...new Set(owner)], frames = seconds * rate, head = new TextEncoder().encode(JSON.stringify({ rate, frames, hz, who, levels: [3, null] }));
  const out = new Uint8Array(4 + head.length + who.length * hz.length * frames);
  new DataView(out.buffer).setUint32(0, head.length, true); out.set(head, 4);
  who.forEach((w, i) => hz.forEach((_, b) => out.fill(owner[b] === w ? 0 : 1, 4 + head.length + (i * hz.length + b) * frames, 4 + head.length + (i * hz.length + b + 1) * frames)));
  return out;
}
const rms = (a, from, to) => sqrt(a.slice(from, to).reduce((n, v) => n + v * v, 0) / (to - from));
/** Cuánto hay del tono `hz` en un trozo. */
const tone = (a, hz, from, to) => { let c = 0, s = 0; for (let i = from; i < to; i++) { c += a[i] * cos(2 * PI * hz * i / RATE); s += a[i] * sin(2 * PI * hz * i / RATE); } return 2 * hypot(c, s) / (to - from); };
function through(D, input, gains, when = (i) => (t) => i / RATE + t) {
  const L = new Float32Array(input.length), R = new Float32Array(input.length);
  for (let i = 0; i + BLOCK <= input.length; i += BLOCK) D.run(input.subarray(i, i + BLOCK), L.subarray(i, i + BLOCK), R.subarray(i, i + BLOCK), when(i), gains);
  return [L, R];
}

test("dos instrumentos en la misma grabación salen cada uno por su oído", () => {
  const n = RATE, x = new Float32Array(n); for (let i = 0; i < n; i++) x[i] = 0.3 * sin(2 * PI * 200 * i / RATE) + 0.3 * sin(2 * PI * 3000 * i / RATE);
  const D = new Deck(RATE); D.use(openSheet(paper([60, 200, 700, 3000, 9000], ["bajo", "bajo", "bajo", "clarinete", "clarinete"])));
  const [L, R] = through(D, x, Float32Array.from([1, 0, 0, 1])), a = n / 4, b = n * 3 / 4, k = 10 ** (3 / 20);
  for (const [ear, mine, other] of [[L, 200, 3000], [R, 3000, 200]]) {
    assert.ok(abs(tone(ear, mine, a, b) - 0.3 * k) < 0.02, `${mine} Hz: ${tone(ear, mine, a, b)}`);
    assert.ok(tone(ear, other, a, b) < 0.01, `se coló ${other} Hz: ${tone(ear, other, a, b)}`);
  }
});

test("lo que pasa por la mesa sale entero, atrasado exactamente lo que dice", () => {
  const n = RATE / 2, x = new Float32Array(n); let seed = 7; for (let i = 0; i < n; i++) { seed = (seed * 16807) % 2147483647; x[i] = seed / 2147483647 - 0.5; }
  const D = new Deck(RATE); D.use(openSheet(paper([60, 1000, 15000], ["uno", "uno", "uno"])));
  const [L, R] = through(D, x, Float32Array.from([1, 1])), k = 10 ** (3 / 20); let worst = 0;
  for (let i = 4096; i < n - 4096; i++) worst = Math.max(worst, abs(L[i] - k * x[i - LAG]), abs(R[i] - L[i]));
  assert.ok(worst < 1e-3, `se aparta ${worst}`);
});

test("sin nadie cerca la mesa no reparte nada, y vuelve sin un golpe", () => {
  const n = RATE, x = new Float32Array(n).map((_, i) => 0.5 * sin(2 * PI * 440 * i / RATE)), D = new Deck(RATE); D.use(openSheet(paper([60, 15000], ["uno", "uno"])));
  const [L] = through(D, x, null); assert.equal(rms(L, 0, n), 0);
  const [M] = through(D, x, Float32Array.from([1, 1])); assert.ok(rms(M, n / 2, n) > 0.3);
});

test("cada canción de la orquesta trae su ficha, y todo lo que dice lo toca alguien de la tarima", async () => {
  assert.equal(SEATS.length, new Set(SEATS).size);
  for (const song of STAGE) {
    const file = sheetOf(song); assert.ok(existsSync(file), `falta ${file} (\`--fichas\`)`); assert.ok(statSync(file).size < 360 * 1024, `${file} pesa ${statSync(file).size}`);
    const S = await openMesa(readFileSync(file), SEATS), bars = song.bars * 240 / song.bpm;
    assert.ok(S.who.length >= 8, `${song.id}: ${S.who}`); assert.ok(abs(S.frames / S.rate - bars) < 6, `${song.id}: la ficha dura ${S.frames / S.rate} s y la canción ${bars}`);
    assert.equal(S.data.length, S.who.length * S.hz.length * S.frames);
    // por banda y por instante, lo de todos junto no pasa de lo que suena: nadie inventa sonido
    const B = S.hz.length, at = Array.from({ length: 60 }, (_, i) => Math.floor(S.frames * (0.05 + 0.9 * i / 60)));
    for (const w of S.who.keys()) assert.ok(at.some((f) => Array.from({ length: B }, (_, b) => S.part[S.data[(w * B + b) * S.frames + f]]).some((p) => p > 0.05)) || S.data.subarray(w * B * S.frames, (w + 1) * B * S.frames).some((q) => S.part[q] > 0.05), `${song.id}: ${S.who[w]} no suena nunca`);
  }
});

test("las fichas son sólo las de la lista de la orquesta", async () => {
  const { globSync } = await import("node:fs"), have = globSync("public/audio/**/*.mesa.bin").sort();
  assert.deepEqual(have, STAGE.map(sheetOf).sort());
});

test("un compás sale a la vez por los parlantes y por la mesa", () => {
  const to = [], node = () => ({ gain: { setValueAtTime() {}, linearRampToValueAtTime() {} }, connect: (d) => to.push(d), start() {} });
  const ctx = { createBufferSource: node, createGain: node }, tape = { duration: 60 };
  recordedBar(ctx, "parlantes", tape, 2, 10, 2, 0); recordedBar(ctx, ["parlantes", "mesa"], tape, 2, 10, 2, 0);
  assert.deepEqual(to.filter((d) => typeof d === "string"), ["parlantes", "parlantes", "mesa"]);
});

// LO QUE SE OYE EN CADA LUGAR DE LA FERIA
const { WORLD2D: W } = await import("../src/world2d/index.js"), { bandSpots, liveAt, stageSound } = await import("../src/game/djSound.js"), { setStageAct } = await import("../src/game/stageAct.js");
const { tuning } = await import("../src/game/tuning.js");
const A = W.ATTRACTIONS.find((a) => a.kind === "dj"), SPOTS = bandSpots(A), M = W.PX_PER_M;
// «hacia el público»: de los de atrás a los de adelante
const mid = (l) => l.reduce((n, p) => ({ x: n.x + p.x / l.length, y: n.y + p.y / l.length }), { x: 0, y: 0 });
const back = mid(SPOTS.filter((s) => ["bateria", "susafon", "redoblante"].includes(s.id))), front = mid(SPOTS.filter((s) => ["marimba", "marimba2"].includes(s.id)));
const out = { x: (front.x - back.x) / hypot(front.x - back.x, front.y - back.y), y: (front.y - back.y) / hypot(front.x - back.x, front.y - back.y) };
const from = (m, side = 0) => ({ x: front.x + (out.x * m - out.y * side) * M, y: front.y + (out.y * m + out.x * side) * M }), toStage = Math.atan2(-out.y, -out.x);
const earsOf = (p, yaw, id) => { const { band } = stageSound(p, yaw), i = SEATS.indexOf(id) * 2; return [band[i], band[i + 1]]; }, power = ([l, r]) => hypot(l, r);

test("junto a la tarima toca la orquesta; en la calle, los parlantes; y en el camino no hay brincos", () => {
  setStageAct("orchestra");
  assert.ok(EFFECTS.quality[tuning.resolution]?.liveBand || tuning.quality().liveBand, "la calidad de la prueba la lleva encendida");
  assert.equal(liveAt(A, from(3)), 1); assert.equal(liveAt(A, from(60)), 0); assert.equal(stageSound(from(60), toStage).band, null);
  let was = liveAt(A, from(0));
  for (let m = 0; m < 60; m += 0.25) { const k = liveAt(A, from(m)); assert.ok(k <= was + 1e-9 && was - k < 0.03, `a ${m} m pasa de ${was} a ${k}`); was = k; }
});

test("mirando a la tarima, el trombón llega por un lado y las trompetas por el otro; de espaldas, al revés", () => {
  const p = from(6), [tl, tr] = earsOf(p, toStage, "trompeta2"), [bl, br] = earsOf(p, toStage, "trombon");
  assert.ok((tl - tr) * (bl - br) < 0, "cada uno por su lado"); assert.ok(Math.max(tl, tr) / Math.min(tl, tr) > 1.5 && Math.max(bl, br) / Math.min(bl, br) > 1.5);
  const [l, r] = earsOf(p, toStage + PI, "trompeta2"); assert.ok(abs(l - tr) < 1e-6 && abs(r - tl) < 1e-6);
  const [cl, cr] = earsOf(p, toStage, "bateria"); assert.ok(abs(cl - cr) < 0.12 * (cl + cr), "la batería, al medio");
});

test("quien está más cerca se oye más, y el conjunto apenas crece", () => {
  const cerca = from(2.5, -6), otro = from(2.5, 6), loud = (p) => sqrt(SEATS.reduce((n, id) => n + power(earsOf(p, toStage, id)) ** 2, 0) / SEATS.length);
  const a = ["guitarra", "guiro"].map((id) => power(earsOf(cerca, toStage, id))), b = ["guitarra", "guiro"].map((id) => power(earsOf(otro, toStage, id)));
  assert.ok((a[0] - a[1]) * (b[0] - b[1]) < 0, "al cambiar de esquina se cambian los papeles"); assert.ok(Math.max(...a) / Math.min(...a) > 1.6);
  assert.ok(loud(from(1)) / loud(from(LIVE.refM)) < 1.6 && loud(from(1)) >= loud(from(12)));
});

test("con DJ Urtech no hay músicos que oír: todo sale por sus parlantes", () => {
  setStageAct("dj"); const s = stageSound(from(3), toStage); setStageAct(null);
  assert.equal(s.live, 0); assert.equal(s.band, null); assert.ok(s.level > 0.5);
});
