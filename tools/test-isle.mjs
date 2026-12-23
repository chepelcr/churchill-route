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
  let r; for (let t = 0; t < 3; t += 0.05) r = isleVoices(null, 0, 0.05, mem, t); assert.equal(r.dj, 1); assert.equal(r.list.length, 0);
});
test("toda voz es una receta, y todo lo que se nombra existe", () => {
  for (const K of Object.values(voice.kinds)) for (const c of [...Object.keys(K.day), ...Object.keys(K.night)]) assert.ok(AUDIO.recipes[c], c);
  for (const [k, C] of Object.entries(I.creatures)) if (k[0] !== "_") { for (const [c] of Object.values(C.life?.voice || {})) assert.ok(AUDIO.recipes[c], c); for (const b of C.boxes || []) assert.ok(I.inks[b[6]], `${k}: ${b[6]}`); for (const n of C.snake?.inks || []) assert.ok(I.inks[n], n); }
  for (const s of I.speakers) assert.ok(voice.kinds[s.kind], s.kind);
});
