// LA NOCHE, PERFORADA — el alumbrado público como luz de verdad.
//
// El problema no era el brillo. La noche se pintaba con `C.tint`, un lavado
// plano sobre el CUADRO ENTERO, así que una lámpara dibujada en la pasada del
// mundo quedaba debajo del mismo lavado que la hacía falta: subir su alfa la
// aclaraba a ella y no al suelo que debía alumbrar.
//
// Así que la oscuridad deja de ser una manta y pasa a ser una CAPA que las
// lámparas perforan:
//
//   1. el mundo se pinta normal;
//   2. en un canvas aparte se llena la oscuridad de la noche;
//   3. con `destination-out` se BORRA un disco suave por cada lámpara en vista
//      — ahí nace el pozo de luz;
//   4. la capa se dibuja sobre el cuadro, y encima una pasada cálida en
//      `screen` con el color de la lámpara.
//
// TRES COSAS LO HACEN BARATO, y sin las tres esto no es viable con miles de
// postes:
//
//   * **media resolución.** Un pozo de luz es suave por definición, así que a
//     la mitad no se nota y cuesta un cuarto de los píxeles.
//   * **el disco es un SPRITE pre-renderizado**, uno por tipo, dibujado con
//     `drawImage`. Crear un `createRadialGradient` por lámpara y por cuadro es
//     lo que haría inviable la cobertura completa: con miles hay que blitear,
//     no generar.
//   * **sólo las de la vista**, que el streaming por tile ya da gratis.
import LIGHTS from "../../assets/lights.json" with { type: "json" };
import { WORLD2D as W } from "../../world2d/index.js";
import { publicLampOff } from "../../content/seasons.js";
import { LIGHT, ambientLight, beamLights, bulbFalloff, lampLight, lightCss } from "../lightModel.js";
import { LAMP_POOL_R, PX_PER_M } from "../../domain/units.js";
import { pitchBearing, towerPlace, towerPool, towerSpec } from "../lightTower.js";
import { dressLamp } from "../streetLamp.js";
import { ctx, dpr, lastT } from "./gfx.js";
import { parallaxOffset } from "./depth.js";
import { state } from "../../game/state.js";
import { paintBeacon, paintBeamLight, paintLightPool } from "./systemShapes.js";

//: La capa de oscuridad, a media resolución. Se reusa entre cuadros: crear un
//: canvas de pantalla completa por cuadro es basura para el GC en el bucle más
//: caliente que tiene el juego.
let layer = null, lctx = null;

//: Un disco por TIPO de luz, pre-renderizado una vez. La clave incluye el radio
//: porque una torre de estadio y una farola no alumbran lo mismo.
const pools = new Map();

function poolSprite(type, radius) {
  const key = `${type}@${radius}`;
  const had = pools.get(key);
  if (had) return had;
  const size = Math.max(2, Math.ceil(radius * 2));
  const cv = document.createElement("canvas");
  cv.width = cv.height = size;
  // el color de la luz de ese tipo, ya por `lampGain` (`lightModel.js → lampLight`)
  const rgb = lampLight({ type }).rgb.map((v) => Math.round(Math.min(1, v) * 255));
  paintLightPool(cv.getContext("2d"), LIGHT.stops, rgb, radius);
  pools.set(key, cv);
  return cv;
}

//: OTRAS FUENTES DE LUZ, registradas por quien las dibuja.
//:
//: El alumbrado público viaja por tile y lo contesta `W.lampsIn`, pero no es el
//: único que hay: las del muelle salen de la geometría de su propio deck y sólo
//: las conoce quien lo dibuja. Mientras el compositor no supiera de ellas, se
//: dibujaban y no alumbraban — la noche es un velo que las lámparas PERFORAN, y
//: una lámpara que el compositor no ve queda debajo del velo que la apaga. Es
//: un registro y no un `import` a propósito: este archivo no tiene por qué
//: saber qué es un muelle, ni el próximo que traiga luces propias.
const sources = [];
export function registerLampSource(fn) { sources.push(fn); }

//: LAS LUCES QUE SE DIBUJAN CADA CUADRO (el farol de la villa, colgado de un vehículo o de su gancho): quien la pinta
//: la EMITE con `emitLight(clave, lámpara)` y se conserva unos milisegundos entre pasadas.
//: Los faros en movimiento tienen su propio registro por cuadro en `entities.js`
const emitted = new Map();
const EMIT_KEEP_MS = 120;
export function emitLight(key, lamp) { emitted.set(key, { ...lamp, t: lastT }); }
registerLampSource((view, pad) => {
  const out = [];
  for (const [key, l] of emitted) {
    if (lastT - l.t > EMIT_KEEP_MS || lastT < l.t) { emitted.delete(key); continue; }
    const r = (l.r || 0) + pad;
    if (l.x > view.x0 - r && l.x < view.x1 + r && l.y > view.y0 - r && l.y < view.y1 + r) out.push(l);
  }
  return out;
});

//: LO QUE TAPA LA LUZ DE LA CALLE: polígonos de mundo (`[x, y, …]`) que el pozo de una lámpara no cruza
//: — las graderías y la cancha de un estadio, que tienen pared. El pozo de una lámpara `field` (las torres
//: del propio estadio) sí los alumbra. Mismo patrón de registro que las fuentes: este archivo no sabe qué
//: es un estadio.
const occluderSources = [];
export function registerOccluderSource(fn) { occluderSources.push(fn); }
function occludersNow() {
  if (!occluderSources.length) return [];
  const out = [];
  for (const fn of occluderSources) { const got = fn(); if (got?.length) out.push(...got); }
  return out;
}
// TODOS CON EL MISMO GIRO: se rellenan `nonzero`, y dos polígonos de giro contrario que se montan (la franja
// de una grada y su tapa, la cancha y la tribuna) abrirían un hueco justo donde se tocan
function traceOccluders(g, polys, toScreen, k) {
  for (const it of polys) {
    const pts = it.pts || it;
    const n = pts.length / 2;
    let area = 0;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      area += pts[i * 2] * pts[j * 2 + 1] - pts[j * 2] * pts[i * 2 + 1];
    }
    for (let m = 0; m < n; m++) {
      const i = area >= 0 ? m : n - 1 - m;
      const [sx, sy] = toScreen(pts[i * 2], pts[i * 2 + 1]);
      if (m) g.lineTo(sx * k, sy * k); else g.moveTo(sx * k, sy * k);
    }
    g.closePath();
  }
}

const TOWER_PAD = Math.max(LAMP_POOL_R, ...Object.values(LIGHTS.types).map((t) => (t.tower ? (t.tower.head.maxReachM + t.tower.head.maxPoolM) * PX_PER_M : 0)));

/** Every lamp whose pool can reach the view, from the streamed tiles. The pad
 *  is the pool's own reach: a lamp just off-screen still lights what is on it. */
export function lampsInView(view) {
  const out = W.lampsIn ? W.lampsIn(view, TOWER_PAD).filter((lamp) => !publicLampOff(lamp) && (towerSpec(lamp.type)
    || (lamp.x > view.x0 - LAMP_POOL_R && lamp.x < view.x1 + LAMP_POOL_R && lamp.y > view.y0 - LAMP_POOL_R && lamp.y < view.y1 + LAMP_POOL_R))).map((lamp) => {
    // una torre no alumbra su pie: su pozo cae donde mira (`lightTower.js`)
    if (towerSpec(lamp.type)) return towerPool(lamp.type, lamp.x, lamp.y, pitchBearing(lamp.x, lamp.y, lamp.ang ?? 0), towerPlace(lamp.type, lamp.id), PX_PER_M);
    // un poste con modelo alumbra bajo sus cabezas, a su alto y del color de su tipo (`streetLamp.js`)
    const street = dressLamp(lamp);
    if (street) return street.pool;
    if (!lamp.armSide) return lamp;
    // Los brazos con orientación fija llevan el pozo al sendero que queda bajo la lente.
    const arm = (LIGHTS.types[lamp.type]?.stand25?.armM || 0) * PX_PER_M * lamp.armSide;
    return { ...lamp, x: lamp.x - Math.sin(lamp.ang) * arm, y: lamp.y + Math.cos(lamp.ang) * arm };
  }) : [];
  if (!sources.length) return out;
  const extra = [];
  for (const fn of sources) {
    const got = fn(view, LAMP_POOL_R);
    if (got && got.length) extra.push(...got);
  }
  return extra.length ? out.concat(extra) : out;
}

/**
 * LA LUZ DEL CUADRO (`render/lightModel.js`): un mapa de luz a media resolución —la del cielo de fondo, y encima,
 * SUMADA, la de cada lámpara en vista con su color y su caída— que MULTIPLICA el cuadro terminado. Un producto y
 * no una suma: bajo un farol el suelo vuelve a su propio color, teñido del de la lámpara, y nunca se quema a
 * blanco, que es lo que hacía la pasada cálida de antes. Lejos de toda lámpara queda la luz del cielo, que es lo
 * que el tinte de la noche siempre fue. En el mundo mixto este mismo mapa multiplica sólo el lienzo del mundo: lo
 * que va en 3D lo alumbran sus propias luces, de la misma fuente (`three/lights3d.js`).
 */
export function drawNightLights(vw, vh, view, tint, toScreen, strength = 1) {
  const sky = ambientLight(tint), skyCss = lightCss(sky);
  const lamps = strength > 0.001 ? lampsInView(view) : [];
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = "multiply";
  if (!lamps.length) {
    // sin postes, la luz del cielo pareja: un relleno y nada más
    if (sky.some((v) => v < 0.999)) { ctx.fillStyle = skyCss; ctx.fillRect(0, 0, vw * dpr, vh * dpr); }
    ctx.restore();
    return 0;
  }
  const maskScale = LIGHTS.poolMask.resolutionScale;
  const w = Math.max(1, Math.ceil(vw * maskScale));
  const h = Math.max(1, Math.ceil(vh * maskScale));
  if (!layer || layer.width !== w || layer.height !== h) {
    layer = document.createElement("canvas");
    layer.width = w; layer.height = h;
    lctx = layer.getContext("2d");
  }
  lctx.setTransform(1, 0, 0, 1, 0, 0);
  lctx.globalCompositeOperation = "source-over";
  lctx.globalAlpha = 1;
  lctx.fillStyle = skyCss;
  lctx.fillRect(0, 0, w, h);
  const s = maskScale;                 // px de pantalla -> px del mapa
  const occ = occludersNow();
  // dos pasadas: primero la calle; lo que tapa vuelve a la luz del cielo; y DESPUÉS las torres de los estadios,
  // que sí alumbran sus graderías y su cancha
  lctx.globalCompositeOperation = "lighter";
  const add = (field) => {
    for (const lamp of lamps) {
      if (lamp.fill || !!lamp.field !== field) continue;   // `fill`: bajo un techo, que desde arriba la tapa
      if (lamp.beam) { beamLight(lamp, toScreen, s); continue; }
      const L = lampLight(lamp, strength);
      if (!(L.intensity > 0)) continue;
      if (lamp.beacon) {
        const { angle, half, fromK } = lamp.beacon;
        const [x,y] = toScreen(lamp.x, lamp.y);
        const [u,v] = toScreen(lamp.x + Math.cos(angle)*L.rPx, lamp.y + Math.sin(angle)*L.rPx);
        lctx.globalAlpha = 1;
        paintBeacon(lctx, x*s, y*s, Math.hypot(u-x, v-y)*s, Math.atan2(v-y, u-x),
          half, L.rgb.map(c => Math.round(255*c)), L.intensity, fromK);
        continue;
      }
      // El lienzo recibe el corte de la esfera a la altura del piso.
      if (lamp.decor) {
        const d2 = ((L.heightM - lamp.floorM) * PX_PER_M / L.rPx) ** 2;
        if (d2 >= 1) continue;
        L.intensity *= bulbFalloff(d2);
        L.rPx *= Math.sqrt(1 - d2);
      }
      const r = Math.max(2, Math.round(L.rPx * ZOOMED * s));
      const [sx, sy] = toScreen(lamp.x, lamp.y);
      lctx.globalAlpha = Math.min(1, L.intensity);
      const sprite = lamp.rgb ? glowSprite(L.rgb.map(v => Math.round(Math.min(1, v) * 255)), lamp.decor ? 48 : r)
        : poolSprite(lamp.type || "warm", r);
      lctx.drawImage(sprite, sx * s - r, sy * s - r, r * 2, r * 2);
    }
  };
  add(false);
  if (occ.length) {
    lctx.globalCompositeOperation = "source-over"; lctx.globalAlpha = 1;
    lctx.beginPath(); traceOccluders(lctx, occ, toScreen, s);
    lctx.fillStyle = skyCss; lctx.fill();
    lctx.globalCompositeOperation = "lighter";
  }
  add(true);
  // LO QUE SU PROPIA LUZ ALUMBRA ENTERO (`lit`): las graderías bajo sus torres, a su color. Su sombra cae afuera,
  // detrás y debajo de ellas —en la calle, que queda con la luz del cielo—, nunca encima
  lctx.globalCompositeOperation = "source-over";
  for (const it of occ) {
    if (!(it.lit > 0)) continue;
    lctx.globalAlpha = Math.min(1, it.lit * strength);
    lctx.fillStyle = LIT_CSS;
    lctx.beginPath(); traceOccluders(lctx, [it], toScreen, s); lctx.fill();
  }
  lctx.globalAlpha = 1;
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(layer, 0, 0, vw * dpr, vh * dpr);
  ctx.restore();
  return lamps.length;
}
// LOS FAROS DE UN VEHÍCULO COMO LUZ (`lightModel.js → beamLight`): sus conos desde las lentes y un pozo chico en cada
// lente y cada calaveras, todo sumado al mapa con el color de su registro (`effects.json → vehicle.headlights`)
function beamLight(lamp, toScreen, s) {
  for (const b of beamLights(lamp)) {
    const o = toScreen(b.o[0], b.o[1]), O = [o[0] * s, o[1] * s];
    lctx.globalAlpha = 1;
    if (b.tip) {
      const t = toScreen(b.tip[0], b.tip[1]);
      paintBeamLight(lctx, O, [t[0] * s, t[1] * s], b.halfPx * ZOOMED * s, b.rgb, b.alpha);
    } else {
      const r = Math.max(1, Math.round(b.rPx * ZOOMED * s));
      lctx.globalAlpha = Math.min(1, b.alpha);
      lctx.drawImage(glowSprite(b.rgb, r), O[0] - r, O[1] - r, r * 2, r * 2);
    }
  }
}
// un pozo chico de un color cualquiera (las lentes), por color y radio
const glows = new Map();
function glowSprite(rgb, r) {
  const key = `${rgb}@${r}`;
  if (glows.has(key)) return glows.get(key);
  const cv = document.createElement("canvas");
  cv.width = cv.height = Math.max(2, r * 2);
  paintLightPool(cv.getContext("2d"), LIGHT.stops, rgb, r);
  if (glows.size >= 256) glows.delete(glows.keys().next().value);
  glows.set(key, cv);
  return cv;
}
// «alumbrado entero» es luz 1 en los tres canales: el color propio de lo que se ve
const LIT_CSS = lightCss([1, 1, 1]);

/**
 * LAS CABEZAS DE LOS POSTES, PRENDIDAS, en la vista de arriba (`lights.json → street.halo`). Desde arriba la carcasa tapa
 * la lente, así que un poste encendido se leía apagado sobre su propio pozo de luz: cada cabeza lleva su destello, a su
 * altura, con la perspectiva con que se levantó el poste: la de la escena (`eyeM`, el alto de su ojo) o la del lienzo.
 */
export function drawStreetHalos(view, toScreen, zoom, strength, eyeM = 0) {
  if (!W.lampsIn || strength <= 0.01) return;
  const H = LIGHTS.street.halo;
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  for (const lamp of W.lampsIn(view, 0)) {
    const st = !publicLampOff(lamp) && dressLamp(lamp);
    if (!st) continue;
    const rgb = lampLight({ type: st.M.type }).rgb.map((v) => Math.round(Math.min(1, v) * 255));
    for (const h of st.heads) {
      const k = h.hM / (eyeM - h.hM);
      const o = eyeM ? { dx: (h.x - state.cam.x) * k, dy: (h.y - state.cam.y) * k } : parallaxOffset(state.cam, h.x, h.y, h.hM, PX_PER_M);
      const [x, y] = toScreen(h.x + o.dx, h.y + o.dy);
      for (const [rM, a] of [[H.rM, H.alpha], [H.coreM, H.coreAlpha]]) {
        const r = Math.max(2, rM * PX_PER_M * zoom);
        ctx.globalAlpha = a * strength;
        ctx.drawImage(glowSprite(rgb, 32), x - r, y - r, r * 2, r * 2);
      }
    }
  }
  ctx.restore();
}

//: El zoom vigente, puesto por el compositor antes de llamar — el pozo es una
//: distancia del MUNDO y tiene que encoger y crecer con la cámara.
let ZOOMED = 1;
export const setLightZoom = (z) => { ZOOMED = z; };
