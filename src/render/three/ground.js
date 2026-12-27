// EL SUELO DE CERCA — trozos de 80 m pintados con el compositor del lienzo como textura.
//
// El mosaico de terreno (`terrain.js`) cubre 800 m con una textura de ráster: de lejos alcanza, de cerca es
// una mancha. Aquí, alrededor de donde mira la cámara, el suelo se pinta con el MISMO compositor que el juego
// (`canvas2d.js → render` en modo recolección): calles con su pintura, aceras, adoquines del parque,
// parcelas, el malecón, las zebras, la boca del túnel — todo lo plano — mientras un sumidero que DESCARTA se
// queda con lo que se levanta (eso lo pone el recolector, en 3D) y los rótulos se apagan. El agua no se
// pinta: queda transparente y se ve el terreno de abajo.
//
// Dos niveles: a menos de `NEAR_M` un trozo va a `NEAR_TEX` (≈13 px/m), hasta `FAR_M` a `FAR_TEX`. Se pintan
// a lo sumo `PER_FRAME` por cuadro, de más cerca a más lejos, y los que quedan lejos se liberan.
//
// LA CALZADA VA MÁS ABAJO QUE LA ACERA (`materials.json → street.depth.kerbM`, el mismo cordón que el lienzo
// dibuja con su pinhole). Cada trozo son DOS pisos con la misma textura: el de arriba con la calzada y su caño
// recortados (la misma geometría con que el lienzo los pinta: cada calle trazada a `w + 2 · caño`, con sus
// remates redondos) y el de abajo, entero, un cordón más abajo — por el recorte se ve la calle hundida. Entre
// los dos va la PARED DEL CORDÓN, sacada del borde del recorte con marching squares, así que sigue cada esquina
// redondeada y cada calle que entra a otra sin dibujar paredes dentro de un cruce. Lo que anda por la calle
// —el tráfico, el jugador, quien cruza— baja con ella (`dropAt`, que el recolector suma a la cota del suelo);
// lo que se para en la acera, en una parcela o en el parque se queda donde estaba. Las calles de tierra, de
// lastre y los puentes quedan a ras, como en el lienzo.
import { applyLook, lampsAnd } from "./look.js";
import MATERIALS from "../../assets/materials.json" with { type: "json" };
import WATER from "../../assets/water.json" with { type: "json" };
import {
  CanvasTexture, Color, ConstantAlphaFactor, CustomBlending, DataTexture, Float32BufferAttribute, Group, LinearFilter,
  DoubleSide, Mesh, MeshBasicMaterial, MeshLambertMaterial, OneMinusConstantAlphaFactor, PlaneGeometry, RGBAFormat, SRGBColorSpace, Vector3,
} from "three";
import { WORLD2D as W } from "../../world2d/index.js";
import { render as paintCanvas } from "../canvas2d.js";
import { aabbInView, dpr, setLabelsOff, weatherColors, withCanvasContext, withSandCut, withTextureScale } from "../c2d/gfx.js";
import { roadPath } from "../c2d/cache.js";
import { CANO_PX } from "../c2d/streets.js";
import { centroBaysInView, paintCentroBayAsphalt, paintCentroBayCano } from "../c2d/centro.js";
import { withMixed3d, withSink3d } from "../sink3d.js";
import { nullRig } from "./rigMesh.js";
import { Faces } from "./geometry.js";
import { surfacePoint } from "./points.js";
import { coastDrop, coastIn, lowAt, MEAN_M, openAt, rockAt } from "../coast.js";
import { POOL, poolAt } from "../../domain/pools.js";
import { SURFACE } from "../../domain/vocabulary.generated.js";
import { seabed } from "../c2d/ground.js";
import { coastRocks } from "./coastRocks.js";
import { reliefAt, reliefPending, reliefSun, reliefTouches } from "../centroRelief.js";
import { tuning } from "../../game/tuning.js";
import { deckRise } from "../../domain/feriaDeck.js";
import { gameEye } from "../camera.js";
import { groundWork } from "../groundWork.js";

const ppm = W.PX_PER_M;
const CHUNK_PX = W.TILE_PX / 10;   // 80 m: diez por mosaico, así un trozo nunca cruza el borde de uno
const CHUNK_M = CHUNK_PX / ppm;
const NEAR_TEX = 1024, FAR_TEX = 512;
const NEAR_M = 70, FAR_M = 175, KEEP_M = 230;
// DE CERCA Y CON LA CÁMARA BAJA (a pie, el dron): el suelo junto al ojo se ve a dos metros, y a 1024 px por trozo
// (12,8 px/m) cada texel mide casi 8 cm — borroso y a escalones. Los trozos a menos de `FINE_M` del foco se pintan
// a `FINE_TEX` (19 px/m). Son dos texturas por trozo (la acera y la calzada), así que el escalón fino se queda
// en los pocos trozos que rodean al ojo y se vuelve a pintar a su tamaño de siempre cuando el ojo se va
const FINE_TEX = 1536, FINE_M = 40;
// el filtro anisotrópico (lo pone la vista 3D, `view3d.groundAnisotropy`): lo que más afila el suelo visto de costado
let ANISO = 4;
export function setGroundAnisotropy(n) { ANISO = Math.max(1, n | 0); }
const PER_FRAME = 1;
// AFINAR O REPINTAR UN TROZO QUE YA ESTÁ sube hasta 18 MB de textura en un cuadro: uno cada `REFINE_MS`, y ninguno mientras la cámara
// baja o acompaña sola a quien se baja de un juego (`calm`), que es cuando se nota
const REFINE_MS = 350;
//: cuánto puede tardar el repintado de trozos en un cuadro (ms): pasado esto, el resto espera al siguiente
const BUDGET_MS = 6;
//: cuánto se puede alejar la paleta del día de la paleta con que se pintó un trozo antes de repintarlo (fracción
//: por canal); mientras tanto la diferencia se corrige con el TINTE del material, que no cuesta nada
const RETINT_MAX = 0.12;
// LA HORA DEL SUELO: un trozo se pinta con la paleta del cielo de ese momento (`weatherColors`, que se mezcla con
// el día). Pintado con la de otra hora —al arrancar, antes de que el reloj llegue; o con el día que pasa— la
// tierra quedaba de otro color que la del lienzo, así que un trozo con otra paleta se vuelve a pintar
const tone = () => weatherColors().land;
// EL TINTE DE LA HORA. Antes un trozo con otra paleta se volvía a pintar entero, y la paleta del suelo cambia en
// escalones de 1/64 durante cada amanecer y cada atardecer: eran 25–35 trozos de 1024² repintándose de a dos por
// cuadro durante un tercio del día, y el caminante se trababa. Ahora el trozo guarda la paleta con que se pintó y
// el material lo multiplica por (tierra de ahora ÷ tierra de entonces): la tierra queda exacta, lo demás muy cerca,
// y sólo se repinta cuando la diferencia pasa de `RETINT_MAX`.
const _now = new Color(), _then = new Color();
function retint(base, nowHex, out) {
  _now.set(nowHex); _then.set(base);
  out[0] = _now.r / Math.max(1e-3, _then.r); out[1] = _now.g / Math.max(1e-3, _then.g); out[2] = _now.b / Math.max(1e-3, _then.b);
  return out;
}
const LIFT_M = 0.03;
const RELIEF_STEP_M = 0.75;   // la malla de un trozo con lomas (`render/centroRelief.js`): un vértice cada tanto
// el cordón: cuánto baja la calzada, en qué tinta va su pared, y la retícula con que se le busca el borde
const KERB = MATERIALS.street.depth || {};
export const KERB_M = KERB.kerbM || 0;
const KERB_STEP_M = 0.25;
const KERB_N = Math.round(CHUNK_M / KERB_STEP_M);
const flatRoad = (road) => road.bridge || road.cls === "bridge" || road.barro || road.gravel;

// lo que se levanta no se pinta en el suelo: lo pone el recolector
const DISCARD = {
  // el suelo: lo que pasa (el jugador, su carga, la clienta) no se pinta, y lo plano que se mueve (`decal`) tampoco
  ground: true,
  rig: (x, y, rot, rigPpm) => nullRig(x, y, rot, rigPpm),
  body() {}, person() {}, tree() {}, lamp() {}, mark() {},
  // la gente de Tsuru también la pone el recolector: "ya está", así nadie cae a su dibujo plano en el suelo
  avatar: () => true,
};

const paintChunk = (i, j, size, tSeconds) => paintGround(i * CHUNK_PX, j * CHUNK_PX, CHUNK_PX, CHUNK_PX, size / CHUNK_PX, tSeconds);

// un rectángulo del suelo (px de mundo) pintado a `k` texeles por px
function paintGround(x0, y0, w, h, k, tSeconds) {
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(w * k); canvas.height = Math.round(h * k);
  const g = canvas.getContext("2d");
  const D = dpr || 1;
  // un marco de cámara que lleva el trozo a la textura (`camera.js → cameraAffine`): escala `k`, sin giro
  const frame = {
    x: x0 + w / 2, y: y0 + h / 2, zoom: k / D, rotation: 0, shakeX: 0, shakeY: 0,
    viewportWidth: canvas.width / D, viewportHeight: canvas.height / D, worldWidth: w, worldHeight: h,
    view: { x0: x0 - 40, y0: y0 - 40, x1: x0 + w + 40, y1: y0 + h + 40 },
  };
  const was = setLabelsOff(true);
  try {
    withTextureScale(k, () => withCanvasContext(g, () => withSink3d(DISCARD, () => paintCanvas(tSeconds, frame, { collect: true }))));
  } finally { setLabelsOff(was); }
  return canvas;
}

const texture = (canvas) => {
  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  tex.anisotropy = ANISO;
  return tex;
};

// En la vista mixta el adoquín recibe un mapa de luz pintado, y a pie lo iluminan
// los focos de la escena. Proyectar ese suelo en sus coordenadas mientras se inclina
// la cámara. DISCARD deja fuera al jugador, los edificios y las demás mallas.
function drivingSurface(frame, tSeconds) {
  const { x, y, worldWidth, worldHeight, viewportWidth, viewportHeight } = frame;
  const surface = document.createElement("canvas");
  surface.width = Math.round(viewportWidth * dpr);
  surface.height = Math.round(viewportHeight * dpr);
  const sink = { ...DISCARD, flatShadows: true, vehicleReal: 0, decal() {} };
  withCanvasContext(surface.getContext("2d"), () => withMixed3d(sink, () => true,
    () => paintCanvas(tSeconds, frame, { worldOnly: true })));
  // Entre el terreno y los modelos, sin alterar la profundidad de la calzada ni
  // de las lomas. La mezcla constante mantiene la textura en el pase opaco.
  // Sobre el tablado de la feria va a la altura del tablado, encogida lo justo para calzar igual vista desde arriba.
  const rise = deckRise(x, y), k = 1 - rise / gameEye(frame).h;
  const geo = new PlaneGeometry(worldWidth / ppm * k, worldHeight / ppm * k);
  geo.rotateX(-Math.PI / 2);
  geo.rotateY(frame.rotation);
  const mesh = new Mesh(geo, new MeshBasicMaterial({
    map: texture(surface), depthTest: false, depthWrite: false, fog: false,
    blending: CustomBlending, blendSrc: ConstantAlphaFactor, blendDst: OneMinusConstantAlphaFactor,
  }));
  mesh.renderOrder = 1;
  mesh.position.set(...surfacePoint(x, y, W.groundZAt(x, y) + rise));
  return mesh;
}

// las calles de un trozo que llevan cordón (las de tierra, lastre y los puentes no)
function chunkRoads(i, j) {
  const x0 = i * CHUNK_PX, y0 = j * CHUNK_PX, view = { x0, y0, x1: x0 + CHUNK_PX, y1: y0 + CHUNK_PX };
  const roads = [], seen = new Set();
  for (const tile of W.visibleTiles(x0 - 200, y0 - 200, x0 + CHUNK_PX + 200, y0 + CHUNK_PX + 200)) {
    for (const r of tile.roads || []) {
      if (seen.has(r) || flatRoad(r) || !aabbInView(r.aabb, view, r.w / 2 + CANO_PX + 4)) continue;
      seen.add(r);
      roads.push(r);
    }
  }
  return roads;
}

// las bahías de parqueo de La Punta —la del Faro y la pancita del muellero— también son calzada: sin ellas su asfalto quedaba arriba, con un cordón de por medio
const puntaBays = (x0, y0) => [...(W.PUNTA?.bays || []), ...(W.PUNTA?.muellero?.pancitas || [])].filter((q) => { if (!q.bay || !q.cano) return false; const p = q.bay; let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (let i = 0; i < p.length; i += 2) { a = Math.min(a, p[i]); c = Math.max(c, p[i]); b = Math.min(b, p[i + 1]); d = Math.max(d, p[i + 1]); } return c > x0 - 8 && a < x0 + CHUNK_PX + 8 && d > y0 - 8 && b < y0 + CHUNK_PX + 8; });

// la calzada con su caño, en el marco de un lienzo de `n` px que cubre el trozo: el trazo del lienzo con remates
// redondos (que es lo que dan los discos de `endpointDiscs` sobre un remate recto)
function strokeCarriageway(g, roads, bays, i, j, n) {
  const k = n / CHUNK_PX;
  g.setTransform(k, 0, 0, k, -i * CHUNK_PX * k, -j * CHUNK_PX * k);
  g.lineJoin = "round";
  g.lineCap = "round";
  // sólo cuenta el alfa (es una máscara o un corte `destination-out`): cualquier tinta opaca del registro sirve
  g.strokeStyle = KERB.face;
  for (const road of roads) {
    g.lineWidth = road.w + 2 * CANO_PX;
    g.stroke(roadPath(road));
  }
  for (const bay of bays) {
    paintCentroBayCano(g, bay, KERB.face);
    paintCentroBayAsphalt(g, bay, KERB.face);
  }
  g.setTransform(1, 0, 0, 1, 0, 0);
}

//: un desnivel de menos que esto (m) entre el piso y la arena no lleva canto
const SEAM_M = 0.16;
// LA PARED DEL CORDÓN: marching squares sobre la máscara de la calzada (alfa en `mask`, `KERB_N` por lado, cada
// muestra en el centro de su celda); cada tramo del borde es un cuadro vertical del piso de abajo al de arriba
function kerbWalls(mask, i, j, hilly, coast) {
  const n = KERB_N, step = CHUNK_PX / n, x0 = i * CHUNK_PX, y0 = j * CHUNK_PX, T = 128;
  const faces = new Faces();
  const v = (a, b) => mask[b * n + a];
  const at = (a, b) => [x0 + (a + 0.5) * step, y0 + (b + 0.5) * step];
  const cut = (a0, b0, a1, b1) => {
    const va = v(a0, b0), vb = v(a1, b1), t = (T - va) / (vb - va), p = at(a0, b0), q = at(a1, b1);
    return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
  };
  const top = (x, y) => W.groundZAt(x, y) + LIFT_M + (hilly ? reliefAt(x, y) : 0);
  const low = (x, y) => W.groundZAt(x, y) + LIFT_M - KERB_M;
  const PILE = MATERIALS.punta.pile, deck = (x, y) => [[4, 0], [-4, 0], [0, 4], [0, -4]].some(([a, b]) => W.surfaceAt(x + a * 1.5, y + b * 1.5) === SURFACE.BRIDGE);
  // EL CANTO DE LA COSTA: del piso firme a la arena o al fondo; un muelle sólo lleva el canto de su losa, y debajo pasa el agua
  const shoreWall = (p, q) => {
    if ([[0, 0], [3, 0], [-3, 0], [0, 3], [0, -3]].some(([a, b]) => poolAt(p[0] + a, p[1] + b))) return;   // el vaso de una piscina trae sus paredes
    const hung = deck(p[0], p[1]), foot = ([x, y]) => { const t = top(x, y); return Math.min(t, hung ? t - PILE.fasciaM : lowAt(x, y) - 0.3); };
    const zp = foot(p), zq = foot(q); if (top(p[0], p[1]) - zp < 0.3 + SEAM_M && top(q[0], q[1]) - zq < 0.3 + SEAM_M) return;   // al ras: la arena pega con la acera
    faces.quad(surfacePoint(p[0], p[1], zp), surfacePoint(q[0], q[1], zq), surfacePoint(q[0], q[1], top(q[0], q[1])), surfacePoint(p[0], p[1], top(p[0], p[1])), PILE.wall);
  };
  const wall = coast ? shoreWall : (p, q) => faces.quad(
    surfacePoint(p[0], p[1], low(p[0], p[1])), surfacePoint(q[0], q[1], low(q[0], q[1])),
    surfacePoint(q[0], q[1], top(q[0], q[1])), surfacePoint(p[0], p[1], top(p[0], p[1])), KERB.face);
  for (let b = 0; b < n - 1; b++) {
    for (let a = 0; a < n - 1; a++) {
      const A = v(a, b) > T, B = v(a + 1, b) > T, C = v(a + 1, b + 1) > T, Dd = v(a, b + 1) > T;
      if (A === B && B === C && C === Dd) continue;
      const pts = [];   // en orden: arriba, derecha, abajo, izquierda
      if (A !== B) pts.push(cut(a, b, a + 1, b));
      if (B !== C) pts.push(cut(a + 1, b, a + 1, b + 1));
      if (C !== Dd) pts.push(cut(a, b + 1, a + 1, b + 1));
      if (Dd !== A) pts.push(cut(a, b, a, b + 1));
      if (pts.length === 2) wall(pts[0], pts[1]);
      else if (pts.length === 4) {
        // una silla: el centro decide qué esquinas se tocan
        const center = (v(a, b) + v(a + 1, b) + v(a + 1, b + 1) + v(a, b + 1)) / 4 > T;
        if (center === A) { wall(pts[0], pts[1]); wall(pts[2], pts[3]); } else { wall(pts[0], pts[3]); wall(pts[1], pts[2]); }
      }
    }
  }
  return faces;
}

// EL PISO DEL PARQUE SE CALCULA POR PÍXEL (Parque Mora y Cañas). Pintados en la textura del suelo, el cordón blanco
// de las islas y el mosaico de la acera y de las bocas salían a la resolución del trozo —a escalones de cerca— y con
// un mosaico distinto del de los senderos. Ahora la textura los deja lisos y el sombreador los dibuja con un CAMPO
// DE DISTANCIAS al borde de las islas (`parkField`): el cordón es la franja de `kerbWidthM` del lado del césped, con
// su borde exacto a cualquier distancia, y UN SOLO mosaico (`floors.adoquin.walkTileM`, la misma retícula) cubre los
// senderos, la acera del parque y las bocas, y se detiene antes del cordón.
const FIELD_RES_M = 0.1, FIELD_RANGE_M = 1.2;
export const shadedPark = (place) => place?.id === "mora";

function squaredEdt(mask, w, h) {
  const INF = 1e12, D = new Float64Array(w * h);
  for (let i = 0; i < w * h; i++) D[i] = mask[i] ? INF : 0;
  const f = new Float64Array(Math.max(w, h)), d = new Float64Array(Math.max(w, h));
  const v = new Int32Array(Math.max(w, h)), z = new Float64Array(Math.max(w, h) + 1);
  const pass = (n) => {
    let k = 0; v[0] = 0; z[0] = -INF; z[1] = INF;
    for (let q = 1; q < n; q++) {
      let s;
      for (;;) { const r = v[k]; s = ((f[q] + q * q) - (f[r] + r * r)) / (2 * q - 2 * r); if (s <= z[k] && k > 0) k--; else break; }
      if (s <= z[k]) { v[0] = q; z[0] = -INF; z[1] = INF; k = 0; continue; }
      k++; v[k] = q; z[k] = s; z[k + 1] = INF;
    }
    k = 0;
    for (let q = 0; q < n; q++) { while (z[k + 1] < q) k++; const r = v[k]; d[q] = (q - r) * (q - r) + f[r]; }
  };
  for (let x = 0; x < w; x++) { for (let y = 0; y < h; y++) f[y] = D[y * w + x]; pass(h); for (let y = 0; y < h; y++) D[y * w + x] = d[y]; }
  for (let y = 0; y < h; y++) { for (let x = 0; x < w; x++) f[x] = D[y * w + x]; pass(w); for (let x = 0; x < w; x++) D[y * w + x] = d[x]; }
  return D;
}

function parkField(park) {
  const ppm = W.PX_PER_M, w = Math.ceil((park.x1 - park.x0) / ppm / FIELD_RES_M), h = Math.ceil((park.y1 - park.y0) / ppm / FIELD_RES_M);
  const k = 1 / (ppm * FIELD_RES_M);
  const canvas = () => {
    const c = document.createElement("canvas"); c.width = w; c.height = h;
    const g = c.getContext("2d", { willReadFrequently: true });
    // una máscara de cobertura que se lee con getImageData: su «encendido» no es una tinta del mundo
    g.setTransform(k, 0, 0, k, -park.x0 * k, -park.y0 * k); g.lineJoin = "round"; g.lineCap = "round"; g.fillStyle = g.strokeStyle = "white";
    return g;
  };
  const poly = (g, p) => { g.beginPath(); g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.closePath(); };
  const roads = [];
  for (const t of W.visibleTiles(park.x0, park.y0, park.x1, park.y1)) for (const r of t.roads) {
    if (!r.bridge && r.cls !== "bridge" && r.pts) roads.push(r);
  }
  const band = (g) => {
    g.save(); poly(g, park.own); g.clip();
    for (const r of roads) { g.lineWidth = r.w + 2 * W.ACERA_PX; g.stroke(roadPath(r)); }
    g.restore();
  };
  const mouths = (park.mouths || []).filter((mo) => MATERIALS.centro.mouth.paint || mo.paint);
  // el césped de las islas: la cuadra menos todo lo que se pisa
  const lawn = canvas();
  poly(lawn, park.own); lawn.fill();
  lawn.globalCompositeOperation = "destination-out";
  for (const f of park.paved) { poly(lawn, f.paintPts || f.pts); lawn.fill(); }
  for (const s of park.steps || []) { poly(lawn, s.pts); lawn.fill(); }
  for (const s of [...mouths, ...(park.fused || [])]) { poly(lawn, s.pts); lawn.fill(); }
  for (const b of park.bays || []) { poly(lawn, b.ring); lawn.fill(); }
  band(lawn);
  // dónde va el mosaico: el adoquín de los senderos, la acera del lugar y las bocas
  const pave = canvas();
  for (const f of park.paved) if (f.floor === "adoquin") { poly(pave, f.paintPts || f.pts); pave.fill(); }
  for (const s of mouths) { poly(pave, s.pts); pave.fill(); }
  band(pave);
  const L = lawn.getImageData(0, 0, w, h).data, P = pave.getImageData(0, 0, w, h).data;
  const inLawn = new Uint8Array(w * h), outLawn = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) { inLawn[i] = L[i * 4 + 3] > 127 ? 1 : 0; outLawn[i] = 1 - inLawn[i]; }
  const dIn = squaredEdt(inLawn, w, h), dOut = squaredEdt(outLawn, w, h);
  // distancia con signo al borde de la isla, en texeles: positiva en el césped (medida al centro del texel)
  const field = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) field[i] = inLawn[i] ? Math.sqrt(dIn[i]) - 0.5 : 0.5 - Math.sqrt(dOut[i]);
  // LA ESCALERA DEL RÁSTER SE ALISA SOBRE EL CAMPO: un desenfoque de la distancia deja el borde donde estaba y le
  // quita el diente de cada texel (sin esto el cordón salía aserrado de cerca)
  const tmp = new Float32Array(w * h), R = 2;
  for (let pass = 0; pass < 2; pass++) {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let acc = 0;
      for (let k = -R; k <= R; k++) acc += field[y * w + Math.min(w - 1, Math.max(0, x + k))];
      tmp[y * w + x] = acc / (2 * R + 1);
    }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let acc = 0;
      for (let k = -R; k <= R; k++) acc += tmp[Math.min(h - 1, Math.max(0, y + k)) * w + x];
      field[y * w + x] = acc / (2 * R + 1);
    }
  }
  const data = new Uint8Array(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    const e = Math.max(-1, Math.min(1, field[i] * FIELD_RES_M / FIELD_RANGE_M));
    data[i * 4] = Math.round((e * 0.5 + 0.5) * 255);
    data[i * 4 + 1] = P[i * 4 + 3];
    data[i * 4 + 3] = 255;
  }
  const tex = new DataTexture(data, w, h, RGBAFormat);
  tex.magFilter = tex.minFilter = LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

// LA LUZ DEL PARQUE: las lomas de las islas sombreadas con el sol (`render/centroRelief.js`, si el trozo las tiene)
// y el piso por píxel de arriba.
function shadePark(material, lighting, cx, cy, relief) {
  const park = W.CENTRO.places.find(p => p.id === "mora");
  const floor = MATERIALS.centro.floors.adoquin;
  const angle = park.ang + floor.angDeg * Math.PI / 180;
  const scale = 1 / floor.walkTileM;
  const axis = [Math.cos(angle)*scale, Math.sin(angle)*scale];
  const bounds = [park.x1 - park.x0, park.y1 - park.y0];
  const center = [(cx-park.x0-bounds[0]/2)/ppm, (cy-park.y0-bounds[1]/2)/ppm];
  // cada material se queda con SU referencia: si uno se compila después de que nos alejamos del parque, `lighting.field` ya no está y el
  // uniforme quedaba en nada, que detiene el dibujo entero
  const field = lighting.field ??= { value: parkField(park) };
  const R = MATERIALS.centro.relief;
  const kerb = new Color(MATERIALS.centro.kerb), paved = new Color(floor.fill);
  material.customProgramCacheKey = () => `parque${relief ? "|loma" : ""}`;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.parkField = field;
    shader.uniforms.paverCenter = { value: center };
    shader.uniforms.paverBounds = { value: bounds.map(n => ppm / n) };
    shader.uniforms.paverAxis = { value: axis };
    shader.uniforms.kerbInk = { value: kerb };
    shader.uniforms.pavedInk = { value: paved };
    shader.uniforms.reliefDirection = lighting.direction;
    shader.uniforms.reliefStrength = lighting.strength;
    shader.vertexShader = `${relief ? "attribute vec2 reliefSlope; " : ""}varying vec2 lawnSlope; varying vec2 paving; uniform vec2 paverCenter;
` + shader.vertexShader
      .replace("#include <begin_vertex>", `#include <begin_vertex>\n lawnSlope = ${relief ? "reliefSlope" : "vec2(0.0)"}; paving = position.xz + paverCenter;`);
    shader.fragmentShader = `uniform vec3 reliefDirection; uniform float reliefStrength; varying vec2 lawnSlope;
uniform sampler2D parkField; varying vec2 paving; uniform vec2 paverAxis; uniform vec2 paverBounds;
uniform vec3 kerbInk; uniform vec3 pavedInk;
float parkInside; float parkEdge; float parkPave;
` + shader.fragmentShader
      .replace("#include <map_fragment>", `#include <map_fragment>
        vec2 uvPark = paving * paverBounds + 0.5;
        parkInside = float(all(lessThan(abs(uvPark-0.5),vec2(0.5))));
        vec4 fieldTexel = texture2D(parkField, uvPark);
        parkEdge = (fieldTexel.r - 0.5) * ${(2 * FIELD_RANGE_M).toFixed(3)};
        parkPave = fieldTexel.g * parkInside;
        float edgeAa = max(fwidth(parkEdge), 0.002);
        float lawnSide = smoothstep(-edgeAa, edgeAa, parkEdge);
        // el cordón: la franja del lado del césped, con su borde exacto
        float kerbBand = lawnSide * (1.0 - smoothstep(${MATERIALS.centro.kerbWidthM.toFixed(3)} - edgeAa, ${MATERIALS.centro.kerbWidthM.toFixed(3)} + edgeAa, parkEdge));
        // la orilla del adoquín, pareja hasta el cordón (la textura la deja a escalones)
        float paveRim = (1.0 - lawnSide) * (1.0 - smoothstep(0.12, 0.2, -parkEdge)) * parkPave;
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuse * pavedInk, paveRim * parkInside);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuse * kerbInk, kerbBand * parkInside);
      `)
      .replace("#include <colorspace_fragment>", `#include <colorspace_fragment>
        vec2 tile = vec2(dot(paving,paverAxis), dot(paving,vec2(-paverAxis.y,paverAxis.x)));
        vec2 aa = max(fwidth(tile), vec2(0.0001));
        vec2 edge = abs(fract(tile + 0.5) - 0.5);
        vec2 seam = 1.0 - smoothstep(vec2(0.027) - aa*0.5, vec2(0.027) + aa*0.5, edge);
        seam *= min(vec2(1.0), 0.054/aa);
        float grout = max(seam.x,seam.y);
        // un solo mosaico, sólo en el adoquín y a unos centímetros del cordón
        float inPark = parkPave * (1.0 - smoothstep(-0.06, -0.02, parkEdge));
        float grain = fract(dot(floor(tile),vec2(0.37,0.11))) - 0.5;
        float fade = 1.0 - smoothstep(0.2,0.8,max(aa.x,aa.y));
        gl_FragColor.rgb *= 1.0 + inPark * fade * (0.065*grain - 0.24*grout);
        vec3 lawnNormal = normalize(vec3(-lawnSlope, 1.0));
        float diffuse = dot(lawnNormal, reliefDirection) - reliefDirection.z;
        float shade = min(${R.maxAlpha}, abs(diffuse) * reliefStrength);
        vec3 ink = diffuse > 0.0 ? vec3(${R.lit.join(".0, ")}.0) : vec3(${R.dark.join(".0, ")}.0);
        gl_FragColor.rgb = mix(gl_FragColor.rgb, ink / 255.0, shade);
      `);
  };
}

function chunkMesh(i, j, tex, hilly, lighting, drop = 0) {
  // LAS LOMAS DE LAS ISLAS VERDES levantan el suelo: el trozo que las toca se arma fino y cada vértice sube lo
  // que sube su césped, así la textura del parque —senderos, adoquín, césped— se dobla con la loma. El piso de
  // abajo (la calzada) no tiene lomas
  const fine = hilly && !drop;
  const n = fine ? Math.ceil(CHUNK_M / RELIEF_STEP_M) : 8, geo = new PlaneGeometry(CHUNK_M, CHUNK_M, n, n);
  geo.rotateX(-Math.PI / 2);
  const cx = (i + 0.5) * CHUNK_PX, cy = (j + 0.5) * CHUNK_PX, pos = geo.attributes.position;
  const slopes = fine ? new Float32Array(pos.count * 2) : null;
  const sample = ppm * 0.5;
  for (let v = 0; v < pos.count; v++) {
    const x = cx + pos.getX(v) * ppm, y = cy + pos.getZ(v) * ppm;
    pos.setY(v, W.groundZAt(x, y) + LIFT_M - drop + (fine ? reliefAt(x, y) : 0));
    if (slopes) {
      slopes[2 * v] = reliefAt(x + sample, y) - reliefAt(x - sample, y);
      slopes[2 * v + 1] = reliefAt(x, y + sample) - reliefAt(x, y - sample);
    }
  }
  geo.computeVertexNormals();
  const mat = new MeshLambertMaterial({
    map: tex, alphaTest: 0.5, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4,
  });
  if (slopes) geo.setAttribute("reliefSlope", new Float32BufferAttribute(slopes, 2));
  const park = W.CENTRO?.places.find(shadedPark);
  if (park && !drop && cx + CHUNK_PX / 2 > park.x0 && cx - CHUNK_PX / 2 < park.x1 && cy + CHUNK_PX / 2 > park.y0 && cy - CHUNK_PX / 2 < park.y1) {
    shadePark(mat, lighting, cx, cy, !!slopes);
  }
  const mesh = new Mesh(geo, mat);
  mesh.receiveShadow = true;
  mesh.position.set(cx / ppm, 0, cy / ppm);
  mesh.matrixAutoUpdate = false;
  mesh.updateMatrix();
  return mesh;
}

/**
 * El suelo de cerca: `update(x, y, t)` con el punto que mira la cámara (px de mundo), una vez por cuadro.
 * `wallMaterial`: el de las paredes del cordón (colores por vértice, como las estructuras).
 */
export function createGroundDetail(wallMaterial, applyLamps) {
  const group = new Group();
  const lighting = { direction: { value: new Vector3() }, strength: { value: 0 } };
  group.name = "suelo de cerca";
  group.renderOrder = -1;  // terreno lejano (-2), suelo de cerca (-1), modelos (0)
  const chunks = new Map();
  let surface = null;
  function setDrivingSurface(opacity, frame, tSeconds) {
    if (opacity > 0) {
      if (!surface) {
        surface = drivingSurface(frame, tSeconds);
        group.add(surface);
      }
      surface.material.blendAlpha = opacity;
    } else if (surface) {
      group.remove(surface);
      surface.geometry.dispose();
      surface.material.map.dispose();
      surface.material.dispose();
      surface = null;
    }
  }
  const free = (key, c) => {
    for (const m of c.meshes) { group.remove(m); m.geometry.dispose(); if (m !== c.walls) m.material.dispose(); }
    for (const m of c.shared || []) { group.remove(m); if (m.isInstancedMesh) m.dispose(); else m.geometry.dispose(); }
    for (const t of c.texs) t.dispose();
    chunks.delete(key);
  };
  const stats = { chunks: 0, painted: 0, ms: 0, kerbWalls: 0 };

  // LA ARENA Y EL FONDO de un trozo de costa, en pendiente. La arena pintada SIGUE bajo el agua y se vuelve fondo con la hondura, y entre las piedras
  // del talud toma su color: cortada donde termina el dibujo dejaba una raya recta bajo el mar y un filo amarillo en el canto
  const toRatio = (ink, over) => ink.map((v, i) => v / Math.max(0.02, over[i])), linear = (css) => new Color(css).toArray(), LEVEL = WATER.level, DEEP = LEVEL.lowM - WATER.coast.fadeM[0], FADE = WATER.coast.fadeM[1];
  function bedInk(geo, cx, cy) {
    const sand = linear(weatherColors().sand), bed = toRatio(linear(seabed()), sand), rock = toRatio(linear(MATERIALS.punta.riprap.under), sand), pos = geo.attributes.position, out = [];
    for (let v = 0; v < pos.count; v++) {
      const x = cx + pos.getX(v) * ppm, y = cy + pos.getZ(v) * ppm, d = Math.min(1, Math.max(0, (MEAN_M + DEEP - pos.getY(v)) / FADE)), k = d * d * (3 - 2 * d), r = rockAt(x, y);
      for (let i = 0; i < 3; i++) out[v * 3 + i] = (1 + (bed[i] - 1) * k) * (1 - r) + rock[i] * r;
    }
    geo.setAttribute("color", new Float32BufferAttribute(out, 3));
  }
  function shoreFloor(w, tSeconds) {
    const canvas = paintChunk(w.i, w.j, Math.min(w.size, NEAR_TEX), tSeconds), g = canvas.getContext("2d");
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = "destination-over"; g.fillStyle = weatherColors().sand; g.fillRect(0, 0, canvas.width, canvas.height);
    const tex = texture(canvas), n = Math.round(CHUNK_PX / W.CELL), geo = new PlaneGeometry(CHUNK_M, CHUNK_M, n, n), pos = geo.attributes.position, cx = (w.i + 0.5) * CHUNK_PX, cy = (w.j + 0.5) * CHUNK_PX;
    geo.rotateX(-Math.PI / 2);
    for (let v = 0; v < pos.count; v++) { const x = cx + pos.getX(v) * ppm, y = cy + pos.getZ(v) * ppm; const basin = [[0, 0], [W.CELL, 0], [-W.CELL, 0], [0, W.CELL], [0, -W.CELL]].some(([a, b]) => poolAt(x + a, y + b)); pos.setY(v, basin ? W.groundZAt(x, y) - POOL.depthM[1] - 1 : Math.min(W.groundZAt(x, y) - 0.06, lowAt(x, y))); }
    geo.computeVertexNormals(); bedInk(geo, cx, cy);
    const mesh = new Mesh(geo, applyLook(applyLamps(new MeshLambertMaterial({ map: tex, vertexColors: true })), "sand")); mesh.receiveShadow = true; mesh.position.set(cx / ppm, 0, cy / ppm); mesh.matrixAutoUpdate = false; mesh.updateMatrix();
    return { mesh, tex };
  }
  // …con su canto y su piedra. `canvas`: el piso de arriba, ya sin la arena
  function shore(w, canvas, tSeconds) {
    const { mesh, tex } = shoreFloor(w, tSeconds), mc = document.createElement("canvas"); mc.width = mc.height = KERB_N;
    const mg = mc.getContext("2d", { willReadFrequently: true }); mg.drawImage(canvas, 0, 0, KERB_N, KERB_N);
    const rgba = mg.getImageData(0, 0, KERB_N, KERB_N).data, mask = new Uint8Array(KERB_N * KERB_N); for (let p = 0; p < mask.length; p++) mask[p] = rgba[p * 4 + 3];
    const faces = kerbWalls(mask, w.i, w.j, w.hilly, true), x0 = w.i * CHUNK_PX, y0 = w.j * CHUNK_PX, meshes = [mesh], shared = [];
    const rocks = coastRocks(x0, y0, x0 + CHUNK_PX, y0 + CHUNK_PX, faces, lampsAnd(applyLamps, "stone"));
    if (faces.positions.length) { const m = faces.mesh(wallMaterial); m.castShadow = m.receiveShadow = true; shared.push(m); }
    shared.push(...rocks);
    return { meshes, texs: [tex], shared };
  }
  // entre el contorno de la arena y el del mar quedaba una tirita de tierra: donde todo alrededor es arena o agua, el piso de arriba no va
  function cutShore(w, canvas) {
    const n = Math.round(CHUNK_PX / W.CELL), g = canvas.getContext("2d"), k = canvas.width / n, wet = new Uint8Array((n + 2) * (n + 2)), m = n + 2;
    for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) { wet[j * m + i] = openAt(w.i * CHUNK_PX + (i - 0.5) * W.CELL, w.j * CHUNK_PX + (j - 0.5) * W.CELL) ? 1 : 0; }
    g.setTransform(1, 0, 0, 1, 0, 0);
    for (let j = 1; j <= n; j++) for (let i = 1; i <= n; i++) { let all = 1; for (let b = -1; b <= 1 && all; b++) for (let a = -1; a <= 1; a++) if (!wet[(j + b) * m + i + a]) { all = 0; break; } if (all) g.clearRect(Math.floor((i - 1) * k), Math.floor((j - 1) * k), Math.ceil(k) + 1, Math.ceil(k) + 1); }
  }
  function build(w, tSeconds) {
    const coast = w.coast;
    if (!coast) return buildFirm(w, tSeconds);
    const canvas = withSandCut(() => paintChunk(w.i, w.j, w.size, tSeconds)), S = (cutShore(w, canvas), shore(w, canvas, tSeconds)), made = buildFirm(w, tSeconds, canvas);
    for (const m of made.meshes) if (m !== made.walls) m.material.side = DoubleSide;   // la losa de un muelle se ve también desde abajo
    for (const m of [...S.meshes, ...S.shared]) group.add(m);
    return { ...made, meshes: [...made.meshes, ...S.meshes], texs: [...made.texs, ...S.texs], shared: S.shared };
  }
  function buildFirm(w, tSeconds, ready = null) {
    const hilly = w.hilly;
    const canvas = ready || paintChunk(w.i, w.j, w.size, tSeconds);
    const roads = KERB_M > 0 ? chunkRoads(w.i, w.j) : [];
    const x0 = w.i * CHUNK_PX, y0 = w.j * CHUNK_PX;
    const bays = KERB_M > 0 ? [...centroBaysInView({ x0, y0, x1: x0 + CHUNK_PX, y1: y0 + CHUNK_PX }), ...puntaBays(x0, y0)] : [];
    if (!roads.length && !bays.length) {
      const tex = texture(canvas), mesh = chunkMesh(w.i, w.j, tex, hilly, lighting);
      applyLook(applyLamps(mesh.material), "ground");   // un trozo sin calle —la playa, el tablado de la feria— también se alumbra
      group.add(mesh);
      return { meshes: [mesh], texs: [tex], mask: null };
    }
    // el piso de arriba: la misma textura con la calzada recortada
    const upper = document.createElement("canvas");
    upper.width = upper.height = w.size;
    const ug = upper.getContext("2d");
    ug.drawImage(canvas, 0, 0);
    ug.globalCompositeOperation = "destination-out";
    strokeCarriageway(ug, roads, bays, w.i, w.j, w.size);
    // la máscara chica: para la pared y para saber qué baja (`dropAt`)
    const mc = document.createElement("canvas");
    mc.width = mc.height = KERB_N;
    const mg = mc.getContext("2d", { willReadFrequently: true });
    strokeCarriageway(mg, roads, bays, w.i, w.j, KERB_N);
    const rgba = mg.getImageData(0, 0, KERB_N, KERB_N).data, mask = new Uint8Array(KERB_N * KERB_N);
    for (let p = 0; p < mask.length; p++) mask[p] = rgba[p * 4 + 3];
    const texUp = texture(upper), texDown = texture(canvas);
    const up = chunkMesh(w.i, w.j, texUp, hilly, lighting), down = chunkMesh(w.i, w.j, texDown, hilly, lighting, KERB_M);
    applyLook(applyLamps(up.material), "ground");
    applyLook(applyLamps(down.material), "ground");
    const faces = kerbWalls(mask, w.i, w.j, hilly);
    const meshes = [up, down];
    let walls = null;
    if (faces.positions.length) {
      walls = faces.mesh(wallMaterial);
      walls.castShadow = walls.receiveShadow = true;
      walls.matrixAutoUpdate = false;
      walls.updateMatrix();
      meshes.push(walls);
      stats.kerbWalls += faces.positions.length / 9;
    }
    for (const m of meshes) group.add(m);
    return { meshes, texs: [texUp, texDown], mask, walls };
  }

  // LA CANCHA QUE SE PISA, EN SU PROPIA TEXTURA: a pie y en los penales el ojo va a metro y medio del césped, y a la
  // medida de los trozos sus rayas se veían a escalones. Una lámina sobre los trozos, recortada a la huella del campo,
  // pintada a `quality.<nivel>.pitchPxM` texeles por metro; se arma apenas hay suelo alrededor del ojo y se suelta al irse
  let pitch = null;
  const PITCH_TEX = 4096, PITCH_NEAR_M = 25;
  function freePitch() {
    if (!pitch) return;
    group.remove(pitch.mesh); pitch.mesh.geometry.dispose(); pitch.mesh.material.map.dispose(); pitch.mesh.material.dispose(); pitch = null;
  }
  function updatePitch(fx, fy, tSeconds, on, ready) {
    const pxM = on ? tuning.quality().pitchPxM || 0 : 0;
    const S = pxM && (W.STADIUMS || []).find((s) => s.footprint && Math.hypot(Math.max(s.x0 - fx, 0, fx - s.x1), Math.max(s.y0 - fy, 0, fy - s.y1)) < PITCH_NEAR_M * ppm);
    if (!S) { freePitch(); return; }
    const pk = tone(), ratio = [1, 1, 1];
    let stale = !pitch || pitch.S !== S || pitch.pxM !== pxM;
    if (!stale && pitch.tint !== pk) {
      retint(pitch.pk, pk, ratio);
      stale = Math.max(...ratio.map((r) => Math.abs(r - 1))) > RETINT_MAX;
      if (!stale) { pitch.tint = pk; pitch.mesh.material.color.setRGB(...ratio); }
    }
    if (!stale || !ready) return;
    const w = S.x1 - S.x0, h = S.y1 - S.y0, k = Math.min(pxM / ppm, PITCH_TEX / Math.max(w, h));
    const canvas = paintGround(S.x0, S.y0, w, h, k, tSeconds), g = canvas.getContext("2d"), f = S.footprint;
    g.setTransform(k, 0, 0, k, -S.x0 * k, -S.y0 * k);
    g.globalCompositeOperation = "destination-in";
    g.beginPath();
    for (let i = 0; i < f.length; i += 2) g.lineTo(f[i], f[i + 1]);
    g.fill();
    stats.pitchTex = [canvas.width, canvas.height];
    freePitch();
    const geo = new PlaneGeometry(w / ppm, h / ppm, 8, 8);
    geo.rotateX(-Math.PI / 2);
    const cx = (S.x0 + S.x1) / 2, cy = (S.y0 + S.y1) / 2, pos = geo.attributes.position;
    for (let v = 0; v < pos.count; v++) pos.setY(v, W.groundZAt(cx + pos.getX(v) * ppm, cy + pos.getZ(v) * ppm) + LIFT_M + 0.004);
    geo.computeVertexNormals();
    const mat = new MeshLambertMaterial({ map: texture(canvas), alphaTest: 0.5, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8 });
    applyLook(applyLamps(mat), "ground");
    const mesh = new Mesh(geo, mat);
    mesh.receiveShadow = true;
    mesh.position.set(cx / ppm, 0, cy / ppm);
    group.add(mesh);
    pitch = { S, pxM, mesh, pk, tint: pk };
  }

  // `farM`: hasta dónde se pinta (la vista del juego sabe cuánto suelo encuadra); de cerca, siempre `NEAR_M`.
  // `fine`: la cámara está baja (a pie, el dron) y el suelo junto al ojo va a `FINE_TEX`
  let refinedAt = 0;
  function update(fx, fy, tSeconds, farM = FAR_M, fine = false, { calm = false, rush = false } = {}) {
    const t0 = performance.now();
    const want = [];
    const r = Math.ceil(farM / CHUNK_M), ci = Math.floor(fx / CHUNK_PX), cj = Math.floor(fy / CHUNK_PX);
    for (let j = cj - r; j <= cj + r; j++) for (let i = ci - r; i <= ci + r; i++) {
      const d = Math.hypot((i + 0.5) * CHUNK_PX - fx, (j + 0.5) * CHUNK_PX - fy) / ppm;
      if (d > farM + CHUNK_M * 0.71) continue;
      // un trozo cuyo mosaico no ha llegado se pintaría en blanco: se espera
      if (!W.tileResident || !W.tileResident((i + 0.5) * CHUNK_PX, (j + 0.5) * CHUNK_PX)) continue;
      // …y uno con lomas espera a que la loma se pueda medir
      const bounds = [i * CHUNK_PX, j * CHUNK_PX, (i + 1) * CHUNK_PX, (j + 1) * CHUNK_PX];
      const hilly = reliefTouches(...bounds);
      if (hilly && reliefPending(...bounds)) continue;
      const size = fine && d <= FINE_M ? FINE_TEX : d <= Math.max(NEAR_M, farM * 0.75) ? NEAR_TEX : FAR_TEX;
      want.push({ hilly, coast: coastIn(...bounds), key: `${i},${j}`, i, j, d, size });
    }
    const hasRelief = want.some(w => w.hilly);
    if (hasRelief) {
      const { direction, light } = reliefSun();
      lighting.direction.value.set(...direction);
      lighting.strength.value = light < 0.05 ? 0 : light * MATERIALS.centro.relief.gain;
    }
    want.sort((a, b) => a.d - b.d);
    let built = 0, left = 0;
    const pk = tone(), ratio = [1, 1, 1];
    // la cancha de cerca, apenas está cubierto lo que rodea al ojo
    updatePitch(fx, fy, tSeconds, fine, want.slice(0, 4).every((w) => chunks.has(w.key)));
    // MIENTRAS FALTE SUELO, PRIMERO SE CUBRE: un trozo nuevo que pide el escalón fino sale a su tamaño de siempre, y
    // se afina cuando ya no falta ninguno. Pintar a `FINE_TEX` de entrada demoraba la vista a pie lo que tarda en
    // pintarse el doble de píxeles, y en un lienzo por software eso pasaba de medio minuto
    const missing = want.some((w) => !chunks.has(w.key));
    for (const w of want) {
      const c = chunks.get(w.key);
      if (missing && c) { if (c.size < w.size) left++; continue; }
      const size = !c && w.size === FINE_TEX ? NEAR_TEX : w.size;
      // un trozo fino que ya no está junto al ojo vuelve a su tamaño: si no, caminar por el parque los acumula
      if (c && c.size >= size && !(c.size === FINE_TEX && size < FINE_TEX)) {
        retint(c.pk, pk, ratio);
        if (Math.max(Math.abs(ratio[0] - 1), Math.abs(ratio[1] - 1), Math.abs(ratio[2] - 1)) <= RETINT_MAX) continue;
      }
      left++;
      if (built >= PER_FRAME || performance.now() - t0 > BUDGET_MS) continue;
      if (c) { if (calm || (!rush && t0 - refinedAt < REFINE_MS)) continue; refinedAt = t0; }
      const made = build({ ...w, size }, tSeconds);
      if (c) free(w.key, c);
      chunks.set(w.key, { ...made, size, hilly: w.hilly, i: w.i, j: w.j, pk, tint: null });
      built++; left--;
    }
    groundWork.left = left;
    // el tinte de la hora, a cada trozo cuya paleta quedó atrás (una vez por cambio, no por cuadro)
    for (const c of chunks.values()) {
      if (c.tint === pk) continue;
      c.tint = pk;
      retint(c.pk, pk, ratio);
      for (const m of c.meshes) if (m !== c.walls) m.material.color.setRGB(ratio[0], ratio[1], ratio[2]);
    }
    for (const [key, c] of chunks) {
      const d = Math.hypot((c.i + 0.5) * CHUNK_PX - fx, (c.j + 0.5) * CHUNK_PX - fy) / ppm;
      if (d > Math.max(KEEP_M, farM + 60)) free(key, c);
    }
    if (lighting.field && !hasRelief && ![...chunks.values()].some(c => c.hilly)) {
      lighting.field.value.dispose();
      delete lighting.field;
    }
    stats.chunks = chunks.size;
    stats.painted += built;
    stats.ms = +(performance.now() - t0).toFixed(1);
  }
  /** ¿Están pintados todos los trozos que tocan a esta distancia? (para que la grabación espere) */
  function settled(fx, fy) {
    const r = Math.ceil(FAR_M / CHUNK_M), ci = Math.floor(fx / CHUNK_PX), cj = Math.floor(fy / CHUNK_PX);
    for (let j = cj - r; j <= cj + r; j++) for (let i = ci - r; i <= ci + r; i++) {
      const d = Math.hypot((i + 0.5) * CHUNK_PX - fx, (j + 0.5) * CHUNK_PX - fy) / ppm;
      if (d > FAR_M) continue;
      const c = chunks.get(`${i},${j}`);
      if (!c || c.size < (d <= NEAR_M ? NEAR_TEX : FAR_TEX)) return false;
    }
    return true;
  }
  /** Cuánto baja lo que se para en (x, y) px: el cordón si cae en una calzada de un trozo ya pintado, si no 0. */
  function dropAt(x, y, aboard = false) {
    if (group.visible) { const d = coastDrop(x, y, aboard); if (d) return d; if (poolAt(x, y)) return -POOL.downM - 0.1; }
    if (!(KERB_M > 0)) return 0;
    const i = Math.floor(x / CHUNK_PX), j = Math.floor(y / CHUNK_PX), c = chunks.get(`${i},${j}`);
    if (!c || !c.mask) return 0;
    const a = Math.min(KERB_N - 1, Math.max(0, Math.floor((x - i * CHUNK_PX) / CHUNK_PX * KERB_N)));
    const b = Math.min(KERB_N - 1, Math.max(0, Math.floor((y - j * CHUNK_PX) / CHUNK_PX * KERB_N)));
    return c.mask[b * KERB_N + a] > 128 ? -KERB_M : 0;
  }
  return { group, update, settled, dropAt, stats, setDrivingSurface };
}
