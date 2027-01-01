// node --test tools/test-clear-head.mjs — NINGÚN BRAZO SE METE EN LA CABEZA NI EN EL PELO: bailando, saludando y en pareja, con los peinados más
// anchos. Se mide sobre el modelo tallado, con la pose que de verdad se dibuja (`lib/clearHead.mjs`).
import "./lib/viteish.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { bodyOf, inHead } from "./lib/clearHead.mjs";
import SIM from "../src/content/simulation.json" with { type: "json" };
const A = await import("../src/avatar/index.js"), { gesturePose } = await import("../src/avatar/gestures.js"), { buildOf, coupleAt } = await import("../src/game/couples.js");

const styles = ["short", "afro", "bob", "long", "wavy", "braids"], cell = A.TUNING.gait.scale.walkTopM / A.crownRows(), TAU = Math.PI * 2;
const looks = styles.map((style) => A.normalizeAvatar({ ...A.DEFAULT_AVATAR, hair: { ...A.DEFAULT_AVATAR.hair, style } }));
const posed = (m, o) => { const rig = { ...A.rigOf(m), cellM: cell }, pose = A.gaitPose(A.newGait(), rig, undefined, o); gesturePose(pose, o, rig); return pose; };
const GRAZE = 8;   // un roce de un cuadrito no se ve; un brazo metido son cientos de vértices

for (const [name, o] of [["cumbia", { arms: "cumbia" }], ["la mano en alto", { arms: "cumbiaVela" }], ["la falda", { arms: "cumbiaFalda" }], ["el saludo bailando", { arms: "cumbia", wave: 1 }],
  ...["swing", "swingFalda", "calipso", "calipsoAlto", "tambito", "tambitoFalda", "punta", "puntaFalda", "puntaAlto"].map((arms) => [arms, { arms }])])
  test(`${name}: los brazos por fuera del pelo`, () => {
    for (const [i, look] of looks.entries()) for (let c = 0; c < 16; c += 0.5) {
      const m = bodyOf(look), pose = posed(m, { arms: o.arms, ph: (c / 16) * TAU, ...(o.wave ? { waving: { k: 1, t: c * 0.3 } } : null) }), n = inHead({ m, pose }, { m, pose });
      assert.ok(n <= GRAZE, `${styles[i]}, tiempo ${c}: ${n}`);
    }
  });

// las parejas son de todos los tamaños: bajito con alta, flaca con grueso, iguales
const PAIRS = [["afro", 0, 0, "wavy", 0, 0], ["long", -2, 0, "short", 2, 0], ["wavy", 2, 2, "braids", -2, -2], ["bob", -1, 2, "afro", 1, 2], ["wavy", 2, -2, "wavy", 1, 1], ["long", -2, 2, "long", -2, -2]];
for (const [hA, tallA, fatA, hB, tallB, fatB] of PAIRS) test(`En pareja (${tallA}/${fatA} con ${tallB}/${fatB}): brazos por fuera de las dos cabezas y sin estirarse`, () => {
  const C = SIM.newYearShow.party.couples, of = (style, height, weight) => A.normalizeAvatar({ ...A.DEFAULT_AVATAR, height, weight, hair: { ...A.DEFAULT_AVATAR.hair, style } });
  const pair = [of(hA, tallA, fatA), of(hB, tallB, fatB)], D = { x: 0, y: 0, ang: 0, k: 0.3, size: pair.map(buildOf) }, cells = pair.map((p) => cell * A.statureOf(p)), U = ["R", "L"].map((h) => A.BONES.indexOf("upperArm" + h));
  let worst = 0, reachMax = 0, when = "";
  const R = SIM.newYearShow.djParty.rhythms, kinds = Object.keys(R);
  // seis frases de cumbia y dos (la base y una figura) de cada uno de los otros ritmos, entrando desde el anterior
  for (let n = 0; n < 96 + 32 * (kinds.length - 1); n += n < 96 ? 0.5 : 1) {
    const r = n < 96 ? 0 : 1 + Math.floor((n - 96) / 32), now = R[kinds[r]], was = n % 32 < 16 && r ? R[kinds[r - 1]] : now;
    const two = coupleAt(D, n, C, 1, now, was).map((q, i) => { const m = bodyOf(pair[i]), pose = posed(m, { arms: q.dance, ph: q.ph, reach: { ...q.reach } }), t = (p) => p.map((v) => v / cells[i]); A.reachArms(pose, m.joints, { R: q.reach.R && t(q.reach.R), L: q.reach.L && t(q.reach.L) }); return { m, pose, q, cell: cells[i] }; });
    for (const a of [0, 1]) {
      const me = two[a], you = two[1 - a], c = Math.cos(me.q.ang), s = Math.sin(me.q.ang), k = Math.cos(you.q.ang), j = Math.sin(you.q.ang), g = me.cell / you.cell;
      const to = ([x, y, z]) => { const X = (me.q.x - you.q.x) / you.cell + (x * c - z * s) * g, Y = (me.q.y - you.q.y) / you.cell + (x * s + z * c) * g; return [X * k + Y * j, y * g, Y * k - X * j]; };
      const hit = Math.max(inHead(me, me), inHead(me, you, to)); if (hit > worst) { worst = hit; when = `tiempo ${n}, ${kinds[r]}, ${a}, ${inHead(me, me)} en lo suyo`; }
      for (const b of U) reachMax = Math.max(reachMax, ...[0, 1, 2].map((i) => me.pose.scale[b * 3 + i]));
    }
  }
  assert.ok(worst <= GRAZE, `${when}: ${worst}`); assert.ok(reachMax < 1.6, `un brazo se estira ${reachMax.toFixed(2)}`);
});
