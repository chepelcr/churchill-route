// LAS NUBES DESDE ARRIBA — entre la cámara y el puerto, con volumen.
//
// La sombra de las nubes ya cruzaba el suelo (`skycover.js`); faltaba la nube. Es la MISMA nube de vóxeles que se
// ve desde el suelo en 3D (`render/cloudShapes.js`), partida en tres láminas por altura —la panza, el cuerpo, la
// torre—, y cada lámina se corre con el pinhole según lo alto que está (`sky.clouds.top.lift`): al moverse la
// cámara la torre se desliza más que la panza, y la nube se lee como un bulto y no como una calcomanía. Va sobre su
// propia sombra: la retícula, la semilla y el viento son los de `skyCover`, y la cobertura del cielo
// (`game/sky.js → cloudCover`) decide cuántas hay, para las dos.
//
// Con tormenta se cierran, se oscurecen y tapan todo el puerto menos un claro cuadriculado alrededor tuyo (`clearing`), corrido hacia donde vas: se maneja con lo que se alcanza a ver. Con buen tiempo, sobre tu vehículo bajan a
// `underAlpha` así siempre se ve por dónde vas. Se pintan en el pase de encima, después de la
// noche y antes de la lluvia: la noche las tiñe con su paleta propia, no con el tinte.
//
// Cada lámina es un sprite pequeño pintado una vez por variante y por fase (`sky.clouds.top.phases`), con
// `imageSmoothingEnabled` apagado para que los cubos se vean cubos; el paso entre dos fases dibuja las dos.
import EFFECTS from "../../assets/effects.json" with { type: "json" };
import { skyBlend, stormLevel } from "../../game/daynight.js";
import { cloudCover } from "../../game/sky.js";
import { CLOUD_GRID, cloudVoxels, eachCloud, voxelAt } from "../cloudShapes.js";
import { hash01 } from "./primitives.js";
import { PX_PER_M } from "../../domain/units.js";
import { tuning } from "../../game/tuning.js";

const TOP = EFFECTS.sky.clouds.top, CL = EFFECTS.sky.clouds, SC = EFFECTS.skyCover;
const CELL = 8;                                     // px del sprite por cubo
const LAYERS = [[0, 1], [2, 2], [3, CLOUD_GRID.nz - 1]];
const sprites = new Map();
const fades = new Map();

function shade(hex, k) {
  const n = parseInt(hex.slice(1), 16);
  const f = (c) => Math.max(0, Math.min(255, Math.round(c * k)));
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
}

/** La lámina `layer` de la nube `variant` en los colores de `phase`: los cubos de esos pisos vistos desde arriba. */
function sprite(variant, kind, layer, phase) {
  const key = `${kind}:${variant}:${layer}:${phase}`;
  let cv = sprites.get(key);
  if (cv) return cv;
  const shape = cloudVoxels(variant, kind), { nx, ny } = shape, [z0, z1] = LAYERS[layer];
  const ink = (TOP.phases[phase] || TOP.phases.sunny)[layer];
  cv = document.createElement("canvas");
  cv.width = nx * CELL; cv.height = (ny + 1) * CELL;
  const g = cv.getContext("2d");
  for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
    let z = -1;
    for (let k = z1; k >= z0; k--) if (voxelAt(shape, x, y, k)) { z = k; break; }
    if (z < 0) continue;
    const grain = 0.94 + 0.08 * hash01(x * 3.1 + y * 7.7 + z * 13.3 + variant);
    // la cara de abajo de la pantalla (el costado sur del cubo) se asoma un poco: es lo que da el escalón
    if (!voxelAt(shape, x, y + 1, z)) { g.fillStyle = shade(ink, 0.78 * grain); g.fillRect(x * CELL, (y + 1) * CELL, CELL, CELL * 0.45); }
    g.fillStyle = shade(ink, grain * (0.92 + 0.08 * (z - z0 + 1) / (z1 - z0 + 1)));
    g.fillRect(x * CELL, y * CELL, CELL, CELL);
  }
  sprites.set(key, cv);
  return cv;
}

/** ¿Hay cubos de la nube (su lámina del medio, en pantalla) a menos de un cubo y medio del punto (px, py)? */
function coversPoint(c, kind, px, py, lx, ly, cellPx, rot) {
  const a = -(rot + c.turn * Math.PI / 2), dx = px - lx, dy = py - ly;
  const u = (dx * Math.cos(a) - dy * Math.sin(a)) / cellPx + CLOUD_GRID.nx / 2;
  const v = (dx * Math.sin(a) + dy * Math.cos(a)) / cellPx + (CLOUD_GRID.ny + 1) / 2;
  const shape = cloudVoxels(c.variant, kind);
  for (let y = Math.floor(v - 1.5); y <= Math.floor(v + 1.5); y++) {
    for (let x = Math.floor(u - 1.5); x <= Math.floor(u + 1.5); x++) {
      if (x >= 0 && y >= 0 && x < shape.nx && y < shape.ny && shape.top[x + shape.nx * y]) return true;
    }
  }
  return false;
}

/**
 * Las nubes sobre la vista. `camera` es el marco de `camera.js`, `toScreen(x, y)` lleva de mundo a CSS px, `t` en
 * segundos y `player` el punto del mundo que tiene que seguir viéndose.
 */
export function paintClouds(g, camera, toScreen, t, player) {
  if (!TOP || !tuning.quality().clouds) return;
  const storm = Math.min(1, stormLevel()), { cover } = cloudCover(t);
  if (cover < 0.02) return;
  const { from, to, k } = skyBlend();
  const drift = SC.driftPxPerS || [0, 0];
  const view = camera.view, rot = camera.rotation || 0, zoom = camera.zoom;
  const cx = camera.viewportWidth / 2, cy = camera.viewportHeight / 2;
  const grow = TOP.sizeK * (1 + 0.5 * storm);
  const baseAlpha = TOP.alpha + (TOP.stormAlpha - TOP.alpha) * storm;
  const underAlpha = TOP.underAlpha + (TOP.stormUnderAlpha - TOP.underAlpha) * storm;
  const [px, py] = player ? toScreen(player.x, player.y) : [-1e9, -1e9];
  const pad = SC.r[1] * grow * 1.6;
  const smoothing = g.imageSmoothingEnabled, base = g.getTransform();
  g.imageSmoothingEnabled = false;
  // EL CLARO: cuadros de `cellM` pegados al mundo, así el borde se deshace en cuadritos al avanzar. Se abre de lo ancho de la vista a
  // `halfM` mientras la tormenta se cierra, y va `leadS` segundos adelante de quien maneja
  const H = TOP.clearing, hole = [], fringe = [];
  if (storm > 0.02 && player) {
    const size = H.cellM * PX_PER_M, half = (H.openM + (H.halfM - H.openM) * Math.sqrt(storm)) * PX_PER_M, speed = Math.hypot(player.vx || 0, player.vy || 0), lead = Math.min(H.leadMaxM * PX_PER_M, speed * H.leadS) / (speed || 1);
    const hx = player.x + (player.vx || 0) * lead, hy = player.y + (player.vy || 0) * lead, n = Math.ceil(half / size) + 2, gx = Math.floor(hx / size), gy = Math.floor(hy / size), corner = (x, y) => toScreen(x * size, y * size).map((q) => (rot ? q : Math.round(q)));
    for (let y = gy - n; y <= gy + n; y++) for (let x = gx - n; x <= gx + n; x++) {
      const d = Math.max(Math.abs((x + 0.5) * size - hx), Math.abs((y + 0.5) * size - hy)) + (hash01(x * 5.3 + y * 9.1) - 0.5) * size * 1.6;
      if (d < half + size) { const q = [corner(x, y), corner(x + 1, y), corner(x + 1, y + 1), corner(x, y + 1)]; hole.push(q); if (d > half - size) fringe.push([q, d > half ? 0.62 : 0.3]); }
    }
    g.save(); g.beginPath(); g.rect(-10, -10, camera.viewportWidth + 20, camera.viewportHeight + 20);
    for (const q of hole) { g.moveTo(...q[0]); for (const p of q.slice(1)) g.lineTo(...p); g.closePath(); }
    g.clip("evenodd");
    // detrás de las nubes, la cerrazón: entre una y otra tampoco se ve la calle
    g.globalAlpha = H.veil * storm; g.fillStyle = TOP.phases.storm[0]; g.fillRect(0, 0, camera.viewportWidth, camera.viewportHeight); g.globalAlpha = 1;
  }
  const seen = new Set();
  eachCloud(view.x0, view.y0, view.x1, view.y1, { tile: SC.tile, seed: SC.seed || 0, dx: t * drift[0], dy: t * drift[1],
    cover, variants: CL.variants, pad }, (c) => {
    const kind = c.high < storm * 0.9 ? "deck" : "cumulus";
    const r = (SC.r[0] + (SC.r[1] - SC.r[0]) * c.size) * grow * (0.35 + 0.65 * c.grow);
    const cell = (2 * r / CLOUD_GRID.nx) * zoom;           // px de pantalla por cubo, en la panza
    const [sx, sy] = toScreen(c.x, c.y);
    // ¿tu vehículo está debajo? la nube se aclara de a poco (`fadeS`) y vuelve igual
    const id = `${c.gx}:${c.gy}`;
    seen.add(id);
    const over = coversPoint(c, kind, px, py, cx + (sx - cx) * TOP.lift[1], cy + (sy - cy) * TOP.lift[1], cell * TOP.lift[1], rot);
    const prev = fades.get(id) ?? (over ? 1 : 0);
    const f = prev + ((over ? 1 : 0) - prev) * Math.min(1, (1 / 60) / Math.max(0.05, TOP.fadeS) * 4);
    fades.set(id, f);
    const alpha = (baseAlpha + (underAlpha - baseAlpha) * f) * Math.min(1, c.grow * 1.5);
    if (alpha <= 0.01) return;
    for (let L = 0; L < LAYERS.length; L++) {
      const lift = TOP.lift[L];
      const lx = cx + (sx - cx) * lift, ly = cy + (sy - cy) * lift, s = cell * lift / CELL;
      const draw = (phase, a) => {
        const img = sprite(c.variant, kind, L, phase);
        g.globalAlpha = a;
        g.setTransform(base);
        g.translate(lx, ly);
        g.rotate(rot + c.turn * Math.PI / 2);
        g.drawImage(img, -img.width * s / 2, -img.height * s / 2, img.width * s, img.height * s);
      };
      // la hora: la fase de donde viene y, encima, a la que va con su mezcla; la tormenta encima con su rampa
      const fair = alpha * (1 - storm);
      if (fair > 0.01) { draw(from, fair); if (k > 0.01 && to !== from) draw(to, fair * k); }
      if (storm > 0.01) draw("storm", alpha * storm);
    }
  });
  for (const id of fades.keys()) if (!seen.has(id)) fades.delete(id);
  g.setTransform(base);
  if (hole.length) { g.restore(); g.fillStyle = TOP.phases.storm[1]; for (const [q, a] of fringe) { g.globalAlpha = a * storm; g.beginPath(); g.moveTo(...q[0]); for (const p of q.slice(1)) g.lineTo(...p); g.fill(); } }
  g.globalAlpha = 1;
  g.imageSmoothingEnabled = smoothing;
}
