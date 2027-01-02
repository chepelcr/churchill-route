// EL RECOLECTOR — el sumidero 3D (`../sink3d.js`) del lado de three.js.
//
// Una pasada de recolección corre los pintores del lienzo con el sumidero puesto: cada cosa que se
// levanta le llega aquí en metros y se vuelve malla. Lo que importa es no rehacer la escena entera en
// cada cuadro, así que cada entrega lleva una CLAVE (dónde está y de qué tamaño) y una FIRMA (un hash de
// los triángulos que armó, `geometry.js → Faces.sig`):
//
//   * lo QUIETO (un edificio, una banca, un árbol, un farol) se arma una vez y su malla se reusa mientras
//     la firma no cambie — un aparejo nuevo pasa un cuadro en el búfer dinámico y, si el siguiente sale
//     igual, se queda con malla propia;
//   * lo que SE MUEVE (la gente, el tráfico, el jugador, la góndola que gira) cambia de clave o de firma
//     cada cuadro y va al BÚFER DINÁMICO: una sola malla que se rellena en cada pasada;
//   * lo que dejó de entregarse se esconde, y si no vuelve en un rato se libera.
//
// Los cuerpos (`queueBody`) se reconocen por su identidad: `bodyAt`/`buildingBody` ya los cachean.
import { lampsAnd } from "./look.js";
import { deckRise } from "../../domain/feriaDeck.js";
import LIGHTS from "../../assets/lights.json" with { type: "json" };
import {
  BufferGeometry, CanvasTexture, DoubleSide, FrontSide, Float32BufferAttribute, Group, Mesh, MeshBasicMaterial, MeshLambertMaterial,
  SRGBColorSpace, PointLight, Vector3, Sprite, SpriteMaterial, AdditiveBlending,
} from "three";
import { WORLD2D as W } from "../../world2d/index.js";
import { state as gameState } from "../../game/state.js";
import { tunnelBounds } from "../../game/municipalTunnel.js";
import { Faces, chunkMesh, uploadDynamic } from "./geometry.js";
import { askStill, hurried, setPutting, stillsKept } from "./stills.js";
import { createHolidayRide } from "./holidayRide.js";
import { meshRig, nullRig } from "./rigMesh.js";
import { roofDecalMeshes, roofTextMesh } from "./roofText.js";
import { addBody } from "./bodies.js";
import { lampMesh, personMesh, recolorTreeLights, treeLightsMesh, treeMesh } from "./figures.js";
import { createAvatarLayer } from "./avatars.js";
import { createCrowd } from "./crowd.js";
import { createBeams } from "./beams.js";
import { createFlow } from "./flow.js";
import { createSteam } from "./steam.js";
import { createParts } from "./parts.js";
import { createPullArrow } from "./pullArrow.js";
import { tuning } from "../../game/tuning.js";
import EFFECTS from "../../assets/effects.json" with { type: "json" };
import { TUNING } from "../../avatar/index.js";
import { gesturePose } from "../../avatar/gestures.js";
import ACTORS from "../../assets/actors.json" with { type: "json" };
import { streetLampForm } from "../streetLamp.js";
import { towerForm } from "../lightTower.js";
import { reliefAt } from "../centroRelief.js";

const ppm = W.PX_PER_M;
const SWIRL_HM = 0.45;   // a qué altura va el remolino de giro: la del cubo de las ruedas
const KEEP_FRAMES = 240, STILLS = EFFECTS.view3d.stills;
// la cota de lo que se para en el suelo: la del terreno, más la loma de una isla verde (`render/centroRelief.js`)
const terrainZ = (x, y) => W.groundZAt(x, y) + reliefAt(x, y) + deckRise(x, y);
// LA RECETA de un árbol y de un farol: todo lo que su malla lee, en un texto. Dos pasadas con la misma receta
// arman lo mismo, así que la segunda se salta el armado (`sink.tree`, `sink.lamp`).
const r3 = (v) => (Number.isFinite(v) ? Math.round(v * 1000) / 1000 : v);
function treeRecipe(t, baseZ) {
  return [t.sp?.scientificName ?? t.sp?.commonName, t.kind, r3(t.x), r3(t.y), r3(t.s), t.seed, r3(t.hTop), r3(t.hBase), r3(t.rPx),
    r3(t.lean?.dx), r3(t.lean?.dy), t.inks?.lit, t.inks?.trunk, r3(baseZ), t.decorations ? 1 : 0].join("|");
}
function lampRecipe(l, baseZ) {
  if (l.street) return [l.street.name, r3(l.x), r3(l.y), r3(l.ang), l.side, r3(l.baseM), l.unlit ? 1 : 0, r3(baseZ)].join("|");
  if (l.tower) return [r3(l.x), r3(l.y), r3(l.ang), JSON.stringify(l.place), r3(l.baseM), l.lit ? 1 : 0, r3(baseZ)].join("|");
  return [r3(l.x), r3(l.y), r3(l.hx), r3(l.hy), r3(l.heightM), r3(l.postM), l.headM?.join(","), r3(l.ang), r3(l.baseM),
    r3(l.lensDropM), l.post, l.housing, l.core, l.unlit ? 1 : 0, l.lamps, r3(baseZ)].join("|");
}

/**
 * `materials`: { structures, veiled, veiledDepth } de `three/index.js`. Devuelve { group, sink, begin, end,
 * stats } — `begin()`/`end()` encierran cada pasada de recolección. `dropAt(x, y)`: cuánto más abajo está el
 * suelo en ese punto que la cota del terreno — la calzada, un cordón por debajo de la acera (`ground.js`) —, así
 * lo que anda por la calle baja con ella y lo que se para en la acera se queda arriba.
 */
/** Cuánto se achica la gente con la cámara libre: de su estatura exagerada (`person3d.topM`) a la de a pie. */
function statureK(free) {
  const f = Math.max(0, Math.min(1, free || 0));
  return 1 + (TUNING.gait.scale.walkTopM / ACTORS.person3d.topM - 1) * f;
}

export function createCollector(materials, { renderer, dropAt = null } = {}) {
  const ground = dropAt ? (x, y) => terrainZ(x, y) + dropAt(x, y, tag === "player") : terrainZ;
  const group = new Group();
  const parts = createParts(group, materials);
  group.name = "recolector";
  // Dos fuentes cálidas a lo largo del lecho. La luz incide en la
  // geometría, así el primer plano ocluye el brillo al pasar ante la cuna.
  const CRIB = LIGHTS.light.crib;
  let cribLights;
  function illuminateCrib(item, crib, base) {
    if (!cribLights) {
      // La aureola queda detrás de la cabeza. El resplandor tenue sobre la
      // manta y los dos focos comparten el anclaje del Niño en el pesebre.
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 256;
      const ctx = canvas.getContext("2d");
      const falloff = ctx.createRadialGradient(128,128,0,128,128,128);
      for (const [r, alpha] of CRIB.halo) falloff.addColorStop(r, `hsla(0,0%,100%,${alpha})`);
      ctx.fillStyle = falloff;
      ctx.fillRect(0,0,256,256);
      const map = new CanvasTexture(canvas);
      const halo = (size, opacity) => {
        const sprite = new Sprite(new SpriteMaterial({ map, color: item.infant.halo,
          transparent: true, blending: AdditiveBlending, opacity, depthWrite: false, toneMapped: false }));
        sprite.scale.set(size, size, 1);
        return sprite;
      };
      // los colores, las fuerzas y dónde van son del registro de la luz (`lights.json → light.crib`)
      cribLights = [...CRIB.lights.map((l) => new PointLight(l.color, l.intensity, l.distanceM, l.decay)),
        ...CRIB.halos.map((h) => halo(h.sizeM, h.opacity))];
      group.add(...cribLights);
    }
    const c = Math.cos(item.angle), s = Math.sin(item.angle);
    const at = (obj, v, h) => {
      obj.position.set(item.x/ppm + c*crib.u - s*v,
        ground(item.x,item.y) + base + h, item.y/ppm + s*crib.u + c*v);
      obj.visible = true;
    };
    [...CRIB.lights, ...CRIB.halos].forEach((l, i) => at(cribLights[i], crib.v + l.atM[0], l.atM[1]));
  }
  const statics = new Map();      // clave → { mesh, sig, seen, extra }
  const candidates = new Map();   // clave → { sig, frame } (un aparejo visto una vez, esperando la segunda)
  const rigVeils = new Map();
  const bodies = new WeakMap();   // cuerpo → { mesh, depth, key }
  const seenBodies = new Set();
  const keyCount = new Map();
  const pending = [];
  // la memoria de los aparejos se devuelve al cerrar la pasada: pedirla de nuevo en cada pieza era lo más caro de armar la feria
  const spare = [], used = [], REST = 30, resting = new Map(); let calm = null, stir = false, signs = null;
  const kept = (fn) => (o) => { signs?.push(() => fn(o)); fn(o); };
  const stirred = (fn) => (...a) => { stir = true; return fn(...a); };
  let frame = 0;
  const dyn = new Faces(), trafficFaces = new Faces();
  // Un lote por material. El tráfico comparte la pintura del vehículo propio.
  function solidBatch(name, material = materials.structures) {
    const mesh = new Mesh(new BufferGeometry(), material);
    mesh.frustumCulled = false;
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.name = name;
    group.add(mesh);
    return mesh;
  }
  const dynMesh = solidBatch("dinámico", materials.structures);
  const trafficMesh = solidBatch("tráfico", materials.vehicles);
  // EL JUGADOR VA APARTE (`mark("player")` desde el compositor): en primera persona su vehículo rodea la cámara
  // y hay que poder esconderlo sin esconder el tráfico
  let playerFaces = new Faces(), tag = null;
  // EL REMOLINO DE GIRO (`swirl`): cintas blancas traslúcidas alrededor del vehículo, rehechas cada cuadro
  let fxFaces = new Faces();
  const fxMesh = new Mesh(new BufferGeometry(), materials.fx);
  fxMesh.frustumCulled = false;
  fxMesh.renderOrder = 2;
  fxMesh.name = "remolino";
  group.add(fxMesh);
  // Las lentes conservan el color del registro, como en Canvas, también bajo una farola.
  let lenses = new Faces(), lensSig = null;
  const treeLenses = new WeakMap();
  const lensMesh = new Mesh(new BufferGeometry(), materials.lenses);
  lensMesh.frustumCulled = false;
  group.add(lensMesh);
  const avatars = createAvatarLayer(group, lampsAnd(materials.applyLamps, "skin"));
  const crowd = createCrowd(group, lampsAnd(materials.applyLamps, "skin"));
  const arrow = createPullArrow(group);
  const beams = createBeams(group), steam = createSteam(group), flow = createFlow(group, materials.applyLamps);
  const playerMesh = solidBatch("jugador", materials.vehicles);
  const playerPeople = new Set(); // los avatares entregados con la marca del jugador: su chofer
  const stats = { statics: 0, dynamicTris: 0, built: 0, bodies: 0 };

  const keyOf = (base) => { const n = keyCount.get(base) || 0; keyCount.set(base, n + 1); return n ? `${base}#${n}` : base; };
  const append = (into, f) => into.append(f);
  const dispose = (mesh) => {
    group.remove(mesh);
    if (mesh.isGroup) { mesh.traverse((part) => part.geometry?.dispose()); return; }
    mesh.geometry.dispose();
    for (const roofText of mesh.children) {
      roofText.geometry.dispose();
      roofText.material.map.dispose();
      roofText.material.dispose();
    }
  };
  // (lo grande es un grupo de trozos, `geometry.js → mesh3d`)
  const shade = (mesh, on) => { for (const m of mesh.isGroup ? mesh.children : [mesh]) { m.castShadow = on; m.receiveShadow = true; } };
  const freeze = (mesh) => { mesh.matrixAutoUpdate = false; mesh.updateMatrix(); shade(mesh, true); return mesh; };

  // Primero profundidad, después el color translúcido de la cara más cercana.
  function addVeilDepth(mesh) {
    const depth = freeze(new Mesh(mesh.geometry, materials.veiledDepth));
    depth.castShadow = false;
    depth.frustumCulled = mesh.frustumCulled;
    depth.renderOrder = 1;
    mesh.renderOrder = 2;
    group.add(depth);
    return depth;
  }

  function collectVeil({ id, alpha }, faces) {
    if (!faces.positions.length) return;
    let entry = rigVeils.get(id);
    if (!entry) {
      const mesh = freeze(new Mesh(new BufferGeometry(), materials.veiled.clone()));
      mesh.name = `velo:${id}`;
      mesh.frustumCulled = false;
      entry = { mesh, depth: addVeilDepth(mesh), frame: 0 };
      rigVeils.set(id, entry);
      group.add(mesh);
    }
    entry.mesh.material.opacity = alpha;
    if (entry.frame !== frame) (entry.faces ||= new Faces()).reset();
    entry.frame = frame;
    append(entry.faces, faces);
  }

  // una pieza quieta o que se mueve: decide si va a malla propia o al búfer dinámico
  function commit(key, faces, { stable = false, material = materials.structures } = {}) {
    if (!faces.positions.length) return;
    if (tag === "player") { append(playerFaces, faces); return; }
    const it = statics.get(key);
    if (it && it.sig === faces.sig) { it.seen = frame; it.mesh.visible = true; return true; }
    const cand = candidates.get(key);
    if (stable || (cand && cand.sig === faces.sig && cand.frame === frame - 1)) {
      if (it) dispose(it.mesh);
      const mesh = freeze(faces.mesh3d(material));
      mesh.name = key;
      group.add(mesh);
      statics.set(key, { mesh, sig: faces.sig, seen: frame });
      candidates.delete(key);
      stats.built++;
      return;
    }
    candidates.set(key, { sig: faces.sig, frame });
    if (it) it.mesh.visible = false;
    append(dyn, faces);
  }

  // LAS CALCOMANÍAS (`decal`): lo plano que se MUEVE —los conos de los faros, el aro de la clienta, la carga sobre
  // el vehículo—, un cuadrado horizontal con su arte del lienzo como textura, puesto cada cuadro donde está su dueño.
  // Con `sig` el arte no cambia y la textura se comparte entre todos los que tienen la misma; sin `sig` se repinta
  const decals = new Map();       // dueño → { mesh, seen, own (lienzo propio) }
  const decalArt = new Map();     // sig → { canvas, tex }
  const DECAL_PPX = 4;            // px de textura por px del mundo
  function decalCanvas(wPx, hPx, paint, canvas = document.createElement("canvas")) {
    const w = Math.min(1024, Math.max(8, Math.ceil(wPx * DECAL_PPX))), h = Math.min(1024, Math.max(8, Math.ceil(hPx * DECAL_PPX)));
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;
    const g = canvas.getContext("2d");
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, w, h);
    g.setTransform(w / wPx, 0, 0, h / hPx, w / 2, h / 2);
    paint(g);
    return canvas;
  }
  const texOf = (canvas) => {
    const tex = new CanvasTexture(canvas);
    tex.colorSpace = SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  };
  // LOS RÓTULOS DEL APAREJO (`R.text`: el nombre del DJ sobre su dosel): una calcomanía con las letras, a la altura de su
  // cara, enderezada como en el lienzo —si queda de cabeza en la pantalla se lee al revés—
  const measure = document.createElement("canvas").getContext("2d");
  function rigText({ x, y, zM, ang, str, hM, maxM, ink, font }) {
    const camRot = gameState.cam?.rot || 0;
    if (Math.cos(ang + camRot) < 0) ang += Math.PI;
    const px = hM * ppm;
    measure.font = `${font.weight} ${px}px ${font.family}`;
    const k = Math.min(1, (maxM * ppm) / (measure.measureText(str).width || 1)), w = measure.measureText(str).width * k + px * 0.2;
    decal(`txt:${Math.round(x)}:${Math.round(y)}:${str}`, { x, y, ang, wPx: w, hPx: px * 1.25, zM: zM + 0.12, onTop: true, sig: `txt:${str}:${ink}:${hM}:${k.toFixed(3)}`,
      paint: (g) => {
        g.font = `${font.weight} ${px * k}px ${font.family}`;
        g.fillStyle = ink; g.textAlign = "center"; g.textBaseline = "middle";
        g.fillText(str, 0, 0);
      } });
  }
  // LOS DIBUJOS DEL APAREJO SOBRE UN PLANO (`R.panel`: la cara de una placa de señal): una calcomanía con esas cuatro
  // esquinas, alumbrada como una cara más, y sólo por delante — por detrás se ve lo que el aparejo armó atrás
  function rigPanel({ corners, box, paint, sig, glow = false }) {
    const [x0, y0, x1, y1] = box, c = corners;
    const key = `pnl:${c[0].map((v) => Math.round(v * 20)).join(":")}`;
    decal(key, { corners3: c, wPx: x1 - x0, hPx: y1 - y0, lit: !glow, oneSided: true, sig: sig == null ? null : `pnl:${sig}`,
      paint: (g) => { g.translate(-(x0 + x1) / 2, -(y0 + y1) / 2); paint(g); } });
  }
  function decal(owner, { x, y, ang = 0, wPx, hPx, zM = 0.03, paint, sig = null, lit = false, glow = false, opacity = 1, player = false, onTop = false, corners3 = null, oneSided = false }) {
    let it = decals.get(owner);
    const kind = `${lit ? "l" : "b"}${glow ? "g" : ""}${onTop ? "t" : ""}${oneSided ? "1" : ""}`;
    if (it && it.kind !== kind) { disposeDecal(it); decals.delete(owner); it = null; }
    if (!it) {
      const geo = new BufferGeometry();
      geo.setAttribute("position", new Float32BufferAttribute(new Float32Array(12), 3));
      geo.setAttribute("uv", new Float32BufferAttribute([0, 1, 1, 1, 1, 0, 0, 0], 2));
      geo.setIndex([0, 2, 1, 0, 3, 2]);
      const Mat = lit ? MeshLambertMaterial : MeshBasicMaterial;
      const mesh = new Mesh(geo, new Mat({ transparent: true, depthWrite: false, side: oneSided ? FrontSide : DoubleSide, alphaTest: 0.01 }));
      mesh.frustumCulled = false;
      mesh.renderOrder = onTop ? 6 : glow ? 2 : 3;
      // un RÓTULO va encima de lo suyo como en el lienzo, que lo pinta al final de su pieza (`R.text`)
      if (onTop) mesh.material.depthTest = false;
      mesh.name = "calcomanía";
      it = { mesh, kind, sig: undefined, own: null };
      decals.set(owner, it);
    }
    // la textura: compartida por firma, o la propia repintada
    if (sig != null) {
      if (it.sig !== sig) {
        let art = decalArt.get(sig);
        if (!art) { const canvas = decalCanvas(wPx, hPx, paint); art = { canvas, tex: texOf(canvas) }; decalArt.set(sig, art); }
        if (it.own) { it.own.tex.dispose(); it.own = null; }
        it.mesh.material.map = art.tex; it.mesh.material.needsUpdate = true; it.sig = sig;
      }
    } else {
      if (!it.own) { const canvas = document.createElement("canvas"); it.own = { canvas, tex: null }; }
      decalCanvas(wPx, hPx, paint, it.own.canvas);
      if (!it.own.tex || it.own.tex.image.width !== it.own.canvas.width || it.own.tex.image.height !== it.own.canvas.height) {
        it.own.tex?.dispose();
        it.own.tex = texOf(it.own.canvas);
        it.mesh.material.map = it.own.tex; it.mesh.material.needsUpdate = true;
      } else it.own.tex.needsUpdate = true;
      it.sig = null;
    }
    it.mesh.material.opacity = opacity;
    if (corners3) {
      // las cuatro esquinas ya en el mundo (metros): arriba-izquierda del dibujo, arriba-derecha, abajo-derecha, abajo-izquierda
      const pos = it.mesh.geometry.attributes.position, arr = pos.array;
      corners3.forEach((q, k) => { arr[k * 3] = q[0]; arr[k * 3 + 1] = q[1]; arr[k * 3 + 2] = q[2]; });
      pos.needsUpdate = true;
      it.mesh.geometry.computeVertexNormals();
      if (it.mesh.parent !== group) group.add(it.mesh);
      it.mesh.visible = true;
      it.seen = frame;
      return;
    }
    // un rótulo de techo va encima de todo desde arriba; a pie, lo tapa el techo donde está pintado
    if (onTop) it.mesh.material.depthTest = sink.vehicleReal > 0.5;
    // el cuadrado, en el marco de su dueño (trompa a +x), a `zM` sobre su suelo
    // a ras del suelo MÁS ALTO que pisa: un aro que cae mitad en la acera y mitad en la calzada (que va un cordón más
    // abajo) quedaba cortado por la acera. Lo que va sobre el vehículo se mide desde el suelo de su centro
    const c = Math.cos(ang), s = Math.sin(ang), hw = wPx / 2, hh = hPx / 2;
    const corners = [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]];
    let base = ground(x, y);
    if (zM < 0.5) for (const [u, v] of corners) base = Math.max(base, ground(x + u * c - v * s, y + u * s + v * c));
    const Y = base + zM, pos = it.mesh.geometry.attributes.position, arr = pos.array;
    corners.forEach(([u, v], k) => {
      arr[k * 3] = (x + u * c - v * s) / ppm; arr[k * 3 + 1] = Y; arr[k * 3 + 2] = (y + u * s + v * c) / ppm;
    });
    pos.needsUpdate = true;
    // la del jugador cuelga de su malla: se esconde en primera persona y se achica con él en el dron
    const parent = player || tag === "player" ? playerMesh : group;
    if (it.mesh.parent !== parent) parent.add(it.mesh);
    it.mesh.visible = true;
    it.seen = frame;
  }
  function disposeDecal(it) {
    it.mesh.parent?.remove(it.mesh);
    it.mesh.geometry.dispose();
    it.mesh.material.dispose();
    it.own?.tex?.dispose();
  }

  const rides = new Map();
  const sink = {
    decal,
    /** ¿Queda fuera del cuadro de esta pasada una bola de `rM` metros parada en (x, y)? */
    away: (x, y, rM) => avatars.away(x / ppm, ground(x, y), y / ppm, rM),
    illuminateCrib,
    // la coronilla de una persona sin alto propio (el caminante): lo que mide con la cámara de ahora
    personTopM: () => ACTORS.person3d.topM * statureK(sink.vehicleReal),
    holidayRide(item, phase, slot, open, wheelchair) {
      const key = item.season + ":" + item.id;
      let ride = rides.get(key);
      if (ride?.width !== item.widthM) {
        if (ride) { group.remove(ride.group); ride.dispose(); }
        ride = createHolidayRide(renderer, materials, item);
        ride.width = item.widthM;
        rides.set(key, ride);
        group.add(ride.group);
      }
      ride.seen = frame;
      ride.group.visible = true;
      ride.group.position.set(item.x / ppm, ground(item.x, item.y), item.y / ppm);
      ride.group.rotation.y = -item.angle;
      ride.update(phase, slot, open, wheelchair);
    },
    /** `pixel`: la piel de cuadritos (`pixelSkin.js`), si ese lugar la lleva. */
    /** `still`: { kind, rM } de lo que se arma en el hilo aparte (`stills.js`); `ahead`: sólo irlo armando, todavía no se ve. Devuelve
     *  `false` mientras falta algo. */
    fixedRig(key, item, rigPpm, paint, { pixel = null, still = null, ahead = false } = {}) {
      const { x, y, angle } = item;
      const z = ground(x, y);
      const lightKey = key + ":lights";
      const cached = statics.get(key);
      const lights = statics.get(lightKey);
      if (cached?.item === item && cached.z === z) {
        if (ahead) return !cached.lod || cached.lod.ready;
        for (const it of [cached, lights]) if (it) { it.seen = frame; it.mesh.visible = true; }
        for (const put of cached.decals) put();      // los letreros se entregan cada cuadro
        return !cached.lod || cached.lod.ready;
      }
      const mats = pixel ? [materials.pixels(pixel).solid, materials.pixels(pixel).glow] : [materials.structures, materials.lenses];
      const made = still ? askStill(key, { ...still, x, y, angle, ppm: rigPpm, z, round: !!pixel }) : false;
      if (made === null) return false;      // se está armando
      if (made) {
        for (const it of [cached, lights]) if (it) dispose(it.mesh);
        statics.delete(lightKey);
        const put = ([kind, o]) => (kind === "text" ? () => rigText(o) : () => rigPanel(o));
        for (const [, o] of made.signs) if (o.log) { const { log } = o; o.paint = (g) => { for (const [k, a, v] of log) if (a) g[k](...a); else g[k] = v; }; }
        // vacía y a la espera: los sectores entran de a pocos (`feedStills`), que subirlos todos en un cuadro también se siente
        const mesh = new Group(); mesh.name = key; mesh.matrixAutoUpdate = false; group.add(mesh);
        statics.set(key, { mesh, sig: 0, seen: frame, item, z, held: true, later: !!still.later, decals: made.signs.map(put), lod: { sectors: made.sectors, mats, ready: false } });
        stats.built++;
        return false;
      }
      if (ahead) return;
      const faces = new Faces(), bulbs = new Faces(), decals = [];
      const keep = (fn) => (o) => { decals.push(() => fn(o)); fn(o); };
      const rig = meshRig(faces, x, y, angle, rigPpm, z, null, { emissive: bulbs, onText: keep(rigText), onPanel: keep(rigPanel), round: !!pixel });
      paint(rig, item);
      rig.flush();
      commit(key, faces, { stable: true, material: pixel ? materials.pixels(pixel).solid : materials.structures });
      commit(lightKey, bulbs, { stable: true, material: pixel ? materials.pixels(pixel).glow : materials.lenses });
      Object.assign(statics.get(key), { item, z, decals });
      if (bulbs.positions.length) shade(statics.get(lightKey).mesh, false);
    },
    /** LO QUIETO DESCANSA: una banca, un rótulo o un arco que salió igual al cuadro pasado no se vuelve a armar por un rato (`REST`); basta con decir que
     *  sigue ahí, y entregar otra vez sus letras y sus bombillos. Lo que trae piezas, humo o agua se pinta siempre. */
    rest(id, draw) {
      const was = resting.get(id), it = was && frame < was.until && tag !== "player" && statics.get(was.key);
      if (it) {
        it.seen = was.seen = frame; it.mesh.visible = true; keyCount.set(was.base, (keyCount.get(was.base) || 0) + 1);
        for (const put of was.signs) put();
        if (was.bulbs) { append(lenses, was.bulbs); lenses.sig = (Math.imul(lenses.sig, 31) + was.bulbs.sig) | 0; }
        return;
      }
      calm = null; stir = false; signs = []; const n = lenses.n, sig = lenses.sig; draw();
      if (calm && !stir) { let bulbs = null; if (lenses.n > n) { (bulbs = new Faces()).append(lenses.from(n)); bulbs.sig = lenses.sig ^ sig; } resting.set(id, { ...calm, signs, bulbs, seen: frame, until: frame + REST + id.length % 8 }); } else resting.delete(id);
      signs = null;
    },
    rig(x, y, rot, rigPpm, mode, shade, topM, { roll = 0, veil = null } = {}) {
      if (mode !== "cam") return nullRig(x, y, rot, rigPpm);
      const faces = spare.pop() || new Faces(), base = `r${Math.round(x * 4)},${Math.round(y * 4)},${Math.round(rot * 500)}`;
      const key = keyOf(base);
      used.push(faces);
      let done = false;
      const flush = () => {
        if (done) return;
        done = true;
        if (veil) collectVeil(veil, faces);
        else if (shade?.specular && tag !== "player") append(trafficFaces, faces);
        else calm = commit(key, faces) ? { base, key } : null;
      };
      pending.push(flush);
      return meshRig(faces, x, y, rot, rigPpm, ground(x, y), flush, { roll, emissive: lenses, onText: kept(rigText), onPanel: kept(rigPanel), onPuff: stirred(steam.add), onWater: stirred(flow.add),
        onPart: (name, F, paint, opts) => { stir = true; parts.add(name, x / ppm, ground(x, y), y / ppm, rot, F, paint, opts); } });
    },
    body(S, vars, veil) {
      if (!S || !S.tiers) return;
      seenBodies.add(S);
      let it = bodies.get(S);
      const want = veil ? "veil" : "plain";
      if (!it || it.kind !== want || it.vars !== vars) {
        if (it) { dispose(it.mesh); if (it.depth) dispose(it.depth); }
        const faces = new Faces();
        const municipal = S.x1 >= tunnelBounds.x0 && S.x0 <= tunnelBounds.x1 && S.y1 >= tunnelBounds.y0 && S.y0 <= tunnelBounds.y1;
        addBody(faces, S, municipal, vars);
        if (!faces.positions.length) { bodies.set(S, { kind: want, vars, mesh: new Mesh(), depth: null, seen: frame }); return; }
        const mesh = freeze(faces.mesh(veil ? materials.veiled : materials.structures));
        const depth = veil ? addVeilDepth(mesh) : null;
        for (const T of S.tiers) {
          if (T.capText && !T.shadowOnly) mesh.add(roofTextMesh(T, terrainZ(S.x, S.y), vars));
          if (T.decal?.roof && !T.shadowOnly) for (const d of roofDecalMeshes(T, terrainZ(S.x, S.y), vars)) mesh.add(d);
        }
        group.add(mesh);
        it = { kind: want, vars, mesh, depth, seen: frame };
        bodies.set(S, it);
        stats.built++;
      }
      it.seen = frame;
      it.mesh.visible = true;
      if (it.depth) it.depth.visible = true;
    },
    person(pe, look, facing) {
      // con la cámara a pie la gente baja a su estatura (`TUNING.gait.scale` del paquete), como el vehículo
      const k = statureK(sink.vehicleReal);
      personMesh(tag === "player" ? playerFaces : dyn, k === 1 ? pe : { ...pe, scale: (pe.scale || 1) * k }, look || {},
        facing, ground(pe.x, pe.y), ppm);
    },
    /**
     * UNA PERSONA DE TSURU (`three/avatars.js`): `owner` la identifica entre cuadros, `profile` es su perfil v2 y
     * `o` = { x, y (píxeles del mundo), facing, baseM, gait, seated }. Devuelve false si su modelo todavía se
     * está tallando: quien la pide dibuja otra cosa ese cuadro.
     */
    avatar(owner, profile, o) {
      // el chofer va con el vehículo del jugador: en primera persona se esconde con él (`setPlayerVisible`)
      if (tag === "player") playerPeople.add(owner);
      return avatars.draw(owner, profile, {
        // `baseAt`: el punto cuyo suelo es la base (el pesebre: su tarima se mide desde el centro del conjunto)
        X: o.x / ppm, Z: o.y / ppm, Y: ground(...(o.baseAt || [o.x, o.y])) + (o.baseM || 0), facing: o.facing || 0, basis: o.basis, visible: o.visible,
        // `heightM` exacto lo trae quien ya sabe su tamaño (el chofer, del tamaño de su vehículo)
        heightM: o.heightM ?? ACTORS.person3d.topM * statureK(sink.vehicleReal) * (o.scale || 1), gait: o.gait, seated: o.seated, rider: o.rider,
        arms: o.arms, jump: o.jump, ph: o.ph, chair: o.chair, rod: o.rod, roll: o.roll, helmet: o.helmet,
        steps: o.steps, waving: o.waving, play: o.play, adjustPose: o.play || o.waving || o.steps || o.arms === "wave" || o.arms === "greet" || o.rider?.armLift != null ? gesturePose : undefined,
        reach: o.reach, held: o.held, bite: o.bite, feet: o.feet, lying: o.lying, headroomM: o.headroomM,
        seatY: o.seatM != null ? ground(...(o.baseAt || [o.x, o.y])) + o.seatM : null, dress: o.dress, chairOnly: o.chairOnly,
        towel: o.towel ? { ink: o.towel, y: ground(o.x, o.y) } : null,
      });
    },
    /** Alguien de una gradería (`three/crowd.js`): una lámina con su modelo horneado, a `z` metros sobre el suelo de `baseAt`. */
    spectator(p) {
      crowd.add({ ...p, X: p.x / ppm, Z: p.y / ppm, Y: ground(...p.baseAt) + p.z, heightM: ACTORS.person3d.topM * statureK(sink.vehicleReal) });
    },
    /** Lo que se entregue hasta el próximo `mark(null)` es del jugador. */
    mark(t) {
      if (t === "player" || (t === null && tag === "player")) for (const flush of pending) flush();
      tag = t;
    },
    /** El remolino de giro (`systemShapes.js → turnWindArcs`): cada arco, una cinta horizontal a la altura del cubo
     *  de las ruedas, del ancho del trazo del lienzo; `scale` lo achica con el vehículo en sus proporciones reales. */
    swirl({ x, y, arcs, width, color, ccw, scale = 1 }) {
      const X = x / ppm, Z = y / ppm, h = ground(x, y) + SWIRL_HM * scale, w = Math.max(0.08, width / ppm * scale) / 2;
      const ink = `rgb(${color})`;
      for (const arc of arcs) {
        let span = arc.a1 - arc.a0;
        if (ccw && span > 0) span -= Math.PI * 2;
        if (!ccw && span < 0) span += Math.PI * 2;
        const r = arc.r / ppm * scale, n = Math.max(3, Math.ceil(Math.abs(span) / 0.12));
        const at = (k, rr) => { const a = arc.a0 + span * k / n; return [X + Math.cos(a) * rr, h, Z + Math.sin(a) * rr]; };
        for (let k = 0; k < n; k++) fxFaces.quad(at(k, r - w), at(k + 1, r - w), at(k + 1, r + w), at(k, r + w), ink);
      }
    },
    /** Un haz de luz (`beams.js`): `a` y `b` en [x, y (px del mundo), metros sobre el suelo de `at`]. */
    beam({ at, a, b, r0, r1, ink, k, ...o }) {
      const z = ground(...at), W3 = (p) => [p[0] / ppm, z + p[2], p[1] / ppm];
      beams.add(W3(a), W3(b), r0, r1, ink, k, o);
    },
    /** La flecha del penal (`pullArrow.js`): `x, y` en px del mundo; lo demás, como lo pide ella. */
    pullArrow({ x, y, ...rest }) { arrow.draw({ x: x / ppm, z: y / ppm, h: ground(x, y) + 0.03, ...rest }); },
    // UN ÁRBOL O UN FAROL QUE NO CAMBIÓ NO SE VUELVE A ARMAR. Antes se armaba la malla entera en cada pasada sólo
    // para comparar su firma con la guardada; ahora se compara primero la RECETA (lo que el pintor entregó) y, si es
    // la misma, se reusa la malla sin tocar un triángulo. Las lentes de cada uno se guardan aparte y se suman.
    tree(t) {
      const key = keyOf(`t${Math.round(t.x * 4)},${Math.round(t.y * 4)}`);
      const baseZ = ground(t.x, t.y);
      const recipe = treeRecipe(t, baseZ), it = statics.get(key);
      // las luces de un árbol cambian de color sin volver a buscarles lugar en la copa
      const strung = t.decorations && treeLenses.get(t.decorations);
      if (strung && strung.inks !== t.decorations.lights) recolorTreeLights(strung.bulbs, strung.inks = t.decorations.lights);
      if (it && it.recipe === recipe) {
        it.seen = frame; it.mesh.visible = true;
        if (it.bulbs) { append(lenses, it.bulbs); lenses.sig = (Math.imul(lenses.sig, 31) + it.bulbs.sig) | 0; }
        return;
      }
      const faces = new Faces();
      treeMesh(faces, t, baseZ);
      let bulbs = null;
      if (t.decorations) {
        let cached = treeLenses.get(t.decorations);
        if (cached?.treeSig !== faces.sig) {
          cached = { treeSig: faces.sig, bulbs: new Faces(), inks: t.decorations.lights };
          treeLightsMesh(faces, cached.bulbs, t, baseZ);
          treeLenses.set(t.decorations, cached);
        }
        bulbs = cached.bulbs;
        append(lenses, bulbs);
        lenses.sig = (Math.imul(lenses.sig, 31) + bulbs.sig) | 0;
      }
      commit(key, faces, { stable: true, material: materials.pixels("flora").solid });
      const entry = statics.get(key);
      if (entry) Object.assign(entry, { recipe, bulbs });
    },
    lamp(l) {
      const key = keyOf(`l${Math.round(l.x * 4)},${Math.round(l.y * 4)}${l.unlit ? ":off" : ""}`);
      const baseZ = ground(l.x, l.y), recipe = lampRecipe(l, baseZ), it = statics.get(key);
      if (it && it.recipe === recipe) {
        it.seen = frame; it.mesh.visible = true;
        if (it.bulbs) { append(lenses, it.bulbs); lenses.sig = (Math.imul(lenses.sig, 31) + it.bulbs.sig) | 0; }
        return;
      }
      const faces = new Faces(), bulbs = new Faces();
      if (l.tower) {
        const R = meshRig(faces, l.x, l.y, l.ang, ppm, baseZ, null, { emissive: bulbs });
        towerForm(R, l.tower, l.place, { baseM: l.baseM, lit: l.lit });
        R.flush();
      } else if (l.street) {
        const R = meshRig(faces, l.x, l.y, l.ang, ppm, baseZ, null, { emissive: bulbs });
        streetLampForm(R, l.street.M, l);
        R.flush();
      } else lampMesh(faces, bulbs, l, baseZ, ppm);
      append(lenses, bulbs);
      lenses.sig = (Math.imul(lenses.sig, 31) + bulbs.sig) | 0;
      commit(key, faces, { stable: true });
      const entry = statics.get(key);
      if (entry) Object.assign(entry, { recipe, bulbs: bulbs.n ? bulbs : null });
      // EL FAROL NO TIRA SOMBRA: su foco sale de debajo de su cabeza (`lights3d.js`) y la carcasa le tapaba toda la luz
      // —un cuadrado de sombra bajo cada farol—. Con la cámara libre se pierde la sombra de sol del poste, que es poca
      if (entry) shade(entry.mesh, false);
    },
  };

  const liveBodies = new Set();   // los cuerpos con malla, para esconder los que no se entregaron
  function begin() {
    frame++;
    if (cribLights) for (const light of cribLights) light.visible = false;
    keyCount.clear();
    pending.length = 0;
    seenBodies.clear();
    // los búferes de la pasada se VACÍAN, no se rehacen: su memoria sigue para el cuadro siguiente
    dyn.reset();
    trafficFaces.reset();
    playerFaces.reset();
    fxFaces.reset();
    arrow.hide();
    beams.begin(); steam.begin(); flow.begin();
    parts.begin();
    lenses.reset();
    tag = null;
    avatars.begin();
    crowd.begin();
  }
  const upload = uploadDynamic;
  // CADA SECTOR DE LA ISLA, CON EL NIVEL QUE LE TOCA POR SU DISTANCIA AL OJO (`view3d.stills.lod`). El que falta se arma cuando hay
  // campo en el cuadro, y mientras tanto sigue el que estaba: primero lo más liviano de todos, y después de cerca a lejos.
  const LOD = STILLS.lod, FAR = LOD.cells.length, eye = new Vector3();
  const outside = ([x0, y0, z0, x1, y1, z1]) => Math.hypot(Math.max(x0 - eye.x, 0, eye.x - x1), Math.max(y0 - eye.y, 0, eye.y - y1), Math.max(z0 - eye.z, 0, eye.z - z1));
  function levelFor(m, now) {
    const k = tuning.quality().lodK ?? 1; let l = 0;
    // para bajar de detalle hay que irse un poco más lejos (`holdK`)
    while (l < FAR && m > LOD.farM[l] * k * (now <= l ? LOD.holdK : 1)) l++;
    return l;
  }
  function raise(it, S, level) {
    const g = new Group(); g.matrixAutoUpdate = false;
    S.levels[level].forEach((chunks, m) => { for (const c of chunks) { const mesh = chunkMesh(c, it.lod.mats[m]); mesh.castShadow = m === 0; mesh.receiveShadow = true; g.add(mesh); } });
    it.mesh.add(g); return g;
  }
  function feedStills() {
    let left = 0, room = hurried() || stillsKept() ? STILLS.hurryChunks : STILLS.chunksPerFrame; const wait = [];
    for (const it of statics.values()) {
      if (!it.lod) continue;
      for (const S of it.lod.sectors) {
        S.up ??= []; const m = outside(S.box), want = levelFor(m, S.now);
        if (S.now === undefined) wait.push([m - 1e6, it, S, FAR]);
        if (want !== (S.now ?? FAR)) wait.push([m, it, S, want]);
      }
    }
    wait.sort((a, b) => a[0] - b[0]);
    for (const [, it, S, level] of wait) {
      if (!S.up[level]) { if (room <= 0) { if (!it.later) left++; continue; } S.up[level] = raise(it, S, level); room -= Math.max(1, S.levels[level].flat().length); }
      if (S.now !== undefined) S.up[S.now].visible = false;
      S.up[S.now = level].visible = true;
    }
    for (const it of statics.values()) if (it.lod) it.lod.ready = it.lod.sectors.every((S) => S.now !== undefined);
    setPutting(left);
  }
  // lo del hilo aparte no se suelta al perderse de vista, sólo al irse lejos (y en los menús, ni así: `stills.js → keepStills`)
  const gone = (it) => (it.held ? !stillsKept() && Math.hypot(gameState.p.x - it.item.x, gameState.p.y - it.item.y) / ppm > STILLS.keepM : frame - it.seen > KEEP_FRAMES);
  function end() {
    // un aparejo que el pintor no vació con `flush()` se entrega igual
    for (const flush of pending) flush();
    pending.length = 0;
    for (const f of used) if (spare.length < 160) spare.push(f.reset());
    used.length = 0;
    for (const [id, q] of resting) if (frame - q.seen > KEEP_FRAMES) resting.delete(id);
    parts.end(); feedStills();
    for (const [key, ride] of rides) {
      if (ride.seen === frame) continue;
      ride.group.visible = false;
      if (frame - ride.seen > KEEP_FRAMES) {
        group.remove(ride.group);
        ride.dispose();
        rides.delete(key);
      }
    }
    for (const [key, it] of statics) {
      if (it.seen === frame) continue;
      it.mesh.visible = false;
      if (gone(it)) { dispose(it.mesh); statics.delete(key); }
    }
    for (const [key, c] of candidates) if (frame - c.frame > 2) candidates.delete(key);
    // una calcomanía que no se entregó en esta pasada no está: el pedido se entregó, el carro se fue
    for (const [owner, it] of decals) {
      if (it.seen === frame) continue;
      it.mesh.visible = false;
      if (frame - it.seen > KEEP_FRAMES) { disposeDecal(it); decals.delete(owner); }
    }
    // los cuerpos: visibles sólo si se entregaron en esta pasada
    for (const S of seenBodies) liveBodies.add(S);
    for (const S of liveBodies) {
      const it = bodies.get(S);
      if (!it) { liveBodies.delete(S); continue; }
      const on = seenBodies.has(S);
      it.mesh.visible = on;
      if (it.depth) it.depth.visible = on;
      if (!on && frame - it.seen > KEEP_FRAMES) {
        dispose(it.mesh); if (it.depth) dispose(it.depth);
        bodies.delete(S); liveBodies.delete(S);
      }
    }
    // el búfer dinámico y el del jugador, de una vez
    upload(dynMesh, dyn);
    upload(trafficMesh, trafficFaces);
    upload(playerMesh, playerFaces);
    upload(fxMesh, fxFaces);
    beams.end(); steam.end();
    if (lensSig !== lenses.sig) {
      upload(lensMesh, lenses);
      lensSig = lenses.sig;
    }
    for (const [id, entry] of rigVeils) {
      const active = entry.frame === frame;
      entry.mesh.visible = entry.depth.visible = active;
      if (active) {
        upload(entry.mesh, entry.faces);
        entry.depth.geometry = entry.mesh.geometry;
      } else if (frame - entry.frame > KEEP_FRAMES) {
        group.remove(entry.depth);
        dispose(entry.mesh);
        entry.mesh.material.dispose();
        rigVeils.delete(id);
      }
    }
    stats.statics = statics.size;
    stats.bodies = liveBodies.size;
    stats.dynamicTris = (dyn.positions.length + trafficFaces.positions.length) / 9;
    avatars.end();
    stats.avatars = avatars.stats.people;
  }

  const setPlayerVisible = (on) => {
    playerMesh.visible = !!on;
    for (const owner of playerPeople) avatars.visible(owner, on);
  };
  // el vehículo del jugador escalado `k` alrededor de su punto `P` (metros de three): v' = P + k·(v − P)
  const setPlayerScale = (k, P) => {
    playerMesh.scale.setScalar(k);
    playerMesh.position.set(P[0] * (1 - k), P[1] * (1 - k), P[2] * (1 - k));
  };
  function reflectRides(scene, camera, photo) {
    stats.mirrorViews = 0;
    for (const ride of rides.values()) {
      if (ride.group.visible) stats.mirrorViews += ride.reflect(scene, camera, photo);
    }
  }
  /** Desde dónde se va a mirar esta pasada: a quien queda lejos del cuadro no hace falta moverle los huesos. Con un espejo a la vista, sí. */
  const lookFrom = (camera) => { eye.copy(camera.position); avatars.lookFrom(stats.mirrorViews ? null : camera); };
  return { people: avatars.group, lookFrom, faceCrowd: (camera) => crowd.face(camera), group, sink, begin, end, stats, setPlayerVisible, setPlayerScale, reflectRides };
}
