// node --test tools/test-drum.mjs — EL TAMBORILERO TOCA: las dos manos suben y bajan alternadas, el palillo llega al parche y las manos van en él.
import "./lib/viteish.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { bodyOf, inHead } from "./lib/clearHead.mjs";
import { drumHead, drumReach, drumSticks } from "../src/domain/drum.js";
const A = await import("../src/avatar/index.js"), { band, dressForVilla } = await import("../src/avatar/holiday.js");

const cellM = 2.35 / A.crownRows(), bodies = [-2, 0, 2].map((weight) => A.carveAvatar(dressForVilla({ ...A.DEFAULT_AVATAR, weight }, band)));
test("cada mano sube y baja, y alternadas", () => {
  for (const m of bodies) {
    const D = drumHead(m.drum, cellM), at = (b) => drumReach(drumSticks(D, b));
    assert.ok(at(1).R[1] - at(0).R[1] > 0.14 && at(0).L[1] - at(1).L[1] > 0.14, "las manos no se mueven");
  }
});
test("abajo, la punta toca el parche, adentro del aro", () => {
  for (const m of bodies) for (const [beat, i] of [[1, 0], [0, 1]]) {
    const D = drumHead(m.drum, cellM), { tip } = drumSticks(D, beat)[i];
    assert.ok(tip[2] - D.at[2] >= 0 && tip[2] - D.at[2] < 0.04 && Math.hypot(tip[0] - D.at[0], tip[1]) < D.r);
  }
});
test("el brazo tallado llega a donde va la mano, sin estirarse", () => {
  const B = Object.fromEntries(A.BONES.map((b, i) => [b, i]));
  for (const m of bodies) for (let beat = 0; beat < 2; beat += 0.25) {
    const reach = drumReach(drumSticks(drumHead(m.drum, cellM), beat)), pose = A.gaitPose(A.newGait(), { ...A.rigOf(m), cellM }, undefined, {});
    pose.scale = null;
    A.reachArms(pose, m.joints, { R: reach.R.map((v) => v / cellM), L: reach.L.map((v) => v / cellM) });
    for (const s of ["R", "L"]) assert.ok(pose.scale[B["upperArm" + s] * 3 + 1] < 1.35, `${s} en ${beat}: ${pose.scale[B["upperArm" + s] * 3 + 1]}`);
  }
});
test("las manos no dependen de cuándo se vacíe el aparejo", () => {
  const src = readFileSync(new URL("../src/render/c2d/villa.js", import.meta.url), "utf8"), fn = src.slice(src.indexOf("function playDrum"), src.indexOf("export function walkEquipment"));
  assert.ok(fn.indexOf("drumSticks(") < fn.indexOf("R.at("), "los palillos se calculan antes de R.at");
});
// la pose que se dibuja: con el palo agarrado
const B = Object.fromEntries(A.BONES.map((b, i) => [b, i])), playing = (m, beat, cell = cellM) => {
  const { R, L, hold } = drumReach(drumSticks(drumHead(m.drum, cell), beat)), pose = A.gaitPose(A.newGait(), { ...A.rigOf(m), cellM: cell }, undefined, {});
  pose.scale = null;
  return A.reachArms(pose, m.joints, { R: R.map((v) => v / cell), L: L.map((v) => v / cell), hold: Object.fromEntries(Object.entries(hold).map(([s, h]) => [s, { ...h, r: h.r / cell }])) });
};
test("la muñeca no se quiebra, la palma mira al parche y el bolillo cruza la palma", () => {
  for (const m of bodies) for (let beat = 0; beat < 2; beat += 0.1) {
    const { R, T } = A.boneMatrices(m.joints, playing(m, beat));
    for (const s of ["R", "L"]) {
      const at = (b) => T[B[b + s]], dir = (a, b) => { const v = at(b).map((x, i) => x - at(a)[i]), l = Math.hypot(...v); return v.map((x) => x / l); };
      const bend = Math.acos(dir("lowerArm", "hand").reduce((n, v, i) => n + v * dir("hand", "fingers")[i], 0)) * 180 / Math.PI;
      // la palma en reposo mira al cuerpo (-z en la derecha); en el golpe, hacia el parche
      const palm = R[B["hand" + s]][5] * (s === "R" ? -1 : 1), { hand, tip } = drumSticks(drumHead(m.drum, cellM), beat)[s === "R" ? 1 : 0], low = tip[2] < hand[2];
      assert.ok(bend < 35, `muñeca ${s} a ${bend.toFixed(0)}° en ${beat.toFixed(1)}`); if (low) assert.ok(palm < -0.7, `palma ${s} en ${beat.toFixed(1)}: ${palm.toFixed(2)}`);
      // EL BOLILLO CRUZA LA PALMA: a escuadra con los dedos, nunca saliendo por los nudillos
      const d = [tip[0] - hand[0], tip[2] - hand[2], tip[1] - hand[1]], l = Math.hypot(...d), across = Math.acos(Math.abs(dir("hand", "fingers").reduce((n, v, i) => n + v * d[i] / l, 0))) * 180 / Math.PI;
      assert.ok(across > 65, `bolillo ${s} a ${across.toFixed(0)}° de los dedos en ${beat.toFixed(1)}`);
    }
  }
});
test("ni la mano ni el brazo se meten en la cabeza o el pelo", () => {
  for (const style of ["short", "afro", "bob", "long", "wavy", "braids"]) for (const weight of [-2, 0, 2]) {
    const m = bodyOf(dressForVilla(A.normalizeAvatar({ ...A.DEFAULT_AVATAR, weight, hair: { ...A.DEFAULT_AVATAR.hair, style } }), band));
    for (let beat = 0; beat < 2; beat += 0.25) { const pose = playing(m, beat), n = inHead({ m, pose }, { m, pose }); assert.ok(n <= 8, `${style} ${weight} en ${beat}: ${n}`); }
  }
});
