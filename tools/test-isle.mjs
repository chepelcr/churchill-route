// LA ISLA DE LA MONTAÑA RUSA, sin navegador: senderos con baranda que no se tapan entre sí, animales que caminan sin saltar y que
// salen a su hora, y sonidos distintos de día y de noche.
import { test } from "node:test";
import assert from "node:assert/strict";
import FERIA from "../src/render/c2d/feriaAssets.json" with { type: "json" };
import AUDIO from "../src/assets/audio.json" with { type: "json" };
import { isleOf, postHits, speakers } from "../src/domain/isle.js";
import { standsAt } from "../src/domain/isleFooting.js";
import { animalAt, fauna } from "../src/domain/isleFauna.js";
import { isleVoices } from "../src/game/isleSound.js";

const V = FERIA.iriria.view3d, I = V.isle, G = isleOf(V), voice = AUDIO.voices.isle;
test("todo sendero lleva baranda, y ninguna atraviesa otro sendero", () => {
  for (const t of G.trails) {
    const { list } = G.rails(t), open = t.rows.filter((q) => q.kind === "ground").length;
    // de cada lado, o hay baranda o se sale a una planicie
    const yard = (q, e) => G.yards().inYard(q.p[0] + q.s[0] * e * (q.w + I.walk.fence.outM), q.p[1] + q.s[1] * e * (q.w + I.walk.fence.outM));
    for (const e of [-1, 1]) { const m = list.filter((r) => r.e === e).reduce((s, r) => s + r.b - r.a + (r.endB ? 1 : 0), 0) + t.rows.filter((q) => q.kind === "ground" && yard(q, e)).length; if (open > 60) assert.ok(m > open * 0.8, `${t.id}: ${m} de ${open}`); }
    for (const r of list) { const q = t.rows[r.a], x = r.e * (q.w + I.walk.fence.outM), u = q.p[0] + q.s[0] * x, v = q.p[1] + q.s[1] * x; for (const { q: o, d } of G.along(u, v, I.walk.halfM)) assert.ok(o.trail === t || o.kind === "tunnel" || Math.abs(o.p[2] - q.p[2]) > 1.3, `${t.id} le cierra el paso a ${o.trail.id} en ${u.toFixed(1)}, ${v.toFixed(1)} (${d.toFixed(1)} m)`); }
    // toda baranda arranca y termina en un pilote
    for (const e of [-1, 1]) { const own = list.filter((r) => r.e === e); assert.equal(own.filter((r) => r.endA).length, own.filter((r) => r.endB).length, t.id); own.forEach((r, i) => assert.ok(r.endB || own[i + 1]?.a === r.b, t.id)); }
  }
});
test("la isla está bordeada: quien sale de los senderos anda por las planicies y no llega a la orilla ni a las laderas", () => {
  const Y = G.yards(), [u0, v0, u1, v1] = G.box, step = 0.5, w = Math.ceil((u1 - u0) / step), h = Math.ceil((v1 - v0) / step), seen = new Uint8Array(w * h), list = [], side = I.walk.halfM + I.walk.fence.outM;
  const push = (i, j) => { const k = j * w + i; if (i < 0 || j < 0 || i >= w || j >= h || seen[k]) return; seen[k] = 1; list.push(k); };
  // se arranca en la sabana y se camina por el suelo; las barandas, la vía y los pilotes no se atraviesan
  const s = G.trails.find((t) => t.id === "sabana").rows.at(-2).p; push(Math.round((s[0] - u0) / step), Math.round((s[1] - v0) / step)); let out = 0, yard = 0; const far = [];
  for (let n = 0; n < list.length; n++) {
    const k = list[n], i = k % w, j = (k - i) / w, u = u0 + i * step, v = v0 + j * step, z = G.height(u, v), path = G.along(u, v, side + 0.8).some((q) => Math.abs(q.z - z) < 1.5), at = Y.inYard(u, v);
    if (at) yard++; else if (!path) { out++; if (far.length < 6) far.push([u, v]); if (out > 400) break; }
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const x = u + a * step, y = v + b * step, q = G.height(x, y); if (Math.abs(q - z) > 0.8 || G.railAt(x, y, q, 0.6) || G.near(x, y, 1.7).some((t) => t.z - q < 3 && t.z - q > -1.5)) continue; push(i + a, j + b); }
  }
  assert.ok(yard > 4000, `planicies: ${yard}`); assert.ok(out < 60, `se sale por ${far.map((p) => p.map((x) => x.toFixed(0)))} (${out})`);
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
  const { forest, garden, inTree, trackPosts } = await import("../src/domain/isle.js"), G = isleOf(V), B = V.isle.walk.body, trees = [...forest(V), ...garden(V)];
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
      const q = a.q, p = [0, 1].map((i) => J.p[i] + (q.p[i] + q.s[i] * e * half - J.p[i]) * k); assert.ok(Math.abs(G.floorAt(...p, J.p[2]) - J.p[2]) < 0.05, `no es plano: ${name}`); assert.ok(e || !G.railAt(...p, J.p[2], 0.45), `una baranda en el paso: ${name}`);
    }
    // el terreno no se asoma por encima del descanso, ni un brazo se le mete a otro
    for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2, p = [J.p[0] + Math.cos(a) * 1.2, J.p[1] + Math.sin(a) * 1.2]; if (J.kind !== "ledge") assert.ok(G.height(...p) < J.p[2] + 0.12, `el suelo tapa ${name}: ${G.height(...p)}`); }
    for (const a of J.arms) for (const b of J.arms) if (a !== b) for (const e of [-1, 1]) for (let i = b.i; i !== b.stop; i += b.dir) { const r = b.t.rows[i].p, q = a.q; assert.ok(Math.hypot(q.p[0] + q.s[0] * e * half - r[0], q.p[1] + q.s[1] * e * half - r[1]) > half, `${a.t.id} se monta en ${b.t.id}: ${name}`); }
  }
  // y por todo sendero se sigue subiendo sin gradas imposibles
  for (const t of G.trails) for (let i = 1; i < t.rows.length; i++) { const a = t.rows[i - 1].p, b = t.rows[i].p; assert.ok(Math.abs(b[2] - a[2]) < 0.45, `${t.id} sube ${(b[2] - a[2]).toFixed(2)} en ${b.map((x) => x.toFixed(1))}`); }
});

test("el islote de la feria: el contorno del mapa es el de la isla, plano por dentro, y sus puentes llegan a la isla grande", async () => {
  const { readFileSync } = await import("node:fs"), { bridgeOf, forkOf } = await import("../src/game/feriaGates.js"), G = isleOf(V), Y = V.isle.islet;
  const world = JSON.parse(readFileSync(new URL("../src/world2d/manifest.json", import.meta.url))), O = world.attractions.find((a) => a.kind === "iriria"), ppm = world.meta.pxPerMeter, ring = world.feria[0].islet[0];
  assert.equal(ring.length, Y.ring.length * 2);
  Y.ring.forEach(([u, v], i) => assert.ok(Math.hypot((ring[i * 2] - O.x) / ppm - u, (ring[i * 2 + 1] - O.y) / ppm - v) < 0.3, `la punta ${i} del islote no es la del mapa`));
  for (const [u, v] of Y.ring) assert.ok(G.isletOut(u, v) < 0.01, `(${u}, ${v}) queda en la ladera`);
  for (const [u, v] of Y.trees.map((t) => t.slice(1))) assert.ok(G.isletOut(u, v) < -0.5);
  const trail = (id) => G.trails.find((q) => q.id === id), door = trail("paso").rows[0].p, meets = (...ids) => G.joints.some((J) => ids.every((id) => J.arms.some((a) => a.t.id === id)));
  assert.ok(G.isletOut(door[0], door[1]) < 0 && Math.abs(door[2] - Y.topM) < 0.15 && Math.abs(door[0] - (Y.at[0])) < 4, "se sale por el medio del islote");
  // la baranda del tablado se abre en las dos bocas del islote
  await import("./lib/viteish.mjs"); const { railRuns } = await import("../src/render/c2d/feriaDeck.js"), lot = world.attractions.find((a) => a.kind === "iriria");
  for (const m of world.feria[0].mouths) for (const run of railRuns(world.feria[0])) for (let i = 1; i < run.length; i++) for (let k = 0; k <= 10; k++) assert.ok(Math.hypot(run[i - 1][0] + (run[i][0] - run[i - 1][0]) * k / 10 - m.x, run[i - 1][1] + (run[i][1] - run[i - 1][1]) * k / 10 - m.y) > m.w / 2 - 0.5, "la baranda tapa una boca");
  // las barandas del tablado, del paso y del islote van en la misma línea: el último poste de cada una es el primero de la que sigue
  const ends = railRuns(world.feria[0]).flatMap((r) => [r[0], r.at(-1)]).map(([x, y]) => [(x - lot.x) / world.meta.pxPerMeter, (y - lot.y) / world.meta.pxPerMeter]);
  for (const [i, [u, m, from]] of Y.necks.entries()) for (const e of [-1, 1]) {
    assert.ok(ends.some(([a, b]) => Math.hypot(a - u - e * m, b - from) < 0.1), `la baranda del paso ${i} no calza con la del tablado`);
    assert.ok(Math.abs(Y.gaps[i][0] - u) < 0.01 && Math.abs(Y.gaps[i][2] - m) < 0.01, `la baranda del paso ${i} no calza con la del islote`);
  }
  assert.ok(Math.abs(Y.gaps.at(-1)[2] - V.isle.walk.halfM - V.isle.walk.fence.outM) < 0.01 && Math.abs(door[1] - Y.gaps.at(-1)[1]) < 0.01, "la salida al puente no calza con la baranda del islote");
  // el puente colgante es el único paso a la isla: ahí se juntan la puerta del islote y el muelle de la Tuca Loca, y del otro lado empieza el resto
  assert.ok(meets("paso", "muelle", "islote") && meets("islote", "manglar") && meets("manglar", "costa"));
  for (const t of G.trails) if (!["paso", "muelle", "islote"].includes(t.id)) for (const id of ["paso", "muelle"]) assert.ok(!meets(t.id, id), `${t.id} llega a ${id} sin pasar por el puente`);
  for (const [u, v] of Y.gaps.slice(2)) assert.ok(Math.hypot(u - door[0], v - door[1]) < 1.5 || Math.abs(u - Y.ring[2][0]) < 0.1, "otra abertura en la baranda");
  // LA SALIDA DE LA MONTAÑA RUSA: arriba del puente, a la rampa o al colgante, que pasa por debajo de la vía con campo para la cabeza
  const K = forkOf(V), t = G.trails.find((q) => q.id === "salida"), end = K.to.at(-1);
  assert.ok(bridgeOf(V).walk.some((p) => p[0] === K.at[0] && p[1] === K.at[1]), "el camino de siempre pasa por donde se escoge");
  assert.ok(G.along(end[0], end[1], 0.4).some((q) => q.q.trail === t && Math.abs(q.z - end[2]) < 0.1), "el puente recibe a quien lo escoge");
  for (const q of t.rows) for (const n of G.near(q.p[0], q.p[1], 2.8)) assert.ok(n.z - q.p[2] > 3.4, `la vía le pega al puente en ${q.p}`);
  for (const q of t.rows.slice(2)) assert.ok(!postHits(V, q.p[0], q.p[1], q.p[2]), `un pilote en medio del puente en ${q.p}`);
});

test("ninguna mata pisa el tablado ni le echa la copa encima, y todas llegan con el tronco y las raíces hasta el suelo", async () => {
  await import("./lib/viteish.mjs");
  const { forest } = await import("../src/domain/isle.js"), { SPECIES, planted } = await import("../src/render/c2d/isleFlora.js"), { readFileSync } = await import("node:fs"), G = isleOf(V);
  const world = JSON.parse(readFileSync(new URL("../src/world2d/manifest.json", import.meta.url))), O = world.attractions.find((a) => a.kind === "iriria"), ppm = world.meta.pxPerMeter;
  const decks = world.feria[0].polys.map((r) => Array.from({ length: r.length / 2 }, (_, i) => [(r[i * 2] - O.x) / ppm, (r[i * 2 + 1] - O.y) / ppm]));
  const on = (P, u, v) => { let q = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > v) !== (P[j][1] > v) && u < (P[j][0] - P[i][0]) * (v - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) q = !q; return q; };
  for (const t of forest(V)) {
    for (let a = 0; a < 8; a++) for (const k of [0, 1.1]) assert.ok(!decks.some((P) => on(P, t.o[0] + Math.cos(a * 0.785) * t.r * k, t.o[1] + Math.sin(a * 0.785) * t.r * k)), `${t.kind} sobre el tablado en ${t.o}`);
    const S = V.isle.trees[t.kind]; if (["tuft", "heliconia"].includes(S.form)) continue;
    // las puntas de abajo de cada palo: ninguna en el aire
    const ends = [], R = { C: [0, 0, 1e6], at: (_, f) => f(), line: (p) => ends.push(p[0], p.at(-1)), poly() {}, skin() {}, box() {}, ball() {}, dot() {}, glow() {} };
    planted(R, t.o, S, G.height); SPECIES[S.form](R, t.o, t.h, t.r, { ...S, ground: G.height }, t.a);
    assert.ok(ends.some((p) => Math.hypot(p[0] - t.o[0], p[1] - t.o[1]) < 0.01 && p[2] < G.height(p[0], p[1])), `el tronco de ${t.kind} no llega al suelo en ${t.o}`);
    if (S.form === "mangrove") for (const p of ends) if (p[2] < t.o[2] + 0.1 && Math.hypot(p[0] - t.o[0], p[1] - t.o[1]) > 0.1) assert.ok(p[2] < G.height(p[0], p[1]) - 0.1, `una raíz en el aire en ${p}`);
  }
});

test("ninguna piedra suelta queda atravesada en un sendero", () => {
  const V = FERIA.iriria.view3d, G = isleOf(V), I = V.isle;
  for (const [u, v, r] of I.stones) for (const t of G.trails) for (const q of t.rows) if (Math.abs(q.p[2] - G.height(u, v)) < 2) assert.ok(Math.hypot(q.p[0] - u, q.p[1] - v) > I.walk.halfM + r * 0.8, `la piedra de (${u}, ${v}) estorba en ${t.id}`);
});

test("nadie se mete en una baranda: por todo sendero, medio cuerpo antes ya no se pisa", () => {
  const G = isleOf(V), W = V.isle.walk, gap = 0.6; let seen = 0;
  for (const t of G.trails) for (const [i, q] of t.rows.entries()) {
    const hung = !q.pad && (q.kind === "ledge" || q.hung);
    for (const e of [-1, 1]) {
      const at = (x) => [q.p[0] + q.s[0] * e * x, q.p[1] + q.s[1] * e * x, q.p[2]]; if (hung ? G.jointAt(...at(1)) || G.along(...at(1), W.halfM).some((o) => o.q.trail !== t) : !G.rails(t).at(i, e) || !(G.rails(t).at(i + 1, e) || G.rails(t).at(i - 1, e))) continue;
      seen++; for (let x = q.w + W.fence.outM - gap + 0.12; x < q.w; x += 0.1) assert.ok(G.railAt(...at(x), gap), `${t.id} fila ${i}: a ${x.toFixed(2)} m del centro se mete en la baranda`);
    }
  }
  assert.ok(seen > 1000);
});

test("de la isla no se cae nadie: probando cada paso desde cada sendero, sólo se sale a una planicie", () => {
  const st = 0.25, W = I.walk, seen = new Set(), list = [], out = [], key = (i, j, z) => `${i},${j},${Math.round(z / 1.2)}`;
  const push = (i, j, z) => { const k = key(i, j, z); if (!seen.has(k)) { seen.add(k); list.push([i, j, z]); } };
  for (const t of G.trails) for (let n = 4; n < t.rows.length - 4; n += 8) { const q = t.rows[n], i = Math.round(q.p[0] / st), j = Math.round(q.p[1] / st); push(i, j, G.floorAt(i * st, j * st, q.p[2])); }
  const kept = (u, v, z) => G.along(u, v, W.tunnel.halfM + 0.35).some((q) => Math.abs(q.z - z) < 0.9) || G.yards().inYard(u, v) || G.onCove(u, v) || G.halls.some((H) => Math.abs(H.floorM - z) < 0.3) || G.joints.some((J) => Math.abs(J.p[2] - z) < 1.2 && Math.hypot(u - J.p[0], v - J.p[1]) < J.r + 0.4);
  for (let n = 0; n < list.length; n++) { const [i, j, z] = list[n]; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const u = (i + a) * st, v = (j + b) * st; if (!standsAt(u, v, z, 0.4, 0.6)) continue; const f = G.floorAt(u, v, z); if (Math.abs(f - z) > I.stepM) continue; if (!kept(u, v, f)) out.push([u, v, f]); push(i + a, j + b, f); } }
  assert.ok(list.length > 40000, `${list.length}`); assert.equal(out.length, 0, `se sale por ${out.slice(0, 5).map((p) => p.map((x) => x.toFixed(1)))}`);
});
test("ningún sendero queda abierto a una caída, y su piso llega a cada cueva del ancho de la boca", () => {
  const W = I.walk;
  for (const t of G.trails) t.rows.forEach((q, i) => {
    if (!q.pad && q.kind !== "tunnel" && q.kind !== "ledge" && !q.hung && t.look !== "hidden") for (const e of [-1, 1]) {
      const at = (x) => [q.p[0] + q.s[0] * e * x, q.p[1] + q.s[1] * e * x], x = q.w + W.fence.outM;
      if (!G.rails(t).at(i, e) && !G.yards().inYard(...at(x))) assert.ok(G.height(...at(x + 1.2)) > q.p[2] - 2.2 || G.onTrail(...at(x + 1.2), 0.4).length, `${t.id} fila ${i} queda sin baranda sobre una caída`);
    }
    if (q.kind === "tunnel") for (const n of [t.rows[i - 1], t.rows[i + 1]]) if (n && n.kind !== "tunnel" && !(t.look === "hidden" && n.kind === "ground")) assert.ok(n.w > W.tunnel.halfM - W.mouth.inM - 0.01, `${t.id} fila ${n.i}: ${n.w}`);
  });
});
