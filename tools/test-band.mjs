// node --test tools/test-band.mjs — LA ORQUESTA DE LA TARIMA TOCA LO QUE SUENA Y AGARRA BIEN: los papeles de cada canción van con su grabación, la
// baqueta cae en la tabla de su nota en el instante en que suena, quien sopla ya tiene la boquilla en los labios, y ninguna mano se quiebra, se suelta
// de su instrumento ni se mete en la cabeza, y nadie atraviesa lo que toca. Las poses, `src/domain/band.js`; los puestos, `feriaAssets.json → dj.view3d.band`.
import { BAND, apart, armOf, handsAt, papersOf, personOf, poseOf } from "./lib/bandPose.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { inHead } from "./lib/clearHead.mjs";
import { clashes } from "./lib/bandClash.mjs";
import { songAt, songBars } from "../src/audio/djSet.js";
import { KEYS, KIT, MARIMBA, bandSway, between, partOf } from "../src/domain/band.js";
import AUDIO from "../src/assets/audio.json" with { type: "json" };

const DJ = AUDIO.voices.dj, all = [...DJ.party.songs, ...AUDIO.radio.songs], song = (id) => all.find((s) => s.id === id), far = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]));
const LIST = DJ.orchestra.playlist.map(song), books = new Map(all.map((s) => [s.id, papersOf(s.recording)]));

test("cada canción de la tarima trae los papeles de su grabación, al mismo tempo y del mismo largo", () => {
  for (const s of LIST) {
    const P = books.get(s.id), beats = songBars(s) * 4;
    assert.equal(P.bpm, s.bpm || DJ.bpm, `${s.id}: el tempo`);
    assert.ok(P.beats <= beats && P.beats > beats - 8, `${s.id}: ${P.beats} golpes de ${beats}`);
    const busy = BAND.players.filter((p) => (p.pieces ? Object.values(p.pieces) : p.reads).some((r) => partOf(P, r).length > 7));
    assert.ok(busy.length >= 8, `${s.id}: sólo tocan ${busy.map((p) => p.id)}`);
  }
});

test("el bolillo de la marimba cae en la tabla de su nota en el instante en que suena", () => {
  const P = BAND.players.filter((p) => p.plays === "marimba"); let n = 0;
  for (const id of ["la_pollera_colora", "el_torito", "marimba_del_paseo"]) for (const p of P) {
    const papers = books.get(id), { c } = personOf(p), k = 1 / c, S = poseOf(p, papers, 0).Q.S;
    for (const [i, s] of [[0, "L"], [1, "R"]]) for (const [t, , note] of S.hands[s].filter((_, j) => j % 7 === 0)) {
      const { q } = poseOf(p, papers, t), m = q.mallets[i], y = m.tip[1] / k + p.zone * MARIMBA.zoneC, bar = KEYS.keys.filter((b) => b.n % 12 === note % 12).reduce((a, b) => (Math.abs(b.y - y) < Math.abs(a.y - y) ? b : a));
      assert.ok(Math.abs(bar.y - y) < 0.05, `${id} ${p.id} ${s} en ${t}: a ${(y - bar.y).toFixed(2)} celdas de su tabla`);
      assert.ok(Math.abs(m.tip[2] / k - MARIMBA.topC - MARIMBA.ballC - (bar.black ? MARIMBA.stepUpC : 0)) < 0.05, `${id} ${p.id} ${s} en ${t}: la bola a ${(m.tip[2] / k).toFixed(2)} de alto`);
      n++;
    }
  }
  assert.ok(n > 100, `sólo ${n} golpes`);
});

test("los dos de la marimba no se cruzan: ni los brazos de uno con los del otro, ni los bolillos de cada quien", () => {
  const P = BAND.players.filter((p) => p.plays === "marimba").sort((a, b) => b.zone - a.zone);
  // el teclado de verdad: 29 tablas blancas a 1,9 celdas, y cada quien parado frente a su mitad
  assert.ok(Math.abs(KEYS.half * 2 - 29 * 1.9) < 0.1 && MARIMBA.zoneC + MARIMBA.reachC[1] < KEYS.half, `el teclado mide ${(KEYS.half * 2).toFixed(1)} celdas`);
  for (const s of LIST) {
    const papers = books.get(s.id);
    for (let t = 0.4; t < papers.beats; t += 0.45) {
      // en celdas de una persona media, con la derecha de los dos hacia el mismo lado: el de la izquierda del otro es el segundo
      const [A, B] = P.map((p) => {
        const O = poseOf(p, papers, t), at = (v) => [v[0] * O.c, v[1] * O.c, v[2] * O.c + p.zone * MARIMBA.zoneC], [l, r] = O.q.mallets, y = r.tip[1] - l.tip[1];
        assert.ok(y > -0.05, `${s.id}, ${p.id} en ${t.toFixed(1)}: sus bolillos se cruzan ${(-y).toFixed(1)} celdas`);
        return Object.fromEntries([["L", l], ["R", r]].map(([h, m]) => { const a = armOf(O, h).map(at); return [h, [[a[0], a[1]], [a[1], a[2]], [at([m.hand[0], m.hand[2], m.hand[1]]), at([m.tip[0], m.tip[2], m.tip[1]])]]]; }));
      });
      const air = Math.min(...A.L.flatMap((q) => B.R.map((r) => apart(q, r))));
      assert.ok(air > 3.6, `${s.id} en ${t.toFixed(1)}: los brazos de los dos quedan a ${air.toFixed(1)} celdas`);
    }
  }
});

test("el palillo de la batería llega a su parche o a su platillo cuando suena", () => {
  const p = BAND.players.find((q) => q.plays === "drumkit"), k = 1 / personOf(p).c; let n = 0;
  for (const id of ["la_pollera_colora", "swing_en_el_salon", "el_torito"]) {
    const papers = books.get(id), kit = poseOf(p, papers, 0).Q.S.kit;
    for (const [i, s] of [[0, "L"], [1, "R"]]) for (const [t, who] of kit[s].filter((_, j) => j % 9 === 0)) { const { tip } = poseOf(p, papers, t).q.sticks[i]; assert.ok(far(tip.map((v) => v / k), KIT.pieces[who].hit) < 0.1, `${id} ${s} en ${t}: ${who} a ${far(tip.map((v) => v / k), KIT.pieces[who].hit).toFixed(2)} celdas`); n++; }
  }
  assert.ok(n > 60, `sólo ${n} golpes`);
});

test("quien sopla tiene la boquilla en los labios desde antes de cada nota, y la baja en los silencios largos", () => {
  for (const p of BAND.players.filter((q) => ["trumpet", "trombone", "alto", "tenor", "clarinet"].includes(q.plays))) {
    let low = 0;
    for (const s of LIST.slice(0, 4)) {
      const papers = books.get(s.id), part = poseOf(p, papers, 0).Q.S.part;
      for (const [t] of part.filter((_, i) => i % 11 === 0)) assert.ok(poseOf(p, papers, t).q.up > 0.999, `${s.id} ${p.id} en ${t}`);
      for (let t = 0; t < papers.beats; t += 8) low += poseOf(p, papers, t).q.up < 0.01;
    }
    assert.ok(low > 3, `${p.id} nunca descansa`);
  }
});

test("ninguna muñeca se quiebra, ningún brazo se estira y la mano no se suelta ni se mete en la cabeza", () => {
  for (const p of BAND.players) for (const [id, step] of [["la_pollera_colora", 6.3], ["churchill_con_todo", 9.7], ["sopa_de_caracol", 9.3]]) {
    const papers = books.get(id);
    for (let t = 0.5; t < papers.beats; t += step) {
      const O = poseOf(p, papers, t), at = `${p.id}, ${id} en ${t.toFixed(1)}`;
      for (const s of ["R", "L"]) {
        const { bend, stretch, pads, palm, target, hold } = O.hands[s];
        assert.ok(bend < 32, `${at}: la muñeca ${s} a ${bend.toFixed(0)}°`);
        assert.ok(stretch < 1.28, `${at}: el brazo ${s} se estira ${stretch.toFixed(2)}`);
        // con las yemas, alguna en lo que toca; lo agarrado, en la palma
        if (hold.tips) assert.ok(Math.min(...pads.map((q) => far(q, target))) < 1.3, `${at}: los dedos ${s} no llegan`);
        else assert.ok(far(palm, target) < hold.r + 1, `${at}: la mano ${s} suelta`);
      }
      const n = inHead({ m: O.m, pose: O.pose }, { m: O.m, pose: O.pose }); assert.ok(n <= 10, `${at}: ${n} puntos del brazo adentro de la cabeza`);
    }
  }
});

test("nadie atraviesa su instrumento: ni los brazos, ni el tronco, ni las piernas, ni la mano que no lo agarra", () => {
  for (const [i, p] of BAND.players.entries()) for (const [id, step] of [["la_pollera_colora", 71.3], ["churchill_con_todo", 87.7]]) {
    const papers = books.get(id);
    for (let t = 17.5 + i * 1.3; t < papers.beats; t += step) {
      const { hold } = poseOf(p, papers, t).reach;
      for (const [what, n] of Object.entries(clashes(p, papers, t))) if (!/^palma/.test(what) || !hold[what[5]]?.r) assert.ok(n <= 2, `${p.id}, ${id} en ${t.toFixed(1)}: ${what}, ${n} puntos adentro`);
    }
  }
});

for (const songs of [LIST, [song("guacharaca"), song("zancada")]]) test("sin saltos de pose entre canciones " + (songs === LIST ? "del Faro" : "mezcladas"), () => {
  const dj = { ...DJ, songs, restS: DJ.orchestra.restS }, then = new Map(), bpm = (s) => s.bpm || DJ.bpm; let worst = 0, mixes = 0;
  for (let s = 0; then.size < songs.length; s += 20) { const q = songAt(dj, s); then.set(q.song, q.then); }
  for (const A of songs) {
    const N = then.get(A), B = N.song, k = bpm(A) / bpm(B), pa = books.get(A.id), pb = books.get(B.id), end = songBars(A) * 4 + N.rest; mixes += !!N.mix;
    const from = between(pa, null, { papers: pb, at: N.at, k }), to = between(pb, { papers: pa, at: -N.at / k, k: 1 / k }, null);
    for (const p of BAND.players) {
      const at = (end - N.at) / k;
      const a = poseOf(p, from, end, bandSway(end, N.rest, bpm(A))), b = poseOf(p, to, at, bandSway(at, 0, bpm(B))), d = Math.max(...["R", "L"].map((h) => far(a.hands[h].target, b.hands[h].target)));
      worst = Math.max(worst, d); assert.ok(d < 0.6, `${p.id}: de ${A.id} a ${B.id} la mano brinca ${d.toFixed(2)} celdas`);
    }
  }
  assert.equal(mixes, songs === LIST ? 0 : songs.length);
});

test("nadie da tirones: de un cuadro al otro ninguna mano corre más de lo que da un golpe de baqueta", () => {
  for (const id of ["la_avispa", "swing_en_el_salon", "el_torito"]) {
    const papers = books.get(id), step = papers.bpm / 3600;
    for (const p of BAND.players) for (let t = 0, was = handsAt(p, papers, 0); (t += step) < papers.beats;) {
      const now = handsAt(p, papers, t), d = Math.max(...now.map((q, i) => far(q, was[i]))); was = now;
      assert.ok(d < 4.2, `${p.id}, ${id} en ${t.toFixed(2)}: la mano brinca ${d.toFixed(2)} celdas`);
    }
  }
});
