// EL TELEFÉRICO: que calce con el mapa, que nada se le atraviese, que pare justo en cada estación y que uno quepa en la góndola.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import FERIA from "../src/render/c2d/feriaAssets.json" with { type: "json" };
import { cabinAt, cableLoop, cablePosts, nextDock, stopRoom, toIsleM } from "../src/game/cableway.js";
import { advanceMotion, boardWay, brakeTo, release, seatFrame, steady } from "../src/game/feriaMotion.js";
import { forest, isleOf } from "../src/domain/isle.js";

const V = FERIA.teleferico.view3d, ISLE = FERIA.iriria.view3d, G = isleOf(ISLE), L = cableLoop(V), C = V.cabin, { hypot, abs, max } = Math;
const world = JSON.parse(readFileSync(new URL("../src/world2d/manifest.json", import.meta.url)));
const spots = Array.from({ length: Math.floor(L.L / 0.5) }, (_, i) => { const q = L.at(i * 0.5), p = toIsleM(V, q.p); return { p, f: q.f, s: [-q.f[1], q.f[0]] }; });

test("está parado donde dice el mapa: el túnel y el cable son uno", () => {
  const [A, B] = ["teleferico", "iriria"].map((k) => world.attractions.find((a) => a.kind === k)), ppm = world.meta.pxPerMeter;
  assert.ok(abs((A.x - B.x) / ppm - V.offM[0]) < 0.02 && abs((A.y - B.y) / ppm - V.offM[1]) < 0.02, `${(A.x - B.x) / ppm}, ${(A.y - B.y) / ppm}`);
});

test("la línea es una vuelta sin saltos", () => {
  for (let s = 0; s < L.L; s += 0.5) { const a = L.at(s), b = L.at(s + 0.5); assert.ok(hypot(...a.p.map((x, i) => x - b.p[i])) < 0.56); assert.ok(a.f[0] * b.f[0] + a.f[1] * b.f[1] > 0.85, `quiebre en ${s}`); }
});

test("la góndola no toca el cerro, la vía, un sendero, un árbol ni una torre", () => {
  const trees = forest(ISLE), posts = cablePosts(V).filter((q) => q.kind === "air");
  for (const { p, f, s } of spots) {
    const [u, v, z] = p, box = (x, y) => [u + f[0] * x + s[0] * y, v + f[1] * x + s[1] * y], q = G.cableNear(u, v, 6)?.q, inHill = q && q.kind !== "air";
    const inside = (a, b, r) => { const d = [a - u, b - v]; return abs(d[0] * f[0] + d[1] * f[1]) < C.halfM[0] + r && abs(d[0] * s[0] + d[1] * s[1]) < C.halfM[1] + r; };
    for (const x of [-1, 0, 1]) for (const y of [-1, 1]) { const [a, b] = box(x * C.halfM[0], y * C.halfM[1]); if (!inHill && !G.hallAt(a, b, z) && G.cableNear(a, b, 6)?.q.kind === "air") assert.ok(G.height(a, b) < z - 0.25 + (hypot(a - 22, b - 39) < 5 ? 0.3 : 0), `el cerro en ${a.toFixed(1)}, ${b.toFixed(1)}: ${G.height(a, b)} contra ${z}`); }
    for (const r of G.near(u, v, 4)) { const t = G.T.rows[r.i].p; if (inside(t[0], t[1], 1.3)) assert.ok(t[2] + 3.5 < z - C.bellyM || t[2] - 1 > z + V.line.cableM + 0.4, `la vía en ${t.map((x) => x.toFixed(1))} contra ${z.toFixed(1)}`); }
    for (const r of G.along(u, v, 4)) if (inside(r.q.p[0], r.q.p[1], ISLE.isle.walk.body.headM)) assert.ok(r.z + ISLE.isle.walk.body.hatM < z - C.bellyM || r.z - 0.6 > z + V.line.cableM, `${r.q.trail.id} en ${r.q.p.map((x) => x.toFixed(1))} contra ${z.toFixed(1)}`);
    if (!inHill) for (const t of trees) if (inside(t.o[0], t.o[1], t.r * 0.8)) assert.ok(t.o[2] + t.h < z - 0.3 || t.o[2] > z + 5, `${t.kind} en ${t.o.map((x) => x.toFixed(1))}, alto ${t.h.toFixed(1)}`);
    for (const t of posts) assert.ok(!inside(...toIsleM(V, t.pole).slice(0, 2), 0.3), `una torre en ${toIsleM(V, t.pole).map((x) => x.toFixed(1))}`);
  }
});

test("para justo en las dos estaciones, quieta, y uno entra por su puerta", () => {
  const ride = { V, form: "cableway", rM: 3.2, A: { id: "x" } }, top = { ...ride, V: { ...V, ...V.top } }, M = steady(V, 3, 0); M.want = 1;
  for (const [dock, at] of [[0, ride], [1, top], [0, ride], [1, top]]) {
    const seat = brakeTo(ride, M, dock); let t = 0, was = M.line; assert.ok(seat != null);
    while (!M.docked && t < 60) { advanceMotion(ride, M, 1 / 30); t += 1 / 30; assert.ok(M.line - was < V.line.speedMS / 30 + 0.01 && M.line >= was); was = M.line; }
    assert.ok(M.docked, `estación ${dock}`);
    const F = seatFrame("cableway", V, 3.2, M, seat), way = boardWay(at, F, "in", 1.3, M);
    assert.ok(abs(F.cab.p[2] - (dock ? V.top.standZ : 0.4)) < 0.02); assert.ok(!dock || abs(way[0][2] - V.top.standZ) < 0.01);
    for (let i = 1; i < way.length; i++) assert.ok(abs(way[i][2] - way[i - 1][2]) < 0.3, `grada de ${way[i][2] - way[i - 1][2]}`);
    release(M); for (let i = 0; i < 90; i++) { advanceMotion(ride, M, 1 / 30); assert.ok(abs(M.sway[0]) < 0.14); }
    assert.equal(nextDock(V, M, seat >> 1).dock, 1 - dock); assert.ok(stopRoom(V, M) < 16);
  }
});

test("cruza por adentro las dos montañas y vuelve por fuera de la segunda", () => {
  const go = spots.slice(0, Math.round(L.docks[1] / 0.5)).map((q) => G.hallAt(...q.p, 0.97)), back = spots.slice(Math.round(L.docks[1] / 0.5)).map((q) => G.hallAt(...q.p, 0.97));
  assert.ok(go.includes(G.halls[0]) && go.includes(G.halls[1]) && go.lastIndexOf(G.halls[0]) < go.indexOf(G.halls[1])); assert.ok(back.includes(G.halls[0]) && !back.includes(G.halls[1]));
});

test("la terminal está del otro lado, sobre pilotes, con entrada y salida a su sendero; y el tablado da al islote", () => {
  const t = G.trails.find((q) => q.id === "estacion"), end = G.cable.end.p;
  assert.ok(abs(end[2] - V.top.standZ) < 0.01 && end[2] - G.height(...end) > 4 && end[0] > ISLE.isle.woods.at[0] + ISLE.isle.woods.rM[0] + 20);
  const gates = ["in", "out"].map((k) => toIsleM(V, V.top.gates[k])); assert.ok(hypot(gates[0][0] - gates[1][0], gates[0][1] - gates[1][1]) > 3.4, "los portones no se montan");
  for (const g of gates) { assert.ok(G.along(g[0] + 0.4, g[1], 1.25).some((q) => q.q.trail === t && abs(q.z - V.top.standZ) < 0.1)); assert.ok(!G.railAt(g[0] + 0.3, g[1], V.top.standZ, 0.4), "la baranda no tapa el portón"); }
  const lot = world.feria[0], ppm = world.meta.pxPerMeter, I = world.attractions.find((q) => q.kind === "iriria"), Y = ISLE.isle.islet;
  for (const [u] of Y.necks) assert.ok(lot.mouths.some((b) => hypot(b.x - I.x - u * ppm, b.y - I.y - Y.neckV[0] * ppm) < b.w / 2), "cada paso cae en una boca de la baranda");
  assert.ok(G.isletOut(...toIsleM(V, [0, 0, 0])) < -3, "la estación de abajo se para en el islote");
});

test("el paso queda limpio: ni roca, ni arcos, ni oro, ni palos por donde va la góndola", async () => {
  await import("./lib/viteish.mjs"); const { cloud } = await import("./lib/solidRig.mjs"), { coaster } = await import("../src/render/c2d/iriria.js"), { cableway } = await import("../src/render/c2d/teleferico.js");
  const line = Array.from({ length: Math.ceil(L.L / 0.4) }, (_, i) => { const q = L.at(i * 0.4); return { p: toIsleM(V, q.p), f: q.f }; }), cell = new Map(), key = (u, v) => Math.floor(u / 4) * 1000 + Math.floor(v / 4);
  for (const q of line) for (const a of [-4, 0, 4]) for (const b of [-4, 0, 4]) { const k = key(q.p[0] + a, q.p[1] + b); (cell.get(k) || cell.set(k, new Set()).get(k)).add(q); }
  const isle = cloud((R) => { for (const part of ["still", "inside"]) coaster(R, { rM: 6, t: 0, ph: 0, V: ISLE, part }); }, 0.3, (p, m) => m < 4 && !cell.has(key(p[0], p[1])));
  const own = cloud((R) => cableway(R, { rM: 3, t: 0, ph: 0, V, part: "still" }), 0.3).map(([u, v, z, tag]) => [...toIsleM(V, [u, v, z]), `teleférico, ${tag}`]);
  const hits = new Map(); assert.ok(isle.length > 1e4 && own.length > 1e3);
  for (const [u, v, z, tag] of [...isle, ...own]) for (const q of cell.get(key(u, v)) || []) {
    const du = u - q.p[0], dv = v - q.p[1], x = du * q.f[0] + dv * q.f[1], y = Math.abs(dv * q.f[0] - du * q.f[1]), h = z - q.p[2];
    if (Math.abs(x) > 0.25 || h < -C.bellyM || h > C.apexM + 0.05) continue;
    // la panza, la pared con las bancas y la gente, y el alero
    const half = h < 0 ? C.halfM[1] * 0.6 : h > C.eaveM - 0.15 ? C.halfM[1] + C.roofM[1] + 0.02 : C.halfM[1] + 0.05;
    if (y < half) { const k = `${tag} en ${[u, v].map((a) => Math.round(a / 4) * 4)}`; hits.set(k, [u, v, z].map((a) => +a.toFixed(1)).concat(`a ${h.toFixed(1)} m del piso`)); }
  }
  assert.equal(hits.size, 0, [...hits].slice(0, 25).map(([k, p]) => `${k}: ${p}`).join("\n"));
});

// el cable entra sesgado al salón: el centro del túnel ya iba por adentro y un costado todavía por la peña, sin pared, y se veía afuera
test("mientras un costado va por la peña, ese costado tiene pared", async () => {
  await import("./lib/viteish.mjs"); const { cloud } = await import("./lib/solidRig.mjs"), { coaster } = await import("../src/render/c2d/iriria.js"), tris = [];
  cloud((R) => { for (const part of ["still", "inside"]) coaster({ ...R, skin: (P) => { if (P.some((p) => G.cableNear(p[0], p[1], 9))) tris.push(P); } }, { rM: 6, t: 0, ph: 0, V: ISLE, part }); }, 1, () => true);
  const cell = new Map(), key = (u, v) => Math.floor(u / 3) * 1000 + Math.floor(v / 3);
  for (const T of tris) for (const k of new Set(T.flatMap((p) => [-1, 0, 1].flatMap((a) => [-1, 0, 1].map((b) => key(p[0] + a * 3, p[1] + b * 3)))))) (cell.get(k) || cell.set(k, []).get(k)).push(T);
  const sub = (a, b) => a.map((x, i) => x - b[i]), dot = (a, b) => a.reduce((n, x, i) => n + x * b[i], 0), cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const hit = ([a, b, c], o, d) => { const e = sub(b, a), g = sub(c, a), h = cross(d, g), k = dot(e, h); if (abs(k) < 1e-9) return 99; const s = sub(o, a), u = dot(s, h) / k, q = cross(s, e), v = dot(d, q) / k; return u < -1e-6 || v < -1e-6 || u + v > 1 + 1e-6 ? 99 : dot(g, q) / k; };
  const gaps = []; let n = 0;
  for (const rows of Object.values(G.cable.lanes)) for (const q of rows) if (q.kind !== "air") for (const e of [-1, 1]) for (const h of [0.5, 1.7, 2.9]) {
    const d = [q.s[0] * e, q.s[1] * e, 0], o = [q.p[0], q.p[1], q.p[2] + h], w = o.map((x, i) => x + d[i] * q.half);
    if (G.hollow(...w, 1.02) || G.height(w[0], w[1]) < w[2] + 1.5) continue;
    n++; if (!(cell.get(key(w[0], w[1])) || []).some((T) => { const t = hit(T, o, d); return t > 0 && t < q.half + 0.7; })) gaps.push(`${q.lane} ${w.map((x) => x.toFixed(1))}`);
  }
  assert.ok(n > 150, `${n} rayos`); assert.equal(gaps.length, 0, gaps.slice(0, 12).join("\n"));
});
test("la puerta de la góndola gira en su canto y se abre hacia la plataforma, no hacia adentro", async () => {
  await import("./lib/viteish.mjs"); const { doorHinge } = await import("../src/render/c2d/teleferico.js"), { hinge, put } = await import("../src/game/feriaMotion.js"), C = FERIA.teleferico.view3d.cabin;
  const at = doorHinge(C), F = { p: [0, 0, 0], f: [1, 0, 0], s: [0, 1, 0], up: [0, 0, 1] }, tip = (k) => put(hinge(F, [...at, 0], 1, -1, k), [-2 * at[0], 0, 0]);
  assert.ok(at[1] > C.halfM[1] * 0.95 && at[0] >= C.doorM / 2, "la bisagra va sobre la pared");
  assert.ok(Math.hypot(tip(0)[0] + at[0], tip(0)[1] - at[1]) < 0.01, "cerrada tapa el hueco");
  for (const k of [0.2, 0.5, 1]) assert.ok(tip(k)[1] > at[1] + 0.2, "se abre hacia afuera"); assert.ok(tip(1)[0] > at[0] - 0.05, "y deja libre todo el paso");
});

test("la cerca de la estación encierra a las góndolas mientras van bajitas, y se choca justo donde está dibujada", async () => {
  const { attractionContact } = await import("../src/game/attractionContact.js"), L = cableLoop(V), C = V.cabin, Y = V.gates.yardM, ppm = 3.125, A = { kind: "teleferico", x: 0, y: 0, ang: 0, r: 10 };
  const hit = (u, v, pad = 0) => !!attractionContact(A, { x: u * ppm, y: v * ppm }, pad * ppm, ppm);
  for (let s = -40; s < 40; s += 0.25) {
    const { p, f } = L.at((s + L.L) % L.L); if (p[2] - C.bellyM > ISLE.isle.walk.body.hatM) continue;   // por encima de la cabeza
    for (const x of [-1, 0, 1]) for (const y of [-1, 1]) assert.ok(hit(p[0] + f[0] * x * C.halfM[0] - f[1] * y * C.halfM[1], p[1] + f[1] * x * C.halfM[0] + f[0] * y * C.halfM[1]), `la góndola se sale de la cerca a ${s} m`);
  }
  Y.forEach((a, i) => { const b = Y[(i + 1) % Y.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = [(b[1] - a[1]) / l, (a[0] - b[0]) / l], m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; assert.ok(!hit(m[0] + n[0] * 0.6, m[1] + n[1] * 0.6, 0.5) && hit(m[0] + n[0] * 0.4, m[1] + n[1] * 0.4, 0.5) && hit(m[0] - n[0] * 0.4, m[1] - n[1] * 0.4), `el tramo ${i} no choca donde está`); });
});

test("la cerca del teleférico deja pasar por el camino del islote hacia el puente", async () => {
  const { attractionContact } = await import("../src/game/attractionContact.js");
  const Y = ISLE.isle.islet, A = { kind: "teleferico", x: V.offM[0], y: V.offM[1], ang: 0, r: 3.2 };
  const camino = Y.paths.find((p) => p[0][0] > Y.at[0] && p.at(-1)[1] > Y.at[1]);
  for (let i = 1; i < camino.length; i++) {
    const [u, v] = camino[i - 1], [x, y] = camino[i];
    for (let k = 0; k <= 1; k += 0.025) {
      const p = { x: u + k * (x - u), y: v + k * (y - v) };
      assert.ok(!attractionContact(A, p, 0.8, 1), `cerca atravesada en ${p.x}, ${p.y}`);
    }
  }
});
