// VIAJE A IRIRIA — la montaña rusa de la feria: sale del tablado hacia una isla en el mar, sube el cerro entre el bosque, cae
// al río, atraviesa un túnel de LUZ y cruza por dentro la montaña, donde están las estrellas.
//
// El cuento es de la tradición bribri (Talamanca) y está contado con lo que dicen las fuentes de
// `docs/design/viaje-a-iriria.md`: Iriria es la niña tierra; el mundo, una gran casa cónica con la bóveda de techo, y las
// estrellas, las puntas de los bejucos que la amarran; Duwàlök, el dueño de los animales, cura a la danta que hirieron. Ni
// Sibö ni los objetos de los awapa se dibujan.
//
// La forma es código; las medidas (metros), las tintas, los animales y dónde va cada uno son data (`feriaAssets.json →
// iriria.view3d`). El terreno lo calcula `domain/isle.js` y la vía `game/coasterTrack.js`, los mismos que mide la prueba.
import { bulbText } from "./bulbFont.js";
import { thatchRoof } from "./thatch.js";
import { pondOut, pondShore } from "../../domain/islePond.js";
import { isleWaters, paintSheets } from "./isleWater.js";
import { liftShafts, liveLifts } from "./isleLifts.js";
import { LIVE } from "./world3dLive.js";
import MATERIALS from "../../assets/materials.json" with { type: "json" };
import { piece } from "./rigPiece.js";
import { rail, stairs } from "./feriaGates.js";
import { GATE, bridgeOf, forkGates, landingOf } from "../../game/feriaGates.js";
import { gateLeaves, isleGate } from "./isleGate.js";
import { exitGates, exitOpen } from "../../domain/isleExits.js";
import { inTrain, podsOf, forest, isleOf, trackPosts, rnd } from "../../domain/isle.js";
import { along, animalAt, fauna } from "../../domain/isleFauna.js";
import { SPECIES, band, cone, creature, hollow, isMesh, leaning, lump, mix, pick, planted, rock } from "./isleFlora.js";
import { inPorch, mouths } from "../../domain/isleMouths.js";
import { groundOf, toLine } from "./isleGround.js";
import { TILE, tiled, tilesOf, lipTile, runOf, hallInk, MOUTH_ROWS, cutter, lined, holes, inkAt, mist, insides, trailsOf, lining, trim, cuff, vines, doorAt } from "./isleTrails.js";
import { evenLight, face, rockLight, shellOf } from "./isleCave.js";
import { WELL, WELL_END, doorOpen, wellGap } from "../../domain/isleHouse.js";
import { coasterTrack } from "../../game/coasterTrack.js";
import { doorK, frame, gateK, hinge, occupied, put, seatCount, seatFrame, steady, turned, trainCar } from "../../game/feriaMotion.js";
import { hypot } from "../../domain/hypot.js";
import { TOP, WALL_U, WALL_V, WALL_D, blocksOf } from "./isleBlocks.js";

const TAU = Math.PI * 2, { cos, sin, min, max, round, floor } = Math;
const sideOf = (r) => [r.up[1] * r.f[2] - r.up[2] * r.f[1], r.up[2] * r.f[0] - r.up[0] * r.f[2], r.up[0] * r.f[1] - r.up[1] * r.f[0]];
const frameOf = (r) => ({ p: r.p, f: r.f, up: r.up, s: sideOf(r) });

// ── LA ISLA ──
/** EL CUADRO del suelo donde cae el pedazo (i, j) de lado `B` a `z` metros: su tinta, su cara y si es de la ladera de zacate. Lo piden el terreno y la orilla de la lagunita, así pegan sin raya. */
function blockAt(V, B) {
  const I = V.isle, G = isleOf(V), [bu, bv] = [I.cliff.u[0], I.cliff.v], Q8 = blocksOf(V), BM = Q8.W, BH = Q8.H, blocks = new Map(), bn = max(1, round(BM / B)), { zone } = groundOf(V), hillside = hillsideOf(V);
  return (i, j, z) => {
    const u0 = bu + (i + 0.5) * B, v0 = bv + (j + 0.5) * B, fine = G.isletOut(u0, v0) < 0.5, a = fine ? i : floor(i / bn), b = fine ? j : floor(j / bn), k0 = a * 8000 + b + fine * 1e8; let L = blocks.get(k0);
    if (!L) { const u = fine ? u0 : Q8.midU(a), v = fine ? v0 : Q8.midV(b), r = Q8.own(a, b), shore = [-1, 1].some((x) => [-1, 1].some((y) => G.height(u + x * (fine ? B : BM) * 0.7, v + y * (fine ? B : BM) * 0.7) < I.landM - 1)), [du, dv] = fine ? G.slope(u, v, B) : [r.du, r.dv], s = hypot(du, dv);
      const pool = !fine && Math.hypot(s, 1) * 0.62 <= 1 && v > I.cliff.v + 0.5 && pondOut(I.spring, u, v) < I.spring.flatM;   // (alrededor de la lagunita, la retícula de lo plano: cortados por alto salían aros verdes)
      L = { u, v, s, du, dv, pool, c: fine ? 0 : Q8.lean(a, b), shore, by: new Map(), n: [-du, -dv, 1].map((x) => x / hypot(du, dv, 1)), z: G.height(u, v) }; L.steep = L.c > 0 || shore; blocks.set(k0, L);
      if (pool) { L.c = 0; L.steep = false; }
    }
    // Las dos mitades de un cuadro comparten orientación y material. En una pared
    // cambia el color al cortar la franja, nunca por la diagonal del triángulo.
    z = L.steep ? (floor(z / BH) + 0.5) * BH : L.z;
    // LA LADERA DE LA CASCADA, toda de zacate: del costado de la gruta a donde sale el teleférico y todo el frente, con los mismos cuadros del cerro contados sobre la pared
    const inside = (B) => u0 > B[0] && v0 > B[1] && u0 < B[2] && v0 < B[3], [X, W, F] = [I.crag.side, I.crag.turf, I.crag.face], by = !L.pool && inside(X) && z > X[4] && z < X[5], there = inside(W), turf = by || there && z > W[4] && (z < W[5] || L.s > 0.8) || inside(F) && L.s > 0.8 && z > I.waterM + 0.3, l = L.steep || by ? floor(z / BH) : 0, key = l + (by ? 1000 : 0); let T = L.by.get(key);
    if (!T) {
      // un cuadro de pared se mide donde la ladera pasa por su medio, así todos los pedacitos que lo forman dan lo mismo
      let u = L.u, v = L.v; const h = L.steep || by ? (l + 0.5) * BH : L.z; if (L.c) for (let q = 0; q < 8; q++) { const [du, dv] = G.slope(u, v, 1), k = (h - G.height(u, v)) / (L.c === WALL_U ? du : dv || 1e-6), step = max(-1.5, min(1.5, Number.isFinite(k) ? k : 0)); if (L.c === WALL_U) u += step; else v += step; }
      if (hypot(u - L.u, v - L.v) > BM * 2.5) { u = L.u; v = L.v; }
      const [du, dv] = L.c ? G.slope(u, v, BM) : [L.du, L.dv], t = Q8.shade(L.c, [fine ? i * BM : u, fine ? j * BM : v, h]);
      const Z = zone(u, v, h, hypot(du, dv));
      T = { ink: (fine ? pick(Z.list[0][0], Z.k) : Q8.melt(Z.list.map(([p, w]) => [pick(p, t), w]))), n: L.c ? [-du, -dv, 1].map((x) => x / hypot(du, dv, 1)) : L.n }; L.by.set(key, T);
    }
    return { ink: T.ink, L, n: T.n, cut: !L.pool && (L.steep || by || there || turf), crag: turf ? hillside : null, level: L.pool, flat: L.pool || L.s < 0.75 };
  };
}
/** `which`: "land", sólo el terreno; "rest", lo que tiene encima (en hilos aparte cada mitad es un pedido); sin decir, todo. */
function island(R, V, which = null) {
  const I = V.isle, K = I.inks, G = isleOf(V), mesh = isMesh(R), n = mesh ? 1 : I.lowCells, B = I.cellM * n, T = G.T, bottom = mesh ? I.seaM - (I.shelf.fromM - I.seaM) * I.shelf.k + 0.4 : I.landM - 2;
  const [bu, bv] = [I.cliff.u[0], I.cliff.v], [i0, i1] = [0, 2].map((e) => Math.ceil((G.box[e] - bu) / B)), [j0, j1] = [1, 3].map((e) => Math.ceil((G.box[e] - bv) / B));
  // LA BOCA DE UN TÚNEL, del tren o de un sendero: el cuadro que topa con él se parte, y los pedacitos que caen adentro no se ponen
  const cut = cutter(V, "land"), near = (P) => holes(V).some(([a, b, c, d, e, f]) => max(P[0][0], P[2][0]) > a && min(P[0][0], P[2][0]) < d && max(P[0][1], P[2][1]) > b && min(P[0][1], P[2][1]) < e && max(...P.map((p) => p[2])) > c && min(...P.map((p) => p[2])) < f);
  const sample = mesh ? G.knot : G.lowKnot;
  const knot = (i, j) => { const z = sample(i * n, j * n), du = (sample((i + 1) * n, j * n) - sample((i - 1) * n, j * n)) / B / 2, dv = (sample(i * n, (j + 1) * n) - sample(i * n, (j - 1) * n)) / B / 2; return { p: [bu + i * B, bv + j * B, z], n: [-du, -dv, 1].map((x) => x / hypot(du, dv, 1)), s: hypot(du, dv) }; };
  const at4 = (Q, x, y) => { const m = (k) => (x > y ? k(Q[0]) + x * (k(Q[1]) - k(Q[0])) + y * (k(Q[2]) - k(Q[1])) : k(Q[0]) + y * (k(Q[3]) - k(Q[0])) + x * (k(Q[2]) - k(Q[3]))); return { p: [0, 1, 2].map((e) => m((q) => q.p[e])), n: [0, 1, 2].map((e) => m((q) => q.n[e])), s: m((q) => q.s) }; };
  // TODO EL SUELO VA EN CUADROS, como la peña de adentro del cerro: cada uno de un solo tono y con su propia cara
  // (la orilla del mar también se parte por alto: arena arriba, arrecife abajo, y la raya entre los dos sale pareja)
  // CADA BLOQUE MIDE `blockM`: en lo plano, de lado a lado; en una pared, a lo largo de ella y de alto, así que ninguno sale delgadito aunque el
  // terreno vaya parado o doblado. El tono y la cara son los del bloque, no los del pedacito que se arma
  const Q8 = blocksOf(V), BH = Q8.H, block = blockAt(V, B);
  // EL FONDO DEL AGUA no va en cuadros: el agua es transparente, y un fondo a parches se ve como agua a parches. Desde la orilla el bloque se va
  // fundiendo en una sola tinta que cambia con la hondura: arena mojada, y lo hondo
  const { levelAt } = isleWaters(V), hex = (c) => [1, 3, 5].map((k) => parseInt(c.slice(k, k + 2), 16)), melt = (a, b, k) => k <= 0 ? a : k >= 1 ? b : "#" + hex(a).map((x, e) => round(x + (hex(b)[e] - x) * k).toString(16).padStart(2, "0")).join("");
  const under = (p, own) => { const lv = max(levelAt(p[0], p[1]), I.shelf.wetM), d = lv - p[2]; return d < -0.35 ? own : melt(own, melt(K.bed[0], K.bed[1], d / 1.8), (d + 0.35) / 0.4); };
  const slab = (P, i, j) => { const { ink, n, crag, level, flat } = block(i, j, P.reduce((a, p) => a + p[2], 0) / P.length); if (crag) { asCrag(R, V, P, crag, flat); return; } const c = P.map((p) => (level && pondOut(I.spring, p[0], p[1]) > 0.3 ? ink : under(p, ink))); for (let k = 1; k + 1 < P.length; k++) R.skin([P[0], P[k], P[k + 1]], [c[0], c[k], c[k + 1]], [n, n, n]); };
  // en una pared, el triángulo se parte a los altos donde cambia de bloque
  const slice = (P, i, j, put = slab) => {
    const zs = P.map((p) => p[2]), lo = floor(min(...zs) / BH), hi = floor(max(...zs) / BH); if (lo === hi || !block(i, j, min(...zs)).cut) { put(P, i, j); return; }
    const clip = (P, z, up) => { const out = []; P.forEach((a, k) => { const b = P[(k + 1) % P.length], x = (a[2] - z) * up, y = (b[2] - z) * up; if (x >= 0) out.push(a); if (x * y < 0) { const t = x / (x - y); out.push(a.map((q, e) => q + (b[e] - q) * t)); } }); return out; };
    for (let l = lo; l <= hi; l++) { const Q = clip(clip(P, l * BH, 1), (l + 1) * BH, -1); if (Q.length > 2) put(Q, i, j); }
  };
  const lipLight = mesh && rockLight(V), gates = mesh ? mouths(V).filter((M) => M.built) : [];
  // un pedazo, con la cara hacia donde se le mira
  const toward = (P, eye) => { const [a, b, c] = P, x = [0, 1, 2].map((e) => b[e] - a[e]), y = [0, 1, 2].map((e) => c[e] - a[e]); return (x[1] * y[2] - x[2] * y[1]) * (eye[0] - a[0]) + (x[2] * y[0] - x[0] * y[2]) * (eye[1] - a[1]) + (x[0] * y[1] - x[1] * y[0]) * (eye[2] - a[2]) < 0 ? [...P].reverse() : P; };
  // el grueso de una boca, de su orilla (a → b) al túnel
  const grow = (M, a, b, i) => { const to = (p) => M.tube(...M.local(p).slice(0, 2)); tiled(R, lipLight, [a, b, to(b), to(a)].map((p) => lipTile(M, p)), M.rail ? railInk(V, M.o) : inkAt(V, M.tube(0, 1)), M.seed, M.spot(0, M.highM * 0.4, M.back)); };
  // el grueso arranca en el umbral donde el cerro ya viene alto, y si no, donde su loma alcanza el arco: así no queda ni un hueco en la orilla
  if (which !== "rest") for (const M of gates) M.ring.slice(0, 26).forEach((A, i) => { const B = M.ring[i + 1], at = (t) => [mix(A[0], B[0], t), mix(A[1], B[1], t)], n = max(1, Math.ceil(hypot(B[0] - A[0], B[1] - A[1]) / 0.2)), under = ([x, y]) => { for (let d = M.face; d < M.back; d += 0.1) { const q = M.spot(x * 1.02, y, d); if (G.height(q[0], q[1]) > q[2]) return d; } return null; };
    for (let k = 0; k < n; k++) { const p = at(k / n), q = at((k + 1) / n); const a = under(p), b = under(q); if (a !== null || b !== null) R.at(1, () => grow(M, M.spot(...p, a ?? b), M.spot(...q, b ?? a), i)); } });
  if (which !== "rest") for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) {
    const Q = [knot(i, j), knot(i + 1, j), knot(i + 1, j + 1), knot(i, j + 1)], P = Q.map((q) => q.p), z = max(...P.map((p) => p[2])), low = min(...P.map((p) => p[2])); if (z < bottom) continue;
    if (!mesh) { R.at(z, () => R.poly(P, block(i, j, (z + low) / 2).ink)); continue; }
    const lay = (T) => slice(T, i, j);
    // LAS BOCAS se cortan con su misma curva, y de la orilla sale el grueso hasta el túnel: ni borde ni marco
    const own = gates.filter((M) => M.holds3(P)); if (own.length) { const hill = [];
      let left = [[P[0], P[1], P[2]], [P[0], P[2], P[3]]]; for (const M of own) {
        left = left.flatMap((T) => {
          const [before, rest] = M.parted(T, M.face), [mid, deep] = rest.length > 2 ? M.parted(rest, M.back) : [[], []];
          // delante del umbral, lo que la loma sube de más se rebaja en rampa hasta el piso —así calza con el terreno de al lado—, y sus costados son cerro todavía
          if (before.length > 2) {
            const C = M.carve(before), brim = (d) => M.sill + max(0, M.face - d - 0.8) * 1.5, ramp = (p) => { const [x, y, d] = M.local(p); return M.spot(x, min(y, brim(d)), d); }, over = (p) => { const [, y, d] = M.local(p); return y > brim(d); }; hill.push(...C.out);
            if (C.left.length > 2) {
              const under = trim(over, C.left), top = trim((p) => !over(p), C.left); if (under.length > 2) hill.push(under); if (top.length > 2) hill.push(top.map(ramp));
              for (const [a, b, i] of C.lips) if (i !== 26) { if (over(a) || over(b)) { const leg = i < 3 || i > 22, deep = (p) => { const [x, y] = M.local(p); return M.spot(x, y, M.face); }; hill.push(toward(leg ? [a, b, ramp(b), ramp(a)] : [a, b, deep(b), deep(a)], M.spot(0, 1, M.face - 1))); } }
            }
          }
          if (mid.length > 2) { const C = M.carve(mid); hill.push(...C.out); for (const [a, b, i] of C.lips) if (i !== 26) grow(M, b, a, i); }
          return deep.length > 2 ? [deep] : []; }); }
      hill.forEach(lay); for (const T of left) { const Q = trim(cut, T); if (Q.length > 2) lay(Q); } continue;
    }
    if (!near(P)) { lay([P[0], P[1], P[2]]); lay([P[0], P[2], P[3]]); continue; }
    // alrededor de una boca el cuadro va partido en pedacitos, y los que caen adentro no se ponen
    const m = z - low > 2.4 ? 16 : 8, g = Array.from({ length: m + 1 }, (_, y) => Array.from({ length: m + 1 }, (_, x) => at4(Q, x / m, y / m).p));
// el que queda a caballo se corta por la raya misma, y no por pedacitos enteros: la orilla sale lisa
    const c = g.map((l) => l.map((p) => cut(p))), edge = (a, b) => { let lo = 0, hi = 1; for (let k = 0; k < 6; k++) { const t = (lo + hi) / 2; if (cut(a.map((x, e) => mix(x, b[e], t)))) hi = t; else lo = t; } return a.map((x, e) => mix(x, b[e], lo)); };
    // (si la boca no lo toca, va entero)
    if (!c.some((l) => l.some(Boolean))) { lay([P[0], P[1], P[2]]); lay([P[0], P[2], P[3]]); continue; }
    // y por cuartos: el cuarto que queda libre va en dos triángulos
    const tri = (T) => { const out = []; T.forEach(([y, x], k) => { const [y1, x1] = T[(k + 1) % 3], a = g[y][x], b = g[y1][x1]; if (!c[y][x]) out.push(a); if (c[y][x] !== c[y1][x1]) out.push(c[y][x] ? edge(b, a) : edge(a, b)); }); if (out.length > 2) lay(out); };
    const part = (x0, y0, w) => {
      let hit = false, all = true; for (let y = y0; y <= y0 + w; y++) for (let x = x0; x <= x0 + w; x++) if (c[y][x]) hit = true; else all = false; if (all) return;
      if (!hit && (x0 === y0 || x0 >= y0 + w || y0 >= x0 + w)) { tri([[y0, x0], [y0, x0 + w], [y0 + w, x0 + w]]); tri([[y0, x0], [y0 + w, x0 + w], [y0 + w, x0]]); return; }
      if (w === 1) { tri([[y0, x0], [y0, x0 + 1], [y0 + 1, x0 + 1]]); tri([[y0, x0], [y0 + 1, x0 + 1], [y0 + 1, x0]]); return; } const h = w / 2; for (const x of [x0, x0 + h]) for (const y of [y0, y0 + h]) part(x, y, h);
    };
    part(0, 0, m);
  }
  if (which === "land") return;
  // cada mata, plantada: el tronco baja hasta el suelo más hondo que toca, y las raíces, cada una hasta el suyo
  const ground = (u, v) => G.height(u, v);
  for (const t of forest(V)) { const Q = I.trees[t.kind]; R.at(t.o[2] + t.h * 0.5, () => { planted(R, t.o, Q, ground, t); hollow(leaning(R, t), (R) => SPECIES[Q.form](R, t.o, t.h, t.r, { ...Q, ground }, t.a)); }); }
  // las piedras del agua y de la orilla
  for (const [u, v, r] of I.stones) R.at(0.4, () => rock(R, [u, v, max(I.waterM, G.height(u, v)) + r * 0.15], r, K.rock));
  for (const [u, v, r, z, i] of G.boulders) R.at(z, () => rock(R, [u, v, z], r, MATERIALS.coast.rocks, i));
  collar(R, V, G); summit(R, V, G);
  // las perchas: un palo seco con su rama, para los que viven arriba
  for (const c of I.placed) if (c.perch) { const z = G.height(...c.at), h = c.upM - 0.06, d = c.deg * Math.PI / 180, s = [-sin(d), cos(d)], [u, v] = c.at, p = (a, b) => [u + s[0] * a, v + s[1] * a, z + b]; R.at(z + 1, () => { R.line([p(0.9, -0.5), p(0.8, h * 0.6), p(0.62, h + 0.7)], 0.24, K.wood[0]); R.line([p(0.74, h - 0.25), p(0, h), p(-0.8, h + 0.05)], 0.15, K.wood[1]); R.line([p(0.7, h * 0.7), p(1.3, h * 0.95)], 0.1, K.wood[0]); R.poly([p(-0.8, h + 0.05), p(-1.05, h + 0.3), p(-0.7, h + 0.25)], K.moss[0]); R.poly([p(1.3, h * 0.95), p(1.55, h * 1.1), p(1.2, h * 1.12)], K.moss[1]); }); }
  for (const g of exitGates()) isleGate(R, g, { text: GATE.out.text, z: g.p[2] });
  islet(R, V); house(R, V); hoops(R, V); trailsOf(R, V);
  // las mazorcas de cacao que alumbran la subida
  for (const { p, z, foot, i } of podsOf(V)) R.at(z, () => { R.line([[...p, foot], [...p, z]], 0.16, K.wood[0]); lump(R, [...p, z + 0.5], 0.36, 0.68, [pick(K.pods, i), pick(K.pods, i)]); if (!R.shadow) for (let k = 0; k < 6; k++) R.glow([p[0] + cos(k / 6 * TAU) * 0.33, p[1] + sin(k / 6 * TAU) * 0.33, z + 0.5 + (k % 2 - 0.5) * 0.4], 0.07, pick(V.inks.bulbs, k)); });
}
/** LA ORILLA de la lagunita: la arena que entra al agua, su franja de zacate, el borde del salto, las piedras en montoncitos, los juncos y los lirios. */
function shoreBank(R, V, G, stone) {
  const I = V.isle, K = I.inks, S = I.spring, N = S.stones, W = S.reeds, E = pondShore(S, 0.55), z = S.zM, on = ({ p, o }, d, h) => [p[0] + o[0] * d, p[1] + o[1] * d, h];
  const heapAt = (m) => rnd(floor(m / 1.9), 83) * (0.8 + 0.2 * cos((m / 1.9 % 1 - 0.5) * 4));   // dónde hay un montoncito
  // de adentro hacia afuera: [cuánto de la orilla, alto, tintas]; la última fila va a dar al cerro, y donde el cerro se acaba, a su canto
  const rows = E.map((e) => { let d = 1.15; for (let k = 0.5, top = -9; k <= 1.16; k += 0.05) { const h = G.height(...on(e, k, 0).slice(0, 2)); if (h > top + 0.02) { top = h; d = k; } } const far = on(e, d, 0); return [on(e, -0.75, z - 0.5), on(e, -0.05, z - 0.03), on(e, 0.4, z + 0.12), [far[0], far[1], G.height(far[0], far[1]) - 0.03]]; });
  // el zacate que toca la arena: partido por las mismas rayas del cerro, cada pedacito con el tono y la cara de su cuadro
  const B = I.cellM, [bu, bv] = [I.cliff.u[0], I.cliff.v], Q8 = blocksOf(V), block = blockAt(V, B), ku = (p) => (p[0] - bu) / B, kv = (p) => (p[1] - bv) / B;
  const lawn = (P) => Q8.rule(P, ku, ku, (P1) => Q8.rule(P1, kv, kv, (T) => {
    const m = [0, 1].map((e) => T.reduce((s, p) => s + p[e], 0) / T.length), { ink, n, crag, flat } = block(floor(ku(m)), floor(kv(m)), G.height(...m));
    if (crag) asCrag(R, V, T, crag, flat); else for (let k = 1; k + 1 < T.length; k++) R.skin([T[0], T[k], T[k + 1]], [ink, ink, ink], [n, n, n]);
  }));
  const dry = (e, q) => q[1] > I.cliff.v + 0.05 && G.height(q[0], q[1]) > z - 1.2;
  if (isMesh(R)) R.at(z, () => {
    for (let i = 0; i + 1 < E.length; i++) for (let k = 0; k < 3; k++) { const P = [rows[i][k], rows[i + 1][k], rows[i + 1][k + 1], rows[i][k + 1]]; if (k > 1) { if (P.every((p) => dry(E[i], p))) lawn(P); } else R.poly(P, pick(K.sand, floor(rnd(i >> 1, k, 71) * 9))); }
    // el borde de piedra por donde se derrama
    for (let i = 0; i < 6; i++) { const w = I.fall.wM / 6, u = S.at[0] + (i - 2.5) * w; R.box(u, I.cliff.v + 0.28, z - 0.9, z - 0.09 - rnd(i, 72) * 0.05, 0.62, w * 1.02, pick(MATERIALS.coast.rocks, i)); }
  });
  for (const [i, e] of pondShore(S, N.everyM).entries()) {
    const near = Math.min(e.m, e.L - e.m), throat = near < N.throatM, heap = heapAt(e.m); if (near < 0.3 || (!throat && heap < 0.6)) continue;
    const r = throat ? mix(N.rM[1], N.rM[1] * 0.7, near / N.throatM) * (0.85 + rnd(i, 73) * 0.3) : mix(...N.rM, min(1, (heap - 0.6) * 5) * (0.5 + rnd(i, 74) * 0.5)); stone(on(e, r * 0.45, 0).slice(0, 2), r, i);
    if (!throat && rnd(i, 75) < 0.6) stone(on(e, r * 1.3 + 0.1, 0).slice(0, 2), r * 0.45, i + 90);
  }
  // donde el agua se derrama, las piedras de la orilla se juntan con las de la cascada: no queda ni un canto suelto entre unas y otras
  for (const e of [-1, 1]) for (const [k, [du, dv, r]] of N.lip.entries()) R.at(z + 1, () => rock(R, [max(S.at[0] + e * (I.fall.wM / 2 + du), I.brink.u + 0.1 + r), I.cliff.v + dv, z + r * 0.1], r, MATERIALS.coast.rocks, k + (e > 0 ? 40 : 50)));
  if (!isMesh(R)) return;
  const back = pondShore(S, 0.4).filter((e) => Math.min(e.m, e.L - e.m) > N.throatM + 0.6 && heapAt(e.m) < 0.6);
  for (let c = 0; c < W.n && back.length; c++) { const e = back[floor((c + 0.5) / W.n * back.length)], o = on(e, -0.12 + rnd(c, 76) * 0.3, z - 0.15); for (let b = 0; b < 5; b++) { const a = rnd(c, b, 77) * TAU, h = mix(...W.hM, rnd(c, b, 78)), p = [o[0] + cos(a) * 0.14, o[1] + sin(a) * 0.14, o[2]], q = [p[0] + cos(a) * h * 0.16, p[1] + sin(a) * h * 0.16, p[2] + h]; R.at(z + 0.3, () => { R.line([p, q], 0.05, pick(W.inks, b + c)); if (b === 0) R.line([q, [q[0], q[1], q[2] + 0.2]], 0.1, W.tip); }); } }
  for (const [n, [u, v, r]] of S.lilies.at.entries()) R.at(z + 0.05, () => { const a0 = rnd(n, 79) * TAU, P = Array.from({ length: 8 }, (_, i) => { const a = a0 + 0.3 + i / 7 * (TAU - 0.6); return [u + cos(a) * r, v + sin(a) * r, z + 0.05]; }); R.poly([[u, v, z + 0.05], ...P], pick(S.lilies.leaf, n)); if (n % 2 === 0) for (let i = 0; i < 6; i++) { const a = i / 6 * TAU, k = r * 0.42; R.poly([[u, v, z + 0.08], [u + cos(a - 0.4) * k * 0.7, v + sin(a - 0.4) * k * 0.7, z + 0.2], [u + cos(a) * k, v + sin(a) * k, z + 0.28], [u + cos(a + 0.4) * k * 0.7, v + sin(a + 0.4) * k * 0.7, z + 0.2]], S.lilies.flower[i % 2]); } });
}
/** LO DE ARRIBA: las piedras de la pocita de donde sale la cascada, y la fogata con sus troncos para sentarse. */
function summit(R, V, G) {
  const I = V.isle, K = I.inks, S = I.spring, f = I.campfire;
  // ninguna se sale del borde de la montaña: la que quedaría en el aire se corre hacia el agua, y si aun así no cabe, va más chica
  const seat = ([u, v], r) => {
    const held = (x, k) => { for (let e = 0; e < 12; e++) { const a = e / 12 * TAU, b = v + sin(a) * (k + 0.3); if (b < I.cliff.v + 0.1 || x - k < I.brink.u + 0.1 || G.height(x + cos(a) * (k + 0.3), b) < S.zM - 1.2) return false; } return true; };
    for (let k = r; k > 0.16; k *= 0.88) for (let d = 0; d <= 0.9; d += 0.15) { const x = u + Math.sign(S.at[0] - u) * d; if (held(x, k)) return [[x, v], k]; }
    return null;
  };
  const stone = (p, r, i) => { const q = seat(p, r); if (q) R.at(S.zM + 1, () => rock(R, [...q[0], S.zM + q[1] * 0.12], q[1], MATERIALS.coast.rocks, i)); };
  shoreBank(R, V, G, stone);
  const z = G.height(...f.at);
  R.at(z + 0.4, () => {
    for (let i = 0; i < 9; i++) { const a = i / 9 * TAU; rock(R, [f.at[0] + cos(a) * f.rM, f.at[1] + sin(a) * f.rM, z + 0.12], 0.3, K.rock, i); }
    R.box(...f.at, z, z + 0.06, f.rM * 1.5, f.rM * 1.5, K.night);
    for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + 0.4; R.line([[f.at[0] + cos(a) * f.rM * 0.8, f.at[1] + sin(a) * f.rM * 0.8, z + 0.1], [f.at[0] - cos(a) * 0.1, f.at[1] - sin(a) * 0.1, z + 0.75]], 0.2, K.wood[i % 2]); }
    for (const deg of f.logsDeg) { const a = deg * Math.PI / 180, o = [f.at[0] + cos(a) * f.logsM, f.at[1] + sin(a) * f.logsM], s = [-sin(a), cos(a)]; for (const [q, w, ink] of [[1.15, 0.62, K.wood[0]], [1.17, 0.4, K.wood[1]]]) R.line([[o[0] - s[0] * q, o[1] - s[1] * q, z + 0.32], [o[0] + s[0] * q, o[1] + s[1] * q, z + 0.32]], w, ink); }
  });
}
/** El fuego, de bloques de luz que suben y se achican, con sus chispas y su humito. */
const campfire = (R, V, t) => fire(R, V.isle.inks, V.isle.campfire, isleOf(V).height(...V.isle.campfire.at) + 0.15, t);
function fire(R, K, f, z, t, smoke = 7) {
  for (let i = 0; i < f.flames; i++) {
    const q = (t * f.flameHz * (0.8 + 0.4 * rnd(i, 1)) + rnd(i, 2)) % 1, a = rnd(i, 3) * TAU, r = f.rM * 0.55 * (1 - q) * rnd(i, 4), k = f.flameM * (1 - q) ** 0.7 * (0.6 + 0.4 * rnd(i, 5)), ink = K.flame[min(K.flame.length - 1, floor(q * 1.25 * K.flame.length))], w = 0.5 * k;
    piece(R, `iriria:llama:${ink}`, { p: [f.at[0] + cos(a) * r + sin(t * 5 + i) * 0.06, f.at[1] + sin(a) * r, z + 0.15 + q * f.highM], f: [w, 0, 0], up: [0, 0, w * 1.3], s: [0, w, 0] }, (R) => R.at(0, () => { const P = (x, y, q) => [x, y, q]; for (const [x, y] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) R.glowPoly([P(x - y, y + x, -1), P(x + y, y - x, -1), P(x + y, y - x, 1), P(x - y, y + x, 1)], ink); R.glowPoly([P(-1, -1, 1), P(1, -1, 1), P(1, 1, 1), P(-1, 1, 1)], ink); }));
  }
  R.at(z + 3, () => {
    for (let i = 0; i < f.sparks; i++) { const q = (t * 0.45 + rnd(i, 7)) % 1, a = rnd(i, 8) * TAU + q * 3; R.glow([f.at[0] + cos(a) * (0.2 + q * 0.9), f.at[1] + sin(a) * (0.2 + q * 0.9), z + 1 + q * 4.5], 0.05 * (1 - q) + 0.02, K.flame[1]); }
    for (let i = 0; i < smoke; i++) { const q = (t / 5 + i / smoke) % 1; R.puff([f.at[0] + q * q * 1.6, f.at[1] + sin(i) * 0.2 * q, z + 1.8 + q * 6], 0.5 + q * 1.5, K.smoke, 0.22 * min(1, q * 4) * (1 - q)); }
  });
}
/** LA Ú SULË: la casa cónica, con el techo hasta el suelo y una sola puerta. Hueca (`domain/isleHouse.js`): el cono es una sola lámina, abierto
 *  en la entrada, con sus pilares, y en el medio la escalera que baja a la caverna. De noche, las puntas de sus bejucos son estrellas, por fuera y por dentro. */
function house(R, V) {
  const I = V.isle, h = I.house, K = I.inks, n = isMesh(R) ? 24 : 12, o = h.at, z0 = h.floorM, door = h.doorDeg * Math.PI / 180, [dw, H] = [h.doorM[0] / 2, h.doorM[1]];
  const at = (k, a, out = 0) => { const r = mix(h.rM, 0.12, k) + out; return [o[0] + cos(a) * r, o[1] + sin(a) * r, z0 + h.hM * k]; };
  if (!isMesh(R)) R.at(z0 + 0.1, () => R.poly(cone(n, h.rM + 0.9, z0 + 0.06, o), K.sand[0]));
  else R.at(z0 + 0.1, () => {
    // el piso, en tajadas alrededor de la escalera: donde ella sale queda abierto (`isleHouse.js → wellGap`), con su canto de tierra
    const [u, v] = WELL.at, rim = h.rM + 0.9, N = 72, x = u - o[0], y = v - o[1], edge = (a) => { const b = x * cos(a) + y * sin(a); return -b + Math.sqrt(b * b + rim * rim - x * x - y * y); }, on = (a, r, z) => [u + cos(a) * r, v + sin(a) * r, z0 + z];
    const a0 = WELL_END * Math.PI / 180, open = WELL.holeDeg / 360, cut = round(N * open), turn = (i) => a0 - (i <= cut ? i / cut * open : open + (i - cut) / (N - cut) * (1 - open)) * TAU;
    for (let i = 0; i < N; i++) { const a = turn(i + 1), b = turn(i), m = (a + b) / 2, gap = wellGap(u + cos(m), v + sin(m)), r = gap ? WELL.holeM : 0.2; R.poly([on(a, r, 0.06), on(a, edge(a), 0.06), on(b, edge(b), 0.06), on(b, r, 0.06)], K.sand[0]); if (!gap) R.poly([on(a, 0.2, -0.3), on(a, WELL.holeM + 0.3, -0.3), on(b, WELL.holeM + 0.3, -0.3), on(b, 0.2, -0.3)], K.earth[i % 3]); }
  });
  for (let l = 0; l < h.layers; l++) R.at(z0 + h.hM * l / h.layers + 0.4, () => {
    // las capas de la entrada, abiertas del ancho de la puerta
    const a = l / h.layers, b = (l + 1) / h.layers, cut = h.hM * a < H, gap = (k, out = 0) => (cut ? Math.asin((dw + 0.02) / (mix(h.rM, 0.12, k) + out)) : 0), row = (k, out) => { const g = gap(k, out); return Array.from({ length: n + (cut ? 1 : 0) }, (_, i) => at(k, door + g + i / n * (TAU - 2 * g), out)); };
    const strip = (A, B, inks) => { for (let i = 0; i < n; i++) { const j = (i + 1) % A.length; R.poly([A[i], A[j], B[j], B[i]], Array.isArray(inks) ? pick(inks, i) : inks); } };
    const low = row(a, 0.32), top = row(b), under = row(a);
    strip(low, top, [K.thatch[l % 2], K.thatch[2 - l % 2]]); if (!R.shadow && isMesh(R)) strip(under, low, K.thatch[3]);
  });
  R.at(z0 + h.hM + 0.3, () => R.line([at(1, 0), [o[0], o[1], z0 + h.hM + 0.9]], 0.3, K.wood[0]));
  // la entrada: su cobertizo, y el marco que une la puerta con el cono
  R.at(z0 + 3, () => piece(R, null, turned(door, [o[0], o[1], z0]), (R) => {
    const x = h.rM + 0.5, w = dw, c = h.rM + (0.12 - h.rM) * H / h.hM, cut = h.hM * Math.ceil(H / h.hM * h.layers) / h.layers, back = h.rM + (0.12 - h.rM) * cut / h.hM;
    for (const e of [-1, 1]) {
      R.line([[x + 0.9, e * (w + 0.2), 0], [x + 0.9, e * (w + 0.2), H]], 0.2, K.wood[0]); R.poly([[x + 1.3, e * (w + 0.7), H - 0.35], [x + 1.3, 0, H + 0.9], [x - 2.75, 0, H + 0.9], [x - 2.1, e * (w + 0.7), H - 0.35]], K.thatch[1]);
      if (R.shadow) continue;
      R.poly([[x, e * w, 0], [x, e * w, H], [c - 0.1, e * w, H], [h.rM - 0.25, e * w, 0]], K.wood[1]); R.line([[x, e * w, 0], [x, e * w, H]], 0.16, K.wood[0]);
    }
    if (R.shadow) return;
    R.line([[x, -w, H], [x, w, H]], 0.16, K.wood[0]);
    R.poly([[x, -w, H], [x, w, H], [c - 0.1, w, H], [c - 0.1, -w, H]], K.wood[1]); R.poly([[c - 0.1, -w, H], [c - 0.1, w, H], [back, w, cut + 0.02], [back, -w, cut + 0.02]], K.thatch[3]);
    R.poly([[x, -w - 0.55, H - 0.25], [x, w + 0.55, H - 0.25], [x, 0, H + 0.85]], K.thatch[2]);
  }));
  if (R.shadow) return;
  if (isMesh(R)) {
    // adentro: los pilares inclinados que cargan el cono, y un aro que los amarra
    const r1 = h.posts * 2, rim = (k, out) => Array.from({ length: r1 + 1 }, (_, i) => at(k, i / r1 * TAU, out));
    R.at(z0 + 2, () => { for (let i = 0; i < h.posts; i++) { const a = door + (i + 0.5) / h.posts * TAU; R.line([at(0, a, -0.3), at(0.92, a, -0.12)], 0.17, K.wood[i % 2]); } for (const k of [0.36, 0.64]) R.line(rim(k, -0.2), 0.1, K.wood[1]); });
    // las estrellas del techo, que es el cielo
    for (let i = 0; i < h.vines * 5; i++) { const k = 0.3 + 0.6 * rnd(i, 3), a = rnd(i, 8) * TAU; R.at(z0 + 6, () => R.glow(at(k, a, -0.22), h.starM * 0.45, pick(K.stars, i))); }
  }
  // las puntas de sus bejucos, por fuera: sólo las luces, apoyadas en el canto de cada capa (dibujados enteros quedaban en el aire, porque el techo va escalonado)
  R.at(z0 + h.hM * 0.6, () => { for (let i = 0; i < h.vines; i++) { const a = door + Math.PI / h.vines + i / h.vines * TAU; for (const l of [2 + i % 2, 4 + i % 2, 6 + i % 2]) R.glow(at(l / h.layers, a, 0.36), h.starM * 0.8, pick(K.stars, i + l)); } });
}
/** Lo que se mueve de la casa: su hoja, que se abre hacia adentro al llegarle quien camina. */
function houseLive(R, V, t) {
  const I = V.isle, h = I.house, K = I.inks, me = LIVE.walker(), door = h.doorDeg * Math.PI / 180, [w, H] = [h.doorM[0] - 0.12, h.doorM[1] - 0.12];
  piece(R, "iriria:casa:hoja", hinge(turned(door + Math.PI / 2, [...h.at, h.floorM]), [w / 2, -h.rM - 0.44, 0.08], -1, 1, me ? doorOpen(...me) : 0), (R) => R.at(1.5, () => {
    for (let i = 0; i < 6; i++) R.box(w * (i + 0.5) / 6, 0, 0, H, w / 6 - 0.03, 0.09, K.wood[i % 2]);
    for (const z of [0.5, H * 0.5, H - 0.5]) R.line([[0.05, 0.07, z], [w - 0.05, 0.07, z]], 0.12, K.rope); for (const y of [-0.12, 0.12]) R.ball ? R.ball([w - 0.28, y, 1.15], 0.09, K.rope) : 0;
  }));
}
/** LA CUEVA: por dentro el cerro es la gran casa del mundo — los arcos son sus varas y las estrellas, las puntas de los bejucos. */
/** De qué peña es el túnel del tren: la del bosque nuboso cerca de él, y si no la de la caverna. La de la gruta es sólo de la gruta. */
const railInk = (V, p) => hallInk(V, p);
function tunnel(R0, V, [a, b]) {
  const R = isMesh(R0) ? lined(R0, V) : R0;   // cortado parejo en la cara de sus portales
  // LA CUEVA SE LADEA CON LA VÍA: el tren entra peraltado, y las cabezas van hacia adentro de la curva, no para arriba. Derecha,
  // la más alta de pelo afro sacaba media cabeza por la pared (`tools/test-feria-motion.mjs`)
  const I = V.isle, K = I.inks, N = I.tunnel, T = coasterTrack(V), G = isleOf(V), high = I.walk.tunnel.heightM + 0.1,
    // donde un sendero le pasa por debajo, el piso de la cueva no baja del techo de él
    over = (p) => { for (const { q } of G.along(p[0], p[1], I.walk.tunnel.halfM + 1.6)) if (q.kind === "tunnel" && p[2] > q.p[2] + 1.5 && p[2] < q.p[2] + high) p[2] = q.p[2] + high; return p; }, n = 10, stepN = 3, ring = (i) => {
    // (donde va el túnel de luz la roca se aparta, para que no se le meta)
    const at = ((i % T.N) + T.N) % T.N, k = G.lit[at] ? 1.3 : 1, F = frameOf(T.rows[at]);
    return Array.from({ length: n + 1 }, (_, j) => { const q = Math.PI * (1.12 - 1.24 * j / n), y = cos(q) * N.halfM * k, z = sin(q); return over(put(F, [0, y, z > 0 ? z * N.heightM * k : z * 3.2])); });
  };
  const light = isMesh(R) && rockLight(V), rockFace = (P, ink, eye) => (light ? face(R, light, P, hypot((P[0][0] - I.woods.at[0]) / I.woods.rM[0], (P[0][1] - I.woods.at[1]) / I.woods.rM[1]) < 1.9 ? K.woodsRock : K.room, eye) : R.poly(P, pick(K.cave, ink))), stone = (P, k) => R.skin ? R.skin(P, P.map((_, q) => pick(K.rock, k + (q >> 1)))) : R.poly(P, pick(K.rock, k));
  // en los salones la peña ya va apartada de la vía (`isleCave.js → shellOf`): ahí no se arma ningún pedazo de túnel
  const shells = [I.hollow, I.woods].map((H) => shellOf(V, H)), inHall = (p, k) => shells.some((S) => S.inside(p, k));
  // El forro se mete unos centímetros en la pared irregular de la bóveda.
  // Si se corta antes de alcanzarla se ve el cielo por la unión en las curvas.
  const clearOfWall = (p) => inHall(p, 0.985);
  const openings = cutter(V, "walk"), from = a - 1, to = b + 2, rings = []; for (let i = from; i < to; i += stepN) rings.push(ring(i)); rings.push(ring(to));
  // `deep`: cuántos aros lleva el tren adentro del salón. Pasados los primeros, que entran sesgados a la pared, no queda nada del túnel
  const rowOf = (i) => T.rows[(from + i * stepN + T.N) % T.N], deep = rings.map((_, i) => +inHall(rowOf(i).p.map((x, k) => x + rowOf(i).up[k] * 1.5), 1)); for (let i = 1; i < deep.length; i++) if (deep[i]) deep[i] += deep[i - 1]; for (let i = deep.length - 2; i >= 0; i--) if (deep[i]) deep[i] = min(deep[i], deep[i + 1] + 1);
  // qué gajos ya son salón se mide de antemano y en orden: `R.at` arma por altura, y comparado ahí adentro cada aro salía con su marco de boca
  const midOf = (i, j) => [0, 1, 2].map((q) => (rings[i][j][q] + rings[i + 1][j][q] + rings[i][j + 1][q] + rings[i + 1][j + 1][q]) / 4), opens = rings.slice(1).map((_, i) => Array.from({ length: n }, (_, j) => deep[i] > 4 || (!light && clearOfWall(midOf(i, j)))));
  // por donde entra el túnel de luz la roca es la misma de afuera
  const crag = (p) => G.craggy(p[0], p[1]);
  // las puntas que salen al cerro por un portal: el forro empieza ya adentro, y su cuello lo une con la cara
  let first = 0, last = rings.length - 1;
  if (light) for (const e of [0, 1]) { const M = [0, 1, 2].map((k) => doorAt(V, rowOf(e ? last - k : k).p, true)).find(Boolean); if (!M) continue; const go = e ? -1 : 1; let i = e ? last : 0; while (i + go >= 0 && i + go < rings.length && M.local(rowOf(i).p)[2] < M.back + 0.5) i += go; if (e) last = i; else first = i;
    const A = rings[i], r = rowOf(i), side = [r.up[1] * r.f[2] - r.up[2] * r.f[1], r.up[2] * r.f[0] - r.up[0] * r.f[2], r.up[0] * r.f[1] - r.up[1] * r.f[0]], flip = side.reduce((q, x, k) => q + x * M.s[k], 0) < 0, on = (a) => { const j = max(0, min(n, (1.12 - a / Math.PI) / 1.24 * n)), k = min(n - 1, floor(j)); return A[k].map((x, q) => mix(x, A[k + 1][q], j - k)); };
    cuff(R, light, V, M, (k) => { const a = k < 0 ? -0.12 * Math.PI : k > 24 ? 1.12 * Math.PI : k / 24 * Math.PI; return on(flip ? Math.PI - a : a); }, railInk(V, M.o), true); }
  // EL REMATE del túnel de luz: del forro a la orilla del tubo, del color de la cueva, para que por el lado no se vea la peña de afuera
  if (light) for (const [i, go] of [[0, 1], [rings.length - 1, -1]]) {
    if (!G.lit[(from + i * stepN + T.N) % T.N]) continue; let k = i; while (rings[k + go] && rings[k].some((p) => G.height(p[0], p[1]) < p[2] + 0.5)) k += go; if (go > 0) first = k; else last = k;
    const H = I.holo, F = frameOf(rowOf(k)), A = rings[k], O = [...A, ...[1, 2, 3, 4, 5].map((e) => A[n].map((x, q) => mix(x, A[0][q], e / 6)))], my = (H.upM - H.lowM) / 2, eye = rowOf(min(rings.length - 1, max(0, k + go * 3))).p;
    const rim = O.map((p) => { const d = p.map((x, q) => x - F.p[q]), y = d.reduce((t, x, q) => t + x * F.s[q], 0), z = d.reduce((t, x, q) => t + x * F.up[q], 0) - my, a = Math.atan2(z / (H.upM + H.lowM) * 2, y / H.halfM); return put(F, [0, cos(a) * (H.halfM + 0.06), my + sin(a) * ((H.upM + H.lowM) / 2 + 0.06)]); });
    R.at(F.p[2], () => O.forEach((p, j) => { const m = (j + 1) % O.length; face(R, light, [p, O[m], rim[m], rim[j]], pick(railInk(V, p), floor(j / 3)), eye); }));
  }
  // las rayas de sus cuadros, contadas de un cuello al otro
  const many = tilesOf(N.halfM, N.heightM), span = runOf(rings.slice(first, last + 1).map((_, i) => rowOf(first + i).p)), runs = rings.map((_, i) => span[max(0, min(span.length - 1, i - first))]);
  rings.forEach((A, i) => {
    const B = rings[i + 1]; if (!B || i < first || i >= last) return;
    R.at(A[0][2], () => {
      for (let j = 0; j < n; j++) { const P = [A[j], B[j], B[j + 1], A[j + 1]], m = midOf(i, j), open = opens[i][j], eye = T.rows[(from + i * stepN + T.N) % T.N].p; if ((G.height(m[0], m[1]) > m[2] || light && inPorch(V, m)) && !open && (light || !openings(m))) if (!light && crag(eye)) stone(P, i + j); else if (light) tiled(R, light, [[A, i, j], [B, i + 1, j], [B, i + 1, j + 1], [A, i, j + 1]].map(([r, e, k]) => [...r[k], runs[e], max(0, min(1, 1.12 - 1.24 * k / n)) * many]), railInk(V, eye), from, eye, (p) => clearOfWall(p) || openings(p)); else rockFace(P, floor(rnd(i, j) * 9), eye); }   // sólo donde hay cerro, y cortado al ras de la pared del salón
      const F0 = T.rows[(from + i * stepN + T.N) % T.N].p, room = deep[i] > 2;
      if (room) return;
      if (light) tiled(R, light, [[A[0], i, 0], [A[n], i, 3], [B[n], i + 1, 3], [B[0], i + 1, 0]].map(([p, e, t]) => [...p, runs[e], 50 + t]), railInk(V, F0), from, F0, clearOfWall); else if (crag(F0)) stone([A[0], A[n], B[n], B[0]], i); else rockFace([A[0], A[n], B[n], B[0]], 0, F0);
      // el canto del piso donde sale al salón: sin él quedaba una rendija entre el piso y la pared
      if (light && deep[min(rings.length - 1, i + 2)] + deep[max(0, i - 2)]) for (const e of [0, 0.5]) { const [a, b] = [0, n].map((k) => A[k].map((x, q) => mix(x, B[k][q], e))), m = a.map((x, q) => (x + b[q]) / 2), go = rowOf(i).f, back = deep[min(rings.length - 1, i + 2)] ? 3 : -3; lining(R, light, [a, b, ...[b, a].map((p) => [p[0], p[1], p[2] - 0.7])], pick(railInk(V, F0), 3), [m[0] + go[0] * back, m[1] + go[1] * back, m[2]], clearOfWall); }
      for (let k = 0; k < N.stars; k++) { const j = 1 + floor(rnd(i, k, 3) * (n - 2)), P = A[j].map((x, q) => mix(x, B[j][q], rnd(i, k, 5))), r = T.rows[(from + i * stepN + T.N) % T.N].p, C = [r[0], r[1], r[2] + 1.5]; R.glow(P.map((x, q) => mix(x, C[q], 0.1)), N.starM * (0.55 + rnd(i, k, 6)), pick(K.stars, k + i)); }
      if (i % 4 === 2) { const p = A[n / 2]; if (!opens[i][n / 2] && !inHall(p, 1.03) && !openings(p) && G.height(p[0], p[1]) > p[2] + 0.4) piece(R, null, turned(rnd(i, 1) * TAU, [p[0], p[1], p[2] - 0.05]), (R) => creature(R, I.creatures.murcielago, K, 1.5), { pixel: "fauna" }); }
    });
  });
}
// EL AGUA: la que cae de la pocita al lado de la casa, la laguna y el río. Y el túnel de LUZ que cruza el tren antes de entrar al cerro
function waters(R, V, t) {
  const I = V.isle, K = I.inks, W = isleWaters(V), F = I.fall, H = I.holo;
  if (isMesh(R)) { R.water("iriria:agua", W.water, I.waterLook, t); R.water("iriria:luz", W.light, H.look, t, true); }
  else R.at(I.waterM, () => { paintSheets(R, W.water, I.waterLook, t); paintSheets(R, W.light, H.look, t); });
  // donde rompe: gotas que saltan y la bruma que levanta
  W.feet.forEach(([u, v, z, w], f) => {
    const k = f ? 0.45 : 1, n = f ? 5 : F.drops, B = F.mist;
    for (let i = 0; i < n; i++) { const q = (t * 1.3 + rnd(i, 3, f)) % 1, a = rnd(i, 4, f) * TAU, x = (rnd(i, 6, f) - 0.5) * w, h = k * (0.5 + rnd(i, 5, f)) * 4 * q * (1 - q), c = 0.12 * (1 - q * 0.5); piece(R, "iriria:gota", { p: [u + x + cos(a) * q * k, v + sin(a) * q * 1.1 * k, z + h], f: [c, 0, 0], up: [0, 0, c], s: [0, c, 0] }, (R) => R.at(0, () => R.box(0, 0, -1, 1, 2, 2, I.waterLook.foam))); }
    if (!R.shadow) R.at(z + 2, () => { for (let i = 0; i < round(B.n * k); i++) { const q = (t / B.lifeS + i / B.n / k) % 1, a = rnd(i, 5, f) * TAU, r = w * 0.4 * rnd(i, 6, f) + q * 1.4 * k; R.puff([u + cos(a) * r * 1.2, v + sin(a) * r * 0.7, z + 0.3 + q * B.riseM * k], mix(...B.sizeM, q) * k, I.waterLook.foam, B.alpha * min(1, q * 5) * (1 - q)); } });
  });
}
/** LOS AROS del túnel de luz: los que lo proyectan, uno cada tantos metros mientras va por fuera del cerro. El primero es la puerta. */
/** EL MARCO DE PEÑA por donde el túnel de luz entra al cerro: cuadros de la misma roca, pegados al tubo por dentro y a la cara del acantilado por fuera,
 *  así no queda ni una rendija alrededor. */
function collar(R, V, G) {
  if (!isMesh(R)) return; const I = V.isle, H = I.holo, T = coasterTrack(V), W = I.walk.tunnel, mid = (H.upM - H.lowM) / 2, tall = (H.upM + H.lowM) / 2;
  const lit = mouths(V).find((M) => M.full); if (lit) stoneRim(R, V, G, lit.f, lit.at, lit.range, lit.count, 0);
  // los demás no llevan marco: sólo su umbral
  for (const M of mouths(V)) if (M.built) sill(R, V, M, rockLight(V));
  // y el de la boca que va a la gruta de la cascada, abierta de par en par
  const t = G.trails.find((q) => q.well).rows, first = t.findIndex((r) => r.kind === "tunnel"), ring = (q) => (a, k) => { const x = (a < 0 ? 1 : a > Math.PI ? -1 : cos(a)) * (W.halfM + k); return [q.p[0] + q.s[0] * x, q.p[1] + q.s[1] * x, q.p[2] - 0.1 + (a < 0 ? a : a > Math.PI ? Math.PI - a : sin(a)) * (W.heightM + k)]; }, q = t[first];
  // hacia adentro, el primer punto que ya es salón: ahí termina la peña y empieza el turquesa, en todo el arco
  const MOUTH = -0.6, far = (x) => (x[0] - q.p[0]) * q.f[0] + (x[1] - q.p[1]) * q.f[1], K = I.inks, shell = shellOf(V, I.grotto), light = evenLight(rockLight(V)), eye = [q.p[0], q.p[1], q.p[2] + 1.8], within = (p) => { let d = -4; while (d < 4 && !shell.inside([p[0] + q.f[0] * d, p[1] + q.f[1] * d, max(p[2], I.grotto.floorM + 0.1)], 0.985)) d += 0.05; if (d >= 4) return null; return [p[0] + q.f[0] * d, p[1] + q.f[1] * d, p[2]]; };
  stoneRim(R, V, G, [...q.f, 0], ring(q), [-0.28, Math.PI + 0.28], 11, (a, k) => within(ring(q)(a, k)), { toM: MOUTH, far, paint: (P, a, b) => tiled(R, light, P.map((p, i) => [...p, (far(p) - MOUTH) / TILE, max(0, min(Math.PI, i === 0 || i === 3 ? a : b)) / Math.PI * tilesOf(W.halfM, W.heightM)]), K.jade, 7, eye) });
  // y su piso, por debajo de las tablas: de la cara de la peña a donde empieza el salón
  const n = 10, deep = 6, STEP_M = MOUTH_ROWS * 0.5 + 0.06, edge = [0.02, Math.PI - 0.02].map((a) => min(0, G.faceAt(ring(q)(a, 0), [...q.f, 0]) ?? -3.6) - 0.2), w = W.halfM + 0.05;
  const g = Array.from({ length: n + 1 }, (_, i) => { const x = mix(w, -w, i / n), o = [q.p[0] + q.s[0] * x, q.p[1] + q.s[1] * x, q.p[2] + 0.5], d0 = mix(edge[0], edge[1], i / n), d1 = STEP_M; return Array.from({ length: deep + 1 }, (_, j) => { const d = j < 2 ? mix(d0, MOUTH, j / 2) : mix(MOUTH, max(MOUTH, d1), (j - 2) / (deep - 2)), r = t[max(0, min(first + MOUTH_ROWS, first + round(d / 0.5)))]; return [o[0] + q.f[0] * d, o[1] + q.f[1] * d, r.p[2] - (j === deep ? 0.005 : 0.14)]; }); });
  // (de la línea del marco para adentro, del mismo color que las paredes)
  R.at(1, () => { for (let i = 0; i < n; i++) for (let j = 0; j < deep; j++) { const P = [g[i][j], g[i][j + 1], g[i + 1][j + 1], g[i + 1][j]]; if (far(P[1]) > MOUTH + 0.01) face(R, light, P, pick(K.jade, floor(rnd(i >> 1, j >> 1, 17) * 9)), eye); else R.poly(P, K.rock[(i >> 1) + (j >> 1) & 1]); } });
}
/** Pinta un pedazo con los mismos cuadros y colores del cerro, para que no se le vea ninguna orilla. `rock`, si es de peña. */
/** LA PARED DE LA GRUTA y su marco, que son una sola: los mismos cuadros, contados sobre la pared y no sobre el suelo, y con una sola cara. */
const CRAG_N = [-0.97, -0.25, 0.1];
/** Los tonos del zacate de la isla: el de abajo, el de arriba y el de las orillas. */
const hillsideOf = (V) => { const K = V.isle.inks; return K._hillside ??= [...K.grass, ...K.high, ...K.fringe]; };
function asCrag(R, V, P, inks = hillsideOf(V), level = null) {
  const Q8 = blocksOf(V), [a, b, c] = P, x = [0, 1, 2].map((e) => b[e] - a[e]), y = [0, 1, 2].map((e) => c[e] - a[e]), n = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]], flat = level ?? Math.abs(n[2]) > 0.8 * hypot(...n), wall = WALL_D;
  Q8.cut(P, flat ? TOP : wall, (Q, m) => { const ink = pick(inks, Q8.shade(flat ? TOP : wall, m)); for (let k = 1; k + 1 < Q.length; k++) R.skin([Q[0], Q[k], Q[k + 1]], [ink, ink, ink], [CRAG_N, CRAG_N, CRAG_N]); });
}
function asHill(R, V, P, n, rock = null) {
  const Q8 = blocksOf(V), { zone } = groundOf(V), c = Q8.facing(n);
  Q8.cut(P, c, (Q, m) => { const t = Q8.shade(c, m), ink = rock ? pick(rock, t) : Q8.melt(zone(m[0], m[1], m[2], 0.5).list.map(([p, w]) => [pick(p, t), w])); for (let k = 1; k + 1 < Q.length; k++) R.skin([Q[0], Q[k], Q[k + 1]], [ink, ink, ink], [n, n, n]); });
}
/** EL UMBRAL de una boca: el canto derecho donde empieza su piso, el piso hasta el túnel y, si el sendero llega a nivel, la losa por debajo de sus últimas tablas. */
function sill(R, V, M, light) {
  const G = isleOf(V), n0 = M.f.map((x) => -x), walk = !M.sky && !M.rail, y = walk ? M.rise + 0.01 : M.floor, legs = y - 1.6, q = (x, y, d) => M.spot(x * M.halfM, y, d);
  // lo de afuera —el canto y la losa por debajo del tablado— es del cerro: el piso de la cueva no se asoma
  const X = V.isle.crag.turf, turf = M.o[0] > X[0] && M.o[1] > X[1] && M.o[0] < X[2] && M.o[1] < X[3] && M.o[2] > X[4], own = (P, n) => (turf ? asCrag(R, V, P) : asHill(R, V, P, n));   // (en esa ladera, los mismos cuadros de la pared)
  R.at(1, () => {
    own([q(-1, y, M.face), q(1, y, M.face), q(1, legs, M.face), q(-1, legs, M.face)], n0);
    const low = walk ? -0.05 : 0, a = [-1, 1].map((x) => { const p = q(x, y, M.face); return [p[0], p[1], p[2] + low]; }), b = [1, -1].map((x) => { const p = M.tube(x * M.halfM, M.floor); return [p[0], p[1], p[2] + low]; }); { const w = round(2 * M.halfM / TILE), s = (p) => (M.local(p)[2] - M.face) / TILE; tiled(R, light, [...a, ...b].map((p, i) => [...p, s(p), 50 + (i === 0 || i === 3 ? w : 0)]), M.rail ? railInk(V, M.o) : inkAt(V, M.tube(0, 1)), M.seed, M.spot(0, 2, M.back)); }
    if (!M.porch) return;
    const W1 = 0.88, d0 = M.face - M.porch, h = y - 0.07, step = G.trails.flatMap((t) => t.rows).map((r) => M.local(r.p)).filter(([x, k, d]) => Math.abs(x) < 1 && Math.abs(k - y) < 1.6 && Math.abs(d - d0) < 0.4)[0], hd = (d) => (d === d0 && step ? min(h, step[1] - 0.14) : h), A = [[-W1, M.face], [-W1, d0], [W1, d0], [W1, M.face]]; own([q(-W1, hd(d0), d0), q(W1, hd(d0), d0), q(W1, h, M.face), q(-W1, h, M.face)], M.up);
    // sus tres orillas, hasta donde está el zacate: ni hueco ni escalón a medias
    for (let e = 0; e < 3; e++) for (let k = 0; k < 6; k++) { const [a, b] = [k / 6, (k + 1) / 6].map((t) => A[e].map((x, i) => mix(x, A[e + 1][i], t))), top = ([x, d]) => { const p = q(x, mix(hd(d0), h, (d - d0) / M.porch), d); return [p[0], p[1], max(p[2], G.height(p[0], p[1]))]; }; own([q(a[0], legs, a[1]), q(b[0], legs, b[1]), top(b), top(a)], e === 1 ? n0 : M.up); }
  });
}
/** Un marco de bloques de peña alrededor de una boca: `at(ángulo, cuánto afuera de ella)`; `f`, hacia adentro del cerro; `deep(ángulo, cuánto)`, el arco de adentro donde termina el grueso de la peña. */
function stoneRim(R, V, G, f, at, [from, to], n, deep, inside) {
  const mix3 = (a, b, k) => a.map((x, q) => x + (b[q] - x) * k), K = V.isle.inks, wide = [-0.04, 0.75, 1.7], own = (P, n) => (deep ? asCrag(R, V, P) : asHill(R, V, P, n, hillsideOf(V))), N = n * 3, side = [-f[0], -f[1], 0.1], turn = (i) => from + (to - from) * i / N;
  // (donde el cerro ya no da la cara, al pie de un costado, el marco sigue a la hondura de lo que tiene al lado)
  const rows = wide.map((k, w) => Array.from({ length: N + 1 }, (_, i) => { const p = at(turn(i), k); let d = null; for (let j = 0; deep ? d === null && j < 9 : !j; j++) d = G.faceAt(at(turn(i < N / 2 ? i + j : i - j), k), f); return d === null ? null : p.map((x, q) => x + f[q] * (d - (w === 2 ? 0 : 0.14))); }));
  // la orilla de adentro va pareja: lo más salido de sus vecinos y promediado, así que siempre queda delante del cerro y sin escalones
  if (deep) for (const w of [0, 1]) { const D = rows[w].map((p, i) => p && f.reduce((t, x, q) => t + (p[q] - at(turn(i), wide[w])[q]) * x, 0)), win = (L, i, go) => go(L.slice(max(0, i - 3), i + 4).filter((x) => x !== null)), low = D.map((d, i) => d === null ? null : win(D, i, (l) => min(...l))); rows[w] = rows[w].map((p, i) => { if (!p) return p; const d = win(low, i, (l) => l.reduce((a, b) => a + b) / l.length), o = at(turn(i), wide[w]); return o.map((x, q) => x + f[q] * d); }); }
  // por dentro, el grueso de la peña
  if (deep) rows.unshift(rows[0].map((p, i) => p && deep(turn(i), -0.03)));
  R.at(1, () => { for (let j = 0; j + 1 < rows.length; j++) for (let i = 0; i < N; i++) { const P = [rows[j][i], rows[j][i + 1], rows[j + 1][i + 1], rows[j + 1][i]]; if (P.some((p) => !p)) continue; const nn = side; if (deep && !j) { const cell = (k) => [mix3(P[0], P[3], k), mix3(P[1], P[2], k)]; // el color llega a una misma línea en todo el arco (`inside.toM`); lo que la peña de un costado sale de más es peña, como la de afuera
      const span = (a, b) => { const x = inside.far(a), y = inside.far(b); return x - y < 1e-3 ? 1 : max(0, min(1, (x - inside.toM) / (x - y))); }, k0 = span(P[0], P[3]), k1 = span(P[1], P[2]), M = [mix3(P[0], P[3], k0), mix3(P[1], P[2], k1)];
      for (let k = 0; k < 4; k++) inside.paint([mix3(P[0], M[0], k / 4), mix3(P[1], M[1], k / 4), mix3(P[1], M[1], (k + 1) / 4), mix3(P[0], M[0], (k + 1) / 4)], turn(i), turn(i + 1));
      if (k0 < 1 || k1 < 1) own([M[0], M[1], P[2], P[3]], nn); continue; } own(P, nn); } });
}
function hoops(R, V) {
  const H = V.isle.holo, T = coasterTrack(V), G = isleOf(V), mid = (H.upM - H.lowM) / 2, tall = (H.upM + H.lowM) / 2, n = 18;
  for (let m = H.fromM, i = 0; m < H.toM; m += H.hoopEveryM, i++) {
    const F = T.at(m); if (G.height(F.p[0], F.p[1]) > F.p[2]) break;
    const ring = (k, d = 0) => Array.from({ length: n + 1 }, (_, q) => { const a = q / n * TAU - TAU / 4; return put(F, [d, cos(a) * (H.halfM + k), mid + sin(a) * (tall + k)]); });
    R.at(F.p[2] + 1.5, () => { R.line(ring(0.24), i ? 0.2 : 0.42, H.metal); if (!R.shadow) for (const d of i ? [0] : [-0.24, 0.24]) R.glowLine ? R.glowLine(ring(0.08, d), i ? 0.07 : 0.1, pick([H.look.light, H.look.mid, H.look.deep], i)) : 0; });
  }
}
// LOS ANIMALES: cada quien donde le toca a esta hora (`domain/isleFauna.js`). El que duerme se echa; el que es de noche asoma de su
// cueva al oscurecer. Las serpientes van por anillos sobre su propio rastro; las zompopas, en fila con su hoja
function animals(R, V, t, night) {
  const I = V.isle, K = I.inks, mesh = isMesh(R), G = isleOf(V), eye = LIVE.islePoint(), far = (p, m) => (eye ? hypot(p[0] - eye[0], p[1] - eye[1]) > m : m < 100);
  for (const a of fauna(V)) {
    const C = a.C, small = C.snake || a.L.speedMS < 0.3; if (small && !mesh || far(a.home, small ? 55 : 130)) continue;
    const q = animalAt(V, a, t, night); if (q.hid < 0.02) continue;
    if (C.snake) { snake(R, V, a, q, t); continue; }
    const sleep = a.L.when === "day" ? 1 - q.up : 0, hop = q.moving ? Math.abs(sin(q.s * 5 / a.k)) * 0.05 * a.k : 0, legs = a.path.length || a.L.roamM ? 0.3 * a.k * sleep : 0, k = q.hid, f = [...q.f, 0];
    piece(R, `iriria:${a.kind}:${a.k}`, { p: [q.p[0], q.p[1], q.p[2] + hop - legs - (1 - k) * 0.6], f, up: [0, 0, 1], s: [-f[1], f[0], 0] }, (R) => R.at(1, () => creature(R, C, K, a.k)), { pixel: "fauna" });
  }
  if (!mesh) return;
  const N = I.ants;
  for (const row of N.rows) {
    if (far(row[0], 45)) continue; const len = [0]; for (let i = 1; i < row.length; i++) len.push(len[i - 1] + hypot(row[i][0] - row[i - 1][0], row[i][1] - row[i - 1][1])); const L = len.at(-1);
    for (let i = 0, n = floor(2 * L / N.gapM); i < n; i++) {
      const s = (i * N.gapM + t * N.speedMS) % (2 * L), back = s > L, m = back ? 2 * L - s : s; let j = 0; while (j < row.length - 2 && len[j + 1] < m) j++;
      const A = row[j], B = row[j + 1], e = (m - len[j]) / (len[j + 1] - len[j]), l = len[j + 1] - len[j], d = back ? -1 : 1, f = [(B[0] - A[0]) / l * d, (B[1] - A[1]) / l * d, 0], x = 0.14 + sin(i * 7) * 0.05, u = A[0] + (B[0] - A[0]) * e - f[1] * x, v = A[1] + (B[1] - A[1]) * e + f[0] * x, hall = G.hallAt(u, v, 2), F = { p: [u, v, hall ? hall.floorM : G.height(u, v)], f, up: [0, 0, 1], s: [-f[1], f[0], 0] };
      piece(R, "iriria:zompopa", F, (R) => R.at(0, () => creature(R, I.creatures.zompopa, K, N.k)), { pixel: "fauna" });
      if (back) piece(R, "iriria:zompopa:hoja", F, (R) => R.at(0.1, () => { for (const y of [-0.01, 0.01]) R.poly([[0.12, y, 0.2], [0.26, y, 0.34], [0.12, y, 0.52], [-0.06, y, 0.46], [-0.04, y, 0.26]], K.hoja); }));
    }
  }
  const Y = I.fireflies; if (night > 0.35) Y.at.forEach(([u, v, r], c) => { if (far([u, v], 70)) return; for (let i = 0; i < Y.n; i++) { const a = rnd(i, c, 61) * TAU + sin(t * 0.13 + i) * 0.9, q = r * Math.sqrt(rnd(i, c, 62)), x = u + cos(a) * q, y = v + sin(a) * q, hall = G.hallAt(x, y, 2), z = (hall ? hall.floorM : G.height(x, y)) + mix(...Y.upM, rnd(i, c, 63)) + sin(t * 0.8 + i * 2) * 0.35, k = max(0, sin(t * (0.9 + rnd(i, c, 64)) + i * 1.9)) ** 3 * min(1, (night - 0.35) * 3); if (k > 0.05) { R.glow([x, y, z], Y.rM * k, Y.ink); R.puff?.([x, y, z], Y.rM * 9 * k, Y.ink, 0.35 * k); } } });
}
function snake(R, V, a, q, t) {
  const S = a.C.snake, K = V.isle.inks, r = S.rM * a.k, gap = r * 2.1, k = q.hid, pts = [];
  for (let j = 0; j < S.n; j++) {
    // andando sigue su rastro culebreando; quieta en una rama o dormida, se enrosca
    const w = sin((q.s - j * gap) * 3.4) * r * 2.1;
    if (a.path.length && a.all) { const P = along(V, a, q.s - j * gap); pts.push([P.p[0] - P.f[1] * w, P.p[1] + P.f[0] * w, P.p[2] + r * 0.9]); } else { const e = j * 0.62, c = 0.5 * a.k * (1 - j / S.n * 0.6); pts.push([q.p[0] + cos(e) * c, q.p[1] + sin(e) * c, q.p[2] + r + j * r * 0.16]); }
  }
  pts.forEach((p, j) => {
    const n = pts[max(0, j - 1)], m = pts[min(S.n - 1, j + 1)], l = hypot(n[0] - m[0], n[1] - m[1], n[2] - m[2]) || 1, f = [0, 1, 2].map((x) => (n[x] - m[x]) / l), h = hypot(f[0], f[1]) || 1, s = [-f[1] / h, f[0] / h, 0], up = [f[1] * s[2] - f[2] * s[1], f[2] * s[0] - f[0] * s[2], f[0] * s[1] - f[1] * s[0]], thin = j > S.n * 0.6 ? 1 - (j / S.n - 0.6) * 1.9 : 1, size = Math.round(thin * 4) / 4, ink = K[S.inks[j % S.inks.length]], F = { p: [p[0], p[1], p[2] - (1 - k) * 0.5], f, up, s };
    if (j) piece(R, `iriria:${a.kind}:${j % S.inks.length}:${size}`, F, (R) => R.at(0, () => R.box(0, 0, -r * 0.8 * size, r * 0.8 * size, gap * 1.15, r * 2 * size, ink)));
    else { piece(R, `iriria:${a.kind}:cabeza`, F, (R) => R.at(0, () => { R.box(r * 0.6, 0, -r * 0.8, r * 0.9, r * 3.4, r * 2.6, K[S.head]); for (const e of [-1, 1]) R.box(r * 1.3, e * r * 1.3, r * 0.1, r * 0.7, r * 0.5, r * 0.1, K.black); })); if (sin(t * 2.3 + a.i) > 0.6) piece(R, "iriria:lengua", F, (R) => R.at(0, () => { R.box(r * 3, 0, -r * 0.3, -r * 0.15, r * 1.6, r * 0.18, K.rojo); })); }
  });
}
// LO QUE VUELA: lapas en pareja y morphos, cada uno en su ronda
function flyers(R, V, t, night) {
  const I = V.isle, K = I.inks;
  I.flyers.forEach((f, i) => {
    const C = I.creatures[f.kind]; if (night > 0.75 && f.kind !== "murcielago") return;
    const a = t * f.speed + i * 1.9, p = [f.at[0] + cos(a) * f.rM[0], f.at[1] + sin(a) * f.rM[1], f.zM + sin(t * 0.9 + i * 2) * f.bobM], d = [-sin(a) * f.rM[0] * Math.sign(f.speed), cos(a) * f.rM[1] * Math.sign(f.speed), 0], l = hypot(...d), F = frame(p, d.map((x) => x / l), [0, 0, 1]);
    piece(R, `iriria:${f.kind}`, F, (R) => R.at(0, () => creature(R, C, K, f.k)), { pixel: "fauna" });
    const flap = sin(t * f.flapHz * TAU + i) * 0.75 + 0.15;
    for (const e of [-1, 1]) { const s = F.s.map((x, q) => x * e * cos(flap) + F.up[q] * sin(flap)); piece(R, `iriria:${f.kind}:ala`, { p, f: F.f, up: F.up.map((x, q) => x * cos(flap) - F.s[q] * e * sin(flap)), s }, (R) => R.at(0.1, () => { for (const [x, y, w, d2, ink] of C.wing) R.box(x * f.k, y * f.k, -0.02, 0.02, w * f.k, d2 * f.k, K[ink]); })); }
  });
}
// una franja tejida de triángulos, como la de un canasto: de `a` a `b`, entre dos altos, un pelo afuera de la cara (`n`)
function weave(R, a, b, z0, z1, n, m, inks) {
  if (R.shadow) return;
  const at = (k, z) => [mix(a[0], b[0], k) + n[0] * 0.02, mix(a[1], b[1], k) + n[1] * 0.02, z];
  for (let i = 0; i < m; i++) { R.poly([at(i / m, z0), at((i + 1) / m, z0), at((i + 0.5) / m, z1)], pick(inks, i)); }
}

/** El juego entero. `part`: lo quieto o lo que se mueve, por aparte (`attractions.js → SPLIT`). */
export function coaster(R, { rM, t, ph, V, A, crew, night = 0, M = steady(V, t, ph), part = null }) {
  const I = V.inks, C = V.coaster, T = coasterTrack(V), [cl, cw, ch] = V.carM;
  if (part !== "live") {
    if (!R.shadow && part !== "inside") island(R, V, part);
    if (part === "land") return;
    // adentro de los cerros: en el hilo aparte es otro pedido, que se hace al acercarse
    if (!R.shadow && (!part || part === "inside")) { insides(R, V); if (isMesh(R)) for (const c of isleOf(V).caves) tunnel(R, V, c); }
    if (!R.shadow && isMesh(R) && (!part || part === "inside")) liftShafts(R, V);
    if (part === "inside") return;
    trackWork(R, V, T); station(R, V);
  }
  if (part && part !== "live") return;
  // las hojas del portón de arriba, el que da a la feria, y las de los dos del final de los pasillos (`domain/isleExits.js`)
  if (!R.shadow) for (const g of forkGates(V)) gateLeaves(R, g, { z: V.landing.bridge.hM, k: M ? gateK(M, "out") : 0, key: `iriria:${g.key}`, ink: GATE.out.board, wM: V.landing.bridge.wM });
  if (!R.shadow) { const near = LIVE.walkers(); for (const g of exitGates()) gateLeaves(R, g, { z: g.p[2], k: exitOpen(g, near), key: "salida", ink: GATE.out.board }); }
  if (!R.shadow) { waters(R, V, t); mist(R, V, t); campfire(R, V, t); houseLive(R, V, t); vines(R, V, t); animals(R, V, t, night); flyers(R, V, t, night); }
  if (!R.shadow && isMesh(R)) liveLifts(R, V, t);
  const front = trainCar(V, M, 0), Lt = V.trainLamp;
  if (!R.shadow && night > 0 && A) for (let i = 0; i <= V.cars; i += Lt.every) { const p = trainCar(V, M, i).p, [x, y] = R.ground(p[0], p[1]); LIVE.emitLight(`${A.id}:tren${i}`, { x, y, r: Lt.radiusM * R.ppm, rgb: LIVE.hexRgb(Lt.ink), heightM: p[2] + 2.4, intensity: Lt.intensity * night, soft: true, baseM: LIVE.deckZ() }); }
  // LA DANTA que lleva el tren: la que Duwàlök curó
  piece(R, "iriria:danta", front, (R) => R.at(1, () => { creature({ ...R, soft: (x, y, a, b, ...o) => (R.soft || R.box)(x, y, max(0, a - V.headDropM), b - V.headDropM, ...o) }, V.isle.creatures.danta, V.isle.inks, V.headK); if (!R.shadow) for (const e of [-1, 1]) R.glow([V.headK * 1.1, e * V.headK * 0.42, V.headK * 0.9], 0.13, I.lamp); }));
  for (let i = 1; i <= V.cars; i++) piece(R, `iriria:carro:${i % I.cars.length}`, trainCar(V, M, i), (R) => R.at(ch, () => {
    const ink = pick(I.cars, i), [d0, d1] = V.doorM, y = cw / 2 - 0.1, H = ch * 0.8, z = V.floorM, band = ch * 0.35;
    R.box(0, 0, 0, z, cl, cw, { top: I.seat, side: I.wood }); R.box(-cl * 0.25, 0, z, z + 0.38, cl * 0.36, cw - 0.3, I.seat);
    // los costados, cada uno con el hueco de su puerta: por una se sube y por la otra se baja
    for (const e of [-1, 1]) { R.box((d0 - cl / 2) / 2, e * y, z, H, d0 + cl / 2, 0.2, ink); R.box((d1 + cl / 2) / 2, e * y, z, H, cl / 2 - d1, 0.2, ink); }
    for (const e of [-1, 1]) R.box(e * (cl / 2 - 0.1), 0, z, e < 0 ? ch * 1.25 : H, 0.2, cw, ink);
    for (const e of [-1, 1]) { weave(R, [-cl / 2, e * cw / 2], [d0, e * cw / 2], z, band - 0.03, [0, e], 3, I.weave); R.line([[-cl / 2, e * cw / 2, band], [d0, e * cw / 2, band]], 0.07, I.trim); R.line([[d1, e * cw / 2, band], [cl / 2, e * cw / 2, band]], 0.07, I.trim); if (!R.shadow) R.glow([cl * 0.42, e * (cw / 2 + 0.03), ch * 0.6], 0.09, I.lamp); }
    weave(R, [-cl / 2, -cw / 2], [-cl / 2, cw / 2], ch * 0.45, ch * 1.1, [-1, 0], 5, I.weave);
    R.line([[-cl / 2, 0, 0.12], [-cl / 2 - 0.35, 0, 0.12]], 0.16, I.tie);
  }));
  for (let i = 1; i <= V.cars; i++) for (const e of [-1, 1]) piece(R, `iriria:puerta:${i % I.cars.length}`, hinge(trainCar(V, M, i), [V.doorM[1], e * (cw / 2 - 0.05), V.floorM + 0.02], -1, e, doorK(M, i, e)), (R) => R.at(0.3, () => { const w = V.doorM[1] - V.doorM[0]; R.box(w / 2, 0, 0, ch * 0.8 - V.floorM - 0.02, w - 0.04, 0.1, pick(I.cars, i)); if (!R.shadow) for (const s of [-1, 1]) R.dot([w / 2, s * 0.06, ch * 0.4], 0.16, I.trim); }));
  if (R.shadow || !crew) return;
  for (let i = 0; i < seatCount("coaster", V); i++) {
    if (i === M.mine || !occupied("coaster", V, i, M)) continue;
    const F = seatFrame("coaster", V, rM, M, i);
    R.at(F.p[2] + 1, () => crew.sit(R, `coaster${i}`, V.person, F, { guest: M.seats?.[i], arms: sin(t * 0.9 + i * 2.4) > 0.1 ? "raised" : null }));
  }
}

function trackWork(R, V, T) {
  const I = V.inks, C = V.coaster, G = isleOf(V), low = V.isle.walk.hanging.clearM;
  // un travesaño no cruza por donde alguien pasa, caminando o en el tren
  const overhead = (a, b) => [0, 0.2, 0.4, 0.6, 0.8, 1].some((k) => { const p = a.map((x, i) => mix(x, b[i], k)); return inTrain(V, p) || G.along(p[0], p[1], 1.6).some((o) => p[2] > o.z && p[2] < o.z + low); });
  // LOS PILOTES (`domain/isle.js → trackPosts`), con sus travesaños, y las dos torres de donde cuelga el loop
  for (const { top, feet, loop, hi, mate } of trackPosts(V)) {
    const m = C.postM * (loop ? 1.5 : 1), on = (f, k) => f.map((a, j) => mix(a, top[j], k));
    R.at(mix(feet[0]?.[2] ?? top[2], top[2], 0.6), () => {
      for (const f of feet) { R.line([f, top], m, I.stem); R.box(f[0], f[1], f[2], f[2] + 0.85, m * 2.6, m * 2.6, I.stem); }
      if (feet[1] && top[2] - feet[0][2] > 3) for (const k of loop ? [0.35, 0.65] : [0.35, 0.65, 0.88]) if (!overhead(on(feet[0], k), on(feet[1], k))) R.line([on(feet[0], k), on(feet[1], k)], m * 0.6, I.stem);
    });
    if (loop && mate !== top) R.at(top[2], () => { R.line([top, mate], C.postM * 1.8, I.rail); R.line([[hi[0], hi[1], top[2]], [hi[0], hi[1], hi[2] + 0.3]], C.postM * 1.4, I.stem); if (!R.shadow) for (let i = 0; i <= 8; i++) R.glow([mix(top[0], mate[0], i / 8), mix(top[1], mate[1], i / 8), top[2] + 0.28], C.bulbM * 1.4, pick(I.bulbs, i)); });
  }
  // la vía en tramos: la espina, los dos rieles, los durmientes y sus bombillos
  const chunk = 12, on = (i, y, z) => put(frameOf(T.rows[i % T.N]), [0, y, z]);
  for (let a = 0; a < T.N; a += chunk) {
    const ids = Array.from({ length: min(chunk, T.N - a) + 1 }, (_, k) => a + k);
    R.at(T.rows[a].p[2], () => {
      R.line(ids.map((i) => on(i, 0, -0.32)), C.spineM, I.spine);
      for (const e of [-1, 1]) R.line(ids.map((i) => on(i, e * C.gaugeM / 2, 0)), C.railM, I.rail);
      for (const i of ids) {
        if (i % C.tieEvery === 0) R.line([on(i, -C.gaugeM / 2, 0), on(i, 0, -0.32), on(i, C.gaugeM / 2, 0)], C.railM * 0.7, I.tie);
        if (!R.shadow && i % C.bulbEvery === 0) for (const e of [-1, 1]) R.glow(on(i, e * (C.gaugeM / 2 + 0.16), 0), C.bulbM, pick(I.bulbs, i / C.bulbEvery));
      }
    });
  }
}
const RAIL = MATERIALS.feria.deck.rail3d;
// EL ISLOTE del Teleférico y de la Tuca Loca: sus piedras, la baranda de bejuco de la orilla, y los pasos de troncos que lo unen a la
// feria
function islet(R, V) {
  const Y = V.isle.islet, K = V.isle.inks, z = Y.topM, F = V.isle.walk.fence, open = ([u, v]) => Y.gaps.some(([a, b, m]) => hypot(a - u, b - v) < m - 0.05);
  Y.rocks.forEach(([u, v, r], i) => R.at(r, () => rock(R, [u, v, z + r * 0.1], r, K.rock, i)));
  const post = (p, d = -0.4) => R.at(0.6, () => R.line([[...p, z + d], [...p, z + F.highM + 0.06]], F.postM * 1.3, K.wood[floor(rnd(p[0], p[1]) * 2)]));
  const rope = (a, b) => R.at(0.9, () => { for (const h of [F.highM, F.highM * 0.55]) R.line([[...a, z + h], [mix(a[0], b[0], 0.5), mix(a[1], b[1], 0.5), z + h - F.sagM], [...b, z + h]], F.ropeM, h === F.highM ? K.wood[1] : K.rope); });
  Y.ring.forEach((a, i) => {
    const b = Y.ring[(i + 1) % Y.ring.length], len = hypot(b[0] - a[0], b[1] - a[1]), at = (d) => [0, 1].map((k) => mix(a[k], b[k], d / len));
    // los cortes de este lado: dónde lo toca cada paso
    const cuts = Y.gaps.filter(([u, v]) => toLine(u, v, a, b) < 0.05).map(([u, v, m]) => { const d = hypot(u - a[0], v - a[1]); return [d - m, d + m]; }).sort((p, q) => p[0] - q[0]);
    const ends = [0, ...cuts.flat(), len]; for (let k = 0; k < ends.length; k += 2) {
      const [c, d] = [ends[k], ends[k + 1]], n = max(1, round((d - c) / F.everyM)); if (d - c < 0.3) continue;
      for (let j = 0; j <= n; j++) { const p = at(mix(c, d, j / n)); if (j || k || !open(a)) post(p); if (j) rope(at(mix(c, d, (j - 1) / n)), p); }
    }
  });
  const [v0, v1] = Y.neckV; for (const [u, m, from] of Y.necks) {
    const n = round((v1 - v0) / 0.4); R.at(0, () => { for (let i = 0; i < n; i++) { const v = mix(v0, v1, (i + 0.5) / n); R.box(u, v, z - 0.24, z + 0.02, m * 2 + 0.3 * rnd(i, u), (v1 - v0) / n - 0.05, K.wood[i % 2]); } for (const e of [-1, 1]) for (const v of [v0 + 0.5, v0 + 2.4]) R.line([[u + e * (m - 0.2), v, -4], [u + e * (m - 0.2), v, z - 0.2]], 0.3, K.wood[0]); });
    // la baranda sale del poste del tablado, a la altura de sus pasamanos, y baja pareja hasta el poste del islote
    const high = (k) => [...RAIL.railsM].reverse().map((h, i) => mix(h, z + F.highM * (i ? 0.55 : 1), k));
    for (const e of [-1, 1]) { const x = u + e * m, vm = mix(from, v1, 0.5); post([x, vm], -0.2); R.at(0.9, () => high(0).forEach((h, i) => R.line([[x, from, h], [x, vm, high(0.5)[i]], [x, v1, high(1)[i]]], F.ropeM, i ? K.rope : K.wood[1]))); }
  }
}
// LA ESTACIÓN: un rancho de palma con horcones, su franja tejida y el rótulo de bombillos hacia la feria
// POR DONDE SE SALE: la plataforma de atrás, del otro lado de la vía, y el puente de madera que pasa por encima del tren
function exitWay(R, V) {
  const I = V.inks, K = V.isle.inks, S = V.coaster.station, L = V.landing, B = L.bridge, U = bridgeOf(V).up, [u0, u1] = S.u, [w0, w1] = S.exitV, w = B.wM / 2, h = B.hM, z = S.hM;
  const a0 = U.foot - 0.02, a1 = 2 * B.fromU - a0, v1 = B.v + w, front = V.gates.out[1], floor = (x0, x1, y0, y1) => R.box((x0 + x1) / 2, (y0 + y1) / 2, 0, z, x1 - x0, y1 - y0, { top: I.platform, side: I.platformSide });
  R.at(z, () => { floor(u0, u1, w0, w1); floor(a0, a1, w1, v1); weave(R, [u0, w0], [u1, w0], 0.15, z - 0.35, [0, -1], round((u1 - u0) / 0.7), I.weave); });
  for (const pts of [[[u0, w0], [u0, w1], [a0, w1], [a0, B.v - w]], [[a0, v1], [a1, v1], [a1, w1], [u1, w1], [u1, w0]]]) rail(R, pts, 0.95, z, I.trim);
  stairs(R, U);
  R.at(h, () => {
    const y0 = front - w, n = round((v1 - y0) / 0.42);
    for (let i = 0; i < n; i++) R.box(B.u, mix(y0, v1, (i + 0.5) / n), h - 0.1, h, B.wM, (v1 - y0) / n - 0.04, { top: i % 2 ? I.platform : K.wood[2] ?? I.platform, side: I.platformSide });
    for (const e of [-1, 1]) R.box(B.u + e * (w - 0.12), (y0 + v1) / 2, h - 0.34, h - 0.1, 0.18, v1 - y0, K.wood[0]);
    for (const e of [-1, 1]) for (const v of [y0 + 0.15, front + w - 0.1, B.v - w + 0.1, v1 - 0.15]) R.line([[B.u + e * (w - 0.12), v, 0], [B.u + e * (w - 0.12), v, h - 0.3]], 0.2, K.wood[0]);
    if (!R.shadow) for (let i = 0; i <= 12; i++) for (const e of [-1, 1]) R.glow([B.u + e * w, mix(front + w, B.v - w, i / 12), h - 0.05], 0.08, pick(I.bulbs, i));
  });
  // en la esquina de arriba se escoge: la rampa de la feria, o el puente colgante a la isla
  const Q = B.isle, n = round((Q.toV - v1) / 0.42); R.at(h, () => {
    for (let i = 0; i < n; i++) R.box(B.u, mix(v1, Q.toV, (i + 0.5) / n), h - 0.1, h, B.wM, (Q.toV - v1) / n - 0.04, { top: K.wood[i % 2], side: K.wood[0] });
    for (const e of [-1, 1]) { R.box(B.u + e * (w - 0.12), (v1 + Q.toV) / 2, h - 0.34, h - 0.1, 0.18, Q.toV - v1, K.wood[0]); R.line([[B.u + e * (w - 0.12), Q.toV - 0.5, 0], [B.u + e * (w - 0.12), Q.toV - 0.5, h - 0.3]], 0.26, K.wood[0]); }
  });
  for (const g of forkGates(V)) isleGate(R, g, { text: g.text, z: h, wM: B.wM });
  rail(R, [[B.u - w, front + w], [B.u - w, Q.toV]], 0.95, h, I.trim); rail(R, [[B.u + w, v1], [B.u + w, Q.toV]], 0.95, h, I.trim); rail(R, [[B.u - w, front - w], [B.u + w, front - w], [B.u + w, B.v - w]], 0.95, h, I.trim);
}
/** El andén con sus barandas, sin la vía (lo mide `tools/test-ride-rails.mjs`). */
export const stationRails = (R, V) => station(R, V);
function station(R, V) {
  const I = V.inks, S = V.coaster.station, K = V.isle.inks, [u0, u1] = S.u, mid = (u0 + u1) / 2, len = u1 - u0, [v0, v1] = S.v, back = S.backM;
  const [a0, , a1, a3] = V.gates.rectM, G = V.gates, g = 1.4 + 0.24;
  R.at(1, () => {
    const y = G.rectM[1];
    rail(R, [[G.in[0] - g, y], [a0, y], [a0, G.out[1] - g]], 1, 0, I.trim);
    // El retorno del lado de la salida cierra el canto del tablado junto al cerro.
    // El puente a la isla pasa por encima. Las dos curvas del tren quedan libres.
    rail(R, [[a0, G.out[1] + g], [a0, a3], [a1, a3], [a1, y], [G.in[0] + g, y]], 1, 0, I.trim);
  });
  R.at(S.hM, () => { R.box(mid, (v0 + v1) / 2, 0, S.hM, len, v1 - v0, { top: I.platform, side: I.platformSide }); weave(R, [u0, v1], [u1, v1], 0.15, S.hM - 0.35, [0, 1], round(len / 0.7), I.weave); weave(R, [u0, v0], [u1, v0], 0.15, S.hM - 0.35, [0, -1], round(len / 0.7), I.weave); });
  exitWay(R, V);
  // la baranda del andén de la feria: todo su borde y sus dos puntas, abierta en la escalera
  const at = landingOf(V, "in").x, w = GATE.stairs.wM / 2;
  for (const [e, q] of [[u0, at - w], [u1, at + w]]) rail(R, [[e, v1 - 0.3], [e, v0], [q, v0]], 0.95, S.hM, I.trim);
  R.at(S.roofM + 1, () => {
    for (let i = 0; i <= 3; i++) for (const v of [v0 + 0.25, back - 0.25]) { const u = mix(u0 + 0.3, u1 - 0.3, i / 3); R.line([[u, v, 0], [u, v, S.roofM + 0.1]], 0.24, K.wood[0]); }
    thatchRoof(R, { u: [u0, u1], v: [v0, back], z: S.roofM, riseM: S.riseM, rows: S.thatchRows, inks: K.thatch });
    if (!R.shadow) for (let i = 0; i <= 20; i++) for (const v of [v0 - 0.8, back + 0.8]) R.glow([mix(u0, u1, i / 20), v, S.roofM - 0.5], 0.1, pick(I.bulbs, i));
  });
  const N = V.sign, half = ((N.text.length * 6 - 1) / 2 + 2) * N.cellM, v = v0 - N.outM;
  R.at(N.zM + 1, () => {
    R.box(mid, v + 0.12, N.zM - N.halfM, N.zM + N.halfM, half * 2, 0.2, I.signBoard);
    for (const z of [-1, 1]) R.line([[mid - half, v, N.zM + z * N.halfM], [mid + half, v, N.zM + z * N.halfM]], 0.18, I.trim);
    for (const e of [-1, 1]) R.line([[mid + e * (half - 0.4), v + 0.2, 0], [mid + e * (half - 0.4), v + 0.2, N.zM]], 0.26, K.wood[0]);
    if (R.shadow) return;
    weave(R, [mid - half, v], [mid + half, v], N.zM + N.halfM + 0.05, N.zM + N.halfM + 0.6, [0, 0.1], 22, I.weave);
    // desde la feria se mira hacia el mar: el renglón corre hacia −u
    for (const [c, r] of bulbText(N.text)) R.glow([mid - c * N.cellM, v - 0.06, N.zM + r * N.cellM], N.bulbM, I.signBulb);
  });
}
