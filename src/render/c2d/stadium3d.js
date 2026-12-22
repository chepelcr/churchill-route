// LAS GRADERÍAS EN 3D — un estadio se levanta como los edificios nuevos (`bodies.js`).
//
// Parte de las MISMAS gradas que el mundo ya estampó como pared (`lm.stands.quads`: cada una con su
// baranda contra la cancha, `p0 p1`, y su espalda, `p3 p2`), así que el arte y la colisión no pueden
// separarse. Lo que cada lado ES lo dice el registro (`world-props.json → stadiums3d.<id>.sides`):
//
// * `terrace` — las graderías abiertas de concreto: escalones que suben de la baranda hacia la calle,
//   con sus pasillos amarillos y la baranda de atrás. `overM` es cuánto VUELAN sobre la calle más allá
//   de la franja estampada (media calle en el Lito Pérez): ahí el carro pasa POR DEBAJO, entre los
//   pilotes que la sostienen. Por eso se pintan encima del carro (`queueBody(…, over)`).
// * `building` — el edificio techado de la tribuna principal: planta baja con su zócalo y sus bloques
//   calados hacia la calle, la tribuna cubierta arriba con sus columnas, el frontón del centro y el techo
//   a un agua. No pasa sobre la calle; se mete `innerM` en la cuadra.
//
// La geometría sale en PÍXELES DE MUNDO (el cuerpo se arma con un marco identidad) y las alturas en
// metros, como cualquier cuerpo. Se arma una vez por estadio.
import { buildBody } from "./bodyGeometry.js";
import { queueBody, queueOverLike } from "./bodies.js";
import { PX_PER_M } from "../../domain/units.js";
import { ctx, lastT } from "./gfx.js";
import { hash01 } from "./primitives.js";
import { paintAvatarSprite } from "./avatar2d.js";
import { sink3d, sinkAt } from "../sink3d.js";
import { hexRgb } from "../lightModel.js";
import { lightLevel } from "../../game/daynight.js";
import { makeRig } from "./rig3d.js";
import { randomAvatar, wearKit } from "../../avatar/index.js";
import { cheerNear } from "../../game/matches.js";
import { shootoutCheer } from "../../game/shootout.js";
import { tuning } from "../../game/tuning.js";
import ACTORS from "../../assets/actors.json" with { type: "json" };
import FOOTBALL from "../../content/football.json" with { type: "json" };
import { fanState, riseOf } from "../../game/fans.js";
import { emitLight, registerOccluderSource } from "./nightlights.js";
import { parallaxOffset } from "./depth.js";
import { state } from "../../game/state.js";
import LIGHTS from "../../assets/lights.json" with { type: "json" };

const built = new Map();
const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
const add = (a, v, k) => [a[0] + v[0] * k, a[1] + v[1] * k];
const r1 = (v) => Math.round(v * 10) / 10;

/** El marco de una grada: baranda A→B, espalda D (junto a A) → C (junto a B), y su normal hacia afuera. */
function standFrame(q) {
  const A = [q[0], q[1]], B = [q[2], q[3]], C = [q[4], q[5]], D = [q[6], q[7]];
  const ex = B[0] - A[0], ey = B[1] - A[1], L = Math.hypot(ex, ey) || 1;
  let n = [-ey / L, ex / L];
  const mx = (C[0] + D[0]) / 2 - (A[0] + B[0]) / 2, my = (C[1] + D[1]) / 2 - (A[1] + B[1]) / 2;
  if (n[0] * mx + n[1] * my < 0) n = [-n[0], -n[1]];
  return { A, B, C, D, n, L, depth: Math.abs(n[0] * mx + n[1] * my) };
}

// una cara: sin sombra propia ni costura —la grada tira UNA sombra con su bloque `shadowOnly`, y cientos de
// caras con su barrido y su trazo cada una costaban más de diez milisegundos por cuadro—
const facet = (pts, ink, ink2 = null, wall = false) => ({ facet: pts.map(([x, y, z]) => [r1(x), r1(y), z]), ink, noShadow: true, seam: false,
  ...(wall ? { wallFacet: true } : { ink2: ink2 || ink }) });

/** LA FRANJA DE UN PASILLO EN 3D: pintada sobre la escalera, huella y contrahuella de cada peldaño, seguida del piso hasta
 *  arriba. `at(k, v)`: el borde del peldaño `k`; `z(k)` su altura (`z(-1)`, el piso). */
function stairStrip(at, N, z, v0, v1, ink) {
  const out = [], up = 0.03, face = (k, za, zb) => {
    // un pelo delante de la contrahuella, hacia la baranda
    const p = [at(k - 0.03, v0), at(k - 0.03, v1)];
    out.push({ ...facet([[...p[0], za], [...p[1], za], [...p[1], zb], [...p[0], zb]], ink, null, true), only3d: true });
  };
  for (let k = 0; k < N; k++) {
    face(k, z(k - 1) + up, z(k) + up);
    out.push({ ...facet([[...at(k - 0.03, v0), z(k) + up], [...at(k - 0.03, v1), z(k) + up], [...at(k + 1, v1), z(k) + up], [...at(k + 1, v0), z(k) + up]], ink), only3d: true });
  }
  return out;
}

/** UNA GRADERÍA ABIERTA: escalones de la baranda a la espalda, que se alarga `overM` sobre la calle. */
function terrace(q, S, I, ppm) {
  const F = standFrame(q), over = (S.overM || 0) * ppm;
  const A = F.A, B = F.B, Ab = add(F.D, F.n, over), Bb = add(F.C, F.n, over);
  const N = S.steps, zf = S.frontM, zb = S.backM, zu = S.underBackM ?? 0;
  const at = (u, v) => lerp(lerp(A, B, v), lerp(Ab, Bb, v), u);
  const zStep = (k) => zf + (zb - zf) * k / Math.max(1, N - 1);
  const out = [];
  // los costados: el perfil de la grada, de la baranda a la espalda (su cara de abajo, inclinada)
  for (const v of [0, 1]) out.push(facet([[...at(0, v), 0], [...at(1, v), zu], [...at(1, v), zb], [...at(0, v), zf]], I.side, null, true));
  // los pilotes de atrás, y una fila a la mitad de lo que vuela: se pintan primero (`sortM: 0`)
  if (over > 0 && S.pillarEveryM) {
    const cnt = Math.max(2, Math.round(F.L / ppm / S.pillarEveryM) + 1), w = S.pillarM * ppm / 2;
    const rows = [[1, zu], ...(S.midPillars ? [[1 - (over / 2) / (F.depth + over), zu * (1 - (over / 2) / (F.depth + over))]] : [])];
    for (const [u, z] of rows) for (let k = 0; k < cnt; k++) {
      const [x, y] = at(u, (k + 0.5) / cnt);
      out.push({ poly: [[x - w, y - w], [x + w, y - w], [x + w, y + w], [x - w, y + w]], z: [0, +z.toFixed(2)], sortM: 0,
        wall: I.pillar, cap: I.pillar, bands: [[0, S.pillarFootK, I.pillarFoot]] });
    }
  }
  // los escalones: la huella de cada uno y, delante, su contrahuella
  for (let k = 0; k < N; k++) {
    const u0 = k / N, u1 = (k + 1) / N, z = zStep(k), zPrev = k ? zStep(k - 1) : 0;
    out.push(facet([[...at(u0, 0), zPrev], [...at(u0, 1), zPrev], [...at(u0, 1), z], [...at(u0, 0), z]], I.riser, null, true));
    // dos tonos por PROFUNDIDAD, como la grada plana de antes: adelante `tread`, atrás desde `roofFrom` `treadBack`
    const ti = u0 >= (S.roofFrom ?? 1) && I.treadBack ? I.treadBack : I.tread;
    out.push(facet([[...at(u0, 0), z], [...at(u0, 1), z], [...at(u1, 1), z], [...at(u1, 0), z]], ti, ti));
  }
  // los pasillos: UNA franja amarilla por pasillo, de la baranda a la espalda sobre las narices de los
  // escalones, pintada después de ellos (`sortM`)
  if (S.aisleEveryM) {
    const cnt = Math.max(1, Math.round(F.L / ppm / S.aisleEveryM)), hw = S.aisleM / 2 * ppm / F.L;
    for (let a = 1; a < cnt; a++) {
      const v = a / cnt;
      // CON LA FORMA DE LA ESCALERA: el borde de la franja sube peldaño por peldaño (huella y contrahuella)
      // de un lado y baja del otro. Una sola cara —el pintor proyecta cada vértice a su altura, no le pide
      // que sea plana—, así que un pasillo sigue costando un relleno
      const side = (vv) => { const pts = []; for (let k = 0; k < N; k++) { const z = zStep(k) + 0.04, zp = k ? zStep(k - 1) + 0.04 : 0;
        pts.push([...at(k / N, vv), zp], [...at(k / N, vv), z], [...at((k + 1) / N, vv), z]); } return pts; };
      out.push({ ...facet([...side(v - hw), ...side(v + hw).reverse()], I.aisle), sortM: zb + 0.1, only2d: true });
      // en 3D una cara quebrada no es una cara: rellena de un tirón salían triángulos sueltos entre los escalones
      out.push(...stairStrip((k, vv) => at(k / N, vv), N, (k) => (k < 0 ? 0 : zStep(k)), v - hw, v + hw, I.aisle));
    }
  }
  // LA SOMBRA DE LA GRADA, de una vez: un bloque que sólo existe para tirarla
  out.push({ poly: [at(0, 0), at(0, 1), at(1, 1), at(1, 0)].map(([x, y]) => [r1(x), r1(y)]), z: [0, +(zb * 0.75).toFixed(2)], shadowOnly: true, wall: I.back, cap: I.back });
  // la espalda (lo que se ve desde la calle) y la baranda encima
  out.push(facet([[...at(1, 0), zu], [...at(1, 1), zu], [...at(1, 1), zb], [...at(1, 0), zb]], I.back, null, true));
  if (S.railM) out.push(facet([[...at(1, 0), zb], [...at(1, 1), zb], [...at(1, 1), zb + S.railM], [...at(1, 0), zb + S.railM]], I.rail, null, true));
  return out;
}

/** LA TRIBUNA TECHADA: el edificio de la grada principal, sobre su franja y `innerM` dentro de la cuadra. */
function building(q, S, I, ppm, name) {
  const F = standFrame(q), inner = (S.innerM || 0) * ppm;
  const Ai = add(F.A, F.n, -inner), Bi = add(F.B, F.n, -inner), Ao = F.D, Bo = F.C;
  const poly = [Ai, Bi, Bo, Ao].map(([x, y]) => [r1(x), r1(y)]);        // aristas: 0 cancha, 1 fin B, 2 calle, 3 fin A
  const out = [];
  const Lm = F.L / ppm, holes = [], doors = [];
  for (let k = 0; k < Math.floor(Lm / S.bayM); k++) {
    const f0 = (k + 0.12) / Math.floor(Lm / S.bayM), f1 = (k + 0.88) / Math.floor(Lm / S.bayM);
    if (k % S.doorEvery === S.doorEvery - 1) doors.push({ edge: 2, f: [1 - f1 + 0.02, 1 - f0 - 0.02], z: [0, 2.9], ink: I.door });
    else holes.push({ edge: 2, f: [1 - f1, 1 - f0], z: [S.groundM * 0.58, S.groundM * 0.92], ink: I.lattice });
  }
  out.push({ poly, z: [0, S.groundM], wall: I.wall, cap: I.slab, bands: [[0, 0.55, I.base]], openings: [...holes, ...doors] });
  // la tribuna de arriba: su piso, las columnas de la baranda de la calle y el frontón del centro
  out.push({ poly, z: [S.groundM, S.groundM + 0.25], wall: I.slab, cap: I.slab });
  // LAS GRADAS DE LA TRIBUNA, bajo el techo: escalones que suben hacia la calle, con sus pasillos. Desde arriba las
  // tapa el techo, así que sólo existen en 3D
  const G = S.seats;
  if (G) {
    const at = (k, v) => add(lerp(Ai, Bi, v), F.n, (G.fromM + k * G.treadM) * ppm), z0 = S.groundM + 0.25, z = (k) => +(z0 + (k + 1) * G.riseM).toFixed(2), N = G.rows, V = [0.01, 0.99];
    const add3 = (pts, ink, wall) => out.push({ ...facet(pts, ink, null, wall), only3d: true });
    for (let k = 0; k < N; k++) {
      add3([[...at(k, V[0]), z(k - 1)], [...at(k, V[1]), z(k - 1)], [...at(k, V[1]), z(k)], [...at(k, V[0]), z(k)]], I.riser, true);
      add3([[...at(k, V[0]), z(k)], [...at(k, V[1]), z(k)], [...at(k + 1, V[1]), z(k)], [...at(k + 1, V[0]), z(k)]], I.tread);
      for (const v of V) add3([[...at(k, v), z0], [...at(k + 1, v), z0], [...at(k + 1, v), z(k)], [...at(k, v), z(k)]], I.side, true);
    }
    add3([[...at(N, V[0]), z0], [...at(N, V[1]), z0], [...at(N, V[1]), z(N - 1)], [...at(N, V[0]), z(N - 1)]], I.back, true);
    const cnt = Math.max(1, Math.round(Lm / S.aisleEveryM)), hw = S.aisleM / 2 / Lm;
    for (let a = 1; a < cnt; a++) out.push(...stairStrip(at, N, z, a / cnt - hw, a / cnt + hw, I.aisle));
  }
  const cols = Math.max(2, Math.round(Lm / S.columnEveryM));
  for (let k = 0; k <= cols; k++) {
    const [x, y] = add(lerp(Ao, Bo, k / cols), F.n, -0.4 * ppm), w = 0.35 * ppm;
    out.push({ poly: [[x - w, y - w], [x + w, y - w], [x + w, y + w], [x - w, y + w]], z: [S.groundM + 0.25, S.groundM + S.columnM], wall: I.column, cap: I.column });
  }
  const mid = lerp(Ao, Bo, 0.5), u = [(Bo[0] - Ao[0]) / F.L, (Bo[1] - Ao[1]) / F.L], hw = S.pedimentWM / 2 * ppm, d = S.pedimentDM * ppm;
  const P = [add(add(mid, u, -hw), F.n, -d), add(add(mid, u, hw), F.n, -d), add(mid, u, hw), add(mid, u, -hw)].map(([x, y]) => [r1(x), r1(y)]);
  const ped = { poly: P, z: [S.groundM, S.pedimentM], wall: I.pediment, cap: I.pedimentTop, bands: [[0.9, 1, I.pedimentTop]], openings: [] };
  for (let k = 0; k < 3; k++) ped.openings.push({ edge: 2, f: [0.08 + k * 0.3, 0.3 + k * 0.3], z: [S.groundM + 0.7, S.groundM + 1.6], ink: I.lattice });
  out.push(ped);
  // el techo a un agua: alto del lado de la cancha, bajo hacia la calle, volando sobre la cancha
  const ov = (S.roofOverM || 0) * ppm;
  // …y metido `roofSetbackM` de la fachada: desde la calle se ve la tribuna de arriba, con sus columnas
  const sb = (S.roofSetbackM || 0) * ppm;
  const R = [add(Ai, F.n, -ov), add(Bi, F.n, -ov), add(Bo, F.n, -sb), add(Ao, F.n, -sb)];
  const roof = facet([[...R[0], S.roofHighM], [...R[1], S.roofHighM], [...R[2], S.roofLowM], [...R[3], S.roofLowM]], I.roof, I.roofShade);
  // `roofName`: `true` pinta el nombre del hito; un texto pinta ese texto (el nombre completo del estadio)
  const roofText = typeof S.roofName === "string" ? S.roofName : S.roofName && name;
  if (roofText) {
    const angle = Math.atan2(Bi[1] - Ai[1], Bi[0] - Ai[0]) * 180 / Math.PI;
    // EN EL CENTRO DEL TECHO: a lo largo y de la cancha a la calle. `zM` es la altura de ese punto de la
    // cara inclinada, para que la palabra quede pegada a la lámina y no flote.
    const across = 0.5, along = 0.5;
    roof.capText = {
      lines: [roofText.toUpperCase().replaceAll(" ", "  ")],
      atM: lerp(lerp(R[0], R[1], along), lerp(R[3], R[2], along), across),
      zM: S.roofHighM + (S.roofLowM - S.roofHighM) * across,
      rotDeg: ((angle + 270) % 180) - 90,
      // The stadium's identity frame takes coordinates in world pixels.
      heightM: 4.85 * ppm, maxWM: F.L * (S.roofNameWK ?? 0.86), weight: 900, ink: I.roofName,
    };
  }
  out.push(roof);
  return out;
}

// LA GENTE DE LA GRADERÍA (`football.json → stands`): personas de Tsuru, un asiento por `gapM` en cada escalón y `fill` de
// ellos ocupados, sin tapar los pasillos. En la tribuna techada van en sus gradas (`stadiums3d → seats`), que desde arriba tapa el techo
// (`roofed`). Con una semilla por lugar: siempre los mismos, en el mismo asiento.
const SEATS = FOOTBALL.stands;
const fans = new Map();
function fanOf(n) {
  let look = fans.get(n);
  if (!look) {
    look = randomAvatar(`graderia:${n}`, SEATS.wardrobe);
    look = { ...look, accessories: [], bag: null, wheelchair: { ...look.wheelchair, enabled: false } };
    if (n < SEATS.looks * SEATS.homeK) look = wearKit({ ...look, dress: null }, { shirt: FOOTBALL.teams[0].kit });
    fans.set(n, look);
  }
  return look;
}
function seatsOf(q, S, ppm, salt) {
  const F = standFrame(q), out = [], Lm = F.L / ppm, facing = Math.atan2(-F.n[1], -F.n[0]);
  const seat = (p, z, row, i, roofed) => {
    const h = hash01(salt * 31.7 + row * 17.3 + i * 5.13), k = hash01(h * 977.7 + i);
    if (h > SEATS.fill) return;
    const n = Math.floor(k * SEATS.looks);
    out.push({ x: p[0], y: p[1], z, facing, roofed, n, h: h / SEATS.fill, ph: k * 40 });
  };
  const count = Math.floor(Lm / SEATS.gapM);
  if (S.kind === "building") {
    const G = S.seats, aisles = G && Math.max(1, Math.round(Lm / S.aisleEveryM));
    for (let row = 0; row < (G?.rows || 0); row++) for (let i = 0; i < count; i++) {
      const v = (i + 0.5 + (row % 2 ? 0.25 : -0.1)) / count, a = Math.round(v * aisles);
      if (a > 0 && a < aisles && Math.abs(v - a / aisles) * Lm < S.aisleM / 2 + 0.55) continue;
      seat(add(lerp(F.A, F.B, v), F.n, (-(S.innerM || 0) + G.fromM + row * G.treadM + SEATS.sit.edgeM) * ppm), S.groundM + 0.25 + (row + 1) * G.riseM, row, i, true);
    }
    return out;
  }
  const over = (S.overM || 0) * ppm, N = S.steps, aisles = S.aisleEveryM ? Math.max(1, Math.round(Lm / S.aisleEveryM)) : 0;
  for (let row = 0; row < N; row++) for (let i = 0; i < count; i++) {
    const v = (i + 0.5 + (row % 2 ? 0.3 : -0.1)) / count;
    if (aisles) { const a = Math.round(v * aisles); if (a > 0 && a < aisles && Math.abs(v - a / aisles) * Lm < S.aisleM / 2 + 0.55) continue; }
    const p = lerp(lerp(F.A, F.B, v), lerp(add(F.D, F.n, over), add(F.C, F.n, over), v), row / N + SEATS.sit.edgeM * ppm / (F.depth + over));
    seat(p, S.frontM + (S.backM - S.frontM) * row / Math.max(1, N - 1), row, i, false);
  }
  return out;
}
const lean = (x, y) => (m) => { const o = parallaxOffset(state.cam, x, y, m, PX_PER_M); return [o.dx, o.dy]; };
/** Pinta (o entrega) a la gente de un estadio: sentada en su grada; con el gol se para, salta y se vuelve a sentar. */
function paintSeats(lm, seats) {
  const SK = sink3d(), shoot = state.shootout, keep = tuning.quality().stands ?? 1, t = lastT / 1000;
  if (SK && !SK.spectator) return;
  const mood = shoot ? (shootoutCheer(shoot) ? 2 : 0) : cheerNear(lm.x, lm.y), view = SK ? null : { m: ctx.getTransform(), w: ctx.canvas.width, h: ctx.canvas.height };
  // cuándo empezó este gol: cada quien se para a su tiempo y se vuelve a sentar, aunque los jugadores sigan celebrando
  if (!mood) seats.goalAt = null; else seats.goalAt ??= t;
  const age = mood ? t - seats.goalAt : 0, share = mood === 2 ? SEATS.upK : SEATS.awayK, [S0, S1] = SEATS.upS;
  for (const s of seats) {
    if (s.h > keep || (s.roofed && !SK)) continue;
    const u = s.ph % 1, up = mood > 0 && u < share ? riseOf(age, (s.ph * 7 % 1) * SEATS.reactS, S0 + (s.ph * 3 % 1) * (S1 - S0)) : 0;
    const fan = fanState(s, t, up), over = fan.mix > 0.5, clip = over ? fan.b : fan.a, z = s.z, seated = up > 0.5 ? false : "bench", arms = `fan:${clip}`;
    if (SK) { SK.spectator({ x: s.x, y: s.y, z, baseAt: [lm.x, lm.y], facing: s.facing, look: s.n, profile: fanOf(s.n), seated, arms, fan }); continue; }
    const sx = view.m.a * s.x + view.m.c * s.y + view.m.e, sy = view.m.b * s.x + view.m.d * s.y + view.m.f;
    if (sx < -60 || sy < -60 || sx > view.w + 60 || sy > view.h + 120) continue;
    paintAvatarSprite(ctx, fanOf(s.n), { x: s.x, y: s.y, facing: s.facing, lean: lean(s.x, s.y), floorZ: z, heightM: ACTORS.person3d.topM, ppm: PX_PER_M, moving: false, seated, arms, ph: (over ? fan.kb : fan.ka) * Math.PI * 2, chair: null });
  }
}

/** LOS BOMBILLOS BAJO EL TECHO de una tribuna (`stadiums3d → sides.<lado>.bulbs`): dónde cuelga cada regleta, en el marco
 *  de su franja (u a lo largo, v hacia la calle) y en el mundo. */
function roofBulbs(F, S, ppm) {
  const B = S.bulbs, Lm = F.L / ppm, inner = S.innerM || 0, deep = F.depth / ppm + inner, n = Math.max(1, Math.round(Lm / B.everyM));
  const at = [];
  for (const k of B.acrossK) for (let i = 0; i < n; i++) {
    const u = (i + 0.5) / n, p = add(lerp(F.A, F.B, u), F.n, (k * deep - inner) * ppm);
    at.push({ x: p[0], y: p[1], z: S.roofHighM + (S.roofLowM - S.roofHighM) * k - B.dropM });
  }
  return { B, at, ang: Math.atan2(F.B[1] - F.A[1], F.B[0] - F.A[0]) };
}
/** Las prende: su luz al mapa (`fill`: baña lo que tiene debajo sin gastar un foco) y, en 3D, la regleta que se ve. */
function lightRoof(id, { B, at, ang }) {
  const on = lightLevel(), rgb = hexRgb(B.ink);
  at.forEach((p, i) => {
    if (on > 0.001) emitLight(`techo:${id}:${i}`, { x: p.x, y: p.y, r: B.poolM * PX_PER_M, rgb, heightM: p.z, intensity: B.strength, fill: true });
    if (!sinkAt(p.x, p.y)) return;       // desde arriba, en el lienzo, las tapa el techo
    const R = makeRig(ctx, p.x, p.y, ang, PX_PER_M, state.cam, "cam", null), [w, d, h] = B.sizeM;
    R.box(0, 0, p.z, p.z + h, w, d, B.housing);
    const lens = [[-w / 2, -d / 2, p.z - 0.01], [w / 2, -d / 2, p.z - 0.01], [w / 2, d / 2, p.z - 0.01], [-w / 2, d / 2, p.z - 0.01]];
    if (on > 0.001) R.glowPoly(lens, B.ink); else R.poly(lens, B.ink);
    R.flush();
  });
}

/** Arma (una vez) el estadio entero: un cuerpo por clase de grada. */
function buildStadium(lm, quads, cfg) {
  const ppm = PX_PER_M, sides = lm.stands?.sides || quads.map(() => lm.stands?.side);
  const seats = [], bulbs = [], groups = {}, occluders = lm.footprint?.length >= 6 ? [lm.footprint] : [], tops = [];
  quads.forEach((q, i) => {
    const S = { roofFrom: cfg.roofFrom, ...(cfg.sides.all || {}), ...(cfg.sides[sides[i]] || {}), ...(cfg.quads?.[i] || {}) };
    // `flip`: la grada mira al otro lado —la baranda en su espalda y la espalda contra la cancha—, sobre la
    // MISMA franja que el mundo estampó, así que la colisión no se entera (la del oeste de Playitas mira a
    // la cancha multiuso)
    if (S.flip) q = [q[6], q[7], q[4], q[5], q[2], q[3], q[0], q[1]];
    if (!S.kind) return;
    // LO QUE TAPA LA LUZ DE LA CALLE: la franja donde se para y su TAPA tal como se ve —la grada de su borde
    // de adelante a la espalda que vuela `overM` sobre la calle; la tribuna, su techo—. Lo de debajo del vuelo
    // NO tapa: ahí la calle sigue alumbrada, y la luz se ve salir de abajo de la grada
    seats.push(...seatsOf(q, S, ppm, i + 1));
    const Fq = standFrame(q);
    occluders.push([...Fq.A, ...Fq.B, ...Fq.C, ...Fq.D]);
    if (S.kind === "terrace") {
      const over = (S.overM || 0) * ppm, lo = S.frontM || 0, hi = S.backM || 0;
      tops.push([[...Fq.A, lo], [...Fq.B, lo], [...add(Fq.C, Fq.n, over), hi], [...add(Fq.D, Fq.n, over), hi]]);
    } else {
      const inner = (S.innerM || 0) * ppm, hi = S.roofHighM || 0, lo = S.roofLowM || hi;
      tops.push([[...add(Fq.A, Fq.n, -inner), hi], [...add(Fq.B, Fq.n, -inner), hi], [...Fq.C, lo], [...Fq.D, lo]]);
    }
    if (S.bulbs) bulbs.push(roofBulbs(Fq, S, ppm));
    const I = { ...(cfg.inks || {}), ...(S.inks || {}) };
    (groups[S.kind] ||= []).push(...(S.kind === "building" ? building(q, S, I, ppm, lm.name) : terrace(q, S, I, ppm)));
  });
  const F = { ppm, ang: 0, at: ([x, y]) => [x, y] };
  // el centro del cuerpo es el de su caja: con el marco identidad `buildBody` lo pone en (0, 0), el origen
  // del mapa, y la perspectiva —que mide el tope desde el centro— aplastaba todas las alturas a casi nada
  const bodies = Object.values(groups).map((tiers) => {
    const S = buildBody({ tiers, perspective: true, noFade: true }, [0, 0], 0, F);
    S.x = (S.x0 + S.x1) / 2; S.y = (S.y0 + S.y1) / 2;
    return S;
  });
  return { bodies, occluders, tops, seats, bulbs };
}

// LOS ESTADIOS ENCOLADOS EN ESTE CUADRO, con lo que tapa: `nightlights.js` no deja que el pozo de una lámpara
// de la calle alumbre la cancha ni las graderías por encima — hay una pared. Su luz sale por debajo de la
// grada, a la calle. Se marca con el reloj del cuadro, así uno que salió de la vista deja de tapar.
const queuedOccluders = new Map();
// Y LO QUE SUS TORRES ALUMBRAN: las graderías —su franja y su tapa— se encienden enteras (`lit`, la fracción
// de `lights.json → stadium.scatter.standLitK`); la cancha conserva el degradé de sus pozos.
const STAND_LIT = LIGHTS.types.stadium?.scatter?.standLitK || 0;
registerOccluderSource(() => {
  const out = [], ppm = PX_PER_M;
  for (const [, o] of queuedOccluders) {
    if (o.t !== lastT) continue;
    const lit = o.towers ? STAND_LIT : 0;
    o.polys.forEach((pts, i) => out.push({ pts, lit: i === 0 && o.hasPitch ? 0 : lit }));
    // las tapas, levantadas con el mismo pinhole que las pinta
    for (const top of o.tops) out.push({ pts: top.flatMap(([x, y, h]) => { const d = parallaxOffset(state.cam, x, y, h, ppm); return [x + d.dx, y + d.dy]; }), lit });
  }
  return out;
});

/** Encola las graderías 3D de un estadio, si el registro las tiene. Devuelve si lo hizo. */
export function queueStadium3d(lm, quads, cfg) {
  if (!cfg || !quads?.length) return false;
  let one = built.get(lm.id);
  if (!one) built.set(lm.id, (one = buildStadium(lm, quads, cfg)));
  // la paleta del estadio que el mundo emite (`$tierA`, `$tierB`, `$structure`)
  for (const S of one.bodies) queueBody(S, lm.stands?.palette || null, null, true);
  // la gente, encima de su grada y debajo de las torres de luz
  queueOverLike({ x: lm.x, y: lm.y, paint: () => { for (const b of one.bulbs) lightRoof(lm.id, b); paintSeats(lm, one.seats); } }, true);
  queuedOccluders.set(lm.id, { t: lastT, polys: one.occluders, tops: one.tops, towers: !!lm.towers, hasPitch: lm.footprint?.length >= 6 });
  return true;
}

/** Las torres de luz donde las pone el registro: sobre la baranda de un lado, a una fracción de su largo,
 *  metidas `inM` hacia la cancha. `[[x, y, rumbo, lo suyo], …]` en píxeles de mundo. */
export function stadiumTowerSpots(lm, quads, cfg) {
  const ppm = PX_PER_M, sides = lm.stands?.sides || quads.map(() => lm.stands?.side), out = [];
  for (const T of cfg?.towers || []) {
    const i = sides.indexOf(T.side);
    if (i < 0) continue;
    const F = standFrame(quads[i]);
    // `aim`: sin él la torre mira al centro de la cancha. `"cross"` es la diagonal contraria —el rumbo al centro
    // reflejado a lo largo del lado—: desde una punta alumbra la gradería de esa esquina y no la cancha.
    // `yawDeg`, `tiltDeg`, `spreadDeg`, `heightM`, `strength`: hacia dónde mira su cabeza y lo que alumbra
    // (`lightTower.js`), uno para todas o una lista con el de cada una; `baseM` es la altura de la gradería donde está parada: el poste sale de entre los escalones, no de encima.
    const ex = (F.B[0] - F.A[0]) / F.L, ey = (F.B[1] - F.A[1]) / F.L;
    for (const [n, f] of T.at.entries()) {
      const p = add(lerp(F.A, F.B, f), F.n, -(T.inM || 0) * ppm);
      let ang;
      // `"in"`: recta, sin ángulo — perpendicular a su gradería, hacia la cancha
      if (T.aim === "in") ang = Math.atan2(-F.n[1], -F.n[0]);
      else if (T.aim === "cross") {
        const vx = lm.x - p[0], vy = lm.y - p[1], d = vx * ex + vy * ey;
        ang = Math.atan2(vy - 2 * d * ey, vx - 2 * d * ex);
      }
      const own = { baseM: T.baseM };
      for (const k of ["yawDeg", "tiltDeg", "spreadDeg", "heightM", "strength"]) { const v = Array.isArray(T[k]) ? T[k][n] : T[k]; if (v !== undefined) own[k] = v; }
      out.push([p[0], p[1], ang, own]);
    }
  }
  return out;
}
