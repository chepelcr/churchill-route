// EL CENTRO CÍVICO — el Parque Mora y Cañas y la manzana de la Catedral.
//
// El mundo trae las dos cuadras trazadas (`manifest.centro`, autoradas en
// content/world/centro.json y emitidas por tools/shot-centro-preview.mjs): el
// césped, el piso gris que se recorre, las bocas por donde se entra desde la
// calle, y las ESTRUCTURAS — el tanque, el Palacio, la Catedral, la Casa de la
// Cultura, los bustos, las bancas de cemento.
//
// El mundo dice DÓNDE y de qué forma; `materials.json → centro` dice de qué
// está hecho. Acá no hay un solo color ni una sola medida de un edificio: los
// verbos son geometría.
//
// UNA ESTRUCTURA ES UNA PILA DE CUERPOS. Cada cuerpo es una huella levantada de
// `z0` a `z1` metros, y se dibuja con el MISMO pinhole que los edificios del
// mundo (`depth.js`): la tapa se corre hacia afuera según lo lejos que esté del
// centro de la pantalla, y entre la huella y la tapa quedan las paredes. La
// diferencia con `paintBuilding` es que acá hay VARIOS niveles y un techo con
// cumbrera, así que la torre de la Catedral se ve más alta que su nave y el
// tanque se asoma sobre su base. Todos los cuerpos de una estructura comparten
// UN vector —el de la estructura entera— o cada uno se inclinaría por su lado.
//
// Tres pasadas, cada una donde le toca:
//   drawCentro            el suelo, ANTES de las calles: la acera y el asfalto
//                         siguen tapando lo que llegue al cordón;
//   drawCentroStreetside  las bocas, DESPUÉS de las calles: son el pedazo de
//                         acera que se baja para que entre un carro;
//   drawCentroStructures  lo que se levanta, con los demás hitos.
import { labelHiddenAt } from "../worldRenderZones.js";
import { WORLD2D as W } from "../../world2d/index.js";
import { aabbInView, ctx, flatPath, hash01, label, mixColor } from "./gfx.js";
import { castShadow, coverShadow, poleShadow, sunShadow } from "./shadows.js";
import { parallaxOffset } from "./depth.js";
import { flushBodies, queueBody, queueBodyLike } from "./bodies.js";
import { villa } from "../../content/seasons.js";
import { tankTower } from "./tankTower.js";
import { TANK_AT, tankGate } from "../../game/towerWalk.js";
import { parkWalkFeet } from "../../game/parkWalk.js";
import { fillRigShadow, makeRig } from "./rig3d.js";
import { paintMaleconPattern } from "./systemShapes.js";
import { CANO_PX } from "./streets.js";
import { roadPath } from "./cache.js";
// el parque cuyo piso calcula por píxel la vista 3D (`three/ground.js → shadePark`): su textura va lisa
const shaded = (place) => sink3d() && place.id === "mora";
import { state } from "../../game/state.js";
import { sink3d, sinkAt } from "../sink3d.js";
import PROPS from "../../assets/world-props.json" with { type: "json" };
import { centroFencePieces, centroGateLeaves } from "../../domain/centroFence.js";
import { paintTreeCrowns } from "./flora.js";
import { reliefFields, reliefSun } from "../centroRelief.js";
import MATERIALS from "../../assets/materials.json" with { type: "json" };

const M = MATERIALS.centro;
const INK = M.inks;
const RAD = Math.PI / 180;
const ink = (key) => INK[key] || M.missing;

function pathOf(o) { return o._path || (o._path = flatPath(o.paintPts || o.pts, true)); }

// los pisos de un lugar, agrupados por material: UN camino por material
function floorsOf(place) {
  if (place._floors) return place._floors;
  const by = new Map();
  for (const s of place.paved) {
    if (!by.has(s.floor)) by.set(s.floor, new Path2D());
    by.get(s.floor).addPath(pathOf(s));
  }
  return (place._floors = [...by].map(([floor, path]) => ({
    floor, path, band: { ang: place.ang + (M.floors[floor].angDeg || 0) * RAD, x0: place.x0, y0: place.y0, x1: place.x1, y1: place.y1 },
  })));
}

function drawCentro(view) {
  const C = W.CENTRO;
  if (!C || !aabbInView(C, view, 40)) return;
  const ppm = W.PX_PER_M;
  ctx.lineJoin = "round"; ctx.lineCap = "round";
  for (const place of C.places) {
    if (!aabbInView(place, view, 40)) continue;
    // el césped: la cuadra entera, que se mete debajo de sus calles
    if (!place._own) place._own = flatPath(place.own, true);
    ctx.fillStyle = M.lawn[place.lawn] || M.lawn.lawn;
    ctx.fill(place._own);
    // los senderos de jardín: tierra apisonada, no se manejan
    ctx.strokeStyle = M.footpath;
    for (const f of place.footpaths || []) {
      if (!f._path) f._path = flatPath(f.pts, false);
      ctx.lineWidth = f.w; ctx.stroke(f._path);
    }
    // el riachuelo del jardín: orilla, agua y un brillo — y encima el puente por donde cruza el sendero
    for (const rv of place.rivers || []) {
      if (!rv._path) rv._path = flatPath(rv.pts, false);
      const R = M.river;
      ctx.strokeStyle = R.bank; ctx.lineWidth = rv.w + R.bankM * ppm * 2; ctx.stroke(rv._path);
      ctx.strokeStyle = R.water; ctx.lineWidth = rv.w; ctx.stroke(rv._path);
      ctx.strokeStyle = R.shine; ctx.lineWidth = rv.w * 0.22; ctx.setLineDash(R.shineDash); ctx.stroke(rv._path); ctx.setLineDash([]);
    }
    for (const bg of place.bridges || []) paintBridge(bg);
    paintRelief(place);
    paintStreetKerb(place, view, ppm);
    // el piso gris. Primero TODOS los cordones y después todos los rellenos:
    // donde dos figuras se montan, el relleno de una tapa el cordón de la otra
    // y la unión queda con un solo borde.
    const floors = floorsOf(place);
    // en el parque 3D el cordón y el adoquín los dibuja el sombreador del suelo (`three/ground.js → shadePark`)
    if (!shaded(place)) {
      ctx.strokeStyle = M.kerb; ctx.lineWidth = M.kerbWidthM * ppm * 2;
      for (const f of floors) ctx.stroke(f.path);
    }
    for (const f of floors) { ctx.fillStyle = M.floors[f.floor].fill; ctx.fill(f.path); }
    for (const f of floors) {
      const F = M.floors[f.floor];
      if (shaded(place) && f.floor === "adoquin") continue;
      paintMaleconPattern(ctx, f.band, view, F, f.path, (sink3d() && F.walkTileM || F.tileM) * ppm, "nonzero");
    }
    // LA ACERA QUE RODEA UNA BAHÍA DE PARQUEO (`place.bays`): antes de las calles, como la del Faro, y en el piso de la
    // acera del lugar (el adoquín del parque) para que siga de la calle a la bahía sin costura
    for (const b of place.bays || []) {
      if (!b._ringP) b._ringP = flatPath(b.ring, true);
      const F = place.sidewalk && M.floors[place.sidewalk.floor];
      ctx.fillStyle = F ? sidewalkPattern(place, F) : MATERIALS.street.acera;
      ctx.fill(b._ringP);
    }
    // las gradas: franjas claras y oscuras a lo largo de su fondo
    for (const s of place.steps || []) {
      const p = s.pts;
      for (let k = 0; k < s.n; k++) {
        const a = k / s.n, b = (k + 1) / s.n;
        ctx.fillStyle = k % 2 ? INK.stepDark : INK.stepLite;
        ctx.beginPath();
        ctx.moveTo(p[0] + (p[6] - p[0]) * a, p[1] + (p[7] - p[1]) * a);
        ctx.lineTo(p[2] + (p[4] - p[2]) * a, p[3] + (p[5] - p[3]) * a);
        ctx.lineTo(p[2] + (p[4] - p[2]) * b, p[3] + (p[5] - p[3]) * b);
        ctx.lineTo(p[0] + (p[6] - p[0]) * b, p[1] + (p[7] - p[1]) * b);
        ctx.closePath(); ctx.fill();
      }
    }
    // LOS ARBUSTOS ENTRE ASTA Y ASTA, CON VOLUMEN: eran discos pintados en el suelo y en 3D se quedaban planos.
    // Ahora son un arbusto de cubos (`shrubBody`) por el aparejo, con su sombra, encolado con los cuerpos: el mismo
    // en el lienzo y en la escena 3D
    for (const s of place.shrubs || []) {
      const ppm = W.PX_PER_M, topM = shrubTopM(s, ppm);
      fillRigShadow(ctx, (mode) => {
        const R = makeRig(ctx, s.x, s.y, 0, ppm, state.cam, mode, M.shrub.shade, topM); shrubBody(R, s, ppm); R.flush(); return R;
      }, { at: [s.x, s.y], still: { key: `arbusto:${s.x}:${s.y}`, topM } });
      queueBodyLike({ x: s.x, y: s.y, paint: () => {
        const R = makeRig(ctx, s.x, s.y, 0, ppm, state.cam, "cam", M.shrub.shade, topM); shrubBody(R, s, ppm); R.flush();
      } });
    }
  }
}

// UN ARBUSTO DE CUBOS (`materials.json → centro.shrub`): tres pisos que se angostan —el de abajo oscuro, el de arriba
// claro, el del medio girado medio cuarto para que no sea una pila de cajas— y unas flores encima. `s.r` es su radio
const shrubTopM = (s, ppm) => (s.r / ppm) * M.shrub.heightK;
function shrubBody(R, s, ppm) {
  const r = s.r / ppm, H = shrubTopM(s, ppm), S = M.shrub;
  S.tiers.forEach(([w, z0, z1, ink], i) => {
    const turn = i === 1 ? Math.PI / 4 : 0;
    R.at(H * z1, () => R.box(0, 0, H * z0, H * z1, 2 * r * w, 2 * r * w, { top: INK[ink], side: INK.shrubDark }, turn));
  });
  R.at(H + 0.01, () => {
    for (const [u, v, k] of S.flowers) R.box(u * r, v * r, H * 0.96, H * 1.06, r * k, r * k, INK.shrubFlower);
  });
}

// EL CORDÓN DE LAS ISLAS DEL LADO DE LA CALLE. La acera del lugar (`paintCentroSidewalks`) se pinta después, sobre
// el borde del césped, y del lado de la calle la isla quedaba sin cordón. Una banda del cordón un poco más ancha que
// esa acera, debajo de todo, asoma entre el césped y la acera; los pisos grises, que se pintan encima, la tapan
// donde un sendero sale a la calle. Recortada al lugar, con las mismas calles y el mismo ancho que la acera.
function paintStreetKerb(place, view, ppm) {
  if (!place.sidewalk || shaded(place)) return;
  const ob = place._ownBox || (place._ownBox = boxOf(place.own)), pad = 80;
  ctx.save();
  ctx.clip(place._own);
  ctx.strokeStyle = M.kerb; ctx.lineJoin = "round"; ctx.lineCap = "round";
  for (const tile of W.visibleTiles(view.x0, view.y0, view.x1, view.y1)) {
    for (const road of tile.roads) {
      if (road.bridge || road.cls === "bridge" || !road.pts) continue;
      const b = road._bb || (road._bb = boxOf(road.pts));
      if (b.x1 < ob.x0 - pad || b.x0 > ob.x1 + pad || b.y1 < ob.y0 - pad || b.y0 > ob.y1 + pad) continue;
      ctx.lineWidth = road.w + 2 * W.ACERA_PX + 2 * M.kerbWidthM * ppm;
      ctx.stroke(roadPath(road));
    }
  }
  ctx.restore();
}

// LAS LOMAS DE LAS ISLAS, SOMBREADAS CON EL SOL (`render/centroRelief.js`): la cara que da al sol más clara, la
// de atrás más oscura, y lo plano sin tocar. Es UNA imagen chica por lugar —medio metro por píxel— estirada sobre
// la cuadra, que se rehace cuando el sol se movió lo bastante. Three aplica el mismo sombreado sobre la malla.
const reliefShades = new WeakMap();
function paintRelief(place) {
  if (!place.relief || sink3d()) return;
  const { direction: sun, light } = reliefSun();
  if (light < 0.05) return;
  const fld = reliefFields().find((r) => r.place === place);
  if (!fld) return;
  const F = fld.F, q = (v) => Math.round(v * 40);
  const key = `${q(sun[0])},${q(sun[1])},${q(sun[2])},${q(light)}`;
  let c = reliefShades.get(place);
  if (!c || c.key !== key) { c = { key, canvas: reliefImage(F, sun, light) }; reliefShades.set(place, c); }
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  // el píxel (i, j) es el nodo (i, j) de la malla: la imagen va corrida media celda
  ctx.drawImage(c.canvas, F.x0 - F.cell / 2, F.y0 - F.cell / 2, F.w * F.cell, F.h * F.cell);
  ctx.restore();
}
function reliefImage(F, [lx, ly, lz], light) {
  const R = M.relief, cv = document.createElement("canvas");
  cv.width = F.w; cv.height = F.h;
  const g = cv.getContext("2d"), img = g.createImageData(F.w, F.h), D = img.data, Z = F.z, cellM = F.cell / W.PX_PER_M;
  for (let j = 0; j < F.h; j++) for (let i = 0; i < F.w; i++) {
    const k = j * F.w + i, i0 = Math.max(0, i - 1), i1 = Math.min(F.w - 1, i + 1), j0 = Math.max(0, j - 1), j1 = Math.min(F.h - 1, j + 1);
    const gx = (Z[j * F.w + i1] - Z[j * F.w + i0]) / ((i1 - i0) * cellM), gy = (Z[j1 * F.w + i] - Z[j0 * F.w + i]) / ((j1 - j0) * cellM);
    if (!gx && !gy) continue;
    const n = 1 / Math.hypot(gx, gy, 1), diff = (-gx * lx - gy * ly + lz) * n - lz;
    const a = Math.min(R.maxAlpha, Math.abs(diff) * R.gain * light), ink = diff > 0 ? R.lit : R.dark, o = k * 4;
    D[o] = ink[0]; D[o + 1] = ink[1]; D[o + 2] = ink[2]; D[o + 3] = Math.round(a * 255);
  }
  g.putImageData(img, 0, 0);
  return cv;
}

// LA ACERA DEL LUGAR, EN SU PISO (`sidewalk`: el Parque Mora y Cañas, en el adoquín de adentro, como la acera de la
// Municipalidad). No es otra figura: es la MISMA banda que pintan las calles —el mismo trazo de cada calle, al ancho
// de calzada más dos aceras— recortada al contorno del lugar, con el adoquín como tinta. Va después de la banda de
// la acera y antes del asfalto (`streets.js → paintRoads → afterAcera`), así el asfalto y el cordón quedan encima.
// La tinta es un patrón del mismo piso de adentro —su relleno, su junta, su incrustación—, puesto en la MISMA malla
// (centro de la cuadra, giro del piso, una pieza por `tileM`): las juntas de la acera siguen las de la plaza.
const sidewalkPatterns = new WeakMap();
function sidewalkPattern(place, F) {
  const key = sink3d() ? (place._walkPatternKey ??= {}) : place;
  let pat = sidewalkPatterns.get(key);
  if (pat) return pat;
  const T = 48, N = 4, cv = document.createElement("canvas");
  cv.width = cv.height = T * N;
  const g = cv.getContext("2d"), tilePx = (sink3d() && F.walkTileM || F.tileM) * W.PX_PER_M, joint = F.walkTileM && sink3d() ? T * 0.095 : T / tilePx;   // un px de mundo, en px del patrón
  g.fillStyle = F.fill; g.fillRect(0, 0, T * N, T * N);
  g.fillStyle = F.inlay;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) if (hash01(i * 0.37 + j * 0.11 + 0.5) > 0.82) g.fillRect(i * T + joint, j * T + joint, T - 2 * joint, T - 2 * joint);
  g.strokeStyle = F.joint; g.lineWidth = joint; g.beginPath();
  for (let k = 0; k <= N; k++) { g.moveTo(k * T, 0); g.lineTo(k * T, T * N); g.moveTo(0, k * T); g.lineTo(T * N, k * T); }
  g.stroke();
  pat = ctx.createPattern(cv, "repeat");
  const ang = place.ang + (F.angDeg || 0) * RAD, k = tilePx / T;
  pat.setTransform(new DOMMatrix().translateSelf((place.x0 + place.x1) / 2, (place.y0 + place.y1) / 2).rotateSelf(ang / RAD).scaleSelf(k, k));
  sidewalkPatterns.set(key, pat);
  return pat;
}
const boxOf = (pts) => {
  const b = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  for (let i = 0; i < pts.length; i += 2) { b.x0 = Math.min(b.x0, pts[i]); b.x1 = Math.max(b.x1, pts[i]); b.y0 = Math.min(b.y0, pts[i + 1]); b.y1 = Math.max(b.y1, pts[i + 1]); }
  return b;
};
function paintCentroSidewalks(view, roads, sidewalkPx, pathFor, depth) {
  const C = W.CENTRO;
  if (!C || !aabbInView(C, view, 40)) return;
  for (const place of C.places) {
    const F = place.sidewalk && M.floors[place.sidewalk.floor];
    if (!F || !aabbInView(place, view, 40)) continue;
    if (!place._own) place._own = flatPath(place.own, true);
    const ob = place._ownBox || (place._ownBox = boxOf(place.own)), pad = 80;
    ctx.save();
    // la acera de las calles asfaltadas sube un pelo (`paintRoadNetwork → depth`): la misma escala alrededor de la cámara
    if (depth && depth.aceraK) {
      const [ax, ay] = depth.about;
      ctx.translate(ax, ay); ctx.scale(1 + depth.aceraK, 1 + depth.aceraK); ctx.translate(-ax, -ay);
    }
    ctx.clip(place._own);
    ctx.lineJoin = "round"; ctx.lineCap = "round";
    ctx.strokeStyle = shaded(place) ? F.fill : sidewalkPattern(place, F);
    for (const road of roads) {
      if (road.bridge || road.cls === "bridge" || !road.pts) continue;
      const b = road._bb || (road._bb = boxOf(road.pts));
      if (b.x1 < ob.x0 - pad || b.x0 > ob.x1 + pad || b.y1 < ob.y0 - pad || b.y0 > ob.y1 + pad) continue;
      ctx.lineWidth = road.w + 2 * sidewalkPx;
      ctx.stroke(pathFor(road));
    }
    ctx.restore();
  }
}

// el puente del jardín: tablones a lo ancho entre dos barandas. `pts` es su caja: el lado 0→1 es el largo.
function paintBridge(bg) {
  const p = bg.pts, B = M.bridge, n = B.planks;
  const at = (a, b) => [p[0] + (p[2] - p[0]) * a + (p[6] - p[0]) * b, p[1] + (p[3] - p[1]) * a + (p[7] - p[1]) * b];
  const sh = sunShadow(B.heightM); castShadow(ctx, () => { ctx.beginPath(); for (let i = 0; i < 8; i += 2) ctx.lineTo(p[i] + sh.dx, p[i + 1] + sh.dy); ctx.fill(); }); coverShadow(ctx, () => ctx.fill(pathOf(bg)));
  ctx.fillStyle = B.deck; ctx.fill(pathOf(bg));
  ctx.strokeStyle = B.joint; ctx.lineWidth = 0.6; ctx.lineCap = "butt"; ctx.beginPath();
  for (let k = 1; k < n; k++) { const a = at(k / n, 0), b = at(k / n, 1); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); }
  ctx.stroke();
  ctx.strokeStyle = B.rail; ctx.lineWidth = B.railWidth; ctx.lineCap = "round"; ctx.beginPath();
  for (const v of [0, 1]) { const a = at(0, v), b = at(1, v); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); }
  ctx.stroke();
}

export function centroBaysInView(view) {
  const C = W.CENTRO;
  if (!C || !aabbInView(C, view, 40)) return [];
  return C.places.flatMap((place) => (place.bays || []).filter((bay) =>
    aabbInView(bay._box || (bay._box = boxOf(bay.ring)), view, CANO_PX)));
}

// El caño de una bahía y su asfalto también forman el recorte del cordón de Three.js.
export function paintCentroBayCano(g, bay, color) {
  if (!bay._canoP) bay._canoP = flatPath(bay.cano, false);
  g.save();
  g.strokeStyle = color;
  g.lineWidth = 2 * CANO_PX;
  g.lineCap = "butt";
  g.lineJoin = "miter";
  g.stroke(bay._canoP);
  g.restore();
}

export function paintCentroBayAsphalt(g, bay, color) {
  if (!bay._bayP) bay._bayP = flatPath(bay.bay, true);
  g.fillStyle = color;
  g.fill(bay._bayP);
}

// LO QUE VA SOBRE LA ACERA de la calle: la franja pegada a un bulevar, y las bocas.
function drawCentroStreetside(view) {
  const C = W.CENTRO;
  if (!C || !aabbInView(C, view, 40)) return;
  for (const place of C.places) {
    if (!aabbInView(place, view, 40)) continue;
    // la franja pegada a una calle peatonal: la misma piedra de esa calle, sobre su acera y su caño
    for (const fu of place.fused || []) { ctx.fillStyle = MATERIALS.streets.roadway.boulevard; ctx.fill(pathOf(fu)); }
    // Después de la calle, el asfalto de la bahía tapa el caño viejo dentro de la boca.
    for (const b of place.bays || []) {
      paintCentroBayAsphalt(ctx, b, MATERIALS.street.asphalt);
      ctx.strokeStyle = M.parking.ink; ctx.lineWidth = M.parking.wM * W.PX_PER_M; ctx.lineCap = "butt"; ctx.beginPath();
      for (const [x0, y0, x1, y1] of b.stallLines) { ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); }
      ctx.stroke(); ctx.lineCap = "round";
    }
    // Las bocas señaladas continúan el adoquín hasta el asfalto.
    if (!place._paintMouths) place._paintMouths = (place.mouths || []).filter((mo) => M.mouth.paint || mo.paint);
    if (!place._paintMouths.length) continue;
    const first = floorsOf(place)[0];
    if (!first) continue;
    const floor = M.floors[first.floor];
    if (!place._mouths) {
      place._mouths = new Path2D();
      for (const mo of place._paintMouths) place._mouths.addPath(pathOf(mo));
    }
    ctx.fillStyle = floor.fill; ctx.fill(place._mouths);
    if (!shaded(place)) paintMaleconPattern(ctx, first.band, view, floor, place._mouths, (sink3d() && floor.walkTileM || floor.tileM) * W.PX_PER_M, "nonzero");
    if (M.mouth.withoutEdges.includes(place.id)) continue;
    for (const mo of place._paintMouths) {
      const p = mo.pts;
      ctx.strokeStyle = M.mouth.edge; ctx.lineWidth = M.mouth.edgeWidth; ctx.lineCap = "butt";
      ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.lineTo(p[6], p[7]); ctx.moveTo(p[2], p[3]); ctx.lineTo(p[4], p[5]); ctx.stroke();
    }
  }
}

// un asta: su cubo blanco, el palo y el remate. Sin bandera, como están. En 3D se arma con el aparejo
// (`sink3d`): pintada a mano en el lienzo de recolección no salía.
function paintPole(p, ppm) {
  const SK = sink3d();
  if (SK) {
    const P = M.pole, R = SK.rig(p.x, p.y, 0, ppm, "cam"), b = p.base / ppm, white = { top: INK.white, side: INK.white };
    R.box(0, 0, 0, P.baseHM, b, b, white);
    R.box(0, 0, P.baseHM, p.h, P.poleM, P.poleM, { top: P.ink, side: P.ink });
    R.box(0, 0, p.h, p.h + P.finialM, P.finialM, P.finialM, { top: P.finial, side: P.finial });
    R.flush();
    return;
  }
  const ro = parallaxOffset(state.cam, p.x, p.y, p.h, ppm), b = p.base / 2;
  ctx.lineCap = "round";
  poleShadow(ctx, p.x, p.y, p.h, M.pole.widthPx);
  ctx.fillStyle = INK.cementDark; ctx.fillRect(p.x - b + 0.6, p.y - b + 0.8, p.base, p.base);
  ctx.fillStyle = INK.white; ctx.fillRect(p.x - b, p.y - b, p.base, p.base);
  ctx.strokeStyle = M.pole.ink; ctx.lineWidth = M.pole.widthPx;
  ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x + ro.dx, p.y + ro.dy); ctx.stroke();
  ctx.fillStyle = M.pole.finial; ctx.beginPath(); ctx.arc(p.x + ro.dx, p.y + ro.dy, M.pole.widthPx * 0.75, 0, 6.283); ctx.fill();
}

// UNA PIEZA ARMADA CON EL APAREJO (`rig3d.js`): a la cola de cuerpos, con su sombra en UN relleno —como el
// mobiliario de la calle—. Con el sumidero 3D entrega su receta y la sombra la tira la luz de la escena
function rigItem(x, y, ang, topM, form, box = null) {
  const ppm = W.PX_PER_M, V = M.fence;
  fillRigShadow(ctx, (m) => {
    const R = makeRig(ctx, x, y, ang, ppm, state.cam, m, V.shade, topM); form(R); R.flush(); return R;
  });
  queueBodyLike({ x, y, paintOrder: 0, ...(box ? { ...box, near: true } : {}), paint: () => {
    const R = makeRig(ctx, x, y, ang, ppm, state.cam, "cam", V.shade, topM); form(R); R.flush();
  } });
}

// Dos hojas de hierro con bisagras en los extremos del vano. El óxido y la deformación
// de la hoja abierta se dibujan sobre el marco, sin extender la vegetación al portón.
function paintPalaceGate(R, half, h, gate) {
  const V = M.fence, G = V.gateWear;
  R.at(h, () => {
    for (const u of [-half, half]) R.line([[u, 0, 0], [u, 0, h]], V.postWM * 1.6, V.gate);
    centroGateLeaves(half, gate.openDeg).forEach(([ax, ay, bx, by], i) => {
      const damaged = i === 0 && !!gate.openDeg;
      const point = (f, z) => [ax + (bx - ax) * f, ay + (by - ay) * f, z];
      const bottom = (f) => G.bottomM - (damaged ? f * 0.09 : 0);
      const top = (f) => h - 0.12 - (damaged ? f * 0.24 : f * 0.035);
      R.line([point(0, bottom(0)), point(0, top(0)), point(0.52, top(0.52) - (damaged ? 0.08 : 0)),
        point(1, top(1)), point(1, bottom(1)), point(0, bottom(0))], G.frameM, V.gate);
      R.line([point(0.04, bottom(0.04) + 0.1), point(0.96, top(0.96) - 0.1)], G.barM, damaged ? G.rust : G.bars);
      for (let k = 1; k < 6; k++) {
        const f = k / 6;
        const bent = damaged && k === 4;
        R.line([point(f, bottom(f)), point(bent ? f + 0.09 : f, bent ? top(f) - 0.45 : top(f))],
          G.barM, damaged && k >= 3 ? G.rust : G.bars);
      }
      if (!R.shadow) {
        R.line([point(0.39, bottom(0.39)), point(0.64, bottom(0.64))], G.frameM * 1.1, G.rust);
        R.line([point(0.91, h * 0.48), point(1, h * 0.48)], G.frameM, G.rust);
      }
    });
  });
}

// Los paños de malla siguen la misma posición en el lienzo y en Three.
function paintFencePiece(f, p, R) {
  const V = M.fence, Lm = p.len / W.PX_PER_M, h = f.hM;
  const u0 = -Lm / 2, u1 = Lm / 2;
  if (p.gate) { paintPalaceGate(R, u1, h, p.gate); return; }
  const z0 = f.baseM, n = Math.max(1, Math.round(Lm / f.postEveryM));
  R.at(z0, () => R.box(0, 0, 0, z0, Lm, V.wallTM, { top: V.blockTop, side: V.block }));
  R.at(h, () => {
    for (let k = 0; k <= n; k++) {
      const u = u0 + Lm * k / n;
      R.line([[u, 0, z0], [u, 0, h]], V.postWM, V.post);
    }
    R.line([[u0, 0, h], [u1, 0, h]], V.railWM, V.rail);
  });
  if (R.shadow) return;                  // la malla no tira una sombra que valga la pena
  if (sink3d()) {
    const H = h - z0, e = V.meshEveryM;
    R.at(h - 0.01, () => {
      for (let s = -H; s < Lm; s += e) {
        const a = Math.max(0, s), c = Math.min(Lm, s + H);
        if (c - a <= 0.02) continue;
        R.line([[u0 + a, 0, z0 + (a - s)], [u0 + c, 0, z0 + (c - s)]], V.wireWM, V.wire);
        R.line([[u0 + a, 0, z0 + (s + H - a)], [u0 + c, 0, z0 + (s + H - c)]], V.wireWM, V.wire);
      }
    });
  } else {
    R.at(h - 0.01, () => R.poly([[u0, 0, z0], [u1, 0, z0], [u1, 0, h], [u0, 0, h]], V.mesh2d));
  }
  if (f.vine) paintFenceVine(R, p, u0, u1, h);
}

// El follaje se aferra a ambas caras de la malla. El tallo enlaza los tramos en postes y esquinas.
function paintFenceVine(R, p, u0, u1, height) {
  const V = M.fence.vine, center = height - 0.27, n = Math.ceil((u1 - u0) / V.stepM);
  const step = (u1 - u0) / n, half = V.widthM / 2;
  R.at(height, () => {
    R.line([[u0, 0, center], [u1, 0, center]], V.widthM, V.stem);
    for (let i = 0; i < n; i++) {
      const u = u0 + step * i, seed = hash01(p.x * 0.002 + p.y * 0.017 + i * 1.7);
      const ink = V.leaves[Math.floor(seed * V.leaves.length)];
      const top = center + 0.13 + seed * 0.2, bottom = center - 0.19 - seed * 0.34;
      const edge = half * (0.73 + 0.32 * seed);
      R.poly([[u, 0, top], [u + step / 2, -edge, top - 0.09], [u + step, 0, top - 0.07],
        [u + step / 2, edge, top - 0.14]], ink);
      for (const side of [-1, 1]) {
        R.poly([[u, side * edge, center], [u + step / 2, side * (edge + 0.04), bottom],
          [u + step, side * edge, center - 0.05], [u + step / 2, side * edge, top - 0.1]], ink);
      }
    }
  });
}

function drawCentroStructures(view, crownsUnderRoof) {
  // La malla se pinta con lo bajo. Estas copas van encima de la malla, antes del edificio.
  if (crownsUnderRoof?.length) {
    const { x, y } = state.cam;
    queueBodyLike({ x, y, paintOrder: 0.5, paint: () => paintTreeCrowns(crownsUnderRoof) });
  }
  const C = W.CENTRO;
  if (!C || !aabbInView(C, view, 60)) { flushBodies(); return; }
  const ppm = W.PX_PER_M, cam = state.cam, list = [];
  for (const place of C.places) {
    if (!aabbInView(place, view, 60)) continue;
    for (const S of place.structures) if (aabbInView(S, view, 60)) list.push(S);
    for (const p of place.poles || []) if (p.x > view.x0 - 40 && p.x < view.x1 + 40 && p.y > view.y0 - 40 && p.y < view.y1 + 40) list.push(p);
  }
  // todo a la cola de cuerpos (`bodies.js`): ahí se ordena —lo bajo primero, después de lejos a
  // cerca— y se pinta con las sombras antes que los cuerpos, junto con la Capitanía y los quioscos
  for (const S of list) { if (S.tiers) { queueBody(S); if (S.id === "tanque") drawTankInside(S); } else queueBodyLike({ x: S.x, y: S.y, paint: (p) => paintPole(S, p) }); }
  const inView = (b, m = 20) => b.x1 > view.x0 - m && b.x0 < view.x1 + m && b.y1 > view.y0 - m && b.y0 < view.y1 + m;
  for (const place of C.places) {
    if (!aabbInView(place, view, 60)) continue;
    for (const f of place.fences || []) for (const p of (f._pieces ||= centroFencePieces(f))) {
      if (inView(p.box)) rigItem(p.x, p.y, p.ang, f.hM, (R) => paintFencePiece(f, p, R), p.box);
    }
  }
  flushBodies();
  for (const place of C.places) for (const l of place.labels || []) {
    if (l.x > view.x0 && l.x < view.x1 && l.y > view.y0 && l.y < view.y1 && !labelHiddenAt(l.x, l.y)) label(l.x, l.y, l.text, M.label.fg, M.label.place, 10);
  }
}

// un hito que este registro ya dibuja (la Catedral, la Casa de la Cultura): sólo su rótulo
function centroOwnsLandmark(id) {
  const C = W.CENTRO;
  return !!(C && C.landmarks && C.landmarks.includes(id));
}

export { centroOwnsLandmark, drawCentro, drawCentroStreetside, drawCentroStructures, paintCentroSidewalks };

// el tanque por dentro, sólo en 3D: la verja, el caracol y el mirador (`tankTower.js`)
function drawTankInside(S) {
  if (!sink3d() && !sinkAt(S.x, S.y)) return;
  queueBodyLike({ x: S.x, y: S.y, paint: () => {
    const walk = state.parkWalk, R = makeRig(ctx, S.x, S.y, TANK_AT.ang, W.PX_PER_M, state.cam, "cam", PROPS.signs.banca.view3d.shade, 22);
    tankTower(R, { music: !!villa(), lift: walk?.lift, open: walk ? tankGate(walk.actor, parkWalkFeet()) : 0 }); R.flush();
  } });
}
