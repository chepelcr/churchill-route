// node --test tools/test-clear-head.mjs — NINGÚN BRAZO SE METE EN LA CABEZA NI EN EL PELO: bailando, saludando y en pareja, con los peinados más
// anchos. Se mide sobre el modelo tallado, con la pose que de verdad se dibuja (`lib/clearHead.mjs`).
import "./lib/viteish.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { bodyOf, inHead } from "./lib/clearHead.mjs";
import SIM from "../src/content/simulation.json" with { type: "json" };
const A = await import("../src/avatar/index.js"), { gesturePose } = await import("../src/avatar/gestures.js"), { coupleAt } = await import("../src/game/couples.js");

const styles = ["short", "afro", "bob", "long", "wavy", "braids"], cell = 2 / A.crownRows(), TAU = Math.PI * 2;
const looks = styles.map((style) => A.normalizeAvatar({ ...A.DEFAULT_AVATAR, hair: { ...A.DEFAULT_AVATAR.hair, style } }));
const posed = (m, o) => { const rig = { ...A.rigOf(m), cellM: cell }, pose = A.gaitPose(A.newGait(), rig, undefined, o); gesturePose(pose, o, rig); return pose; };
const GRAZE = 8;   // un roce de un cuadrito no se ve; un brazo metido son cientos de vértices

for (const [name, o] of [["cumbia", { arms: "cumbia" }], ["la mano en alto", { arms: "cumbiaVela" }], ["la falda", { arms: "cumbiaFalda" }], ["el saludo bailando", { arms: "cumbia", wave: 1 }]])
  test(`${name}: los brazos por fuera del pelo`, () => {
    for (const [i, look] of looks.entries()) for (let c = 0; c < 16; c += 0.5) {
      const m = bodyOf(look), pose = posed(m, { arms: o.arms, ph: (c / 16) * TAU, ...(o.wave ? { waving: { k: 1, t: c * 0.3 } } : null) }), n = inHead({ m, pose }, { m, pose });
      assert.ok(n <= GRAZE, `${styles[i]}, tiempo ${c}: ${n}`);
    }
  });

test("En pareja, ni en la propia ni en la del otro", () => {
  const C = SIM.newYearShow.party.couples, D = { x: 0, y: 0, ang: 0, k: 0.3 };
  for (const [i, look] of looks.entries()) for (let n = 0; n < 16 * 6; n += 0.5) {
    const m = bodyOf(look), two = coupleAt(D, n, C, 1).map((q) => { const pose = posed(m, { arms: q.dance, ph: q.ph }), t = (p) => p.map((v) => v / cell); A.reachArms(pose, m.joints, { R: t(q.reach.R), L: t(q.reach.L) }); return { m, pose, q }; });
    for (const a of [0, 1]) {
      const me = two[a], you = two[1 - a], c = Math.cos(me.q.ang), s = Math.sin(me.q.ang), k = Math.cos(you.q.ang), j = Math.sin(you.q.ang);
      const to = ([x, y, z]) => { const X = (me.q.x - you.q.x) / cell + x * c - z * s, Y = (me.q.y - you.q.y) / cell + x * s + z * c; return [X * k + Y * j, y, Y * k - X * j]; };
      const own = inHead(me, me), other = inHead(me, you, to);
      assert.ok(own <= GRAZE && other <= GRAZE, `${styles[i]}, tiempo ${n}: propia ${own}, ajena ${other}`);
    }
  }
});
