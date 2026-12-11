// LO DE ADENTRO DE UN EDIFICIO VELADO — la oficina de arriba de la Municipalidad, con su gente trabajando,
// que se ve cuando el carro pasa por el túnel y el edificio se vuelve traslúcido (`tunnelVeil.js`).
//
// Qué hay adentro es DATA (`world-props.json → interiors.<cuerpo>`): METROS en el marco del cuerpo que nombra la
// llave —el mismo de sus `tiers`—, sobre una losa a `floorM`. El mobiliario son bloques de cuerpo, como los de
// `bodies` (un `kit` es un juego de bloques que se repite: el puesto con su escritorio, su pantalla y su silla),
// y lo pinta el pintor de los cuerpos con la perspectiva de la casa. La gente es la del puerto
// (`people3d.js → paintPerson3d`) con lo que la hace oficinista: el piso alto, sentada tecleando, al teléfono,
// llevando papeles. Qué hace cada una es un VERBO de aquí (`INTERIOR_POSE`, del vocabulario generado de
// `churchill/world/enums`); el registro escoge cuál y dónde.
//
// No hay simulación: nadie choca ni se mueve por el mundo. Todo sale del reloj del render y del índice de
// cada persona —nunca `Math.random`—, así que el mismo cuadro sale igual dos veces.
//
// Se pinta ANTES que el edificio y DENTRO del velo: lo que se ve de esta gente es lo que el edificio
// traslúcido deja ver, y por eso se ve semitransparente sin pintarla con alfa (pintada con alfa, cada
// persona se vería a través de sí misma).
import PROPS from "../../assets/world-props.json" with { type: "json" };
import MATERIALS from "../../assets/materials.json" with { type: "json" };
import { WORLD2D as W } from "../../world2d/index.js";
import { buildBody } from "./bodyGeometry.js";
import { paintBodyNow } from "./bodies.js";
import { paintPerson3d } from "./people3d.js";
import { lookFor } from "../../avatar/people.js";
import { lastT } from "./gfx.js";
import { INTERIOR_POSE } from "../../domain/vocabulary.generated.js";

const INKS = MATERIALS.centro.inks;
const RAD = Math.PI / 180;

/** El interior de un cuerpo de receta, si tiene. */
export const interiorOf = (bodyName) => {
  const I = PROPS.interiors?.[bodyName];
  return I && typeof I === "object" ? I : null;
};

// un bloque de un `kit`, llevado del marco del kit (mirando a +u) al del cuerpo: girado `faceDeg` y corrido a
// `atM`. La huella de cualquier forma se gira por `rotDeg` y se corre por `at` (`bodyGeometry.footprint`), así que
// basta con girar su `at` y sumarle el giro: base + R(cara)·at + R(cara + rotDeg)·punto
function placeTier(t, [bu, bv], faceDeg, floorM) {
  const c = Math.cos(faceDeg * RAD), s = Math.sin(faceDeg * RAD), [u, v] = t.at || [0, 0];
  return { ...t, at: [bu + u * c - v * s, bv + u * s + v * c], rotDeg: (t.rotDeg || 0) + faceDeg, z: [t.z[0] + floorM, t.z[1] + floorM] };
}

/** Los bloques del mobiliario, en el marco del cuerpo y a la altura de su losa (`kit`s ya desplegados). */
export function interiorTiers(I) {
  const out = [];
  for (const f of I.furniture || []) {
    if (f.kit) {
      for (const t of I.kits?.[f.kit] || []) out.push(placeTier(t, f.atM || [0, 0], f.faceDeg || 0, I.floorM));
    } else out.push(placeTier(f, [0, 0], 0, I.floorM));
  }
  return out;
}

const built = new Map();
function furnitureBody(name, I, pose) {
  const key = `${name}@${Math.round(pose.x)},${Math.round(pose.y)},${pose.ang.toFixed(3)}`;
  let S = built.get(key);
  if (!S) {
    S = buildBody({ tiers: interiorTiers(I), perspective: true }, [0, 0], 0, { ppm: W.PX_PER_M, ang: pose.ang, at: pose.at });
    built.set(key, S);
  }
  return S;
}

const ink = (key) => (key && INKS[key]) || key;

// dónde va quien camina: ida y vuelta por su `pathM`, a `speedM` metros por segundo
function walkAlong(path, d) {
  let total = 0;
  const legs = [];
  for (let i = 1; i < path.length; i++) {
    const len = Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]);
    legs.push(len); total += len;
  }
  if (!(total > 0)) return { at: path[0], dir: [1, 0] };
  let m = d % (2 * total);
  const back = m > total;
  if (back) m = 2 * total - m;
  for (let i = 0; i < legs.length; i++) {
    if (m <= legs[i] || i === legs.length - 1) {
      const a = path[i], b = path[i + 1], f = legs[i] ? Math.min(1, m / legs[i]) : 0;
      const dir = [(b[0] - a[0]) / (legs[i] || 1), (b[1] - a[1]) / (legs[i] || 1)];
      return { at: [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f], dir: back ? [-dir[0], -dir[1]] : dir };
    }
    m -= legs[i];
  }
  return { at: path.at(-1), dir: [1, 0] };
}

let lastPainted = 0;
/** Cuánta gente se pintó la última vez (para la prueba del túnel). */
export const interiorStaffPainted = () => lastPainted;

/**
 * Pinta lo de adentro del cuerpo `bodyName` parado en `pose` (`bodyGeometry.lotBodyPose`): el mobiliario y su
 * gente, sobre el lienzo de siempre. Devuelve cuánta gente pintó.
 */
export function paintInterior(bodyName, pose, tSeconds = lastT / 1000) {
  const I = interiorOf(bodyName);
  if (!I) return 0;
  paintBodyNow(furnitureBody(bodyName, I, pose));
  const k = I.scale || 1, seat = I.seat, skins = I.skins || [];
  let n = 0;
  (I.staff || []).forEach((s, i) => {
    const L = s.look || {};
    const look = {
      baseM: I.floorM, noShadow: true,
      shirt: L.shirt, skin: Number.isInteger(L.skin) ? skins[L.skin % skins.length] : L.skin, hair: L.hair,
      ...(L.carry ? { carry: ink(L.carry) } : {}),
    };
    let at = s.atM || [0, 0], face = (s.faceDeg || 0) * RAD, ph = 0;
    const sway = (s.swayDeg ?? I.swayDeg ?? 0) * RAD;
    const slow = tSeconds * (I.swayRate || 0.3) + i * 1.7;
    switch (s.pose) {
      case INTERIOR_POSE.SENTADO:
        look.seat = seat;
        ph = tSeconds * (I.typeRate || 9) + i * 2.3;
        face += sway * Math.sin(slow);
        break;
      case INTERIOR_POSE.TELEFONO:
        look.phone = true;
        face += sway * Math.sin(slow);
        break;
      case INTERIOR_POSE.CAMINA: {
        const d = tSeconds * (s.speedM || 1) + (s.offsetM || 0);
        const w = walkAlong(s.pathM || [at], d);
        at = w.at; face = Math.atan2(w.dir[1], w.dir[0]);
        ph = d / (I.strideM || 0.7) * Math.PI;
        break;
      }
      case INTERIOR_POSE.DE_PIE:
      default:
        // quieta, girando apenas; con `wave`, hablando con la mano (el que tiene la palabra en el Concejo)
        if (s.wave) { look.wave = true; ph = tSeconds * 0.8 + i; }
        face += sway * Math.sin(slow);
        break;
    }
    const [x, y] = pose.at(at);
    // la gente de la oficina es la del puerto, vestida de oficina (`avatars.json → wardrobes.oficina`)
    look.owner = s;
    look.avatar = s._avatar || (s._avatar = lookFor("oficina", `${bodyName}:${i}`));
    paintPerson3d({ x, y, ang: pose.ang + face, hue: L.hue ?? 40 * i, ph, scale: k }, look);
    n++;
  });
  lastPainted = n;
  if (typeof window !== "undefined" && window.__veilProbe) window.__veilProbe({ interior: n });
  return n;
}

/** Lo de adentro como función sin argumentos (la que se encola con el velo), o null si el cuerpo no tiene. */
export function interiorPainter(bodyName, pose) {
  return interiorOf(bodyName) ? () => paintInterior(bodyName, pose) : null;
}

