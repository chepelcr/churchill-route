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
import { CanvasTexture, Group, Mesh, MeshLambertMaterial, PlaneGeometry, SRGBColorSpace } from "three";
import { WORLD2D as W } from "../../world2d/index.js";
import { render as paintCanvas } from "../canvas2d.js";
import { dpr, setLabelsOff, weatherColors, withCanvasContext } from "../c2d/gfx.js";
import { withSink3d } from "../sink3d.js";
import { nullRig } from "./rigMesh.js";
import { reliefAt, reliefPending, reliefTouches } from "../centroRelief.js";

const ppm = W.PX_PER_M;
const CHUNK_PX = W.TILE_PX / 10;   // 80 m: diez por mosaico, así un trozo nunca cruza el borde de uno
const CHUNK_M = CHUNK_PX / ppm;
const NEAR_TEX = 1024, FAR_TEX = 512;
const NEAR_M = 70, FAR_M = 175, KEEP_M = 230;
const PER_FRAME = 2;
// LA HORA DEL SUELO: un trozo se pinta con la paleta del cielo de ese momento (`weatherColors`, que se mezcla con
// el día). Pintado con la de otra hora —al arrancar, antes de que el reloj llegue; o con el día que pasa— la
// tierra quedaba de otro color que la del lienzo, así que un trozo con otra paleta se vuelve a pintar
const tone = () => weatherColors().land;
const LIFT_M = 0.03;
const RELIEF_STEP_M = 0.75;   // la malla de un trozo con lomas (`render/centroRelief.js`): un vértice cada tanto

// lo que se levanta no se pinta en el suelo: lo pone el recolector
const DISCARD = {
  rig: (x, y, rot, rigPpm) => nullRig(x, y, rot, rigPpm),
  body() {}, person() {}, tree() {}, lamp() {}, mark() {},
};

function paintChunk(i, j, size, tSeconds) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const g = canvas.getContext("2d");
  const x0 = i * CHUNK_PX, y0 = j * CHUNK_PX, k = size / CHUNK_PX, D = dpr || 1;
  // un marco de cámara que lleva el trozo a la textura (`camera.js → cameraAffine`): escala `k`, sin giro
  const frame = {
    x: x0 + CHUNK_PX / 2, y: y0 + CHUNK_PX / 2, zoom: k / D, rotation: 0, shakeX: 0, shakeY: 0,
    viewportWidth: size / D, viewportHeight: size / D, worldWidth: CHUNK_PX, worldHeight: CHUNK_PX,
    view: { x0: x0 - 40, y0: y0 - 40, x1: x0 + CHUNK_PX + 40, y1: y0 + CHUNK_PX + 40 },
  };
  const was = setLabelsOff(true);
  try {
    withCanvasContext(g, () => withSink3d(DISCARD, () => paintCanvas(tSeconds, frame, { collect: true })));
  } finally { setLabelsOff(was); }
  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function chunkMesh(i, j, tex) {
  // LAS LOMAS DE LAS ISLAS VERDES levantan el suelo: el trozo que las toca se arma fino y cada vértice sube lo
  // que sube su césped, así la textura del parque —senderos, adoquín, césped— se dobla con la loma
  const hilly = reliefTouches(i * CHUNK_PX, j * CHUNK_PX, (i + 1) * CHUNK_PX, (j + 1) * CHUNK_PX);
  const n = hilly ? Math.ceil(CHUNK_M / RELIEF_STEP_M) : 8, geo = new PlaneGeometry(CHUNK_M, CHUNK_M, n, n);
  geo.rotateX(-Math.PI / 2);
  const cx = (i + 0.5) * CHUNK_PX, cy = (j + 0.5) * CHUNK_PX, pos = geo.attributes.position;
  for (let v = 0; v < pos.count; v++) {
    const x = cx + pos.getX(v) * ppm, y = cy + pos.getZ(v) * ppm;
    pos.setY(v, W.groundZAt(x, y) + LIFT_M + (hilly ? reliefAt(x, y) : 0));
  }
  geo.computeVertexNormals();
  const mat = new MeshLambertMaterial({
    map: tex, alphaTest: 0.5, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4,
  });
  const mesh = new Mesh(geo, mat);
  mesh.receiveShadow = true;
  mesh.position.set(cx / ppm, 0, cy / ppm);
  mesh.matrixAutoUpdate = false;
  mesh.updateMatrix();
  return mesh;
}

/** El suelo de cerca: `update(x, y, t)` con el punto que mira la cámara (px de mundo), una vez por cuadro. */
export function createGroundDetail() {
  const group = new Group();
  group.name = "suelo de cerca";
  const chunks = new Map();
  const free = (key, c) => { group.remove(c.mesh); c.mesh.geometry.dispose(); c.mesh.material.dispose(); c.tex.dispose(); chunks.delete(key); };
  const stats = { chunks: 0, painted: 0, ms: 0 };

  // `farM`: hasta dónde se pinta (la vista del juego sabe cuánto suelo encuadra); de cerca, siempre `NEAR_M`
  function update(fx, fy, tSeconds, farM = FAR_M) {
    const t0 = performance.now();
    const want = [];
    const r = Math.ceil(farM / CHUNK_M), ci = Math.floor(fx / CHUNK_PX), cj = Math.floor(fy / CHUNK_PX);
    for (let j = cj - r; j <= cj + r; j++) for (let i = ci - r; i <= ci + r; i++) {
      const d = Math.hypot((i + 0.5) * CHUNK_PX - fx, (j + 0.5) * CHUNK_PX - fy) / ppm;
      if (d > farM + CHUNK_M * 0.71) continue;
      // un trozo cuyo mosaico no ha llegado se pintaría en blanco: se espera
      if (!W.tileResident || !W.tileResident((i + 0.5) * CHUNK_PX, (j + 0.5) * CHUNK_PX)) continue;
      // …y uno con lomas espera a que la loma se pueda medir
      if (reliefPending(i * CHUNK_PX, j * CHUNK_PX, (i + 1) * CHUNK_PX, (j + 1) * CHUNK_PX)) continue;
      want.push({ key: `${i},${j}`, i, j, d, size: d <= Math.max(NEAR_M, farM * 0.75) ? NEAR_TEX : FAR_TEX });
    }
    want.sort((a, b) => a.d - b.d);
    let built = 0;
    const pk = tone();
    for (const w of want) {
      const c = chunks.get(w.key);
      if (c && c.size >= w.size && c.pk === pk) continue;
      if (built >= PER_FRAME) break;
      const tex = paintChunk(w.i, w.j, w.size, tSeconds);
      if (c) free(w.key, c);
      const mesh = chunkMesh(w.i, w.j, tex);
      group.add(mesh);
      chunks.set(w.key, { mesh, tex, size: w.size, i: w.i, j: w.j, pk });
      built++;
    }
    for (const [key, c] of chunks) {
      const d = Math.hypot((c.i + 0.5) * CHUNK_PX - fx, (c.j + 0.5) * CHUNK_PX - fy) / ppm;
      if (d > Math.max(KEEP_M, farM + 60)) free(key, c);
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
      if (!c || c.size < (d <= NEAR_M ? NEAR_TEX : FAR_TEX) || c.pk !== tone()) return false;
    }
    return true;
  }
  return { group, update, settled, stats };
}
