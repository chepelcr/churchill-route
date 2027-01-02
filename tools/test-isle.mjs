// LA ISLA DE LA MONTAÑA RUSA, sin navegador: senderos con baranda que no se tapan entre sí, animales que caminan sin saltar y que
// salen a su hora, y sonidos distintos de día y de noche.
import { trailLine } from "../src/domain/isleTrails.js";
import { mouths } from "../src/domain/isleMouths.js";
import { curtains, runVines } from "../src/domain/isleVines.js";
import { test } from "node:test";
import assert from "node:assert/strict";
import FERIA from "../src/render/c2d/feriaAssets.json" with { type: "json" };
import AUDIO from "../src/assets/audio.json" with { type: "json" };
import { crownAt, forest, isleOf, postHits, speakers, trackPosts, trunkAt } from "../src/domain/isle.js";
import { standsAt } from "../src/domain/isleFooting.js";
import { animalAt, fauna } from "../src/domain/isleFauna.js";
import { isleVoices } from "../src/game/isleSound.js";

const V = FERIA.iriria.view3d, I = V.isle, G = isleOf(V), voice = AUDIO.voices.isle;
test("todo sendero lleva baranda, y ninguna atraviesa otro sendero", () => {
  for (const t of G.trails) {
    const { list } = G.rails(t), open = t.rows.filter((q) => q.kind === "ground" && !q.pad).length;   // (el descanso de una unión trae la suya)
    // de cada lado, o hay baranda o se sale a una planicie
    const yard = (q, e) => G.yards().inYard(q.p[0] + q.s[0] * e * (q.w + I.walk.fence.outM), q.p[1] + q.s[1] * e * (q.w + I.walk.fence.outM));
    for (const e of [-1, 1]) { const m = list.filter((r) => r.e === e).reduce((s, r) => s + r.b - r.a + (r.endB ? 1 : 0), 0) + t.rows.filter((q) => q.kind === "ground" && yard(q, e)).length; if (open > 60) assert.ok(m > open * 0.8, `${t.id}: ${m} de ${open}`); }
    for (const r of list) { const q = t.rows[r.a], x = r.e * (q.w + I.walk.fence.outM), u = q.p[0] + q.s[0] * x, v = q.p[1] + q.s[1] * x; for (const { q: o, d } of G.along(u, v, I.walk.halfM)) assert.ok(o.trail === t || o.kind === "tunnel" || Math.abs(o.p[2] - q.p[2]) > 1.3, `${t.id} le cierra el paso a ${o.trail.id} en ${u.toFixed(1)}, ${v.toFixed(1)} (${d.toFixed(1)} m)`); }
    // toda baranda arranca y termina en un pilote
    for (const e of [-1, 1]) { const own = list.filter((r) => r.e === e); assert.equal(own.filter((r) => r.endA).length, own.filter((r) => r.endB).length, t.id); own.forEach((r, i) => assert.ok(r.endB || own[i + 1]?.a === r.b, t.id)); }
  }
});
test("el Churchill y el mirador alto terminan en balcones independientes, accesibles sin subir gradas", () => {
  const end = (id) => G.trails.find((t) => t.id === id).rows.at(-1);
  for (const id of ["tesoro", "alto"]) {
    const q = end(id);
    assert.equal(q.kind, "ledge");
    assert.ok(!q.pad && !q.well);
    assert.ok(G.along(q.p[0], q.p[1], 2).every(({ q: other, z }) => other.trail === q.trail || Math.abs(z - q.p[2]) > 3));
  }
  const [u, v, z] = end("tesoro").p, R = I.hollow.relic;
  assert.ok(Math.hypot(u - R.at[0], v - R.at[1]) < R.findM && Math.abs(z - R.zM) < 0.1);
  // y a cada unión se llega por algún sendero que no sea la escalera
  for (const J of G.joints) assert.ok(J.arms.some((x) => !x.t.well), `a (${J.p.map((x) => x.toFixed(0))}) sólo se llega por gradas`);
});

test("la baranda de una planicie se junta con la del sendero en un pilote, sin colitas, y adentro de una planicie no hay ninguna", () => {
  const Y = G.yards(), F = I.walk.fence, tips = Y.runs.filter((r) => r[0] !== r.at(-1)).flatMap((r) => [r[0], r.at(-1)]);
  for (const t of G.trails) for (const r of G.rails(t).list) for (const [i, P, end, d] of [[r.a, r.A, r.endA, 1], [r.b, r.B, r.endB, -1]]) {
    if (P || !end) continue;
    for (let k = 1; k < 4 && r.a + k < r.b; k++) { const q = t.rows[i + d * k], x = r.e * (q.w + F.outM), u = q.p[0] + q.s[0] * x, v = q.p[1] + q.s[1] * x, w = tips.find((p) => Math.abs(p[2] - q.p[2]) < 1 && Math.hypot(p[0] - u, p[1] - v) < 0.3); assert.ok(!w, `${t.id} fila ${i}: le sobran ${k / 2} m de baranda`); }
  }
  // toda punta de una planicie remata en la orilla de un sendero o de una unión
  for (const r of Y.runs) if (r[0] !== r.at(-1)) for (const p of [r[0], r.at(-1)]) assert.ok(r.tied && (G.along(p[0], p[1], 3).some(({ q, d }) => Math.abs(q.p[2] - p[2]) < 1.3 && d < q.w + 0.9) || G.joints.some((J) => Math.hypot(J.p[0] - p[0], J.p[1] - p[1]) < J.r + 0.3)), `suelta en ${p.map((x) => x.toFixed(1))}`);
  // el corralito que hubo: un montículo entre senderos, junto al puente colgante
  for (const [u, v] of [[-43, 84], [-41, 84], [-41, 86]]) assert.ok(Y.inYard(u, v), `(${u}, ${v}) quedó encerrado`);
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
  assert.ok(yard > 2400, `planicies: ${yard}`); assert.ok(out < 60, `se sale por ${far.map((p) => p.map((x) => x.toFixed(0)))} (${out})`);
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
  const { BASE_M, postAt, trackPosts } = await import("../src/domain/isle.js"), G = isleOf(V), P = trackPosts(V), st = G.T.L / G.T.N, inDeck = (v) => v < V.coaster.deckV;
  for (const { feet, top } of P) for (const [u, v, z, rail] of feet) assert.ok(rail || inDeck(v) || G.height(u, v) > V.isle.landM - 0.71 && Math.abs(z - BASE_M.upM - G.height(u, v)) < 1e-6, `en el agua: ${u.toFixed(1)}, ${v.toFixed(1)}`);
  assert.ok(P.filter((p) => p.loop).every((p) => p.feet.length === 2), "el loop en sus cuatro patas");
  // ningún tramo queda en el aire demasiado largo
  let last = null; for (const p of P.filter((q) => !q.loop)) { if (last) { let m = 0; for (let i = last.i; i < p.i; i++) if (!G.inside[i] && !G.T.rows[i].loop) m += st; assert.ok(m < 20, `${m.toFixed(0)} m sin pilote en ${G.T.rows[(last.i + p.i) >> 1].p.map((x) => x.toFixed(0))}`); } last = p; }
  const q = P.find((p) => !p.loop && p.feet.length === 2 && !inDeck(p.top[1])), f = q.feet[0], z = G.height(f[0], f[1]);
  assert.ok(postAt(V, f[0], f[1], z, 0.36)); for (const t of G.trails) for (const r of t.rows) if (r.kind !== "tunnel") assert.ok(!postAt(V, r.p[0], r.p[1], r.p[2], 0.36), `un pilote en ${t.id} ${r.p.map((x) => x.toFixed(1))}`);
});
// lo que se DIBUJA: cada pata arranca adentro de su dado y le sale por la tapa, nunca por un lado
test("cada pata de la montaña rusa se para sobre su dado", async () => {
  await import("./lib/viteish.mjs"); const off = (a, b, p) => { const e = b.map((x, j) => x - a[j]), k = e.reduce((m, x, j) => m + x * (p[j] - a[j]), 0) / e.reduce((m, x) => m + x * x, 0); return Math.hypot(...a.map((x, j) => x + e[j] * k - p[j])); };
  const { trackWork } = await import("../src/render/c2d/iriria.js"), { trackPosts } = await import("../src/domain/isle.js"), ink = V.inks.stem, legs = [], bases = [], nil = () => {};
  trackWork({ shadow: true, at: (h, f) => f(), glow: nil, line: (pts, w, i) => { if (i === ink && pts.length === 2) legs.push({ pts, w }); }, box: (x, y, z0, z1, w, d, i) => { if (i === ink) bases.push({ x, y, z0, z1, half: w / 2 }); } }, V, isleOf(V).T);
  // (las que bajan en un poste de la baranda del tablado no llevan dado: `tools/test-feria-posts.mjs`)
  const feet = trackPosts(V).flatMap(({ top, feet }) => feet.filter((f) => !f[3]).map((f) => ({ top, f }))); assert.equal(bases.length, feet.length); let n = 0;
  for (const { top, f } of feet) {
    const q = legs.find(({ pts: [a, b] }) => b === top && off(a, b, f) < 1e-6), B = bases.find((b) => Math.hypot(b.x - f[0], b.y - f[1]) < 1e-9 && Math.abs(b.z1 - f[2]) < 1e-9);
    assert.ok(q && B, `sin pata o sin dado en ${f.map((x) => x.toFixed(1))}`); const [a, b] = q.pts, l = Math.hypot(...b.map((x, j) => x - a[j])), rise = (b[2] - a[2]) / l;
    assert.ok(a[2] < B.z1 && a[2] > B.z0 && Math.hypot(a[0] - B.x, a[1] - B.y) < B.half, "la pata no nace adentro del dado");
    assert.ok(q.w / 2 / rise < B.half, `la pata de ${f.map((x) => x.toFixed(1))} le sale por un lado al dado`); n++;
  }
  assert.ok(n > 200);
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
  const post = trackPosts(V).find((p) => p.top[2] - p.feet[0]?.[2] > 5), f = post.feet[0]; assert.ok(postHits(V, f[0] + 0.5, f[1], f[2]), "el pilote no se atraviesa");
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
  const { crownAt, forest } = await import("../src/domain/isle.js"), { SPECIES, leaning, planted } = await import("../src/render/c2d/isleFlora.js"), { readFileSync } = await import("node:fs"), G = isleOf(V);
  const world = JSON.parse(readFileSync(new URL("../src/world2d/manifest.json", import.meta.url))), O = world.attractions.find((a) => a.kind === "iriria"), ppm = world.meta.pxPerMeter;
  const decks = world.feria[0].polys.map((r) => Array.from({ length: r.length / 2 }, (_, i) => [(r[i * 2] - O.x) / ppm, (r[i * 2 + 1] - O.y) / ppm]));
  const on = (P, u, v) => { let q = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > v) !== (P[j][1] > v) && u < (P[j][0] - P[i][0]) * (v - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) q = !q; return q; };
  for (const t of forest(V)) {
    for (let a = 0; a < 8; a++) for (const k of [0, 1.1]) assert.ok(!decks.some((P) => on(P, t.o[0] + Math.cos(a * 0.785) * t.r * k, t.o[1] + Math.sin(a * 0.785) * t.r * k)), `${t.kind} sobre el tablado en ${t.o}`);
    const S = V.isle.trees[t.kind]; if (["tuft", "heliconia"].includes(S.form)) continue;
    // las puntas de abajo de cada palo: ninguna en el aire
    const ends = [], R = { C: [0, 0, 1e6], at: (_, f) => f(), line: (p) => ends.push(p[0], p.at(-1)), poly() {}, skin() {}, box() {}, ball() {}, dot() {}, glow() {} };
    planted(R, t.o, S, G.height, t); SPECIES[S.form](leaning(R, t), t.o, t.h, t.r, { ...S, ground: G.height }, t.a);
    assert.ok(ends.some((p) => Math.hypot(p[0] - t.o[0] + (t.lean?.[0] || 0), p[1] - t.o[1] + (t.lean?.[1] || 0)) < 0.01 && p[2] < G.height(p[0], p[1])), `el tronco de ${t.kind} no llega al suelo en ${t.o}`);
    if (S.form === "mangrove") for (const p of ends) if (p[2] < t.o[2] + 0.1 && Math.hypot(p[0] - t.o[0], p[1] - t.o[1]) > 0.1) assert.ok(p[2] < G.height(p[0], p[1]) - 0.1, `una raíz en el aire en ${p}`);
    // en una ladera el tronco nace inclinado, no crece: la copa queda por fuera del cerro y el árbol, del alto de siempre
    assert.ok((t.up || 0) <= V.isle.forest.liftM + 0.11, `${t.kind} muy alto en ${t.o}`); if (S.wades || t.o[2] < V.isle.islet.topM && G.isletOut(t.o[0], t.o[1]) < 1) continue;
    for (const e of [0.6, 1]) for (let i = 0; i <= 24; i++) if (crownAt(S, t, t.o[2] + t.h * i / 24 + 1e-6) >= t.r * e * 0.98) { for (let a = 0; a < 8; a++) assert.ok(G.height(t.o[0] + Math.cos(a * Math.PI / 4) * t.r * e, t.o[1] + Math.sin(a * Math.PI / 4) * t.r * e) < t.o[2] + t.h * i / 24 + 0.5, `la copa de ${t.kind} metida en el cerro en ${t.o}`); break; }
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

/** La isla entera como puntos, con sus dos mitades: lo de afuera y lo de adentro. */
let solid = null;
async function solidIsle() {
  await import("./lib/viteish.mjs"); if (solid) return solid;
  const { cloud } = await import("./lib/solidRig.mjs"), { coaster } = await import("../src/render/c2d/iriria.js"), G = isleOf(V), cell = new Set(), key = (u, v) => Math.floor(u / 4) * 1000 + Math.floor(v / 4);
  for (const q of [...G.trails.flatMap((t) => t.rows), ...G.T.rows]) for (const a of [-4, 0, 4]) for (const b of [-4, 0, 4]) cell.add(key(q.p[0] + a, q.p[1] + b));
  return (solid = cloud((R) => { for (const part of ["still", "inside"]) coaster(R, { rM: 6, t: 0, ph: 0, V, part }); }, 0.25, (p, m) => m < 4 && !cell.has(key(p[0], p[1]))));
}
test("por todo sendero y todo túnel cabe el más alto con afro y gorro: ni travesaños, ni peña, ni oro, ni montaña encima de las gradas", async () => {
  const G = isleOf(V), pts = await solidIsle(), cell = new Map(), key = (u, v) => Math.floor(u / 2) * 1000 + Math.floor(v / 2), hits = new Map();
  for (const t of G.trails) t.rows.forEach((q, i) => {
    // la cortina de lianas de la entrada escondida se atraviesa, y en una punta que no sigue hay una baranda
    if (t.look === "hidden" && i < 12 || i < 3 || i > t.rows.length - 4) return;
    for (const a of [-2, 0, 2]) for (const b of [-2, 0, 2]) { const k = key(q.p[0] + a, q.p[1] + b); (cell.get(k) || cell.set(k, new Set()).get(k)).add(q); }
  });
  for (const [u, v, z, tag] of pts) for (const q of cell.get(key(u, v)) || []) {
    const a = u - q.p[0], b = v - q.p[1], h = z - q.p[2]; if (h < 0.85 || h > I.walk.body.hatM || Math.abs(a * q.f[0] + b * q.f[1]) > 0.3 || Math.abs(a * q.s[0] + b * q.s[1]) > 0.8) continue;
    hits.set(`${q.trail.id} ${q.i} (${q.kind}) ${tag}`, h.toFixed(1));
  }
  assert.equal(hits.size, 0, [...hits].slice(0, 20).map((x) => x.join(": ")).join("\n"));
});
test("los pilotes llegan al suelo y ninguno atraviesa el rótulo de la gruta", async () => {
  await import("./lib/viteish.mjs");
  const { cloud } = await import("./lib/solidRig.mjs"), { trailsOf } = await import("../src/render/c2d/isleTrails.js");
  const { signsOf } = await import("../src/domain/isle.js");
  const sign = signsOf(V).find((s) => s.lines.join(" ") === "GRUTA DE LA CASCADA");
  let feet = 0;
  cloud((R) => {
    R.line = (points, w) => {
      const [u, v, z] = points[0], [x, y, top] = points.at(-1);
      if (points.length !== 2 || Math.hypot(x - u, y - v) > 0.01 || top <= z) return;
      if (w === I.walk.fence.postM * 1.25) {
        feet++;
        assert.ok(z <= G.height(u, v), `pilote flotante en ${u}, ${v}`);
      }
      const a = u - sign.p[0], b = v - sign.p[1];
      if (top < sign.p[2] + 1.2 || z > sign.p[2] + 1.95 || Math.abs(a * sign.f[0] + b * sign.f[1]) > 1.45) return;
      assert.ok(Math.abs(a * sign.s[0] + b * sign.s[1]) > 0.65, `poste frente a la gruta en ${u}, ${v}`);
    };
    trailsOf(R, V);
  }, 1, () => true);
  assert.ok(feet > 0);
});

test("en los cruces exteriores caben el gorro y el espesor del tablado o de las traviesas", () => {
  const { body } = I.walk;
  let crossings = 0;
  for (const t of G.trails) for (const q of t.rows) {
    if (q.well || q.kind === "ledge" || q.kind === "tunnel") continue;
    const [u, v, z] = q.p;
    for (const r of G.along(u, v, 2.4)) {
      if (r.q.kind === "tunnel" || r.q.well || r.z - z <= 1 || r.q.trail === t && Math.abs(r.q.i - q.i) < 18) continue;
      crossings++;
      assert.ok(r.z - z - 0.13 >= body.hatM, `${t.id} debajo de ${r.q.trail.id} en ${q.p}`);
    }
    for (const r of G.near(u, v, 2.05)) {
      const h = G.T.rows[r.i].p[2] - z;
      if (h > 0 && !G.inside[r.i]) assert.ok(h - 0.5 >= body.hatM, `vía sobre ${t.id} en ${q.p}`);
    }
  }
  assert.ok(crossings > 0);
});

test("al tren no se le mete nada en el paso: ni las jícaras de luz, ni pilotes, ni travesaños", async () => {
  const { inTrain, podsOf } = await import("../src/domain/isle.js"), G = isleOf(V), bad = []; let n = 0;
  for (const [u, v, z, tag] of await solidIsle()) if (/tubo|cara/.test(tag) && G.near(u, v, 2).length && inTrain(V, [u, v, z], null, -0.15)) { n++; const near = G.near(u, v, 3).sort((a, b) => a.d - b.d)[0]; if (v > V.coaster.deckV) bad.push(`${tag} en ${[u, v, z].map((x) => x.toFixed(1))} (fila ${near.i})`); }
  assert.equal(bad.length, 0, [...new Set(bad)].slice(0, 12).join("\n")); assert.ok(podsOf(V).length > 5, "se quedó sin jícaras");
});
test("el oro va asentado en la peña: la orilla de cada disco queda afuera y pegada a ella", async () => {
  await import("./lib/viteish.mjs"); const { goldOf, shellOf } = await import("../src/render/c2d/isleCave.js"), H = I.hollow, shell = shellOf(V, H), W = I.walk.tunnel; let wall = 0, tube = 0;
  for (const g of goldOf(V)) {
    if (g.what !== "disco" || g.k === H.sun.k) continue; const s = Math.abs(g.n[2]) > 0.8 ? [1, 0, 0] : [-g.n[1], g.n[0], 0], l = Math.hypot(...s), a = s.map((x) => x / l), b = [g.n[1] * a[2] - g.n[2] * a[1], g.n[2] * a[0] - g.n[0] * a[2], g.n[0] * a[1] - g.n[1] * a[0]];
    const rim = Array.from({ length: 12 }, (_, i) => g.p.map((x, k) => x + (a[k] * Math.cos(i * Math.PI / 6) + b[k] * Math.sin(i * Math.PI / 6)) * g.k));
    if (Math.hypot((g.p[0] - H.at[0]) / H.rM[0], (g.p[1] - H.at[1]) / H.rM[1]) < 1 && G.hallAt(...g.p)) {
      wall++; for (const p of rim) { const q = shell.at(Math.atan2((p[1] - H.at[1]) / H.rM[1], (p[0] - H.at[0]) / H.rM[0]), Math.max(0, p[2] - H.floorM + 0.1)); if (p[2] - H.floorM > H.wallM - 1) continue; const d = p.reduce((m, x, k) => m + (x - q.p[k]) * q.n[k], 0); assert.ok(d > -0.12 && d < 1.3, `un disco ${d < 0 ? "metido en" : "lejos de"} la pared (${d.toFixed(2)}) en ${g.p.map((x) => x.toFixed(0))}`); }
      continue;
    }
    const near = G.along(g.p[0], g.p[1], W.halfM + 0.5).filter(({ q }) => q.kind === "tunnel" && g.p[2] > q.p[2] && g.p[2] < q.p[2] + W.heightM).sort((x, y) => x.d - y.d)[0]; if (!near) continue; tube++;
    for (const p of rim) { const { q } = near, x = (p[0] - q.p[0]) * q.s[0] + (p[1] - q.p[1]) * q.s[1], e = Math.hypot(x / W.halfM, (p[2] - q.p[2]) / W.heightM); assert.ok(e < 1.03 && e > 0.6, `un disco metido en el túnel de ${q.trail.id} (${e.toFixed(2)})`); }
  }
  assert.ok(wall > 5 && tube > 5, `${wall} en la pared, ${tube} en los túneles`);
});
test("adentro de un túnel ni los hombros ni el pelo se meten en la peña", async () => {
  const { inRock, TUNNEL_M } = await import("../src/domain/isleFooting.js"), B = I.walk.body, W = I.walk.tunnel; let n = 0;
  assert.ok(TUNNEL_M > 0.8, `queda poco paso: ${TUNNEL_M}`);
  for (const t of G.trails) t.rows.forEach((q, i) => {
    if (q.kind !== "tunnel" || G.hallAt(q.p[0], q.p[1], q.p[2] + 0.5)) return; assert.ok(!inRock(q.p[0], q.p[1], q.p[2]), `tapado en ${t.id} ${i}`); n++;
    for (const h of [B.headFromM, B.topM]) assert.ok(Math.hypot((TUNNEL_M + B.headM) / W.halfM, h / W.heightM) < 1.001);
    if (t.rows[i - 4]?.kind === "tunnel" && t.rows[i + 4]?.kind === "tunnel") for (const e of [-1, 1]) { const x = (TUNNEL_M + 0.5) * e, u = q.p[0] + q.s[0] * x, v = q.p[1] + q.s[1] * x; if (!G.along(u, v, TUNNEL_M + 0.3).length) assert.ok(inRock(u, v, q.p[2]), `se entra en la peña en ${t.id} ${i}`); }
  });
  assert.ok(n > 100);
});
test("la isla está cerrada con senderos: de cualquiera se llega caminando a todos los demás, y ninguna punta queda suelta", async () => {
  const { standsAt } = await import("../src/domain/isleFooting.js"), G = isleOf(V), st = 0.4, seen = new Set(), key = (i, j, z) => `${i},${j},${Math.round(z / 1.5)}`;
  const from = G.trails.find((t) => t.id === "salida").rows.at(-1).p, list = [[Math.round(from[0] / st), Math.round(from[1] / st), from[2]]], near = new Set();
  for (let k = 0; k < list.length; k++) {
    const [i, j, z] = list[k]; near.add(`${Math.round(i * st)},${Math.round(j * st)},${Math.round(z)}`);
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const u = (i + a) * st, v = (j + b) * st; if (!standsAt(u, v, z, 0.45, 0.6, true)) continue;   // (con los portones de salida abiertos)
      const h = G.floorAt(u, v, z), c = key(i + a, j + b, h); if (Math.abs(h - z) > 0.6 || seen.has(c)) continue; seen.add(c); list.push([i + a, j + b, h]);
    }
  }
  const at = ([u, v, z]) => [-1, 0, 1].some((a) => [-1, 0, 1].some((b) => [-1, 0, 1].some((c) => near.has(`${Math.round(u) + a},${Math.round(v) + b},${Math.round(z) + c}`))));
  for (const t of G.trails) { const lost = t.rows.filter((q) => !at(q.p)); assert.equal(lost.length, 0, `no se llega a ${t.id} ${lost[0]?.i}`); }
  // una punta termina en otro sendero, en una planicie o en una estación
  const Y = G.yards(), gates = ["paso", "muelle", "salida", "estacion", "tesoro"];
  for (const t of G.trails) for (const i of [0, t.rows.length - 1]) { const p = t.rows[i].p; assert.ok(i === 0 && gates.includes(t.id) || G.hallAt(...p) || Y.inYard(p[0], p[1]) || G.joints.some((J) => J.arms.some((a) => a.t === t && a.i === i)), `${t.id} termina en nada (${p.map((x) => x.toFixed(1))})`); }
  assert.ok(list.length * st * st > 4800, `se camina poco: ${(list.length * st * st).toFixed(0)} m²`);
});

test("desde el sendero de la casa se llega a la fogata y la arena de la lagunita sin entrar a la casa", async () => {
  const { inHouse } = await import("../src/domain/isleHouse.js"), { pondOut } = await import("../src/domain/islePond.js");
  const [u0, v0, z0] = G.trails.find((t) => t.id === "casa").rows.at(-1).p;
  const seen = new Set(), list = [[0, 0, z0]], step = 0.25;
  let fire = Infinity, pond = Infinity;
  for (const [i, j, z] of list) {
    const u = u0 + step * i, v = v0 + step * j;
    fire = Math.min(fire, Math.hypot(u - I.campfire.at[0], v - I.campfire.at[1]));
    if (z >= I.spring.zM) pond = Math.min(pond, pondOut(I.spring, u, v));
    if (fire < I.campfire.logsM && pond < I.spring.bankM + 0.4) break;
    for (const [a, b] of [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]]) {
      const x = u0 + a * step, y = v0 + b * step, k = a * 1000 + b;
      if (seen.has(k) || Math.hypot(a, b) * step > 26 || inHouse(x, y)) continue;
      const h = G.floorAt(x, y, z);
      if (Math.abs(h - z) > I.stepM || !standsAt(x, y, z, 0.45, 0.6)) continue;
      seen.add(k); list.push([a, b, h]);
    }
  }
  assert.ok(fire < I.campfire.logsM, `a ${fire} m del fuego`);
  assert.ok(pond >= 0 && pond < I.spring.bankM + 0.4, `a ${pond} m del agua`);
});

test("el gálibo incluye el afro, el gorro de Navidad y el marco de la puerta", async () => {
  const { normalizeAvatar, DEFAULT_AVATAR, carveAvatar, TUNING, statureOf } = await import("../src/avatar/index.js");
  const { dressForVilla } = await import("../src/avatar/holiday.js");
  const base = normalizeAvatar({ ...DEFAULT_AVATAR, height: 2, weight: 2, hair: { style: "afro", color: "#222222" } });
  const look = dressForVilla(base, { hat: "santa" }), model = carveAvatar(look);
  const height = TUNING.gait.scale.walkTopM * statureOf(look) * model.tall / model.crown;
  assert.ok(height > I.walk.body.topM && height + 0.1 < I.walk.body.hatM, `con gorro mide ${height} m`);
  assert.ok(I.house.doorM[1] - 0.25 - 0.06 >= I.walk.body.hatM);
});

test("a la casa de la cumbre se entra de pie, y adentro nadie mete la cabeza en el techo", async () => {
  const { HOUSE: H, coneR, doorOpen, houseBlocks, houseRoof } = await import("../src/domain/isleHouse.js"), B = I.walk.body, a = H.doorDeg * Math.PI / 180;
  const at = (out, off = 0) => [H.at[0] + Math.cos(a) * out - Math.sin(a) * off, H.at[1] + Math.sin(a) * out + Math.cos(a) * off];
  assert.ok(H.doorM[1] > B.hatM + 0.3, `la puerta mide ${H.doorM[1]} m y la persona más alta ${B.hatM}`);
  assert.ok(H.doorM[0] / 2 > B.headM + 0.3, "no cabe la cabeza a lo ancho");
  let z = G.height(...at(8.4));   // (del patio de la fogata para adentro)
  for (let r = 8.4; r > 1.8; r -= 0.2) { z = G.floorAt(...at(r), z); assert.ok(standsAt(...at(r), z, 0.4, 0.45), `no se pasa a ${r.toFixed(1)} m del centro`); }
  assert.ok(Math.abs(z - H.floorM) < 0.1);
  // por la pared no se entra, y donde se para alguien el techo le queda encima
  assert.ok(!standsAt(...at(-H.rM + 0.2), H.floorM, 0.4, 0.45));
  for (let r = 0; r < H.rM; r += 0.2) for (let k = 1; k < 12; k++) { const p = [H.at[0] + r * Math.cos(a + k / 12 * 6.283), H.at[1] + r * Math.sin(a + k / 12 * 6.283)]; if (standsAt(...p, H.floorM, 0.4, 0.45)) assert.ok(houseRoof(...p) > B.hatM, `el techo a ${r}`); }
  assert.ok(coneR(0) > coneR(3)); assert.equal(doorOpen(...at(12)), 0); assert.equal(doorOpen(...at(H.rM)), 1);
  assert.ok(houseBlocks(...at(-H.rM + 0.5), 1.5) && !houseBlocks(...at(H.rM - 0.6), 1.5));
});

test("de la laguna se sube a la casa por la gruta de la cascada: cada paso se puede dar, y se sale por la puerta", async () => {
  const { HOUSE: H, WELL, wellGap } = await import("../src/domain/isleHouse.js"), t = G.trails.find((q) => q.id === "cascada"), n = t.rows.length; let z = t.rows[0].p[2], grotto = 0, forest = 0;
  for (let i = 0; i < n; i++) for (let k = 0; k < 1; k += 0.25) {
    const a = t.rows[i].p, b = (t.rows[i + 1] || t.rows[i]).p, u = a[0] + (b[0] - a[0]) * k, v = a[1] + (b[1] - a[1]) * k, f = G.floorAt(u, v, z);
    assert.ok(Math.abs(f - z) < I.stepM && standsAt(u, v, z, 0.4, 0.5), `no se pasa en la fila ${i} (${[u, v, f].map((x) => x.toFixed(1))})`); z = f;
    const hall = G.hallAt(u, v, z + 0.5); if (hall === I.grotto) grotto++; if (hall === I.woods) forest++;
  }
  assert.ok(grotto > 30 && forest > 100, `${grotto} ${forest}`); assert.ok(Math.abs(z - H.floorM) < 0.1);
  // desde el piso no se cae nadie al hueco, y de la última grada se llega a la puerta
  for (let i = 0; i < 720; i++) { const a = i / 720 * 6.283, p = [WELL.at[0] + Math.cos(a) * 2, WELL.at[1] + Math.sin(a) * 2], gap = wellGap(...p); if (gap?.a > 60) assert.ok(!standsAt(...p, H.floorM + 0.06, 0.4, 0.5) || H.floorM - G.floorAt(...p, H.floorM + 0.06) > I.stepM, `se cae a ${(a * 57.3).toFixed(0)}°`); }
  const seen = new Set(), key = (i, j) => `${i},${j}`, st = 0.2, list = [t.rows.at(-1).p.slice(0, 2).map((x) => Math.round(x / st))], d = H.doorDeg * Math.PI / 180, out = [H.at[0] + Math.cos(d) * (H.rM + 1), H.at[1] + Math.sin(d) * (H.rM + 1)]; let left = false;
  for (let q = 0; q < list.length && !left; q++) for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const i = list[q][0] + a, j = list[q][1] + b, u = i * st, v = j * st; if (seen.has(key(i, j)) || Math.hypot(u - H.at[0], v - H.at[1]) > 10 || !standsAt(u, v, H.floorM + 0.06, 0.4, 0.5)) continue; seen.add(key(i, j)); list.push([i, j]); left ||= Math.hypot(u - out[0], v - out[1]) < 0.5; }
  assert.ok(left, "de la escalera no se llega a la puerta");
});

test("la versión liviana de lejos no pierde caras: sin huecos en el terreno", async () => {
  const { lighter } = await import("../src/render/three/geometry.js"), n = 160, P = [], at = (i, j) => [i, Math.sin(i * 0.3) + Math.cos(j * 0.2), j];
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) P.push(...at(i, j), ...at(i + 1, j), ...at(i + 1, j + 1), ...at(i, j), ...at(i + 1, j + 1), ...at(i, j + 1));
  const N = new Float32Array(P.length).fill(1), out = lighter(new Float32Array(P), N, N, 0.5);
  assert.equal(out.positions.length, P.length);
});

test("un cuadro de terreno entero y el de al lado liviano calzan: la orilla no se mueve", async () => {
  const { Faces, sectors } = await import("../src/render/three/geometry.js"), f = new Faces(), at = (i, j) => [i * 0.9, Math.sin(i * 0.7) + Math.cos(j * 0.5), j * 0.9], up = [0, 1, 0];
  for (let j = 0; j < 60; j++) for (let i = 0; i < 60; i++) { f.triangle(at(i, j), at(i + 1, j + 1), at(i + 1, j), "#808080", [up, up, up]); f.triangle(at(i, j), at(i, j + 1), at(i + 1, j + 1), "#808080", [up, up, up]); }
  const spots = (P) => { const out = new Set(); for (let k = 0; k < P.length; k += 3) out.add([P[k], P[k + 1], P[k + 2]].map((x) => x.toFixed(2)).join()); return out; }, S = sectors([{ near: f, lots: f }], { sectorM: 27, cells: [2, 4] });
  const points = (s, level) => { const out = []; for (const c of s.levels[level].flat()) { const p = c.positions ?? c.p, ix = c.index ?? c.i; if (ix) for (const k of ix) out.push(p[k * 3], p[k * 3 + 1], p[k * 3 + 2]); else out.push(...p); } return spots(out); };
  const whole = S.map((s) => points(s, 0));
  S.forEach((s, a) => S.forEach((_, b) => { if (a === b) return; const light = points(s, 2); for (const p of whole[a]) if (whole[b].has(p)) assert.ok(light.has(p), `se movió ${p}`); }));
});

test("las lianas se apartan cuando alguien pasa, vuelven a su lugar y no se estiran", () => {
  const C = curtains(V); assert.ok(C.length >= 2, `cortinas: ${C.length}`);
  for (const c of C) {
    const at = () => c.ropes.map((r) => r.P.map((p) => [...p])), go = (from, to, bodies) => { for (let t = from; t < to; t += 1 / 60) runVines(V, c, t, bodies); }, far = (a, b) => Math.max(...a.flatMap((r, i) => r.map((p, k) => Math.hypot(...p.map((x, e) => x - b[i][k][e])))));
    go(0, 6, []); const still = at();
    // pasa caminando, de afuera hacia adentro
    const M = mouths(V).find((q) => q.o === c.at); let most = 0; for (let k = 0; k < 40; k++) { go(6 + k * 0.1, 6.1 + k * 0.1, [M.spot(0, 0, -2 + k * 0.14)]); most = Math.max(most, far(still, at())); }
    assert.ok(most > 0.2, `nadie las mueve: ${most}`);
    for (const r of c.ropes) for (let k = 1; k < r.P.length; k++) { const l = Math.hypot(...r.P[k].map((x, e) => x - r.P[k - 1][e])); assert.ok(l < r.seg * 1.25, `una liana se estira: ${l} de ${r.seg}`); }
    go(10, 24, []); assert.ok(far(still, at()) < 0.35, `no vuelven a su lugar: ${far(still, at())}`);
  }
});

test("ningún árbol se mete en los pilotes de la montaña rusa, y los altos de al lado nacen en ángulo", () => {
  const legs = trackPosts(V).flatMap(({ top, feet }) => feet.filter(Boolean).map((foot) => [top, foot])); let beside = 0;
  for (const q of forest(V)) {
    const S = V.isle.trees[q.kind]; if (q.o[2] === V.isle.islet.topM - 0.15) continue;
    for (const [top, foot] of legs) for (let i = 0; i <= 40; i++) {
      const p = foot.map((a, j) => a + (top[j] - a) * i / 40), t = trunkAt(q, p[2]); if (p[2] < q.o[2] - (q.up || 0) || p[2] > q.o[2] + q.h) continue;
      const c = crownAt(S, q, p[2]); assert.ok(!c || Math.hypot(p[0] - q.o[0], p[1] - q.o[1]) > c, `${q.kind} en ${q.o.map((x) => x.toFixed(1))} mete la copa en un pilote`);
      assert.ok(S.trunkM <= 0.12 || Math.hypot(p[0] - t[0], p[1] - t[1]) > S.trunkM / 2 + 0.1, `${q.kind} en ${q.o.map((x) => x.toFixed(1))} se para en un pilote`);
    }
    if (q.lean && q.h > 4) beside++;
  }
  assert.ok(beside > 100, `árboles en ángulo: ${beside}`);
});

test("el suelo no se le monta a ninguna tabla: ni en los senderos ni en las uniones", () => {
  const F = V.isle.walk.fence, bad = []; G.yards();
  for (const t of G.trails) { if (t.look === "stone") continue; for (const q of t.rows) {
    if (q.kind === "tunnel" || q.kind === "ledge" || (q.kind === "ground" && G.soil(t)[q.i])) continue; const h = q.w + F.outM + F.postM / 2 + F.overM;
    // (arriba del arco de una boca el cerro sigue, y ése no cuenta: ahí el hueco se recorta)
    if ([-6, -4, -2, 0, 2, 4, 6].some((d) => t.rows[q.i + d]?.kind === "tunnel")) continue;
    for (let x = -1; x <= 1; x += 0.25) { const g = G.height(q.p[0] + q.s[0] * h * x, q.p[1] + q.s[1] * h * x) - q.p[2]; if (g > 0) { bad.push(`${t.id} ${q.i}: ${g.toFixed(2)}`); break; } }
  } }
  assert.deepEqual(bad, []);
});

test("ningún sendero de la isla queda sin ambiente, ni detrás de la montaña", () => {
  let far = 0;
  const mem = { dj: 0 };
  for (const trail of isleOf(V).trails) for (const { p } of trail.rows) {
    if (Math.hypot(p[0], p[1]) > 118) far++;
    const r = isleVoices(p, 0, 10, mem);
    assert.ok(r.list.some(q => q.level > 0.12), trail.id + " " + p);
  }
  assert.ok(far > 0);
});

test("por los portones de salida de la montaña rusa y de la Tuca Loca se sale, y no se entra", async () => {
  const { standsAt } = await import("../src/domain/isleFooting.js"), { exitGates, exitOpen } = await import("../src/domain/isleExits.js");
  assert.deepEqual(exitGates().map((g) => g.id).sort(), ["muelle", "salida"]);
  for (const g of exitGates()) {
    for (let e = -1.1; e <= 1.1; e += 0.1) assert.ok(!standsAt(g.p[0] - g.n[1] * e, g.p[1] + g.n[0] * e, g.p[2], 0.4, 0.45), `${g.id}: se cuela a ${e.toFixed(1)} m del centro`);
    for (let d = -3; d <= 2; d += 0.2) assert.ok(standsAt(g.p[0] + g.n[0] * d, g.p[1] + g.n[1] * d, g.p[2], 0.4, 0.45, true), `${g.id}: no se sale (${d.toFixed(1)})`);
    const at = (d) => [[g.p[0] + g.n[0] * d, g.p[1] + g.n[1] * d, g.p[2]]];
    assert.equal(exitOpen(g, at(-1.5)), 1); assert.equal(exitOpen(g, at(0.8)), 1); assert.equal(exitOpen(g, at(2.2)), 0); assert.equal(exitOpen(g, []), 0);
  }
});

test("los salvaescaleras llegan a piso firme y libran las gradas, la losa, el tren y el teleférico", async () => {
  await import("./lib/viteish.mjs");
  const { cutter } = await import("../src/render/c2d/isleTrails.js");
  const { LIFTS, STAIRS, liftProgress } = await import("../src/domain/stairLifts.js");
  const { WELL, WELL_END, wellGap } = await import("../src/domain/isleHouse.js");
  const sky = cutter(V, "land"), roof = cutter(V, "room");
  for (const L of LIFTS) {
    for (const [x, y, z] of [L.bottom, L.top]) {
      assert.ok(Math.abs(G.floorAt(x, y, z) - z) < 0.01 && standsAt(x, y, z, 0.45, 0.6), L.hall);
    }
    const { radius, halfWidth, halfLength } = L.deck, B = I.walk.body;
    const opening = L.secret ? I.passage.rM : WELL.holeM;
    assert.ok(Math.hypot(radius + halfWidth, halfLength) < opening - 0.15);
    assert.ok(radius + B.headM < opening && radius - B.headM > L.deck.guide + 0.12);
    let last = 0;
    for (let i = 0; i <= 60 * L.durationS; i++) {
      const k = liftProgress(L, i / 60), [x, y, z] = L.point(k);
      assert.ok(k >= last && (k - last) * L.turn < 0.03);
      last = k;
      if (z > 12 && z < L.top[2] - 0.4) assert.ok(sky([x, y, z]) && roof([x, y, z]));
      if (L.secret) continue;
      const a = L.from + k * L.turn;
      const front = Math.atan2(halfLength, radius - halfWidth);
      const rise = (WELL.topM - STAIRS.bottom[2]) / WELL.turnDeg;
      const step = WELL.topM - (WELL_END - (a + front) * 180 / Math.PI) * rise;
      if (step > STAIRS.bottom[2] && z < L.top[2] - 0.001) assert.ok(z > step + 0.22);
      if (z + B.hatM > I.house.floorM - 0.3 && z < I.house.floorM - 0.3) {
        for (const side of [-1, 1]) {
          const theta = a + side * Math.asin(B.headM / radius);
          assert.ok(wellGap(WELL.at[0] + radius * Math.cos(theta), WELL.at[1] + radius * Math.sin(theta)), "sombrero bajo la losa");
        }
      }
    }
    assert.equal(last, 1);
  }
  const { at: [u, v], rM } = I.passage;
  assert.equal(G.near(u, v, rM + 2.5).length, 0);
  for (const q of G.cable.rows) assert.ok(Math.hypot(u - q.p[0], v - q.p[1]) > rM + q.half);
  for (const { q, d } of G.along(u, v, rM + 2)) if (q.p[2] > I.hollow.floorM + 0.5) assert.ok(d > rM + q.w);
  const entry = I.trails.find((t) => t.well).points.at(-1);
  let z = entry[2];
  for (let i = 0; i <= 60; i++) {
    const [x, y] = STAIRS.bottom.map((q, j) => entry[j] + (q - entry[j]) * i / 60), f = G.floorAt(x, y, z);
    assert.ok(standsAt(x, y, z, 0.45, 0.6) && Math.abs(f - z) < I.stepM, `paso al descanso en ${x},${y}`);
    z = f;
  }
});

test("la cámara gira antes de entrar al salón de oro y sólo regresa dentro del túnel de salida", async () => {
  await import("./lib/viteish.mjs");
  const { shellOf } = await import("../src/render/c2d/isleCave.js");
  const { vaultView, starFlash } = await import("../src/domain/isleVault.js");
  const H = I.hollow, { T } = G, shell = shellOf(V, H);
  let before = 0, seen = false, approach = 0, full = 0, shine = 0, back = 0;
  T.rows.forEach(({ p, up, v }, i) => {
    const s = i * T.L / T.N, dt = T.L / T.N / v, k = vaultView(H, T, s);
    const inside = shell.inside(p.map((x, j) => x + 1.6 * up[j]));
    assert.ok(Math.abs(k - vaultView(H, T, s + T.L)) < 1e-10);
    if (inside) {
      assert.ok(k > 0.45 && k >= before, `se devolvió dentro de la bóveda en ${i}`);
      seen = true;
    } else if (k > 0 && !seen) approach += dt;
    else if (seen && k > 0) {
      assert.ok(k <= before);
      if (k < 1) back += dt;
    }
    if (k === 1 && inside) full += dt;
    if (starFlash(H, p)) { shine += dt; assert.equal(k, 1); }
    assert.ok(Math.abs(k - before) < 0.05);
    before = k;
  });
  assert.ok(approach > 0.45 && approach < 1 && full > 1.9 && back > 1.4);
  assert.ok(shine > 0 && shine < 0.45);
  assert.equal(before, 0);
});

test("el cerro no deja picos aislados entre los caminos ni al verlo de lejos", () => {
  const [a, b, c, d] = G.box;
  for (const [sample, step] of [[G.knot, 1], [G.lowKnot, I.lowCells]]) {
    const span = step * I.cellM;
    for (let u = I.cliff.u[0] + Math.ceil((a - I.cliff.u[0]) / span) * span; u <= c; u += span) {
      for (let v = I.cliff.v + Math.ceil((b - I.cliff.v) / span) * span; v <= d; v += span) {
        const at = (x, y) => sample((u - I.cliff.u[0]) / I.cellM + x * step, (v - I.cliff.v) / I.cellM + y * step);
        const h = at(0, 0);
        if (h <= I.seaM) continue;
        // Una arista diagonal también puede quedar en alto entre dos cortes bajos.
        const ridge = Math.min(h, at(1, 1)) - Math.max(at(1, 0), at(0, 1));
        assert.ok(ridge <= 1.5 * span, `diagonal en ${u}, ${v} a ${span} m`);
        const sides = [[1, 0], [0, 1], [1, 1]].map(([x, y]) => Math.max(at(x, y), at(-x, -y)));
        assert.ok(h - Math.max(...sides) <= 0.3 * span, `punta en ${u}, ${v} a ${span} m`);
        assert.ok(h - Math.min(...sides) <= 2.5 * span, `filo en ${u}, ${v} a ${span} m`);
      }
    }
  }
  for (let v = 41; v <= 48; v++) for (let u = -11; u < -5; u++)
    assert.ok(G.height(u, v) <= G.height(u + 1, v) + 0.5, `saliente entre la gruta y el teleférico en ${u}, ${v}`);
});

test("las pendientes cambian gradualmente en la isla y entre la gruta y el teleférico", () => {
  const [a, b, c, d] = G.box, step = I.cellM;
  // La diferencia con el promedio de los vecinos es cero en un plano,
  // incluso inclinado. Medir también los hombros alrededor de cada pico.
  let total = 0, count = 0, near = 0, samples = 0;
  for (let u = a; u <= c; u += step) for (let v = b; v <= d; v += step) {
    const h = G.height(u, v);
    if (h <= 1) continue;
    const delta = Math.abs(h - (G.height(u - step, v) + G.height(u + step, v) + G.height(u, v - step) + G.height(u, v + step)) / 4);
    total += delta; count++;
    if (u >= -11 && u <= -6 && v >= 41 && v <= 48) {
      near += delta; samples++;
      assert.ok(delta < 0.65, `cambio de pendiente de ${delta} m en ${u}, ${v}`);
    }
  }
  assert.ok(total / count < 0.35);
  assert.ok(near / samples < 0.145);
});

test("los antiguos tramos de gradas no dejan filos en la playa, la cumbre ni la subida a la casa", () => {
  // Ejes de las subidas de bf0bf49e, antes de las rampas. Seguirlos aunque
  // el camino de hoy se aparte de la ladera o pase por encima de ella.
  const slopes = {
    playa: [
      [21.6, 43.6, 21.66], [26.1, 44.5, 20.8], [29.6, 46.5, 19], [32, 49.7, 17.2],
      [32.8, 53.6, 15.3], [32.6, 57.8, 13.5], [31.2, 61.7, 11.5], [28.7, 65.2, 9.6],
      [25.6, 68.2, 7.6], [22.1, 70.9, 5.6], [17.9, 73.2, 3.4], [15.6, 76.6, 1.4],
      [20, 79.6, 0.66]
    ],
    cumbre: [
      [-54, 80, 0.66], [-54.5, 84, 1.1], [-55.4, 91.6, 2.3], [-60.2, 97.9, 3.7],
      [-66, 102.9, 5.2], [-72.7, 106.6, 6.6], [-79.9, 108.8, 8.1], [-87.2, 109.5, 9.5],
      [-94.4, 108.7, 11], [-101, 106.4, 12.4], [-106.7, 103, 13.9], [-111.4, 98.5, 15.3],
      [-114.8, 93.3, 16.8], [-116.8, 87.6, 18.2], [-117.4, 81.8, 19.7], [-116.5, 76.1, 21.1],
      [-114.3, 70.9, 22.6], [-111, 66.4, 24]
    ],
    casa: [
      [-9.9, 42.3, 9.5], [-11.2, 45.4, 9.5], [-11.5, 48.2, 10.3], [-10.7, 51.4, 12.1],
      [-9.1, 55, 14.1], [-6.4, 58.1, 16], [-3.4, 60.4, 17.7], [-0.1, 61.8, 19.3],
      [3, 63.6, 21], [6.6, 62, 21.66]
    ],
  };
  const axes = [[1, 0], [0, 1], [1, 1], [1, -1]];
  for (const [name, points] of Object.entries(slopes)) {
    // Incluir cinco metros a ambos lados de la curva y las dos diagonales.
    const seen = new Set();
    for (const { p: [x, y] } of trailLine(points)) {
      for (let u = Math.ceil(x - 5); u <= x + 5; u++) for (let v = Math.ceil(y - 5); v <= y + 5; v++) {
        const key = u + "," + v;
        if (seen.has(key) || Math.hypot(x - u, y - v) > 5) continue;
        seen.add(key);
        const i = (u - I.cliff.u[0]) / I.cellM, j = (v - I.cliff.v) / I.cellM;
        for (const [read, step] of [[G.knot, 1], [G.lowKnot, I.lowCells]]) {
          if (i % step || j % step) continue;
          const h = read(i, j);
          if (h <= I.landM) continue;
          const limit = step === 1 ? (name === "cumbre" ? 2.4 : 1.6) : 1.2 * step;
          for (const [a, b] of axes) {
            const dx = a * step, dy = b * step;
            const support = Math.max(read(i + dx, j + dy), read(i - dx, j - dy));
            assert.ok(h - support < limit, `filo en ${name} (${key}) a escala ${step}`);
          }
        }
      }
    }
    assert.ok(seen.size > 300);
  }
});

test("las 20 bocas tienen umbral horizontal, arco cerrado y cuadros enteros compartidos con la ladera", async () => {
  await import("./lib/viteish.mjs");
  const { cloud } = await import("./lib/solidRig.mjs"), { coaster } = await import("../src/render/c2d/iriria.js");
  const { Ray, Vector3 } = await import("three");
  const { blocksOf } = await import("../src/render/c2d/isleBlocks.js");
  const gates = mouths(V), grid = blocksOf(V), [W, H] = I.blockM, hit = new Vector3();
  assert.equal(gates.length, 20);
  assert.equal(W, H);
  // Medir las caras emitidas en los dos pedidos de geometría. La roca y
  // la entrada deben dar un solo color aunque las corte un hilo diferente.
  const surfaces = new Map(gates.map((M) => [M.n, { M, grid: grid.wall(M), faces: [], edges: new Map(), tiles: new Map(), parts: new Set() }]));
  cloud((R) => {
    for (const part of ["land", "rest"]) {
      R.skin = (P, colors, normals) => {
        const wall = surfaces.get(normals?.[0]);
        if (!wall) return;
        const { M, tiles, parts, faces, edges } = wall;
        parts.add(part);
        // Sólo cuentan los bordes compartidos donde realmente cambia el color.
        const keys = P.map((p) => p.map((x) => Math.round(x * 1e4)).join());
        P.forEach((a, i) => {
          const j = (i + 1) % P.length, id = [keys[i], keys[j]].sort().join("|");
          const edge = edges.get(id);
          if (!edge) edges.set(id, { a, b: P[j], color: colors[0] });
          else if (edge.color !== colors[0]) edge.visible = true;
        });
        const uv = P.map(wall.grid.project);
        const cols = uv.map(([x, , scale]) => x / scale), rows = uv.map(([, y, scale]) => y / scale);
        const cell = (values) => {
          const i = Math.floor(values.reduce((a, b) => a + b) / values.length + 1e-6);
          assert.ok(values.every((v) => v >= i - 1e-5 && v <= i + 1 + 1e-5), `cuadro torcido en ${M.o}`);
          return i;
        };
        faces.push(P.map((p) => new Vector3(...p)));
        // En la arista exacta de dos cuadros, una cara vista de canto
        // puede pertenecer a cualquiera de los dos.
        if ([cols, rows].some((v) => Math.max(...v) - Math.min(...v) < 1e-6)) return;
        const key = [cell(cols), cell(rows)].join();
        if (!tiles.has(key)) tiles.set(key, colors[0]);
        assert.ok(colors.every((c) => c === tiles.get(key)), `dos tonos en ${key} de ${M.o}`);
      };
      coaster(R, { rM: 6, t: 0, ph: 0, V, part });
    }
  }, 1, () => true);
  for (const { M, faces, parts, edges } of surfaces.values()) {
    assert.equal(parts.size, 2);
    // Verificar la imagen independientemente de las coordenadas de pintura.
    // En el área de la entrada, medir cuánto se apartan los bordes de la
    // horizontal o la vertical desde cinco puntos del camino.
    const lines = [...edges.values()].filter((e) => e.visible).map(({ a, b }) => [M.local(a), M.local(b)]);
    const height = M.highM - M.threshold, mid = (M.threshold + M.highM) / 2;
    for (const distance of [1.25, 1.5, 1.8, 2.2, 2.5]) {
      const view = ([x, y, d]) => {
        const depth = distance * height + d - M.face;
        return [x / depth, (y - mid) / depth];
      };
      let drift = 0, length = 0;
      for (const [a, b] of lines) {
        const [x, y] = view(a), [u, v] = view(b);
        if (Math.max(Math.abs(x), Math.abs(y), Math.abs(u), Math.abs(v)) * distance > 0.9) continue;
        const dx = Math.abs(x - u), dy = Math.abs(y - v);
        drift += Math.min(dx, dy);
        length += Math.max(dx, dy);
      }
      assert.ok(length > 0 && drift / length < 0.09, `líneas inclinadas en ${M.o} a ${distance} alturas`);
    }
    const p = (x, y) => new Vector3(...M.spot(x, y, M.face));
    const feet = [-1, 1].map((e) => p(e * M.halfM, M.threshold));
    assert.equal(feet[0].z, feet[1].z);
    for (const end of feet) assert.ok(faces.some((F) => F.some((q) => q.distanceTo(end) < 1e-5)));
    // Rayos desde el frente y los dos lados, sin poner adornos que tapen rendijas.
    for (const side of [-0.45, 0, 0.45]) {
      const dir = new Vector3(...M.f).addScaledVector(new Vector3(...M.s), side).normalize();
      const closed = (x, y) => {
        const t = p(x, y), ray = new Ray(t.clone().addScaledVector(dir, -2), dir);
        assert.ok(faces.some(([a, b, c]) => ray.intersectTriangle(a, b, c, false, hit) && hit.distanceTo(t) < 0.25), `rendija junto a ${M.o} en ${x}, ${y}`);
      };
      for (let i = 0; i <= 72; i++) {
        const a = i * Math.PI / 72;
        closed(Math.cos(a) * (M.halfM + 0.12), Math.max(M.threshold, Math.sin(a) * (M.highM + 0.12)));
        closed((i / 36 - 1) * M.halfM, M.threshold - 0.12);
      }
    }
  }
});

test("al mirar a la derecha desde el tren en la bóveda verde no se ve el cielo entre el túnel y la pared", async () => {
  await import("./lib/viteish.mjs");
  const { cloud } = await import("./lib/solidRig.mjs"), { coaster } = await import("../src/render/c2d/iriria.js");
  const { Ray, Vector3 } = await import("three"), faces = [], W = I.woods;
  // Conservar las caras del lado de la vía, sin árboles, rieles ni adornos que oculten una rendija.
  cloud((R) => {
    R.skin = (P) => {
      const [u, v, z] = P[0];
      if (u > W.at[0] || u < W.at[0] - W.rM[0] - 12 || Math.abs(v - W.at[1]) > W.rM[1] + 8 || z > W.wallM) return;
      for (let i = 2; i < P.length; i++) faces.push([P[0], P[i - 1], P[i]].map((p) => new Vector3(...p)));
    };
    coaster(R, { rM: 6, t: 0, ph: 0, V, part: "inside" });
  }, 1, () => true);
  const hit = new Vector3();
  let count = 0;
  G.T.rows.forEach(({ p, up, f }, i) => {
    if (!G.inside[i] || p[0] > W.at[0] || Math.hypot((p[0] - W.at[0]) / W.rM[0], (p[1] - W.at[1]) / W.rM[1]) > 1.45) return;
    const eye = new Vector3(...p).addScaledVector(new Vector3(...up), 1.6);
    for (let deg = 50; deg <= 120; deg += 5) {
      const a = Math.atan2(f[1], f[0]) + deg * Math.PI / 180;
      const ray = new Ray(eye, new Vector3(Math.cos(a), Math.sin(a), 0));
      assert.ok(faces.some(([a, b, c]) => ray.intersectTriangle(a, b, c, false, hit)), `rendija en fila ${i}, giro ${deg}°`);
      count++;
    }
  });
  assert.ok(count > 600);
});

test("el agua y el cerro comparten las líneas de los bloques, incluso al girar la isla", async () => {
  const { WATER_CELL_M, gridOf, waterFrame } = await import("../src/render/isleGrid.js");
  assert.equal(WATER_CELL_M, I.blockM[0]);
  assert.equal(gridOf(I).side, WATER_CELL_M);
  for (const a of [0, 0.37, -Math.PI / 2]) {
    const f = { x: 588.4, y: 271.1, c: Math.cos(a), s: Math.sin(a) }, ppm = 3.125;
    const [x, y, c, s] = waterFrame(f, ppm);
    for (const [i, j] of [[0, 0], [-12, 24], [8, -25]]) {
      const u = I.cliff.u[0] + i * I.blockM[0], v = I.cliff.v + j * I.blockM[0];
      const dx = f.x / ppm + f.c * u - f.s * v - x, dy = f.y / ppm + f.s * u + f.c * v - y;
      assert.ok(Math.abs((dx * c + dy * s) / WATER_CELL_M - i) < 1e-9);
      assert.ok(Math.abs((dy * c - dx * s) / WATER_CELL_M - j) < 1e-9);
    }
  }
});
