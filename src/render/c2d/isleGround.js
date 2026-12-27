// EL COLOR DEL SUELO DE LA ISLA, por zonas y no cuadro por cuadro. `tone` dice qué le tocaría a un punto suelto; con eso se pinta un plano de
// toda la isla, se le borran los cuadritos sueltos (una piedra sola entre zacate se vuelve zacate, `isle.patch`) y alrededor de cada boca
// de túnel manda el color de su marco. `ink` lee de ese plano: así ningún pedacito sale de otro color que el de su zona.
import { isleOf, rnd } from "../../domain/isle.js";
import { mouths } from "../../domain/isleMouths.js";
import { pick } from "./isleFlora.js";
import { hypot } from "../../domain/hypot.js";

const { min, max, round, floor, abs } = Math;
/** De un punto a un tramo. */
export const toLine = (u, v, a, b) => { const du = b[0] - a[0], dv = b[1] - a[1], k = max(0, min(1, ((u - a[0]) * du + (v - a[1]) * dv) / (du * du + dv * dv || 1))); return hypot(u - a[0] - du * k, v - a[1] - dv * k); };
const made = new WeakMap();
export function groundOf(V) {
  if (made.has(V)) return made.get(V);
  const I = V.isle, K = I.inks, G = isleOf(V), B = I.cellM, side = max(1, round(I.blockM[0] / B)) * B, [bu, bv] = [I.cliff.u[0], I.cliff.v], P = I.patch;
  // EL COLOR DEL SUELO: arrecife, arena y lo que crece en cada ambiente; donde la ladera se para, asoma la tierra, y en lo parado, piedra en capas
  const Y = I.islet, trodden = (u, v) => Y.paths.some((p) => p.some((b, i) => i && toLine(u, v, p[i - 1], b) < Y.pathM));
  const warmed = (u, v, z, q) => G.wave(u / 11, v / 11 + z / 8, 24) + (q - 0.5) * 0.16 > I.warmAt;
  const tone = (u, v, z, s) => {
    if (z > Y.topM - 0.3 && G.isletOut(u, v) < 0.5) return [K[trodden(u, v) ? Y.path : Y.ground], floor(rnd(round(u * 3), round(v * 3)) * 97), true];
    const q = rnd(round(u * 3), round(v * 3), round(z * 2)), k = floor(q * 97); if (z < I.landM - 1.2) return [K.reef, k, true];
    const E = I.biomes[G.biome(u, v, z)], beach = z < I.landM - 0.35;
    // la piedra asoma por parches, no en todo lo parado; lo demás de la ladera es monte, con manchas amarillentas según la zona
    const stony = E.ground === "coast" || z > -2.6 && G.ridgeAt(u, v) > z - 0.6 || (v < I.cliff.v + 1.2 && u > I.cliff.u[0] - 1 && u < I.cliff.u[1] + 1) || G.wave(u / 4 + v / 7, z / 3.2 + v / 9, 23) > I.rockAt - min(0.12, s * 0.02);
    // al costado de la boca: la peña llega hasta una orilla derecha, y de ahí para afuera es sólo zacate. Sin esto, cada bloque escogía por su cuenta
    if (z > I.landM - 0.2 && I.crag.lawns.some((L) => u > L[0] && v > L[1] && u < L[2] && v < L[3])) return [K[E.ground] || K.forest, floor(q * 2), true];
    // el cerro de la cascada es de zacate por donde se le mire; de piedra, sólo las rocas del chorro y de la pocita
    if (z > I.waterM + 0.4 && G.craggy(u, v)) return [z > I.crag.topM && warmed(u, v, z, q) ? K.sunny : z > I.crag.topM ? K.high : K.grass, k, true];
    if (s > I.bareK[1] + q * 0.5 && stony) return [z < I.landM - 0.4 ? K.sand : K.rock, floor(z / I.strataM + rnd(round(u / 5), round(v / 5)) * 2) + (q < 0.25 ? 1 : 0)];
    if (beach) return [K[E.shore] || K.sand, k, true];
    if (s > I.bareK[0] + q * 0.4 && stony) return [E.ground === "coast" ? K.sand : K.earth, k];
    const warm = G.wave(u / 11, v / 11 + z / 8, 24) + (q - 0.5) * 0.16; if (E.warm && warm > I.warmAt) return [K[E.warm], k];
    return [s > I.bareK[0] * 0.55 + q * 0.3 ? K[`${E.ground}Fringe`] || (E.ground === "coast" ? K.coast : K.fringe) : K[z > I.house.floorM - 2 ? E.high : E.ground], k];
  };
  // EL PLANO: un color (`pal`) por bloque; `fixed`, los que no se tocan: agua, arena, el islote, la peña de la cascada
  const [a0, b0, a1, b1] = [floor((G.box[0] - bu) / side) - 1, floor((G.box[1] - bv) / side) - 1, Math.ceil((G.box[2] - bu) / side) + 1, Math.ceil((G.box[3] - bv) / side) + 1], w = a1 - a0, n = w * (b1 - b0), pal = new Array(n).fill(null), fixed = new Uint8Array(n), deep = I.landM - 0.35;
  const at = (u, v) => { const a = floor((u - bu) / side + 1e-6) - a0, b = floor((v - bv) / side + 1e-6) - b0; return a < 0 || b < 0 || a >= w || b >= b1 - b0 ? -1 : b * w + a; };
  for (let q = 0; q < n; q++) {
    const u = bu + (q % w + a0 + 0.5) * side, v = bv + (floor(q / w) + b0 + 0.5) * side, z = G.height(u, v); if (z < deep) continue;
    const [p, , lock] = tone(u, v, z, hypot(...G.slope(u, v, side * 0.75))), E = I.biomes[G.biome(u, v, z)]; pal[q] = p === K.earth ? K[E.ground] : p; fixed[q] = lock ? 1 : 0;
  }
  // DE QUÉ ES EL MARCO de una boca: de lo que más tiene alrededor. Los portales, siempre del verde o el dorado de su zona; de piedra, sólo la gruta y el túnel de luz
  const tints = new Map(), lawn = (l) => l && l !== K.rock && l !== K.sand && l !== K.coast;
  for (const M of mouths(V)) {
    const votes = new Map(); for (let e = 0; e <= 12; e++) for (const k of [2.2, 3.4, 5]) { const a = Math.PI * e / 12, d = G.faceAt(M.at(a, k), M.f), q = d === null ? -1 : at(...M.at(a, k, d)), l = q < 0 ? null : pal[q]; if (l) votes.set(l, (votes.get(l) || 0) + 1); }
    const list = [...votes].sort((a, b) => b[1] - a[1]).map((x) => x[0]); tints.set(M, !M.built ? K.rock : list.find(lawn) || K.grass);
  }
  // dos bocas vecinas van del mismo color
  const all = [...tints.keys()]; all.forEach((M, e) => { const mate = all.slice(0, e).find((N) => tints.get(N) !== K.rock && hypot(M.o[0] - N.o[0], M.o[1] - N.o[1]) < P.mouthM * 1.8 && abs(M.o[2] - N.o[2]) < P.mouthM); if (tints.get(M) !== K.rock && mate) { const l = [tints.get(M), tints.get(mate)].find((x) => x === K.grass || x === K.moss) || tints.get(mate); tints.set(M, l); tints.set(mate, l); } });
  // LOS CUADRITOS SUELTOS: una mancha de menos de `leastRock` (o `least`) bloques toma el color de lo que la rodea; de la más chica a la más grande
  const next = (q) => [q % w ? q - 1 : -1, q % w < w - 1 ? q + 1 : -1, q - w, q + w].filter((x) => x >= 0 && x < n);
  for (let round = 0; round < 4; round++) {
    const seen = new Uint8Array(n), spots = [];
    for (let q = 0; q < n; q++) { if (seen[q] || !pal[q] || fixed[q]) continue; const own = [q], edge = new Map(); seen[q] = 1; for (let h = 0; h < own.length; h++) for (const x of next(own[h])) { if (pal[x] === pal[q]) { if (!seen[x] && !fixed[x]) { seen[x] = 1; own.push(x); } else if (fixed[x]) edge.set(null, 1); } else if (lawn(pal[x]) || pal[x] === K.rock) edge.set(pal[x], (edge.get(pal[x]) || 0) + 1); } spots.push({ own, edge }); }
    let changed = 0; for (const { own, edge } of spots.sort((a, b) => a.own.length - b.own.length)) { if (edge.has(null) || own.length >= (pal[own[0]] === K.rock ? P.leastRock : P.least)) continue; const to = [...edge].sort((a, b) => b[1] - a[1])[0]?.[0]; if (to) { for (const q of own) pal[q] = to; changed++; } }
    if (!changed) break;
  }
  const ink = (u, v, z, s) => { const [p, k, lock] = tone(u, v, z, s), q = lock || z < deep ? -1 : at(u, v), l = q < 0 || fixed[q] === 1 ? null : pal[q]; return pick(l || p, k); };
  // DE UNA ZONA A LA OTRA, DEGRADADO: cuánto pesa cada color en cada bloque, con lo que tiene a `fadeM` metros a la redonda. La arena, el arrecife
  // y la peña de la cascada quedan por fuera: ahí el cambio es de una vez
  const soft = new Map(), open = (q) => q >= 0 && fixed[q] !== 1 && pal[q] && pal[q] !== K.sand && pal[q] !== K.coast && pal[q] !== K.mud, reach = max(1, round(P.fadeM / side)), bell = Array.from({ length: reach * 2 + 1 }, (_, e) => Math.exp(-2.2 * ((e - reach) / reach) ** 2)), all1 = new Float32Array(n);
  const blur = (from) => { for (const step of [1, w]) { const to = new Float32Array(n); for (let q = 0; q < n; q++) { if (!open(q)) continue; const x = q % w; let t = 0; for (let e = -reach; e <= reach; e++) { const o = q + e * step; if (o < 0 || o >= n || (step === 1 && (x + e < 0 || x + e >= w))) continue; t += from[o] * bell[e + reach]; } to[q] = t; } from = to; } return from; };
  for (const l of new Set(pal)) if (l && l !== K.sand && l !== K.coast && l !== K.mud) { const b = blur(Float32Array.from(pal, (x, q) => (x === l && open(q) ? 1 : 0))); soft.set(l, b); for (let q = 0; q < n; q++) all1[q] += b[q]; }
  /** La zona de un cuadro del cerro: { list: [[tintas, peso], …], k (un tono al azar), lock }. */
  const zone = (u, v, z, s) => {
    const [p, k, lock] = tone(u, v, z, s), q = lock || z < deep ? -1 : at(u, v); if (!open(q)) return { k, lock, list: [[q < 0 || fixed[q] === 1 ? p : pal[q] || p, 1]] };
    const list = []; for (const [l, b] of soft) { const x = round(b[q] / all1[q] * 16); if (x) list.push([l, x]); } return { k, lock, list };
  };
  const out = { ink, zone, tint: (M) => tints.get(M) || K.rock, at, pal, fixed, w }; made.set(V, out); return out;
}
