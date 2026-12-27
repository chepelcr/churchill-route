// CÓMO SE MUEVEN LOS JUEGOS DE LA FERIA (`game/feriaMotion.js`, `game/coasterTrack.js`), sin navegador.
import { isleOf } from "../src/domain/isle.js";
import { test } from "node:test";
import assert from "node:assert/strict";
import FERIA from "../src/render/c2d/feriaAssets.json" with { type: "json" };
import { GATE, gatesOf, landingOf, queueMarks } from "../src/game/feriaGates.js";
import { rinkCar, advanceMotion, boardWay, brakeTo, SEATS, seatCount, seatFrame, steady } from "../src/game/feriaMotion.js";
import { teacup, shipHull, hammerCabin, hammerDoors, hammerHalf, hammerHub, put } from "../src/game/feriaMotion.js";
import { spells } from "../src/render/c2d/bulbFont.js";
import { coasterTrack } from "../src/game/coasterTrack.js";
import { caveAir, followRide, openAt } from "../src/render/cameras/rideFollow.js";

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
    if (!L.ring) assert.ok(L.wM / 2 / L.edgeM < 0.45, `${kind}: el gajo es muy ancho`);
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
    // el teleférico se aborda a ras del tablado, con un escalón: lo suyo está en test-cableway.mjs
    const V = art.view3d; if (!V?.ride || V.line) continue;
    const rM = { rueda: 8.96, martillo: 6.72, tagada: 7.68, pulpo: 7.68, sillas: 6.72, barco: 7.68, iriria: 6.08, carrusel: 6.72, tazas: 7.04, chocones: 32, teleferico: 3.2, tuca: 6 }[kind], S = SEATS[V.form], G = gatesOf(V);
    assert.ok(V.gates && V.landing, `${kind}: sin puertas o sin plataforma`);
    assert.ok(Math.hypot(G.in.p[0] - G.out.p[0], G.in.p[1] - G.out.p[1]) > GATE.wM + 1, `${kind}: la entrada y la salida se pisan`);
    for (const key of ["in", "out"]) {
      const L = landingOf(V, key), gate = L.g.p[0] * L.g.n[0] + L.g.p[1] * L.g.n[1];
      assert.ok(L.h / L.n <= GATE.stairs.riseM + 1e-9, `${kind}: grada de ${(L.h / L.n).toFixed(2)} m`);
      assert.ok(L.foot < gate - 0.2, `${kind}: la escalera (${L.foot.toFixed(2)}) se sale por la puerta (${gate})`);
      const ride = { form: V.form, V, rM, S }, M = { ...steady(V, 0, 0), th: 0, w: 0, held: true, want: 1 };
      const i = brakeTo(ride, M, S.dock === "rim" ? L.g.a : S.dock, S.pick ? S.pick(V, rM, M) : null);
      for (let t = 0; t < 90 && !M.docked; t += DT) advanceMotion(ride, M, DT);
      assert.ok(M.docked, `${kind}: no para`);
      const F = seatFrame(V.form, V, rM, M, i), way = boardWay(ride, F, key, 1.3, M);
      assert.ok(way.flat().every(Number.isFinite), kind);
      // de la plataforma para adentro: pasos de menos de medio metro, y el piso del barco, que sube despacio
      const top = way.findIndex((p) => p[2] >= L.h + ((key === "out" && V.gates.outZ) || 0) - 1e-6);
      for (let k = top + 1; k < way.length; k++) assert.ok(Math.abs(way[k][2] - way[k - 1][2]) < 0.5, `${kind}: un brinco de ${(way[k][2] - way[k - 1][2]).toFixed(2)} m`);
      const at = way.at(-1); assert.ok(Math.hypot(at[0] - F.p[0], at[1] - F.p[1]) < 2.2, `${kind}: queda lejos del asiento`);
    }
    assert.ok(queueMarks(V, S.n(V)).length === S.n(V), `${kind}: en la fila no cabe una tanda`);
  }
});

test("por cada puerta pasa la persona más alta con afro, sin tocar el letrero", async () => {
  const { TUNING, carveAvatar, normalizeAvatar, statureOf } = await import("../src/avatar/index.js").then(async (m) => ({ ...m, ...(await import("../src/avatar/index.js")) }));
  const { lookFor } = await import("../src/avatar/people.js");
  const who = normalizeAvatar({ ...lookFor("feria", "puerta"), height: 2, weight: 2, hair: { style: "afro", color: "#222222" } });
  const carved = carveAvatar(who), k = TUNING.gait.scale.walkTopM * statureOf(who) / carved.crown;
  let top = 0, side = 0;
  for (let i = 0; i < carved.positions.length; i += 3) { side = Math.max(side, Math.abs(carved.positions[i])); top = Math.max(top, carved.positions[i + 1]); }
  assert.ok(top * k > 3.2, "la persona de la prueba es alta");
  assert.ok(GATE.heightM - GATE.boardM > top * k + 0.3, `el arco deja ${GATE.heightM - GATE.boardM} m y pasa alguien de ${(top * k).toFixed(2)}`);
  assert.ok(GATE.wM > side * k * 2 + 0.6, "a lo ancho también");
  // y bajo el techo de la estación, parada en el andén
  for (const [kind, { view3d: V }] of Object.entries(FERIA)) { const st = V?.coaster?.station; if (st) assert.ok(st.roofM - st.hM > top * k + 0.2, kind); }
});

const RADII = { rueda: 8.96, martillo: 6.72, tagada: 7.68, pulpo: 7.68, sillas: 6.72, barco: 7.68, iriria: 6.08, carrusel: 6.72, tazas: 7.04, chocones: 32, teleferico: 3.2, tuca: 6 };
test("la persona más grande con afro cabe sentada: ni por los lados, ni en el techo, ni en el respaldo de al lado", async () => {
  const { biggest, riderLook, seatedBody } = await import("./lib/seatedBody.mjs");
  const B = Object.values(seatedBody(biggest())), lo = (k) => Math.min(...B.map((b) => b[k])), hi = (k) => Math.max(...B.map((b) => b[k]));
  const body = { back: -lo(0), front: hi(1), half: hi(3), top: hi(5) }, trunk = seatedBody(biggest()), wide = Math.max(trunk.body[3], trunk.legs[3]);
  assert.ok(body.top > 2.8 && body.half > 0.75, "la persona de la prueba es grande");
  const V = (k) => FERIA[k].view3d, BENCH = 0.41, fits = (name, room) => { for (const k in room) assert.ok(room[k] >= body[k] - 1e-9, `${name}: ${k} deja ${room[k].toFixed(2)} m y ocupa ${body[k].toFixed(2)}`); };
  const w = V("rueda"), W2 = w.cabinM[0] / 2, at = w.cabinM[0] * 0.26;
  fits("rueda", { back: W2 - at, half: w.cabinM[1] / 2, top: w.cabinM[2] - 0.32 - (w.benchM - BENCH) });
  assert.ok(w.depthM / 2 > w.cabinM[1] / 2, "la góndola pasa entre los dos aros");
  const j = V("teleferico").cabin; fits("teleferico", { back: j.halfM[0] - j.seatM - 0.14, front: j.seatM, half: j.halfM[1] * 0.94, top: j.eaveM - (j.benchM - BENCH) });
  const h = V("martillo"), feet = h.seatHM - BENCH;
  // detrás de cada quien caben el pelo largo y el bolso, sin meterse en el respaldo; y sus rodillas no topan con el de adelante
  const packed = Math.max(...Array.from({ length: 40 }, (_, i) => Object.values(seatedBody(riderLook(i)))).flat().map((b) => -b[0]));
  h.rowsM.forEach((x, r) => { const plate = r ? x - h.rowBackM + 0.06 : 0.15; assert.ok(x - plate >= Math.min(packed, body.back) - 0.07, `martillo: el respaldo de la fila ${r} se mete ${(packed - x + plate).toFixed(2)} m en la espalda`); if (r) assert.ok(plate - 0.12 > h.rowsM[r - 1] + body.front - 0.02, "martillo: las rodillas topan con el respaldo de adelante"); });
  fits("martillo", { top: h.cabM[2] / 2 - feet, half: h.cabM[1] / 2 - h.sideM + (h.sideM - body.half) });
  assert.ok(h.cabM[1] / 2 - h.sideM >= wide, "no se sale por la ventana"); assert.ok(h.sideM * 2 >= wide * 2, "caben dos por fila");
  assert.ok(h.rowsM.every((x, i) => (h.rowsM[i + 1] ?? h.cabM[0] / 2) - x > body.front), "caben las piernas");
  const o = V("pulpo"); fits("pulpo", { half: o.carM[1] / 2 - 0.04, back: 1 });
  const s = V("sillas"); fits("sillas", { half: s.chairM[2] / 2 + 0.06, top: s.barM - 0.08 + BENCH });
  assert.ok(s.chainM * s.shortK > s.barM + s.yokeM + 0.8, "el separador cuelga de su cadena");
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
  assert.ok(V.armOutM + w < V.landing.edgeM && Math.abs(V.boothM[0]) - V.boothM[2] > l + 0.3, "roza la plataforma o la caseta");
  for (const D of hammerDoors(V)) for (const e of [-1, 1]) { const door = put(hammerHalf(V, hammerCabin(V, rM, rest, 0), e), [(D[0] + D[1]) / 2, 0, V.seatHM - 0.41]); assert.ok(Math.abs(door[2] - V.landing.hM) < 0.4 && Math.abs(door[0]) + 0.4 < V.landing.wM / 2, `se entra a nivel y desde la plataforma: ${door}`); }
  assert.ok(spells(V.sign.text), "al rótulo le faltan letras");
  const foot = V.landing.wM / 2 + (Math.ceil(V.landing.hM / 0.27) - 1) * 0.3 + 0.12; assert.ok(foot < -V.gates.in[0] - 1.2, "la escalera pega en el portón");
});

test("las tazas dan la puerta hacia afuera en la entrada y en la salida, y no se tocan", () => {
  const V = FERIA.tazas.view3d, rM = RADII.tazas, r = V.orbitK * rM, rad = Math.PI / 180;
  assert.ok(Number.isInteger(V.turnsK) && ((V.turnsK % 4) + 4) % 4 === 1, "turnsK");
  for (const deg of [V.gates.inDeg, V.gates.outDeg]) { const F = teacup(V, rM, { spin: deg * rad }, 0); assert.ok(Math.abs(-F.s[0] - Math.cos(deg * rad)) < 1e-6 && Math.abs(-F.s[1] - Math.sin(deg * rad)) < 1e-6, `puerta a ${deg}`); }
  assert.ok(2 * r * Math.sin(Math.PI / V.cups) > V.cup.saucerR * 2, "platillo con platillo");
  assert.ok(r - V.cup.saucerR > V.brewer.islandR, "taza con chorreador"); assert.ok(r + V.cup.lipR < V.baseK * rM && V.baseK * rM < V.landing.edgeM);
});

// ── LA VISTA DESDE AFUERA, EN TERCERA PERSONA (`render/cameras/rideFollow.js`) ──
test("en toda la vía cabe la persona más alta con afro: ni en el suelo, ni en una copa, ni en la pared de la cueva", async () => {
  const { biggest, seatedBody } = await import("./lib/seatedBody.mjs"), { forest } = await import("../src/domain/isle.js");
  const V = FERIA.iriria.view3d, G = isleOf(V), T = G.T, N = V.isle.tunnel, [x0, x1, y0, y1, z0, z1] = seatedBody(biggest()).head;
  for (let i = 0; i < T.N; i++) {
    const F = seatFrame("coaster", V, 6.08, { s: i / T.N * T.L + V.coaster.gapM }, 0), r = T.rows[i], side = [r.up[1] * r.f[2] - r.up[2] * r.f[1], r.up[2] * r.f[0] - r.up[0] * r.f[2], r.up[0] * r.f[1] - r.up[1] * r.f[0]];
    for (const x of [x0, x1]) for (const y of [y0, 0, y1]) for (const z of [z0, z1]) {
      const p = put(F, [x, y, z]), d = p.map((n, k) => n - r.p[k]), on = (a) => a[0] * d[0] + a[1] * d[1] + a[2] * d[2];
      for (const t of forest(V)) assert.ok(!(Math.hypot(p[0] - t.o[0], p[1] - t.o[1]) < t.r && p[2] < t.o[2] + t.h && p[2] > t.o[2] + t.h * 0.3), `una copa de ${t.kind} en el metro ${(i / T.N * T.L).toFixed(0)}`);
      if (G.inside[i]) assert.ok(Math.hypot(on(side) / N.halfM, on(r.up) / N.heightM) < 0.94, `la pared de la cueva en el metro ${(i / T.N * T.L).toFixed(0)}`);
    }
  }
});
test("la cámara que sigue a quien va montado nunca se mete en el cerro, la cueva, una copa ni la estación, ni brinca", () => {
  const V = FERIA.iriria.view3d, G = isleOf(V), T = G.T, N = V.isle.tunnel;
  for (const yaw of [0, 1.4, Math.PI, -1.4]) for (const seat of [0, V.cars - 2]) {
    const mem = {}, M = { s: V.coaster.dockM }, dt = 1 / 30; let was = null, seen = 0, all = 0;
    for (let t = 0; M.s < T.L + V.coaster.dockM && t < 400; t += dt) {
      const v = Math.max(1, T.at(M.s).v * (M.s < T.top ? 0.4 : 1)); M.s += v * dt; M.v = v;
      const F = seatFrame("coaster", V, 6.08, M, seat), q = followRide({ V, M, seat, F, orbit: { yaw, pitch: 0 }, dt, mem }), e = q.eye;
      const near = G.near(e[0], e[1], N.heightM).filter((n) => G.inside[n.i] && Math.abs(n.z - e[2]) < N.heightM + 1 && Math.abs(T.rows[n.i].f.reduce((sum, f, k) => sum + f * (e[k] - T.rows[n.i].p[k]), 0)) < 0.5);
      if (near.length) assert.ok(near.some((n) => { const r = T.rows[n.i], d = e.map((x, k) => x - r.p[k]), z = d[0] * r.up[0] + d[1] * r.up[1] + d[2] * r.up[2], y = Math.sqrt(Math.max(0, d[0] ** 2 + d[1] ** 2 + d[2] ** 2 - z * z)); const m = Math.hypot(y / N.halfM, z / N.heightM); return m < 0.95; }) || caveAir(V, e), `el ojo dentro de la pared de la cueva en ${M.s.toFixed(0)} (${yaw}, ${seat})`);
      else { all++; if (openAt(V, e, 0.1)) seen++; }
      if (was) assert.ok(Math.hypot(...e.map((x, k) => x - was[k])) < v * dt * 2.2 + 0.4, `la cámara brinca en ${M.s.toFixed(0)}`);
      was = e;
    }
    assert.ok(seen / all > 0.985, `el ojo anda ${(100 - seen / all * 100).toFixed(1)} % de la vuelta metido en algo (giro ${yaw}, asiento ${seat})`);
  }
});
test("el barco pasa de noventa grados por los dos lados, baja más rápido de lo que sube y no toca el piso", () => {
  const V = FERIA.barco.view3d, rM = RADII.barco, k = V.pivotK * rM; let hi = 0, lo = 0, fast = 0, still = 0, first = 0;
  const { M, t } = run("barco", rM, (M, t) => { if (t > 40) M.want = 0; return M.docked; }, (M, t) => {
    hi = Math.max(hi, M.th); lo = Math.min(lo, M.th); if (!first && Math.abs(M.th) > Math.PI / 2) first = t;
    if (Math.abs(M.th) < 0.1) fast = Math.max(fast, Math.abs(M.w)); if (Math.abs(M.th) > 1.7) still = Math.max(still, Math.abs(M.w));
  });
  assert.ok(hi > 1.65 && lo < -1.65 && hi < 2.2 && lo > -2.2, `llega a ${(hi * 57.3).toFixed(0)}° y ${(lo * 57.3).toFixed(0)}°`);
  assert.ok(first < 15, `llega en ${first.toFixed(0)} s`); assert.ok(fast > still * 2.5 && fast * k > 9, `abajo pasa a ${(fast * k).toFixed(1)} m/s`);
  assert.ok(M.docked && t < 60, `para en ${t.toFixed(0)} s`);
  // con cualquier inclinación, ni la quilla ni la proa tocan el tablado
  for (let a = -2.2; a <= 2.2; a += 0.05) { const F = shipHull(V, rM, { th: a }), e = V.lengthK * rM / 2; for (const p of [[0, 0, -V.depthM], [e * 0.5, 0, -V.depthM * 0.6], [e, 0, V.sheerM - V.depthM * 0.28], [-e, 0, V.sheerM - V.depthM * 0.28]]) assert.ok(put(F, p)[2] > 0.3, `toca el piso a ${(a * 57.3).toFixed(0)}°`); }
});
test("de la montaña rusa se baja por la plataforma de atrás y se cruza la vía por el puente, por encima del tren", async () => {
  const { biggest, seatedBody } = await import("./lib/seatedBody.mjs");
  const V = FERIA.iriria.view3d, B = V.landing.bridge, T = coasterTrack(V), rM = RADII.iriria, top = seatedBody(biggest()).head[5], ride = { form: V.form, V, rM, S: SEATS.coaster };
  const M = { s: V.coaster.dockM }, F = seatFrame("coaster", V, rM, M, 1), out = boardWay(ride, F, "out", 1.3), into = boardWay(ride, F, "in", 1.3);
  assert.ok(gatesOf(V).out.n[0] < -0.9 && gatesOf(V).in.n[1] < -0.9, "la salida va al costado derecho de quien entra");
  // cada paso que cruza la vía va por el puente, y el tren con la persona más alta pasa por debajo
  for (let k = 1; k < out.length; k++) for (let q = 0; q <= 1; q += 0.05) {
    const p = out[k].map((x, i) => out[k - 1][i] + (x - out[k - 1][i]) * q); if (k === out.length - 1) continue;
    for (const r of T.rows) if (Math.hypot(r.p[0] - p[0], r.p[1] - p[1]) < V.carM[1] / 2) assert.ok(p[2] - 0.34 > r.p[2] + 0.18 + V.floorM + top, `pisa la vía en [${p.map((n) => n.toFixed(1))}]`);
  }
  // se entra y se sale caminando al ras del piso del carro, por el vano de su puerta
  for (const way of [into, out]) { const [a, b] = way.slice(-2); assert.ok(Math.abs(a[2] - b[2]) < 0.05 && Math.abs(a[0] - b[0]) < 0.1, "un escalón en la puerta del carro"); }
  assert.ok(out.at(-2)[1] > 1 && into.at(-2)[1] < -1, "se sube por un lado y se baja por el otro");
  assert.ok(Math.abs(F.p[2] - (T.at(M.s - 2 * V.coaster.gapM).p[2] + 0.18 + V.floorM)) < 0.02, "los pies van sobre el piso del carro"); assert.equal(B.hM > V.landing.hM, true);
});
test("al carrito chocón se sube y se baja por su puerta, sin atravesarlo ni a él ni a los demás", () => {
  const V = FERIA.chocones.view3d, rM = RADII.chocones, ride = { form: "rink", V, rM, S: SEATS.rink }, C = V.car, hw = V.halfK[0] * V.innerK * rM, hh = V.halfK[1] * V.innerK * rM;
  for (let n = 0; n < 60; n++) for (const key of ["in", "out"]) {
    const a = n * 2.399, M = { ...steady(V, n * 3.7, 1), car: { u: Math.cos(a) * (hw - 1.8) * ((n % 5) / 4), v: Math.sin(a) * (hh - 1.8) * ((n % 5) / 4), ang: n * 1.3 } };
    const cars = [...Array(V.drive.n).keys()].map((i) => rinkCar(V, rM, M, i)); if (cars.slice(1).some((o) => Math.hypot(o.p[0] - M.car.u, o.p[1] - M.car.v) < 4.6)) continue;   // apretado contra otro: se choca, no se estaciona
    const F = seatFrame("rink", V, rM, M, 0), way = boardWay(ride, F, key, 1.3, M), own = cars[0];
    for (let k = 1; k < way.length; k++) for (let q = 0; q <= 1; q += 0.05) {
      const p = way[k].map((x, i) => way[k - 1][i] + (x - way[k - 1][i]) * q), rel = [p[0] - own.p[0], p[1] - own.p[1]];
      const x = rel[0] * own.f[0] + rel[1] * own.f[1], y = rel[0] * own.s[0] + rel[1] * own.s[1];
      if (Math.abs(x) < C.bodyM[0] / 2 && Math.abs(y) < C.bodyM[1] / 2 && Math.abs(y) > C.bodyM[1] / 2 - 0.3) assert.ok(x > C.doorM[0] && x < C.doorM[1], `${key} ${n}: cruza el costado en x=${x.toFixed(2)}`);
      if (Math.abs(x) < C.bumperM[0] / 2 - 0.05 && Math.abs(y) < C.bumperM[1] / 2 - 0.15) assert.ok(p[2] > own.p[2] + C.bumperHM - 0.02, `${key} ${n}: atraviesa el hule`);
      for (const o of cars.slice(1)) assert.ok(Math.hypot(o.p[0] - p[0], o.p[1] - p[1]) > 1.6, `${key} ${n}: atraviesa otro carrito`);
    }
  }
});

test("las sillas voladoras vuelan alto por lo que giran, las baja la gravedad, y los pies cuelgan delante del asiento", async () => {
  const { seatedBody, riderLook } = await import("./lib/seatedBody.mjs"), V = FERIA.sillas.view3d, rM = RADII.sillas, deg = 180 / Math.PI;
  let top = 0, low = 99, jump = 0, late = 0, was = null;
  const { M, t } = run("sillas", rM, (M, t) => { if (t > 40) M.want = 0; return t > 41 && M.docked; }, (M, t) => {
    const o = M.fly.map((q) => q[0] * deg); if (t > 25 && t < 40) { top = Math.max(top, ...o); low = Math.min(low, ...o); }
    if (was) jump = Math.max(jump, ...o.map((a, i) => Math.abs(a - was[i]))); was = o; late = Math.max(late, ...M.fly.map((q) => Math.abs(q[1]) * deg));
  });
  assert.ok(low > 42 && top < 66, `vuelan entre ${low.toFixed(0)}° y ${top.toFixed(0)}°`); assert.ok(jump < 2.5, `brincan ${jump.toFixed(1)}° en un cuadro`); assert.ok(late < 20, `se atrasan ${late.toFixed(0)}°`);
  assert.ok(M.docked && t < 75, `para en ${t.toFixed(0)} s`);
  for (let i = 0; i < V.chairs; i++) assert.ok(seatFrame("swings", V, rM, { ...M, power: 0 }, i).p[2] > V.baseM - 0.1, "cuelga sin tocar la base");
  // el borde del asiento queda detrás de las canillas
  for (let i = 0; i < 12; i++) assert.ok(seatedBody(riderLook(i)).legs[0] > -0.6);
  assert.ok(V.chairM[1] <= 0.04 && V.chairM[0] < -0.4);
});
test("de tus ojos a verte montado la cámara va por el camino corto, aunque el juego vaya girando o de cabeza", async () => {
  const { smooth, swapPose } = await import("../src/render/cameras/rideCamera.js"), dot = (a, b) => a.reduce((n, x, i) => n + x * b[i], 0), unit = (v) => v.map((x) => x / Math.hypot(...v));
  // el asiento da vueltas y se vuelca; la vista de afuera lo mira de frente, de atrás o de costado
  for (const side of [0.4, 1.6, 2.9, -2.4]) for (const back of [false, true]) {
    let was = null, spun = 0; const keep = {}, n = 54, seat = (i) => { const a = i * 0.05, r = i * 0.04, f = [Math.cos(a), Math.sin(a), 0], l = [-Math.sin(a), Math.cos(a), 0], up = [0, 1, 2].map((k) => (k === 2 ? 1 : 0) * Math.cos(r) + l[k] * Math.sin(r)), s = [up[1] * f[2] - up[2] * f[1], up[2] * f[0] - up[0] * f[2], up[0] * f[1] - up[1] * f[0]]; return { p: [Math.cos(a) * 5, Math.sin(a) * 5, 3], f, s, up }; };
    for (let i = 0; i <= n; i++) {
      const F = seat(i), on = (x, y, z) => F.p.map((p, k) => p + F.f[k] * x + F.s[k] * y + F.up[k] * z);
      const eyes = { eye: on(0.1, 0, 1.3), aim: on(4, 0, 1.2), up: F.up, fovDeg: 70 }, out = { eye: on(Math.cos(side) * 6, Math.sin(side) * 6, 3), aim: on(0, 0, 1), up: F.up, fovDeg: 55 }, k = smooth(back ? 1 - i / n : i / n);
      const q = swapPose(eyes, out, k, F, 1, keep), look = unit(q.aim.map((x, e) => x - q.eye[e])), mine = [F.f, F.s, F.up].map((e) => dot(look, e)), eye = q.eye.map((x, e) => x - F.p[e]);
      if (k === 0 || k === 1) { const end = k ? out : eyes; assert.ok(Math.hypot(...q.eye.map((x, e) => x - end.eye[e])) < 0.02, "no empieza o no termina en su vista"); }
      if (was) { const step = Math.acos(Math.min(1, dot(mine, was.look))); assert.ok(step < 0.16, `un salto de ${(step * 57).toFixed(0)}° en un cuadro`); assert.ok(Math.hypot(...eye) < 9, "se va lejos"); spun += step; }
      was = { look: mine };
    }
    assert.ok(spun < Math.PI * 1.15, `da ${(spun * 57).toFixed(0)}° de vuelta`);
  }
});
