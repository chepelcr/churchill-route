// CÓMO SE MUEVEN LOS JUEGOS DE LA FERIA (`game/feriaMotion.js`, `game/coasterTrack.js`), sin navegador.
import { isleOf } from "../src/domain/isle.js";
import { test } from "node:test";
import assert from "node:assert/strict";
import FERIA from "../src/render/c2d/feriaAssets.json" with { type: "json" };
import { GATE, gatesOf, landingOf, queueMarks } from "../src/game/feriaGates.js";
import { advanceMotion, boardWay, brakeTo, SEATS, seatCount, seatFrame, steady } from "../src/game/feriaMotion.js";
import { teacup, hammerCabin, hammerHalf, hammerHub, put } from "../src/game/feriaMotion.js";
import { spells } from "../src/render/c2d/bulbFont.js";
import { coasterTrack } from "../src/game/coasterTrack.js";

const DT = 1 / 60;
const run = (kind, rM, until, each) => {
  const V = FERIA[kind].view3d, ride = { form: V.form, V, rM }, M = { ...steady(V, 0, 0), th: 0, w: 0, held: true, want: 1 };
  let t = 0;
  while (t < 200 && !until(M, t)) { advanceMotion(ride, M, DT); t += DT; each?.(M, t); }
  return { t, M };
};

test("el martillo se mece, pasa arriba, da sus vueltas y se va parando solo", () => {
  const peaks = [], turns = []; let sign = 0, n = 0, fastest = 0;
  const { t, M } = run("martillo", 6.72, (M) => M.docked, (M, t) => {
    const s = Math.sign(M.w); if (sign && s && s !== sign) peaks.push([t, Math.abs(M.th)]); if (s) sign = s;
    if ((M.turns || 0) !== n) turns.push([n = M.turns, t][1]);
    fastest = Math.max(fastest, Math.abs(M.w));
  });
  const V = FERIA.martillo.view3d.pendulum, up = peaks.filter(([at]) => at < turns[0]).map((p) => p[1]), down = peaks.filter(([at]) => at > turns.at(-1)).map((p) => p[1]);
  assert.ok(M.docked && t < FERIA.martillo.view3d.ride.cycleS, "queda quieto abajo");
  assert.ok(n >= V.turns, `${n} vueltas`);
  assert.ok(up.length >= 2 && up.every((p, i) => !i || p > up[i - 1]), "cada mecida más alta que la anterior");
  assert.ok(down.length >= 2 && down.every((p, i) => !i || p < down[i - 1]), "y al final, cada vez más corta");
  assert.ok(turns[1] - turns[0] > turns.at(-1) - turns.at(-2), "agarra velocidad vuelta a vuelta");
  assert.ok(fastest < V.cruiseRadS * 1.05, `${fastest} rad/s`);
});

test("la montaña rusa cierra, respeta su espacio y vuelve a la estación", () => {
  const V = FERIA.iriria.view3d, C = V.coaster, T = coasterTrack(V), [u0, v0, u1, v1] = C.fence, half = V.carM[1] / 2;
  for (const r of T.rows) {
    const [u, v, z] = r.p;
    assert.ok(u - half > u0 && u + half < u1 && v - half > v0 && v + half < v1 && z > 0.8, `fuera de la cerca en ${r.p}`);
    assert.ok(Math.abs(Math.hypot(...r.up) - 1) < 1e-6 && Math.abs(r.up.reduce((s, x, k) => s + x * r.f[k], 0)) < 1e-6);
  }
  for (let i = 0; i < T.N; i++) for (let j = i + 20; j < T.N - Math.max(0, 20 - i); j++) {
    const a = T.rows[i].p, b = T.rows[j].p;
    if (Math.hypot(a[0] - b[0], a[1] - b[1]) < V.carM[1]) assert.ok(Math.abs(a[2] - b[2]) > 3.6, "una persona sentada pasa por debajo");
  }
  const { M } = run("iriria", 6.08, (M, t) => { if (t > 20) M.want = 0; return M.docked; });
  assert.ok(M.docked && Math.abs((M.s - C.dockM) / T.L - Math.round((M.s - C.dockM) / T.L)) < 1e-6);
});

test("la vía va siempre por encima del suelo de la isla, y la que va por dentro del cerro va en su cueva", () => {
  const V = FERIA.iriria.view3d, G = isleOf(V), T = coasterTrack(V);
  T.rows.forEach((r, i) => { const z = G.height(r.p[0], r.p[1]); assert.ok(G.inside[i] || z < r.p[2] + 0.05, `en el punto ${i} el suelo tapa la vía: ${z.toFixed(1)} sobre ${r.p[2].toFixed(1)}`); });
});
test("las plataformas de los juegos redondos llegan hasta el juego sin topar su cerca", () => {
  for (const kind of ["tagada", "tazas", "pulpo", "carrusel"]) {
    const V = FERIA[kind].view3d, L = V.landing;
    assert.ok(L.edgeM + L.depthM < V.gates.ringM - 0.4, `${kind}: la plataforma topa su cerca`);
    assert.ok(L.wM / 2 / L.edgeM < 0.45, `${kind}: el gajo es muy ancho`);
  }
});
test("todos los juegos que se montan dejan un asiento libre", () => {
  for (const [kind, A] of Object.entries(FERIA)) {
    const V = A.view3d;
    if (!V?.ride) continue;
    const S = SEATS[V.form]; assert.ok(S, kind);
    const M = { ...steady(V, 3, 0), held: false };
    assert.ok(seatCount(V.form, V) > 0, kind);
    const F = seatFrame(V.form, V, 7, M, 0);
    assert.ok([...F.p, ...F.f, ...F.up].every(Number.isFinite), kind);
  }
});

test("de la puerta al asiento se sube por gradas: nunca un escalón que haya que brincar", () => {
  for (const [kind, art] of Object.entries(FERIA)) {
    const V = art.view3d; if (!V?.ride) continue;
    const rM = { rueda: 8.96, martillo: 6.72, tagada: 7.68, pulpo: 7.68, sillas: 6.72, barco: 7.68, iriria: 6.08, carrusel: 6.72, tazas: 7.04, chocones: 32 }[kind], S = SEATS[V.form], G = gatesOf(V);
    assert.ok(V.gates && V.landing, `${kind}: sin puertas o sin plataforma`);
    assert.ok(Math.hypot(G.in.p[0] - G.out.p[0], G.in.p[1] - G.out.p[1]) > GATE.wM + 1, `${kind}: la entrada y la salida se pisan`);
    for (const key of ["in", "out"]) {
      const L = landingOf(V, key), gate = L.g.p[0] * L.g.n[0] + L.g.p[1] * L.g.n[1];
      assert.ok(L.h / L.n <= GATE.stairs.riseM + 1e-9, `${kind}: grada de ${(L.h / L.n).toFixed(2)} m`);
      assert.ok(L.foot < gate - 0.2, `${kind}: la escalera (${L.foot.toFixed(2)}) se sale por la puerta (${gate})`);
      const ride = { form: V.form, V, rM, S }, M = { ...steady(V, 0, 0), th: 0, w: 0, held: true, want: 1 };
      const i = brakeTo(ride, M, S.dock === "rim" ? L.g.a : S.dock, S.pick ? S.pick(V, rM, M) : null);
      for (let t = 0; t < 60 && !M.docked; t += DT) advanceMotion(ride, M, DT);
      assert.ok(M.docked, `${kind}: no para`);
      const F = seatFrame(V.form, V, rM, M, i), way = boardWay(ride, F, key, 1.3);
      assert.ok(way.flat().every(Number.isFinite), kind);
      // de la plataforma para adentro: pasos de menos de medio metro, y el piso del barco, que sube despacio
      const top = way.findIndex((p) => p[2] >= L.h - 1e-6);
      for (let k = top + 1; k < way.length; k++) assert.ok(Math.abs(way[k][2] - way[k - 1][2]) < 0.5, `${kind}: un brinco de ${(way[k][2] - way[k - 1][2]).toFixed(2)} m`);
      const at = way.at(-1); assert.ok(Math.hypot(at[0] - F.p[0], at[1] - F.p[1]) < 2.2, `${kind}: queda lejos del asiento`);
    }
    assert.ok(queueMarks(V, 3).length === 3, `${kind}: sin fila`);
  }
});

test("por cada puerta pasa la persona más alta con afro, sin tocar el letrero", async () => {
  const { carveAvatar, normalizeAvatar, statureOf } = await import("../src/avatar/index.js").then(async (m) => ({ ...m, ...(await import("../src/avatar/voxel.js")) }));
  const { lookFor } = await import("../src/avatar/people.js"), AVATARS = (await import("../src/assets/avatars.json", { with: { type: "json" } })).default;
  const who = normalizeAvatar({ ...lookFor("feria", "puerta"), height: 2, weight: 2, hair: { style: "afro", color: "#222222" } });
  const carved = carveAvatar(who), k = AVATARS.gait.scale.walkTopM * statureOf(who) / carved.crown;
  let top = 0, side = 0;
  for (let i = 0; i < carved.positions.length; i += 3) { side = Math.max(side, Math.abs(carved.positions[i])); top = Math.max(top, carved.positions[i + 1]); }
  assert.ok(top * k > 3.2, "la persona de la prueba es alta");
  assert.ok(GATE.heightM - GATE.boardM > top * k + 0.3, `el arco deja ${GATE.heightM - GATE.boardM} m y pasa alguien de ${(top * k).toFixed(2)}`);
  assert.ok(GATE.wM > side * k * 2 + 0.6, "a lo ancho también");
  // y bajo el techo de la estación, parada en el andén
  for (const [kind, { view3d: V }] of Object.entries(FERIA)) { const st = V?.coaster?.station; if (st) assert.ok(st.roofM - st.hM > top * k + 0.2, kind); }
});

const RADII = { rueda: 8.96, martillo: 6.72, tagada: 7.68, pulpo: 7.68, sillas: 6.72, barco: 7.68, iriria: 6.08, carrusel: 6.72, tazas: 7.04, chocones: 32 };
test("la persona más grande con afro cabe sentada: ni por los lados, ni en el techo, ni en el respaldo de al lado", async () => {
  const { biggest, seatedBody } = await import("./lib/seatedBody.mjs");
  const B = Object.values(seatedBody(biggest())), lo = (k) => Math.min(...B.map((b) => b[k])), hi = (k) => Math.max(...B.map((b) => b[k]));
  const body = { back: -lo(0), front: hi(1), half: hi(3), top: hi(5) }, trunk = seatedBody(biggest()), wide = Math.max(trunk.body[3], trunk.legs[3]);
  assert.ok(body.top > 2.8 && body.half > 0.75, "la persona de la prueba es grande");
  const V = (k) => FERIA[k].view3d, BENCH = 0.41, fits = (name, room) => { for (const k in room) assert.ok(room[k] >= body[k] - 1e-9, `${name}: ${k} deja ${room[k].toFixed(2)} m y ocupa ${body[k].toFixed(2)}`); };
  const w = V("rueda"), W2 = w.cabinM[0] / 2, at = w.cabinM[0] * 0.26;
  fits("rueda", { back: W2 - at, half: w.cabinM[1] / 2, top: w.cabinM[2] - 0.32 - (w.benchM - BENCH) });
  assert.ok(w.depthM / 2 > w.cabinM[1] / 2, "la góndola pasa entre los dos aros");
  const h = V("martillo"), feet = h.seatHM - BENCH;
  fits("martillo", { top: h.cabM[2] / 2 - feet, half: h.cabM[1] / 2 - h.sideM + (h.sideM - body.half) });
  assert.ok(h.cabM[1] / 2 - h.sideM >= wide, "no se sale por la ventana"); assert.ok(h.sideM * 2 >= wide * 2, "caben dos por fila");
  assert.ok(h.rowsM.every((x, i) => (h.rowsM[i + 1] ?? h.cabM[0] / 2) - x > body.front), "caben las piernas");
  const o = V("pulpo"); fits("pulpo", { half: o.carM[1] / 2 - 0.04, back: 1 });
  const s = V("sillas"); fits("sillas", { half: s.chairM[1] / 2 + 0.06, top: s.barM - 0.08 + BENCH });
  assert.ok(s.chainM * s.shortK > s.barM, "el separador cuelga de su cadena");
  const g = V("iriria"); assert.ok(g.carM[1] / 2 - 0.2 >= wide, "iriria: el cuerpo no atraviesa la lata"); fits("iriria", { front: g.carM[0] / 2 + 0.1, back: g.coaster.gapM - body.front });
  const c = V("tazas"); fits("tazas", { back: c.cup.lipR - c.cup.seatR, front: c.cup.seatR });
  // las cabezas de dos vecinos no se meten una en la otra, ande como ande el juego
  const seen = Array.from({ length: 24 }, () => 0);
  for (const [kind, rM] of Object.entries(RADII)) {
    const A = V(kind), n = seatCount(A.form, A);
    for (const q of seen.keys()) {
      const M = { ...steady(A, q * 1.7, 0), power: q % 3 / 2 }, heads = Array.from({ length: n }, (_, i) => { const F = seatFrame(A.form, A, rM, M, i, A.form === "wheel" && i % 2); return F.p.map((p, k) => p + F.up[k] * 2.1 - F.f[k] * 0.1); });
      for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) { const d = Math.hypot(...heads[i].map((p, k) => p - heads[j][k])); assert.ok(d > 1.2, `${kind}: las plazas ${i} y ${j} quedan a ${d.toFixed(2)} m`); }
    }
  }
});

test("la cabina del martillo da la vuelta sin tocar el piso, el mástil, la plataforma ni la caseta, y su rótulo se escribe entero", () => {
  const V = FERIA.martillo.view3d, rM = RADII.martillo, [l, w, h] = V.cabM.map((v) => v / 2), hub = hammerHub(V, rM), rest = { th: 0 };
  let low = 99; for (let th = -3.2; th < 3.2; th += 0.05) for (const e of [-1, 1]) for (const x of [0, l]) low = Math.min(low, put(hammerHalf(V, hammerCabin(V, rM, { th }, 0), e), [x, 0, -h])[2]);
  assert.ok(low > V.baseM[2] + 0.3, `roza el piso (${low})`); assert.ok(hub > V.sign.rM[1] + V.baseM[2] + 0.3, "el rótulo roza el piso");
  assert.ok(V.armOutM - w > V.mastM[1] / 2 + 0.2, "roza el mástil");
  assert.ok(V.armOutM + w < V.landing.edgeM && V.armOutM + w < V.boothM[1] - V.boothM[2], "roza la plataforma o la caseta");
  const door = put(hammerHalf(V, hammerCabin(V, rM, rest, 0), 1), [(V.doorM[0] + V.doorM[1]) / 2, 0, V.seatHM - 0.41]);
  assert.ok(Math.abs(door[2] - V.landing.hM) < 0.05 && Math.abs(door[0] - V.landing.doorX) < 0.05, `se entra a nivel: ${door}`);
  assert.ok(spells(V.sign.text), "al rótulo le faltan letras");
  const foot = V.landing.edgeM + V.landing.depthM + (Math.ceil(V.landing.hM / 0.27) - 1) * 0.3 + 0.12; assert.ok(foot < V.gates.in[1] - 0.2, "la escalera pega en el portón");
});

test("las tazas dan la puerta hacia afuera en la entrada y en la salida, y no se tocan", () => {
  const V = FERIA.tazas.view3d, rM = RADII.tazas, r = V.orbitK * rM, rad = Math.PI / 180;
  assert.ok(Number.isInteger(V.turnsK) && ((V.turnsK % 4) + 4) % 4 === 1, "turnsK");
  for (const deg of [V.gates.inDeg, V.gates.outDeg]) { const F = teacup(V, rM, { spin: deg * rad }, 0); assert.ok(Math.abs(-F.s[0] - Math.cos(deg * rad)) < 1e-6 && Math.abs(-F.s[1] - Math.sin(deg * rad)) < 1e-6, `puerta a ${deg}`); }
  assert.ok(2 * r * Math.sin(Math.PI / V.cups) > V.cup.saucerR * 2, "platillo con platillo");
  assert.ok(r - V.cup.saucerR > V.brewer.islandR, "taza con chorreador"); assert.ok(r + V.cup.lipR < V.baseK * rM && V.baseK * rM < V.landing.edgeM);
});
