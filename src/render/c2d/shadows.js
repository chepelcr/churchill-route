// LA SOMBRA SIGUE AL SOL — una respuesta, no diecinueve.
//
// Antes había **19 desplazamientos fijos** repartidos en cuatro archivos: cada
// peatón (`ellipse(pe.x + 1, pe.y + 5, …)`), los barcos, la boya, el banco del
// estero, la caseta del muelle, el ferry, la placa de un hito, y todo edificio
// del mundo con `ctx.translate(4, 4)`. Abajo y a la derecha, a las tres de la
// tarde y a las seis de la tarde igual. Los árboles ya seguían al sol desde que
// el cielo se volvió un continuo, y eso dejaba la escena partida en dos: los
// árboles con la hora correcta y todo lo demás con una hora inventada.
//
// **Y ES LO QUE HACE EL 2.5D.** Lo que vende la profundidad no es el ángulo sino
// el LARGO, y el largo es proporcional a la ALTURA: si un peatón y una bodega
// tiran la misma sombra la escena se aplana. De ahí que esto reciba una altura en
// METROS y no un desplazamiento en píxeles.
import EFFECTS from "../../assets/effects.json" with { type: "json" };
import { PX_PER_M } from "../../domain/units.js";
import { sink3d } from "../sink3d.js";
import { withCanvasContext } from "./gfx.js";
import { sunShadow2 } from "../sun.js";

const SUN = EFFECTS.sunShadow;
const BH = EFFECTS.buildingHeight;

/**
 * Dónde cae la sombra de algo de `heightM` metros, y con qué fuerza.
 *
 * Devuelve `{dx, dy, alpha}` en PÍXELES del mundo. El llamador decide la forma —
 * una elipse bajo una copa, la silueta de un casco, la huella de un edificio —
 * porque la forma es lo único que de verdad es distinto entre ellos.
 */
export function sunShadow(heightM) {
  return sunShadow2(heightM, PX_PER_M);
}

/** LA TINTA DE TODA SOMBRA DE SOL (`effects.json → sunShadow.color`), opaca: la fuerza la trae `sunShadow().alpha`, una sola para
 *  todo lo que se levanta. Ningún registro ni dibujante trae otra (`tests/test_effects.py`). */
export const SHADOW_INK = `rgb(${SUN.color})`;

/** PINTA UNA SOMBRA con la tinta y la fuerza de todas: `paint(g)` sólo pone la forma (relleno o trazo). `k` la aclara cuando de verdad
 *  llega menos sombra al suelo —un tubo más delgado que un píxel, una gaviota alta—, nunca por gusto. */
export function castShadow(g, paint, k = 1) {
  const SK = sink3d();
  if (SK && !SK.flatShadows) return;   // la vista a pie: la tira la luz de la escena, y pintada además quedaba horneada en el piso
  const a = sunShadow(1).alpha * k;
  if (!(a > 0.002)) return;
  if (sheet && g === sheet.main) {
    if (sheet.all || sheet.depth) { ink(sheet.now, g, paint, k); sheet.used = true; return; }
    ink(sheet.done, g, paint, 1); sheet.masked = true;
  }
  g.save(); g.globalAlpha *= a; g.fillStyle = g.strokeStyle = SHADOW_INK; g.lineCap = "round"; paint(g); g.restore();
}

/**
 * DONDE DOS SOMBRAS SE JUNTAN ES LA MISMA SOMBRA, no una más oscura. Cada una pintada con su transparencia se sumaba con la de al lado.
 * Mientras el mundo se pinta hay una HOJA del tamaño del lienzo: ahí van todas, opacas, y se compone UNA vez con la fuerza de `sunShadow`.
 *   * mundo mixto (`all`): lo que se levanta va en la escena 3D, así que la hoja junta el cuadro entero y se compone al final. Lo plano que
 *     tapa su propia sombra (el tablado, un toldo) lo dice con `coverShadow`;
 *   * en 2D los cuerpos se pintan encima de sus sombras, así que se componen por grupos (`shadowGroup`), y cada grupo se salta lo que ya
 *     estaba en sombra (`done`).
 */
let sheet = null;
const sheets = [];
function sheetOf(i, w, h) {
  const c = (sheets[i] ??= document.createElement("canvas"));
  if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
  const g = c.getContext("2d"); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = "source-over"; g.clearRect(0, 0, w, h);
  return g;
}
function ink(to, g, paint, k) {
  to.save(); to.setTransform(g.getTransform()); to.globalAlpha = Math.min(1, k); to.fillStyle = to.strokeStyle = SHADOW_INK; to.lineCap = "round";
  withCanvasContext(to, () => paint(to)); to.restore();
}
/** Abre la hoja sobre el lienzo `main`; `all`: el mundo mixto. */
export function openShadows(main, all) {
  sheet = null;
  if (!(sunShadow(1).alpha > 0.002) || main.canvas.width < 2) return;
  const { width: w, height: h } = main.canvas;
  sheet = { main, all, depth: 0, used: false, masked: false, now: sheetOf(0, w, h), done: all ? null : sheetOf(1, w, h) };
}
/** Compone lo que falte y cierra la hoja. `sky` (`skycover.js → skyMask`): lo que ya está a la sombra de una nube no lleva otra encima. */
export function closeShadows(sky = null) {
  if (sheet?.all && sheet.used && sky) {
    const { now } = sheet, { width: w, height: h } = now.canvas;
    now.globalCompositeOperation = "destination-out"; now.drawImage(sky.canvas, 0, 0, w, h); now.globalCompositeOperation = "source-over";
  }
  if (sheet) compose(); sheet = null;
}
/** Las sombras que `paint` tire se funden entre sí: en 2D, un grupo; en el mundo mixto ya van todas juntas. */
export function shadowGroup(paint) {
  if (!sheet || sheet.all) return paint();
  sheet.depth++;
  try { return paint(); }
  finally { if (!--sheet.depth) compose(); }
}
/** Lo que tapa el suelo borra la sombra que quedó debajo (`paint(g)` pone su forma, en el marco del lienzo). */
export function coverShadow(g, paint) {
  if (!sheet || g !== sheet.main) return;
  for (const to of [sheet.now, sheet.done]) if (to) { to.globalCompositeOperation = "destination-out"; ink(to, g, paint, 1); to.globalCompositeOperation = "source-over"; }
}
function compose() {
  const { main, now, done, masked, used } = sheet;
  if (!used) return;
  if (masked) { now.globalCompositeOperation = "destination-out"; now.drawImage(done.canvas, 0, 0); now.globalCompositeOperation = "source-over"; }
  main.save(); main.setTransform(1, 0, 0, 1, 0, 0); main.globalAlpha = sunShadow(1).alpha; main.globalCompositeOperation = "source-over"; main.drawImage(now.canvas, 0, 0); main.restore();
  if (done) { done.drawImage(now.canvas, 0, 0); sheet.masked = true; now.clearRect(0, 0, now.canvas.width, now.canvas.height); }
  sheet.used = false;
}

/** La sombra de un POSTE: del pie a su punta, `heightM` metros arriba. */
export function poleShadow(g, x, y, heightM, widthPx) {
  const s = sunShadow(heightM);
  castShadow(g, (to) => { to.lineWidth = widthPx; to.beginPath(); to.moveTo(x, y); to.lineTo(x + s.dx, y + s.dy); to.stroke(); });
}

/** Lo que barre un DISCO de radio `r` del pie (`from`, 0 a 1 de su altura) a su canto: una cápsula, pegada a lo que la tira. */
export function sweptDisc(path, x, y, r, dx, dy, from = 0) {
  const a = Math.atan2(dy, dx), x0 = x + dx * from, y0 = y + dy * from;
  path.moveTo(x0 + Math.cos(a + Math.PI / 2) * r, y0 + Math.sin(a + Math.PI / 2) * r);
  path.arc(x0, y0, r, a + Math.PI / 2, a + Math.PI * 1.5); path.arc(x + dx, y + dy, r, a - Math.PI / 2, a + Math.PI / 2);
  return path;
}

/** LO QUE NO SE MUEVE NO REHACE SU SOMBRA: el camino se guarda por `key` hasta que el sol la corra `REDO_PX` en la punta (`topM`). */
const kept = new Map(), REDO_PX = 0.4;
/** `__perfFlags.noKeptShadows` rehace cada sombra cada cuadro, para medir lo que ahorra guardarlas en la MISMA escena. */
export const keepOff = () => typeof window !== "undefined" && !!window.__perfFlags?.noKeptShadows;
export function keptShadow(key, topM, build) {
  const s = sunShadow(1), hit = !keepOff() && kept.get(key);
  if (hit && Math.hypot(hit.dx - s.dx, hit.dy - s.dy) * topM < REDO_PX) return hit.path;
  const path = build();
  if (kept.size > 900) kept.clear();
  kept.set(key, { dx: s.dx, dy: s.dy, path });
  return path;
}

/** LA SOMBRA DE ALGO QUE SE LEVANTA DESDE EL PISO: lo que barre la línea `pts` ([x, y] de mundo) desde su pie hasta su canto, como un camino
 *  de cuadros que giran igual (con `nonzero` es su unión, oscura una sola vez). Corrida entera, la sombra quedaba despegada del muro. */
export function sweptShadow(path, pts, dx, dy, closed = false) {
  for (let i = 0; i + (closed ? 0 : 1) < pts.length; i++) {
    const [ax, ay] = pts[i], [bx, by] = pts[(i + 1) % pts.length], q = [[ax, ay], [bx, by], [bx + dx, by + dy], [ax + dx, ay + dy]];
    if ((bx - ax) * dy - (by - ay) * dx < 0) q.reverse();
    q.forEach((p, k) => path[k ? "lineTo" : "moveTo"](p[0], p[1])); path.closePath();
  }
  return path;
}

/** Pasar del mundo a un lienzo local girado sin girar también la sombra. */
export function localShadow(shadow, angle) {
  if (!angle) return shadow;
  const { dx, dy, alpha } = shadow, c = Math.cos(angle), s = Math.sin(angle);
  return { dx: dx * c + dy * s, dy: dy * c - dx * s, alpha };
}

/**
 * CUÁN ALTO ES UN EDIFICIO, en metros — inferido, porque nada lo sabe.
 *
 * Un edificio emitido lleva `pts`, `color`, `roof` y `wnd`. Medido sobre el mundo
 * publicado, **10 de 45 218 traen la etiqueta `building` de OSM y 9 de ésas dicen
 * `yes`**: no es que no se haya querido usarla, es que no está. Lo que sí hay es
 * la HUELLA, y en un puerto de una y dos plantas el área es la mejor señal
 * disponible — una casa son ~90 m² y la plaza del mercado 11 000.
 *
 * `wnd` termina de decidir: sin ventanas emitidas es un galpón o una bodega, y
 * ésos son anchos y bajos.
 */
export function buildingHeightM(b) {
  const a = b.aabb;
  if (!a) return BH.storeyM;
  const areaM2 = ((a.x1 - a.x0) * (a.y1 - a.y0)) / (PX_PER_M * PX_PER_M);
  let storeys = BH.bands[BH.bands.length - 1].storeys;
  for (const band of BH.bands) {
    if (band.maxAreaM2 == null || areaM2 <= band.maxAreaM2) { storeys = band.storeys; break; }
  }
  const h = storeys * BH.storeyM;
  return b.wnd ? h : h * BH.windowlessScale;
}

/**
 * LA SOMBRA DE UNA FIGURA DE PIE — un peatón, un vendedor, un perro.
 *
 * **`fx`/`fy` NO son la dirección del sol, son los PIES**, y confundirlos era la
 * trampa de esta migración. `ellipse(pe.x + 1, pe.y + 5, …)` no ponía la sombra
 * «abajo y a la derecha» por el sol: el `+5` la pone A LOS PIES, porque la figura
 * se dibuja desde su centro. Cambiar ese desplazamiento por uno solar le habría
 * sacado la sombra de los pies a todos los peatones del mundo.
 *
 * Así que la sombra es el ancla de los pies MÁS el corrimiento del sol, y sólo el
 * segundo se mueve con la hora y la fecha.
 */
export function figureShadow(g, x, y, rx, ry, heightM = SUN.figureHeightM) {
  const sh = sunShadow(heightM);
  castShadow(g, (to) => { to.beginPath(); to.ellipse(x + sh.dx, y + sh.dy, rx, ry, 0, 0, Math.PI * 2); to.fill(); });
}
