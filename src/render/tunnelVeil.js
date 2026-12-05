// EL VELO DE LA MUNICIPALIDAD — cuánto del edificio se deja ver a través cuando el carro pasa POR DEBAJO.
//
// El túnel corre bajo el edificio, y en el lienzo el carro se pinta después de los cuerpos: sin nada más,
// iría manejando sobre el techo. Antes se resolvía repintando el túnel entero ENCIMA del edificio apenas
// el carro tocaba la rampa —un corte, el edificio desaparecía de golpe donde pasa el túnel, y antes de
// estar debajo—. Ahora el edificio se VELA: se pinta encima del carro en su propio lienzo y se compone con
// un alfa que nunca baja de `alpha` (se ve a través, no desaparece), y ese alfa se mueve:
//
// * **sólo con el carro DEBAJO** — la trompa, el medio o la cola dentro de la huella de lo que se levanta
//   `standM` metros o más; en la rampa, afuera, el edificio es el de siempre;
// * **con cuánto se metió** — `rampM` metros de huella para llegar al velo entero;
// * **nunca de un cuadro al otro** — el nivel camina hacia ese blanco a lo sumo `1/fadeS` por segundo, y lo
//   que se pinta es su curva suave. Entra y sale igual, y al salir el edificio vuelve a ser macizo.
//
// Un solo valor para los dos pintores: el lienzo (`c2d/bodies.js → flushOverBodies`, `c2d/municipalTunnel.js
// → drawTunnelUnderside`, `c2d/interior.js`) y la cámara de grabación (`three/`). Lo actualiza el
// compositor una vez por cuadro (`Renderer.js`), antes de que pinte cualquiera de los dos.
import MATERIALS from "../assets/materials.json" with { type: "json" };
import PROPS from "../assets/world-props.json" with { type: "json" };
import { state } from "../game/state.js";
import { tunnelBounds, tunnelSpec } from "../game/municipalTunnel.js";
import { WORLD2D as W } from "../world2d/index.js";
import { buildBody, lotBodyPose } from "./c2d/bodyGeometry.js";

const V = MATERIALS.tunnelVeil;
const ppm = W.PX_PER_M;

/** El lote del túnel, su receta y dónde se para: lo mismo que pinta `drawParcels`. */
export const veilParcelId = tunnelSpec.parcel;
let shape;
function veilShape() {
  if (shape !== undefined) return shape;
  shape = null;
  const P = (W.PARCELS || []).find((p) => p.id === veilParcelId);
  const spec = P && PROPS.bodies[PROPS.parcels.byId?.[P.id]?.body];
  if (!spec) return shape;
  const pose = lotBodyPose({ cx: P.cx ?? (P.x0 + P.x1) / 2, cy: P.cy ?? (P.y0 + P.y1) / 2, ang: P.ang || 0 }, spec, ppm);
  const S = buildBody({ ...spec, tiers: [...(spec.tiers || []), ...(spec.parts || []).flat()] }, [0, 0], 0, { ppm, ang: pose.ang, at: pose.at });
  const ring = (pts) => {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let i = 0; i < pts.length; i += 2) {
      x0 = Math.min(x0, pts[i]); x1 = Math.max(x1, pts[i]); y0 = Math.min(y0, pts[i + 1]); y1 = Math.max(y1, pts[i + 1]);
    }
    return { pts, x0, y0, x1, y1 };
  };
  const tall = S.tiers.filter((T) => !T.shadowOnly && (T.z1 ?? 0) >= V.standM && T.pts && T.pts.length >= 6);
  shape = {
    // lo que TAPA al carro: todo lo que se levanta, aunque cuelgue (un alero, una losa sobre pilotes)
    over: tall.map((T) => ring(T.pts)),
    // lo que tiene PISO: lo que además arranca del suelo — el velo pinta ahí el piso y el túnel
    ground: tall.filter((T) => (T.z0 ?? 0) < V.standM).map((T) => T.pts),
    body: spec, pose,
  };
  return shape;
}

const inside = (pts, x, y) => {
  let c = false;
  for (let i = 0, j = pts.length - 2; i < pts.length; j = i, i += 2) {
    const xi = pts[i], yi = pts[i + 1], xj = pts[j], yj = pts[j + 1];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c;
  }
  return c;
};

// CUÁNTO ESTÁ METIDO UN PUNTO, MEDIDO CONTRA LA UNIÓN DE LA HUELLA. El edificio son varios bloques pegados (el
// cuerpo principal, el tramo del sur, el escalón del suroeste…) y medido bloque por bloque, en cada junta la
// distancia al borde caía a cero aunque el carro siguiera bajo techo: el velo se iba y volvía. Así que la huella
// se rasteriza UNA vez a `FIELD_M` y se le saca la distancia de cada celda al afuera más cercano (chanfer de dos
// pasadas, ocho vecinos): una celda de 25 cm contra una rampa de 2,5 m.
const FIELD_M = 0.25;
let field;
function depthField() {
  if (field !== undefined) return field;
  field = null;
  const s = veilShape();
  if (!s || !s.over.length) return field;
  const cell = FIELD_M * ppm;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const r of s.over) { x0 = Math.min(x0, r.x0); y0 = Math.min(y0, r.y0); x1 = Math.max(x1, r.x1); y1 = Math.max(y1, r.y1); }
  x0 -= 2 * cell; y0 -= 2 * cell;
  const nx = Math.ceil((x1 - x0) / cell) + 3, ny = Math.ceil((y1 - y0) / cell) + 3;
  const d = new Float32Array(nx * ny);
  for (let j = 0; j < ny; j++) {
    const y = y0 + (j + 0.5) * cell;
    for (let i = 0; i < nx; i++) {
      const x = x0 + (i + 0.5) * cell;
      let inn = false;
      for (const r of s.over) if (x >= r.x0 && x <= r.x1 && y >= r.y0 && y <= r.y1 && inside(r.pts, x, y)) { inn = true; break; }
      d[j * nx + i] = inn ? Infinity : 0;
    }
  }
  const D = Math.SQRT2;
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const k = j * nx + i;
    if (!d[k]) continue;
    let v = d[k];
    if (i > 0) v = Math.min(v, d[k - 1] + 1);
    if (j > 0) {
      v = Math.min(v, d[k - nx] + 1);
      if (i > 0) v = Math.min(v, d[k - nx - 1] + D);
      if (i < nx - 1) v = Math.min(v, d[k - nx + 1] + D);
    }
    d[k] = v;
  }
  for (let j = ny - 1; j >= 0; j--) for (let i = nx - 1; i >= 0; i--) {
    const k = j * nx + i;
    if (!d[k]) continue;
    let v = d[k];
    if (i < nx - 1) v = Math.min(v, d[k + 1] + 1);
    if (j < ny - 1) {
      v = Math.min(v, d[k + nx] + 1);
      if (i < nx - 1) v = Math.min(v, d[k + nx + 1] + D);
      if (i > 0) v = Math.min(v, d[k + nx - 1] + D);
    }
    d[k] = v;
  }
  field = { x0, y0, cell, nx, ny, d };
  return field;
}

/** Metros que el punto (x, y) está METIDO bajo el edificio: desde el borde de su huella entera, 0 afuera. */
export function coverDepthM(x, y) {
  const F = depthField();
  if (!F) return 0;
  const i = Math.floor((x - F.x0) / F.cell), j = Math.floor((y - F.y0) / F.cell);
  if (i < 0 || j < 0 || i >= F.nx || j >= F.ny) return 0;
  const v = F.d[j * F.nx + i];
  return v > 0 ? Math.max(0, v - 0.5) * FIELD_M : 0;
}

const smooth = (k) => k * k * (3 - 2 * k);

/** El blanco del cuadro: cuánto del carro está bajo el edificio, de 0 a 1, en `rampM` metros. */
export function veilTarget(p = state.p, veh = state.veh) {
  if (!state.inMunicipalTunnel || !p) return 0;
  const { x0, y0, x1, y1 } = tunnelBounds;
  if (p.x < x0 || p.x > x1 || p.y < y0 || p.y > y1) return 0;
  // la trompa, el medio y la cola: entra con la trompa y no suelta hasta que sale la cola
  const half = (veh?.w || 20) / 2, cx = Math.cos(p.a || 0) * half, cy = Math.sin(p.a || 0) * half;
  const depth = Math.max(coverDepthM(p.x + cx, p.y + cy), coverDepthM(p.x, p.y), coverDepthM(p.x - cx, p.y - cy));
  return smooth(Math.min(1, depth / V.rampM));
}

let level = 0, lastTime = null;

/** Un paso del velo: lo llama el compositor una vez por cuadro, en segundos del reloj del render. */
export function updateTunnelVeil(tSeconds) {
  const dt = lastTime === null ? 0 : Math.max(0, Math.min(0.1, tSeconds - lastTime));
  lastTime = tSeconds;
  const target = veilTarget();
  const step = dt / V.fadeS;
  level = target > level ? Math.min(target, level + step) : Math.max(target, level - step);
  if (typeof window !== "undefined" && window.__veilProbe) window.__veilProbe({ level, target, alpha: veilAlpha() });
  return level;
}

/** 0 con el edificio macizo, 1 con el velo entero (lineal en el tiempo). */
export const veilLevel = () => level;
/** El alfa con que se compone el edificio: 1 macizo, `alpha` con el velo entero, por su curva suave. */
export const veilAlpha = () => 1 - smooth(level) * (1 - V.alpha);
/** Las plantas con piso del edificio (en px de mundo, mismo giro todas): ahí se ve el túnel por el velo. */
export const veilGround = () => veilShape()?.ground || [];
/** La receta y dónde se para (para quien pinta lo de adentro). */
export const veilPlace = () => veilShape();
/** El piso que se ve por el velo dentro de la huella. */
export const veilFloorInk = V.floor;
