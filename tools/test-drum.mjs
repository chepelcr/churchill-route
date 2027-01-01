// node --test tools/test-drum.mjs — EL TAMBORILERO TOCA: las dos manos suben y bajan alternadas, el palillo llega al parche y las manos van en él.
import "./lib/viteish.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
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
