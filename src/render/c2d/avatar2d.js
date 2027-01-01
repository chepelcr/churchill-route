// src/render/c2d/avatar2d.js — LA GENTE DE TSURU EN EL LIENZO 2D.
//
// Cada persona del mundo 2D es la MISMA de la capa 3D: su modelo en vóxeles (`avatar/index.js`), posado con el
// mismo paso (`avatar/index.js`) y rasterizado en la CPU (`avatar/bake2d.js`) por una cámara que la mira desde
// arriba en ángulo: se le ve la coronilla y el cuerpo, con volumen. De pie en la pantalla, corrida de lado y
// alargada o acortada con el pinhole del juego. Todo lo afina `avatars.json → sprite2d`.
//
// Cada cuadro horneado (persona × dirección × cuadro del paso) se hace UNA vez y se guarda; hornear cuesta medio
// milisegundo, así que hay un presupuesto de tiempo por cuadro de juego (`bakeMs`). Mientras su modelo se talla
// (en el Worker) o su cuadro espera turno, la persona es su sprite plano de Tsuru, que también se compone una vez
// y con presupuesto (`perFrame`). Quien va en silla de ruedas se hornea sentada
// en su silla (`avatar/index.js`, la misma de 3D), con las manos en el aro y las ruedas girando al rodar.
//
// Cada sprite se pone con su matriz compuesta con la de la cámara (`setTransform`) y la base se repone al
// final: nunca `save/translate/restore` por sprite (CLAUDE.md, «NINGÚN SPRITE SE PONE CON save/translate/restore»).
import { fanPose } from "../../game/fans.js";
import { gesturePose, WAVE_RATE } from "../../avatar/gestures.js";
import FOOTBALL from "../../content/football.json" with { type: "json" };
import AVATARS from "../../assets/avatars.json" with { type: "json" };
import {
  TUNING, FRAMES, avatarKey, composeAvatar, crownRows, poseFor, statureOf, modelFor, rigOf, advanceGait,
  gaitPose, newGait, isDance, reachArms, holdCells, costumePieces, costumeReach, robedBody, chairFit, chairPieces,
  pushCycle, restPose, seatInChair,
} from "../../avatar/index.js";
import { bakeSprite, helmetMesh, hex } from "../../avatar/bake2d.js";

const S2 = AVATARS.sprite2d;
const SWIM_FRAMES = 4, FAN_FRAMES = FOOTBALL.stands.spriteFrames;
const isFan = (arms) => arms?.startsWith?.("fan:");
const TAU = Math.PI * 2;
const ELEV = (S2.elevDeg * Math.PI) / 180;

const flat = new Map();           // el sprite plano de Tsuru: clave → { canvas, w, h, ax, ay, px }
const baked = new Map();          // el horneado: clave → { canvas, w, h, ax, ay, px }
const keys = new WeakMap();       // perfil → su clave (`avatarKey` es un JSON: una vez por perfil, no por cuadro)
const motion = new WeakMap();     // dueño → { x, y, tick, moving }
const poses = new WeakMap();      // modelo tallado → { clave de pose → pose }
let budget = S2.perFrame, spent = 0, tick = 0;

/** Al empezar cada cuadro del lienzo: los presupuestos de sprites nuevos vuelven a estar enteros. */
export function beginAvatarSprites() { budget = S2.perFrame; spent = 0; tick++; }

function makeCanvas(w, h) {
  if (typeof OffscreenCanvas !== "undefined") return new OffscreenCanvas(w, h);
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  return c;
}

function toCanvas(w, h, data) {
  const canvas = makeCanvas(w, h);
  canvas.getContext("2d").putImageData(new ImageData(data, w, h), 0, 0);
  return canvas;
}

function keyOf(profile) {
  let k = keys.get(profile);
  if (!k) { k = avatarKey(profile); keys.set(profile, k); }
  return k;
}

function remember(map, key, s, cap) {
  map.set(key, s);
  if (map.size > cap) map.delete(map.keys().next().value);
  return s;
}

const rgb = new Map();
function rgbOf(h) {
  let v = rgb.get(h);
  if (!v) { v = hex(h); rgb.set(h, v); }
  return v;
}

/** El sprite plano de Tsuru, del caché o recién compuesto; null si este cuadro de juego ya no alcanza. */
export function spriteFrame(profile, pose, act, frame, direction, force = false) {
  const key = `${keyOf(profile)}|${pose}|${act}|${frame}|${direction}`;
  let s = flat.get(key);
  if (s) { flat.delete(key); flat.set(key, s); return s; }
  if (budget <= 0 && !force) return null;
  budget--;
  const sp = composeAvatar(profile, { direction, pose, motion: act, frame });
  const w = sp.width, h = sp.height, data = new Uint8ClampedArray(w * h * 4);
  for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) {
    const ink = sp.cells[r][c];
    if (!ink) continue;
    const v = rgbOf(ink), i = (r * w + c) * 4;
    data[i] = v[0]; data[i + 1] = v[1]; data[i + 2] = v[2]; data[i + 3] = 255;
  }
  return remember(flat, key, { canvas: toCanvas(w, h, data), w, h, ax: sp.anchorX, ay: sp.anchorY, px: 1 }, S2.cache);
}

/**
 * La pose de un modelo tallado: quieta, sentada, con los brazos de su papel, o el cuadro `k` del paso; acostada
 * (`lying`: la cadera media vuelta de cuarto, boca arriba) y con las manos en un punto (`reach`, en celdas).
 */
function poseOf(carved, act, k, seated, arms, lying = false, reach = null) {
  let mine = poses.get(carved);
  if (!mine) { mine = new Map(); poses.set(carved, mine); }
  const key = `${act}|${k}|${seated || 0}|${arms || ""}|${lying || 0}|${reach ? JSON.stringify(reach) : ""}`;
  let pose = mine.get(key);
  if (pose) return pose;
  const rig = { ...rigOf(carved), cellM: TUNING.gait.scale.walkTopM / crownRows() };
  const gait = newGait();
  if (act === "walk") {
    // el paso ya andando a la velocidad de caminar, y su fase en el medio del cuadro `k`
    for (let i = 0; i < 120; i++) advanceGait(gait, S2.walkMS / 60, 1 / 60, rig.hip * rig.cellM);
    gait.phase = (k + 0.5) / S2.walkFrames;
  }
  // el crol en `SWIM_FRAMES` cuadros: el reloj de la brazada en el medio del cuadro `k` (`gait.js → armsPose`)
  if (arms === "swim") gait.t = ((k + 0.5) / SWIM_FRAMES) * TAU / 3.2;
  pose = gaitPose(gait, rig, restPose(), { seated, arms, ph: isDance(arms) ? ((k + 0.5) / S2.danceFrames) * TAU : 0 });
  if (arms === "wave") gesturePose(pose, { arms, ph: k * TAU / S2.danceFrames / WAVE_RATE });
  if (arms === "ride") gesturePose(pose, { rider: { seated: 1, armLift: k / 4 } });
  // EN LA GRADA (`game/fans.js`): el gesto que tenga, en su escalón o de pie
  if (isFan(arms)) pose = fanPose(rig, carved.joints, arms.slice(4), (k + 0.5) / FAN_FRAMES);
  if (reach) reachArms(pose, carved.joints, reach);
  // acostada: la cadera (hueso 0) un cuarto de vuelta alrededor de su derecha — boca arriba la cara al cielo,
  // boca abajo (`"down"`, quien nada) la cara al agua y la cabeza hacia adelante
  if (lying) pose.rot[2] += lying === "down" ? -Math.PI / 2 : Math.PI / 2;
  mine.set(key, pose);
  return pose;
}

/**
 * El cuadro horneado (volumen y perspectiva), del caché o recién hecho; null si no hay modelo o tiempo. `top`:
 * visto desde arriba a plomo, con lo de adelante hacia arriba del sprite (quien va en un vehículo, quien está
 * acostada, quien nada); si no, desde arriba en ángulo, en la dirección `dir` de `sprite2d.dirs`.
 */
function bakedFrame(profile, dir, act, k, seated, arms, helmet, force, top = false, lying = false, reach = null, cut = -Infinity, dress = null, chair = null) {
  const key = `${keyOf(profile)}|${top ? "top" : dir}|${act}|${k}|${seated || 0}|${arms || ""}|${helmet || ""}|${lying || 0}|${reach ? JSON.stringify(reach) : ""}|${cut}|${dress?.key || ""}|${chair ? chair.model + chair.color : ""}`;
  let s = baked.get(key);
  if (s) { baked.delete(key); baked.set(key, s); return s; }
  const carved = modelFor(profile);
  if (!carved || (spent >= S2.bakeMs && !force)) return null;
  const t0 = performance.now();
  // EL TRAJE (el pesebre): sus piezas cuelgan de los huesos y las manos van adonde él dice (`avatar/index.js`)
  const extras = dress ? costumePieces(carved, dress.look, dress.inks)
    : helmet ? [{ bone: "head", mesh: helmetMesh(TUNING.helmet3d.radiusCells, TUNING.helmet3d.liftCells, rgbOf(helmet)) }] : null;
  let pose = poseOf(carved, chair ? "idle" : act, chair ? 0 : k, seated || !!chair, arms, lying, dress ? costumeReach(carved, dress.look) : reach);
  const model = dress ? robedBody(carved, dress.look) : carved;
  let parts = extras;
  if (chair) {
    // EN SU SILLA DE RUEDAS (`avatar/index.js`, la misma de 3D): sentada en ella, con las manos en el aro de
    // empuje; rodando, el cuadro `k` es la fase del empujón y las ruedas giran lo que avanzó
    pose = { rot: Float32Array.from(pose.rot), root: [...pose.root], scale: pose.scale ? Float32Array.from(pose.scale) : undefined, offset: { ...pose.offset }, fit: { ...pose.fit } };
    const fit = chairFit(carved, chair), travel = act === "roll" ? (pushCycle(fit) * (k + 0.5)) / S2.walkFrames : 0;
    seatInChair(carved, chair, pose, travel, !arms);
    parts = [...(extras || []), ...chairPieces(carved, chair, pose, -travel / fit.r)];
  }
  const b = top ? bakeSprite(model, pose, Math.PI, Math.PI / 2, S2.cellPx, parts, cut)
    : bakeSprite(model, pose, (dir * TAU) / S2.dirs, ELEV, S2.cellPx, parts, cut);
  spent += performance.now() - t0;
  return remember(baked, key, { canvas: toCanvas(b.width, b.height, b.data), w: b.width, h: b.height, ax: b.ax, ay: b.ay, px: S2.cellPx }, S2.bakeCache);
}

// De frente se le ven las piernas colgando; de espaldas las tapa su propio escalón
const benchCut = (seated, alpha) => (seated === "bench" && Math.cos(alpha) < 0.35 ? 0 : -Infinity);

/** El modelo de una persona de la gradería, horneado del lado `alpha` y con la inclinación `elev` (`three/crowd.js`);
 *  null mientras se talla. No se guarda aquí: vive en el atlas de quien lo pide. */
export function bakeCrowdFrame(profile, alpha, elev, px, seated, arms) {
  const carved = modelFor(profile);
  if (!carved) return null;
  const b = bakeSprite(carved, poseOf(carved, "idle", 0, seated, arms), alpha, elev, px, null, benchCut(seated, alpha));
  return { canvas: toCanvas(b.width, b.height, b.data), w: b.width, h: b.height, ax: b.ax, ay: b.ay };
}

/** ¿Se movió desde el cuadro anterior? Una vez por cuadro y dueño, aunque la pinten dos veces. */
function movingOf(owner, x, y) {
  let m = motion.get(owner);
  if (!m) { motion.set(owner, { x, y, tick, moving: false }); return false; }
  if (m.tick !== tick) { m.moving = Math.hypot(x - m.x, y - m.y) > 0.01; m.x = x; m.y = y; m.tick = tick; }
  return m.moving;
}

const seats = new WeakMap();
/**
 * EL ASIENTO EN LA POSE SENTADA DE TSURU: cuántas filas hay de la planta de los pies (el ancla del sprite) a la
 * base de la cadera. Con eso quien sienta a alguien en un asiento a z metros pone sus pies en z − filas·celda.
 */
export function seatRowsOf(profile) {
  let n = seats.get(profile);
  if (n === undefined) {
    const sp = composeAvatar(profile, { direction: "front", pose: "sit", motion: "idle", frame: 0, parts: true });
    let last = -1;
    sp.parts.layers.hips?.forEach((row, r) => { if (row.some(Boolean)) last = r; });
    n = last < 0 ? 0 : Math.max(0, sp.anchorY - (last + 1));
    seats.set(profile, n);
  }
  return n;
}

/** EL CASCO sobre el sprite plano, en sus celdas: un casquete sobre el pelo, fila por fila, con su borde. */
function paintHelmet(g, sp, ink, rim) {
  const top = sp.ay - Math.floor(crownRows()) - 2 + Math.floor(TUNING.voxel.neckCells), cx = sp.ax, R = 9, rows = 9;
  for (let r = 0; r < rows; r++) {
    const dy = (rows - 0.5 - r) / R, w = Math.round(R * Math.sqrt(Math.max(0, 1 - dy * dy)));
    g.fillStyle = r === rows - 1 ? rim : ink;
    g.fillRect(cx - w, top + r, 2 * w, 1);
  }
}

const unit = (x, y) => { const n = Math.hypot(x, y) || 1; return [x / n, y / n]; };
const TSURU_DIRS = ["front", "right", "back", "left"];

/**
 * Pinta a `profile` parado en (x, y) del mundo sobre `g`, que tiene la cámara puesta. `o`:
 *   facing   hacia dónde mira, en radianes del mundo
 *   lean     (m) → [dx, dy]: cuánto corre el pinhole de quien llama lo que está a m metros de altura
 *   floorZ   la altura del piso bajo sus pies (una tarima, un andén)
 *   heightM  su coronilla en metros (la persona de estatura media: `voxel.js → crownRows`)
 *   cellM    metros por celda, si quien llama ya sabe su tamaño (el chofer, del de su vehículo) en vez de `heightM`
 *   ppm      píxeles del mundo por metro
 *   ph       su fase, la que avanza al caminar: elige el cuadro del paso
 *   owner    para saber si se movió desde el cuadro anterior; `moving` lo dice directo si se sabe
 *   seated   sentada (en la oficina, de chofer); `arms` lo que hace con los brazos (`gait.js → armsPose`)
 *   helmet   la tinta de un casco (`helmetRim`, la de su borde en el sprite plano)
 *   force    hornear o componer aunque se haya acabado el presupuesto del cuadro (tu chofer: no parpadea)
 *   dress    un traje { key, look, inks } (`avatar/index.js`): sus piezas y adónde van las manos
 *   view     "top": vista desde arriba a plomo, girada con su `facing` (quien va en un vehículo, en un bote)
 *   lying    acostada boca arriba (en su toalla), desde arriba; `reach` sus manos en un punto, en metros de su
 *            marco (adelante, arriba, a su derecha); `cutM` lo que está bajo esa altura no se ve (quien nada);
 *            `midZ` la altura que corre el pinhole a la vista desde arriba
 * Devuelve false si todavía no hay con qué dibujarla (quien llama dibuja otra cosa este cuadro).
 */
export function paintAvatarSprite(g, profile, o) {
  if (o.arms === "greet") o = { ...o, arms: "wave" };   // horneado, el saludo es sólo su vaivén
  if (o.arms?.startsWith("cumbia")) o = { ...o, arms: "groove", ph: o.ph * 8 };   // desde arriba no se ven los pies: el vaivén al mismo compás
  const moving = o.moving ?? (o.owner && typeof o.owner === "object" ? movingOf(o.owner, o.x, o.y) : false);
  const pose = poseFor(profile, o.seated ? "sit" : "stand"), seated = pose === "sit" && (o.seated || true);
  // en su silla de ruedas, si quien llama no dice otra cosa (`o.chair`: null, sin silla); rodando, «roll»
  const chair = o.chair !== undefined ? o.chair : profile.wheelchair?.enabled ? profile.wheelchair : null;
  const act = moving && !seated ? "walk" : moving && chair ? "roll" : "idle";
  const turns = (o.ph || 0) * (o.arms === "wave" ? WAVE_RATE : 1) / TAU;
  if (o.view === "top" || o.lying) return paintTop(g, profile, o, seated, act, turns);

  // LOS EJES DE LA PANTALLA EN EL MUNDO: la inversa de la parte lineal de la cámara (gira en El Cocal)
  const base = g.getTransform();
  const up = unit(base.c, -base.a), side = unit(base.d, -base.b);
  const cellM = (o.cellM ?? o.heightM / crownRows()) * statureOf(profile), cellPx = cellM * o.ppm;

  // HACIA DÓNDE MIRA RESPECTO DE QUIEN LA VE: el acimut de la cámara en su marco (0 = de frente, π/2 = su derecha)
  const fx = Math.cos(o.facing), fy = Math.sin(o.facing);
  const vx = -up[0], vy = -up[1]; // de ella hacia quien la ve: hacia abajo de la pantalla
  const alpha = Math.atan2(vx * -fy + vy * fx, vx * fx + vy * fy);

  // EL HORNEADO, con volumen; si no, el sprite plano de Tsuru
  let sp = null;
  {
    const dir = ((Math.round((alpha / TAU) * S2.dirs) % S2.dirs) + S2.dirs) % S2.dirs;
    const fan = isFan(o.arms), D = fan ? FAN_FRAMES : S2.danceFrames;
    const frames = act !== "idle" ? S2.walkFrames : fan || isDance(o.arms) || o.arms === "wave" ? D : 1;
    // Cinco alturas reutilizables. El caché no crece con cada giro de la atracción.
    const k = o.arms === "ride" ? Math.round(4 * (o.ph || 0)) : ((Math.floor(turns * frames) % frames) + frames) % frames;
    const reach = o.reach && gripCells(o.reach, (o.heightM / crownRows()) * statureOf(profile));
    sp = bakedFrame(profile, dir, act, k, seated, o.arms, o.helmet, o.force, false, false, reach, benchCut(seated, (dir * TAU) / S2.dirs), o.dress, chair);
    // mientras se hornea su gesto se queda en el de descanso, no en el sprite plano
    if (!sp && fan) sp = bakedFrame(profile, dir, act, 0, "bench", "fan:rest", o.helmet, true, false, false, null, benchCut("bench", (dir * TAU) / S2.dirs), o.dress, chair);
  }
  let flatHelmet = false;
  if (!sp) {
    const q = ((Math.round((alpha / TAU) * 4) % 4) + 4) % 4, flat = act === "roll" ? "walk" : act; // Tsuru gira sus ruedas al «caminar»
    const frame = ((Math.floor(flat === "walk" ? turns * FRAMES.walk : turns * 2) % FRAMES[flat]) + FRAMES[flat]) % FRAMES[flat];
    sp = spriteFrame(profile, pose, flat, frame, TSURU_DIRS[q], !!o.force);
    if (!sp) return false;
    flatHelmet = !!o.helmet;
  }

  // DE PIE EN LA PANTALLA, corrida de lado con el pinhole y alargada o acortada con lo que la empuja
  const L1 = o.lean(1), u = cellPx / sp.px;
  const lu = (L1[0] * up[0] + L1[1] * up[1]) * cellM, ls = (L1[0] * side[0] + L1[1] * side[1]) * cellM;
  const rowLen = u * Math.max(S2.minK, 1 + (lu / cellPx) * S2.leanUpK), rowShear = u * (ls / cellPx) * S2.leanK;

  // (c, r) del sprite → mundo: los pies + side·(c − ax) + (up·alto + side·corrimiento)·(ay − r)
  const lf = o.lean(o.floorZ || 0), Fx = o.x + lf[0], Fy = o.y + lf[1];
  const Ax = side[0] * u, Ay = side[1] * u;
  const Bx = -(up[0] * rowLen + side[0] * rowShear), By = -(up[1] * rowLen + side[1] * rowShear);
  const Ox = Fx - Ax * sp.ax - Bx * sp.ay, Oy = Fy - Ay * sp.ax - By * sp.ay;
  g.setTransform(
    base.a * Ax + base.c * Ay, base.b * Ax + base.d * Ay,
    base.a * Bx + base.c * By, base.b * Bx + base.d * By,
    base.a * Ox + base.c * Oy + base.e, base.b * Ox + base.d * Oy + base.f);
  const smooth = Math.hypot(base.a, base.b) * u < S2.crispPx, was = g.imageSmoothingEnabled;
  if (was !== smooth) g.imageSmoothingEnabled = smooth;
  g.drawImage(sp.canvas, 0, 0);
  if (flatHelmet) paintHelmet(g, sp, o.helmet, o.helmetRim || o.helmet);
  if (was !== smooth) g.imageSmoothingEnabled = was;
  g.setTransform(base);
  return true;
}

function gripCells(reach, cellM) {
  const cells = (v) => Math.round((v / cellM) * 2) / 2;
  return { R: reach.R?.map(cells), L: reach.L?.map(cells), hold: reach.hold && holdCells(reach.hold, cellM) };
}

/**
 * DESDE ARRIBA A PLOMO: quien va sentada en un vehículo o en un bote, quien está acostada, quien nada. Se ve
 * como la ve la cámara del juego cuando está debajo de ella: la coronilla, los hombros, los brazos al manubrio.
 * El sprite gira con su `facing` (lo de adelante hacia arriba del sprite) y se corre con el pinhole a `midZ`.
 */
function paintTop(g, profile, o, seated, act, turns) {
  const base = g.getTransform();
  const cellM = (o.cellM ?? o.heightM / crownRows()) * statureOf(profile), cellPx = cellM * o.ppm;
  const reach = o.reach && gripCells(o.reach, cellM);
  const swim = o.arms === "swim";
  const k = swim ? ((Math.floor(turns * SWIM_FRAMES) % SWIM_FRAMES) + SWIM_FRAMES) % SWIM_FRAMES : 0;
  const cut = o.cutM === undefined ? -Infinity : Math.round(o.cutM / cellM);
  const sp = bakedFrame(profile, 0, "idle", k, seated, o.arms, o.helmet, o.force, true, o.lying || false, reach, cut, null, o.chair || null);
  if (!sp) return false;
  const fx = Math.cos(o.facing), fy = Math.sin(o.facing), u = cellPx / sp.px;
  const lf = o.lean(o.midZ ?? o.floorZ ?? 0), Fx = o.x + lf[0], Fy = o.y + lf[1];
  // (c, r) del sprite → mundo: su derecha (−fy, fx) por las columnas, hacia atrás (−f) por las filas
  const Ax = -fy * u, Ay = fx * u, Bx = -fx * u, By = -fy * u;
  const Ox = Fx - Ax * sp.ax - Bx * sp.ay, Oy = Fy - Ay * sp.ax - By * sp.ay;
  g.setTransform(
    base.a * Ax + base.c * Ay, base.b * Ax + base.d * Ay,
    base.a * Bx + base.c * By, base.b * Bx + base.d * By,
    base.a * Ox + base.c * Oy + base.e, base.b * Ox + base.d * Oy + base.f);
  const smooth = Math.hypot(base.a, base.b) * u < S2.crispPx, was = g.imageSmoothingEnabled;
  if (was !== smooth) g.imageSmoothingEnabled = smooth;
  g.drawImage(sp.canvas, 0, 0);
  if (was !== smooth) g.imageSmoothingEnabled = was;
  g.setTransform(base);
  return true;
}
