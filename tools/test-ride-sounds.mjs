// CÓMO SUENAN LOS JUEGOS DE LA FERIA (`game/rideSounds.js`), sin navegador ni audio.
import { test } from "node:test";
import assert from "node:assert/strict";
import FERIA from "../src/render/c2d/feriaAssets.json" with { type: "json" };
import AUDIO from "../src/assets/audio.json" with { type: "json" };
import { advanceMotion, steady } from "../src/game/feriaMotion.js";
import { coasterTrack } from "../src/game/coasterTrack.js";
import { RIDE_SOUND_FORMS, rideSound } from "../src/game/rideSounds.js";

const VOICE = AUDIO.voices.rides, DT = 1 / 60;
function listen(kind, seconds, M0 = {}) {
  const V = FERIA[kind].view3d, ride = { form: V.form, V, rM: 7 }, M = { ...steady(V, 0, 0), th: 0, w: 0, want: 1, held: true, ...M0 }, mem = {}, out = [];
  for (let t = 0; t < seconds; t += DT) { advanceMotion(ride, M, DT); out.push({ t, s: M.s, v: M.v, ...rideSound(ride, M, mem, VOICE.forms[V.form]) }); }
  return out;
}
const said = (rows, cue) => rows.filter((r) => r.cues.some(([c]) => c === cue));

test("todo juego que se monta suena, y cada golpe que nombra es una receta", () => {
  for (const [kind, { view3d: V }] of Object.entries(FERIA)) if (V?.ride) {
    assert.ok(RIDE_SOUND_FORMS.includes(V.form) && VOICE.forms[V.form], kind);
    const rows = listen(kind, 25, V.coaster ? {} : {});
    for (const r of rows) { for (const k of ["drive", "air", "roll", "pitch"]) assert.ok(r[k] >= 0 && r[k] <= 1, `${kind}.${k}`); for (const [c, l] of r.cues) assert.ok(AUDIO.recipes[c] && l > 0 && l <= 1, `${kind}: ${c}`); }
    assert.ok(Math.max(...rows.map((r) => Math.max(r.drive, r.air, r.roll))) > 0.3, `${kind} callado`);
  }
  for (const f of Object.values(VOICE.forms)) if (f.beat) assert.ok(AUDIO.recipes[f.beat], f.beat);
});
test("la montaña rusa sube a clac, clac, clac; se suelta una vez y ahí queda sólo el viento", () => {
  const all = listen("iriria", 100), L = coasterTrack(FERIA.iriria.view3d).L, rows = all.filter((r) => r.s < all[0].s + L - 1), clacks = said(rows, "ride_clack"), drop = said(rows, "ride_release");
  assert.ok(clacks.length > 20, `${clacks.length} golpes de cadena`); assert.equal(drop.length, 1);
  const after = clacks.filter((r) => r.t > drop[0].t + 0.05), T = coasterTrack(FERIA.iriria.view3d);
  // en las demás cuestas vuelve el traca-traca, y en ninguna bajada
  assert.ok(after.length > 25, `${after.length} dientes en las otras cuestas`); assert.ok(after.every((r) => T.at(r.s - 8).f[2] > -0.25), "de bajada no hay cadena");
  clacks.splice(clacks.length - after.length);
  const gaps = clacks.slice(6).map((c, i) => c.t - clacks[i + 5].t), mean = gaps.reduce((a, b) => a + b) / gaps.length;
  assert.ok(mean > 0.14 && mean < 0.35, `uno cada ${mean.toFixed(2)} s`); assert.ok(Math.max(...gaps) - Math.min(...gaps) < 0.06, "parejo");
  assert.ok(rows.filter((r) => r.t < drop[0].t).every((r) => r.air === 0), "subiendo no silba");
  assert.ok(Math.max(...rows.filter((r) => r.t > drop[0].t).map((r) => r.air)) > 0.8, "bajando, sí");
  assert.ok(said(rows, "ride_hiss").length >= 1, "frena con aire");
});
test("el martillo silba más mientras más rápido va, y calla parado", () => {
  const rows = listen("martillo", 60); assert.ok(rows[60].air < 0.1 && Math.max(...rows.map((r) => r.air)) > 0.9); assert.ok(said(rows, "ride_turn").length >= 5);
  const still = listen("martillo", 3, { want: 0, docked: true }); assert.ok(still.at(-1).air < 0.01 && still.at(-1).drive < 0.01);
});

test("cada esfuerzo de la cadena termina en una única descarga de aire", () => {
  const rows = listen("iriria", 84);
  let runs = 0, releases = 0;
  for (let i = 1; i < rows.length; i++) {
    const step = rows[i], underLoad = rows[i - 1].drive > 0;
    if (step.drive && !underLoad) runs++;
    assert.equal(step.release, underLoad && !step.drive);
    if (step.release) {
      releases++;
      assert.equal(step.cues.filter(([id]) => id === "ride_release" || id === "ride_hiss").length, 1);
    }
  }
  assert.ok(releases > 1 && Math.abs(runs - releases) <= 1);
});

test("cada junta se oye en dos ejes, al ritmo del vagón y sin duplicar la cadena", () => {
  const rows = listen("iriria", 90), { axleM } = VOICE.forms.coaster;
  const hits = said(rows, "ride_joint");
  assert.ok(hits.length > 50);
  assert.ok(hits.every((r) => r.v > 0.2 && !r.drive && !r.cues.some(([c]) => c === "ride_clack")));
  const pairs = hits.slice(1).filter((r, i) => Math.abs(r.s - hits[i].s - axleM) < r.v * DT + 0.02);
  assert.ok(pairs.length >= 0.4 * hits.length);
  assert.ok(Math.max(...pairs.map((r) => r.v)) > Math.min(...pairs.map((r) => r.v)) * 1.4);
});

test("la pulsación de las sillas sigue el giro y se detiene con el juego", () => {
  const V = FERIA.sillas.view3d, ride = { form: V.form, V }, K = VOICE.forms[V.form];
  const sound = (spin, power = 1) => rideSound(ride, { spin, clock: 0, power }, {}, K);
  assert.ok(sound(0).air > sound(2 * Math.PI / V.chairs).air * 1.4);
  assert.equal(sound(0, 0).air, 0);
});
