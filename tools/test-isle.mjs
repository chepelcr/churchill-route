// LA ISLA DE LA MONTAÑA RUSA, sin navegador: senderos con baranda que no se tapan entre sí, animales que caminan sin saltar y que
// salen a su hora, y sonidos distintos de día y de noche.
import { test } from "node:test";
import assert from "node:assert/strict";
import FERIA from "../src/render/c2d/feriaAssets.json" with { type: "json" };
import AUDIO from "../src/assets/audio.json" with { type: "json" };
import { isleOf, speakers } from "../src/domain/isle.js";
import { animalAt, fauna } from "../src/domain/isleFauna.js";
import { isleVoices } from "../src/game/isleSound.js";

const V = FERIA.iriria.view3d, I = V.isle, G = isleOf(V), voice = AUDIO.voices.isle;
test("todo sendero lleva baranda, y ninguna atraviesa otro sendero", () => {
  for (const t of G.trails) {
    const { list } = G.rails(t), open = t.rows.filter((q) => q.kind === "ground").length;
    for (const e of [-1, 1]) { const m = list.filter((r) => r.e === e).reduce((s, r) => s + r.b - r.a, 0); if (open > 60) assert.ok(m > open * 0.55, `${t.id}: ${m} de ${open}`); }
    for (const r of list) { const q = t.rows[r.a], x = r.e * (I.walk.halfM + I.walk.fence.outM), u = q.p[0] + q.s[0] * x, v = q.p[1] + q.s[1] * x; for (const { q: o, d } of G.along(u, v, I.walk.halfM)) assert.ok(o.trail === t || o.kind === "tunnel" || Math.abs(o.p[2] - q.p[2]) > 1.3, `${t.id} le cierra el paso a ${o.trail.id} en ${u.toFixed(1)}, ${v.toFixed(1)} (${d.toFixed(1)} m)`); }
    // toda baranda arranca y termina en un pilote
    for (const e of [-1, 1]) { const own = list.filter((r) => r.e === e); assert.equal(own.filter((r) => r.endA).length, own.filter((r) => r.endB).length, t.id); own.forEach((r, i) => assert.ok(r.endB || own[i + 1]?.a === r.b, t.id)); }
  }
});
test("los animales caminan sin saltar, y cada quien sale a su hora", () => {
  const all = fauna(V); assert.ok(all.length > 60);
  for (const a of all) { const night = a.L.when === "night" ? 1 : 0; let was = null; for (let t = 0; t < 90; t += 0.1) { const q = animalAt(V, a, t, night); assert.ok(q.p.every(Number.isFinite) && q.up > 0.9, a.kind); if (was) assert.ok(Math.hypot(q.p[0] - was[0], q.p[1] - was[1]) < 0.25, `${a.kind} salta`); was = q.p; } }
  assert.ok(all.filter((a) => a.path.length).length > 25, "casi nadie camina");
  const kinds = (when) => new Set(all.filter((a) => a.L.when === when).map((a) => a.kind)); assert.ok(kinds("day").size >= 5 && kinds("night").size >= 6);
  for (const a of all) if (a.L.when === "night") assert.equal(animalAt(V, a, 10, 0).hid, 0, `${a.kind} de día`);
});
const hear = (ear, night) => { const mem = { dj: 0 }, said = new Set(); for (let t = 0; t < 90; t += 0.05) { const r = isleVoices(ear, night, 0.05, mem, t); assert.ok(r.list.length <= voice.voices); for (const q of r.list) q.cues.forEach((c) => said.add(c)); r.calls.forEach(([c]) => said.add(c)); } return said; };
test("cada ambiente suena distinto de día y de noche", () => {
  for (const s of speakers(V)) {
    if (s.kind === "caverna") continue; const p = [s.p[0], s.p[1], s.p[2] + 1.6], day = hear(p, 0), night = hear(p, 1);
    assert.ok(day.size && night.size, s.kind); assert.ok([...day].some((c) => !night.has(c)) || s.kind === "mar", s.kind);
  }
  assert.ok(hear([-60, 92, 2], 1).has("isle_grillo")); assert.ok(!hear([-60, 92, 2], 0).has("isle_grillo"));
});
test("al entrar a la isla se apaga el DJ, y al salir vuelve", () => {
  const mem = {}; for (let t = 0; t < 3; t += 0.05) isleVoices([-60, 80, 1], 0, 0.05, mem, t); assert.equal(mem.dj, 0);
  let r; for (let t = 0; t < 12; t += 0.05) r = isleVoices(null, 0, 0.05, mem, t); assert.equal(r.dj, 1); assert.equal(r.list.length, 0);
});
test("toda voz es una receta, y todo lo que se nombra existe", () => {
  for (const K of Object.values(voice.kinds)) for (const c of [...Object.keys(K.day), ...Object.keys(K.night)]) assert.ok(AUDIO.recipes[c], c);
  for (const [k, C] of Object.entries(I.creatures)) if (k[0] !== "_") { for (const [c] of Object.values(C.life?.voice || {})) assert.ok(AUDIO.recipes[c], c); for (const b of C.boxes || []) assert.ok(I.inks[b[6]], `${k}: ${b[6]}`); for (const n of C.snake?.inks || []) assert.ok(I.inks[n], n); }
  for (const s of I.speakers) assert.ok(voice.kinds[s.kind], s.kind);
});

test("los pilotes de la vía están en tierra, no le estorban a nadie y no se atraviesan", async () => {
  const { postAt, trackPosts } = await import("../src/domain/isle.js"), G = isleOf(V), P = trackPosts(V), st = G.T.L / G.T.N, inDeck = (v) => v < V.coaster.deckV;
  for (const { feet, top } of P) for (const [u, v, z] of feet) assert.ok(inDeck(v) || G.height(u, v) > V.isle.landM - 0.71 && z < G.height(u, v), `en el agua: ${u.toFixed(1)}, ${v.toFixed(1)}`);
  assert.ok(P.filter((p) => p.loop).every((p) => p.feet.length === 2), "el loop en sus cuatro patas");
  // ningún tramo queda en el aire demasiado largo
  let last = null; for (const p of P.filter((q) => !q.loop)) { if (last) { let m = 0; for (let i = last.i; i < p.i; i++) if (!G.inside[i] && !G.T.rows[i].loop) m += st; assert.ok(m < 20, `${m.toFixed(0)} m sin pilote en ${G.T.rows[(last.i + p.i) >> 1].p.map((x) => x.toFixed(0))}`); } last = p; }
  const q = P.find((p) => !p.loop && p.feet.length === 2 && !inDeck(p.top[1])), f = q.feet[0], z = G.height(f[0], f[1]);
  assert.ok(postAt(V, f[0], f[1], z, 0.36)); for (const t of G.trails) for (const r of t.rows) if (r.kind !== "tunnel") assert.ok(!postAt(V, r.p[0], r.p[1], r.p[2], 0.36), `un pilote en ${t.id} ${r.p.map((x) => x.toFixed(1))}`);
});
test("el agua y los ambientes no dan brincos cuando el tren pasa volando", async () => {
  const { trainCar } = await import("../src/game/feriaMotion.js"), T = isleOf(V).T, mem = { dj: 0 }, was = new Map(); let n = 0;
  for (let s = T.top + 5, t = 0; s < T.L - 40; t += 1 / 30) { s += T.at(s).v / 30; const p = trainCar(V, { s }, 1).p; for (const q of isleVoices(p[1] > V.isle.cliff.v ? p : null, 0, 1 / 30, mem, t, voice.aboardK).list) { if (t > 4) assert.ok(Math.abs(q.level - (was.get(q.kind) || 0)) < 0.025, `${q.kind} brincó`); was.set(q.kind, q.level); n++; } }
  assert.ok(n > 100);
});

test("quien camina no queda metido en una copa ni en un pilote, y por los senderos se pasa", async () => {
  const { forest, garden, inTree, postHits, trackPosts } = await import("../src/domain/isle.js"), G = isleOf(V), B = V.isle.walk.body, trees = [...forest(V), ...garden(V)];
  // al pie de un cacao o de un pino la copa le da por la cara: no se puede estar ahí; al lado, sí
  for (const kind of ["cacao", "pino"]) { const q = trees.find((t) => t.kind === kind); assert.ok(inTree(V, q, q.o[0] + q.r * 0.8, q.o[1], q.o[2]), kind); assert.ok(!inTree(V, q, q.o[0] + q.r + B.headM + 0.2, q.o[1], q.o[2]), `${kind}: de lejos`); }
  const post = trackPosts(V).find((p) => p.top[2] - p.feet[0]?.[2] > 5), f = post.feet[0]; assert.ok(postHits(V, f[0] + 0.5, f[1], f[2] + 0.6), "el pilote no se atraviesa");
  for (const t of G.trails) for (const r of t.rows) if (r.kind !== "tunnel") assert.ok(!postHits(V, ...r.p), `un pilote en ${t.id}: ${r.p.map((x) => x.toFixed(1))}`);
});

test("las uniones de los senderos quedan limpias: un descanso plano y cada brazo con su paso libre", () => {
  const G = isleOf(V), half = V.isle.walk.halfM; assert.ok(G.joints.length > 9);
  for (const J of G.joints) {
    const name = `${J.arms.map((a) => a.t.id)} en ${J.p.map((x) => x.toFixed(1))}`;
    for (const a of J.arms) for (const e of [-0.68, 0, 0.68]) for (let k = 0; k <= 1; k += 0.1) {
      const q = a.q, p = [0, 1].map((i) => J.p[i] + (q.p[i] + q.s[i] * e * half - J.p[i]) * k); assert.ok(Math.abs(G.floorAt(...p, J.p[2]) - J.p[2]) < 0.05, `no es plano: ${name}`); assert.ok(!G.railAt(...p, J.p[2], 0.4), `una baranda en el paso: ${name}`);
    }
    // el terreno no se asoma por encima del descanso, ni un brazo se le mete a otro
    for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2, p = [J.p[0] + Math.cos(a) * 1.2, J.p[1] + Math.sin(a) * 1.2]; if (J.kind !== "ledge") assert.ok(G.height(...p) < J.p[2] + 0.12, `el suelo tapa ${name}: ${G.height(...p)}`); }
    for (const a of J.arms) for (const b of J.arms) if (a !== b) for (const e of [-1, 1]) for (let i = b.i; i !== b.stop; i += b.dir) { const r = b.t.rows[i].p, q = a.q; assert.ok(Math.hypot(q.p[0] + q.s[0] * e * half - r[0], q.p[1] + q.s[1] * e * half - r[1]) > half, `${a.t.id} se monta en ${b.t.id}: ${name}`); }
  }
  // y por todo sendero se sigue subiendo sin gradas imposibles
  for (const t of G.trails) for (let i = 1; i < t.rows.length; i++) { const a = t.rows[i - 1].p, b = t.rows[i].p; assert.ok(Math.abs(b[2] - a[2]) < 0.45, `${t.id} sube ${(b[2] - a[2]).toFixed(2)} en ${b.map((x) => x.toFixed(1))}`); }
});
