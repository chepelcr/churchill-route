// EL CIELO QUE SE VE — dónde están el sol y la luna, cuánta luna hay y cuántas nubes.
//
// `daynight.js` es el RELOJ: la hora, la fase del cielo, la tormenta, el mes lunar. Esto es lo que ese reloj
// pone ARRIBA cuando uno camina por el puerto y levanta la vista: un sol que sale por el este y se mete en el
// golfo, una luna que sale cuando le toca según su fase, y el cielo de estrellas girando con la noche.
//
// ## EL SOL VA COMO UN OCHO, Y POR ESO IMPORTA LA FECHA
//
// A la misma hora del reloj el sol no está en el mismo sitio en diciembre que en junio: la declinación lo
// sube y lo baja (±23,44°) y la ecuación del tiempo lo adelanta y lo atrasa (±16 min). Las dos juntas dibujan
// el analema. Aquí salen de la fecha de VERDAD del aparato (`sky.date: "auto"`), con la latitud de Puntarenas:
// en diciembre el sol de mediodía pasa bien al sur y se pone al suroeste; en junio pasa casi por el cenit, del
// lado norte.
//
// ## EL RELOJ DEL JUEGO NO ES UN DÍA DE 24 HORAS IGUALES
//
// El día del juego reparte sus fases a su gusto (`simulation.json → day.phases`: mucha tarde, poca madrugada),
// así que la hora se lleva al ÁNGULO HORARIO del sol con una tabla (`sky.clock`): sale a media fase del
// amanecer, culmina cerca de 0,25 del día y se
// pone a media fase del atardecer. Una etapa con el cielo fijo no tiene reloj: toma la hora que representa a
// su fase (`sky.fixed`).
//
// Puro como `boat.js`: sin DOM y sin three; lo leen el cielo 3D (`render/three/sky3d.js`) y las nubes del
// lienzo (`render/c2d/clouds.js`). Ejes del mundo: x al este, y al SUR, z arriba.
import EFFECTS from "../assets/effects.json" with { type: "json" };
import { moonPhase, nightLevel, skyBlend, stormLevel, timeOfDay } from "./daynight.js";
import { hourAngle, lunarExposure, moonAt, solarDay, sunAt } from "./astro.js";
export { skyDayOfYear, solarDay, hourAngle } from "./astro.js";

const SKY = EFFECTS.sky;
const RAD = Math.PI / 180, TAU = Math.PI * 2;

/** La hora del cielo, 0..1 del día del juego: la del reloj, o la que representa a la fase si el reloj está apagado. */
export function skyHour() {
  const u = timeOfDay();
  if (u != null) return u;
  const { from } = skyBlend();
  return SKY.fixed[from] ?? SKY.fixed.sunny;
}

/** EL SOL: hacia dónde está (vector unitario este/sur/arriba), su altura y su rumbo. */
export function sunPosition(u = skyHour(), day = null) { return sunAt(u, day); }

/**
 * LA LUNA: va detrás del sol tanto como dice su fase (`daynight.js → moonPhase`: 0 nueva, 0,5 llena).
 *
 * Nueva, cruza el cielo pegada al sol y no se ve; creciente, se ve de tarde al oeste; llena, sale cuando el
 * sol se mete y culmina a medianoche; menguante, sale de madrugada. Su declinación es la de la eclíptica en
 * ese punto, que es por lo que la luna llena de diciembre pasa alta. `lit` es cuánto de su cara está alumbrada.
 */
export function moonPosition(u = skyHour(), day = null) { return moonAt(u, moonPhase(), day); }

export function moonGlow() {
  const night = nightLevel();
  return night > 0 ? lunarExposure(moonPosition(), night, stormLevel()) : 0;
}

/** Cuánto ha girado el cielo de estrellas alrededor del polo (radianes). */
export function starTurn(u = skyHour()) {
  return hourAngle(u) + solarDay().longitude;
}

const smooth = (t) => { const k = Math.max(0, Math.min(1, t)); return k * k * (3 - 2 * k); };
const hash = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

/**
 * LAS NUBES QUE HAY: `cover` es la fracción del cielo con nube (0..1) y `thick` cuánto de eso es el techo
 * plomizo de una tormenta (`stormLevel`).
 *
 * No todos los días amanecen igual: la cobertura de buen tiempo cambia despacio con las horas (`clouds.fair`),
 * de un cielo casi limpio a uno aborregado. La tormenta la cierra del todo.
 */
export function cloudCover(seconds = 0) {
  const C = SKY.clouds, [lo, hi] = C.fair;
  const p = seconds / C.fairPeriodS, i = Math.floor(p), k = smooth(p - i);
  const fair = lo + (hi - lo) * (hash(i * 3.7 + 1.3) * (1 - k) + hash((i + 1) * 3.7 + 1.3) * k);
  const thick = smooth(stormLevel());
  return { cover: fair + (C.stormCover - fair) * thick, thick };
}

/** Cuánto se ven las estrellas, 0..1: de noche, y menos con luna llena o con el cielo tapado. */
export function starlight() {
  return nightLevel() * (1 - 0.85 * smooth(stormLevel()));
}

/**
 * LA LUZ QUE MANDA EN EL CIELO, para todas las cámaras: de día el sol, de noche la luna (o, sin luna,
 * intensidad cero). Vector unitario hacia la luz, nunca más bajo que `minElevationDeg` — una luz al ras
 * tira sombras infinitas.
 */
export function skyLight(sun = sunPosition()) {
  const floor = Math.sin(SKY.light.minElevationDeg * RAD);
  function lift(p) {
    if (p.z >= floor) return p;
    const k = Math.sqrt(1 - floor * floor) / (Math.hypot(p.x, p.y) || 1);
    return { x: p.x * k, y: p.y * k, z: floor };
  }
  // La luna toma el relevo bajo el horizonte. Mientras el disco solar siga
  // arriba, mezclar los dos rumbos desviaría la sombra durante el crepúsculo.
  const a = lift(sun);
  if (sun.z >= 0) return a;
  const n = nightLevel() * smooth(-sun.z / floor);
  if (!n) return a;
  const b = lift(moonPosition());
  const x = a.x + (b.x - a.x) * n, y = a.y + (b.y - a.y) * n, z = a.z + (b.z - a.z) * n;
  const l = Math.hypot(x, y, z) || 1;
  return { x: x / l, y: y / l, z: z / l };
}
