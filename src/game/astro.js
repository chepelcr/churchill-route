// LA ASTRONOMÍA DEL CIELO, pura: la declinación del sol y la ecuación del tiempo por la fecha (el analema), el
// ángulo horario de una hora del juego, y dónde queda un astro en el cielo de Puntarenas. Sin el reloj del juego
// —`game/sky.js` le pone la hora, la fecha y la fase de la luna—, así se prueba en Node (`tools/test-sky.mjs`).
import EFFECTS from "../assets/effects.json" with { type: "json" };

const SKY = EFFECTS.sky;
const RAD = Math.PI / 180, TAU = Math.PI * 2;
const LAT = SKY.latitudeDeg * RAD, SIN_LAT = Math.sin(LAT), COS_LAT = Math.cos(LAT);
const TILT = 23.44 * RAD;

// La fecha elegida para el cielo también fija la fase inicial de Recorrer.
function skyDate() {
  let fixed = SKY.date !== "auto" ? SKY.date : null;
  try { fixed = new URLSearchParams(globalThis.location?.search || "").get("skyDate") || fixed; } catch { /* sin URL */ }
  const date = fixed ? new Date(`${fixed}T12:00:00`) : new Date();
  return Number.isNaN(date.getTime()) ? new Date() : date;
}

/** El día del año (1..366) del aparato o de la fecha fija del cielo. */
export function skyDayOfYear(now = null) {
  const date = now ?? skyDate();
  const start = new Date(date.getFullYear(), 0, 0);
  return Math.max(1, Math.min(366, Math.floor((date - start) / 86400000)));
}

let cachedDay = 0, cachedAt = -1, solar = null;
/** La declinación del sol y la ecuación del tiempo de hoy (radianes las dos), y su longitud en la eclíptica. */
export function solarDay(dayOfYear = null) {
  let n = dayOfYear;
  if (n == null) {
    // la fecha no cambia de un cuadro a otro: se vuelve a preguntar cada minuto
    const stamp = Math.floor(Date.now() / 60000);
    if (stamp !== cachedAt) { cachedAt = stamp; cachedDay = skyDayOfYear(); solar = null; }
    if (solar) return solar;
    n = cachedDay;
  }
  const b = TAU * (n - 81) / 364;
  const eotMin = 9.87 * Math.sin(2 * b) - 7.53 * Math.cos(b) - 1.5 * Math.sin(b);
  const longitude = TAU * (n - 80) / 365.25;            // 0 en el equinoccio de marzo
  const out = { declination: Math.asin(Math.sin(TILT) * Math.sin(longitude)), equationOfTime: eotMin / 4 * RAD, longitude, dayOfYear: n };
  if (dayOfYear == null) solar = out;
  return out;
}

/** El ángulo horario del sol (radianes; 0 al mediodía, negativo de mañana) para una hora del juego. */
export function hourAngle(u) {
  const T = SKY.clock, n = T.length;
  const span = T[n - 1][0] - T[0][0];                   // la tabla cubre un día entero y se repite
  let x = u;
  while (x < T[0][0]) x += span;
  while (x >= T[n - 1][0]) x -= span;
  for (let i = 0; i < n - 1; i++) {
    if (x <= T[i + 1][0]) {
      const k = (x - T[i][0]) / (T[i + 1][0] - T[i][0]);
      return (T[i][1] + (T[i + 1][1] - T[i][1]) * k) * RAD;
    }
  }
  return T[n - 1][1] * RAD;
}

/** Un astro en el cielo de Puntarenas: de su ángulo horario y su declinación a (este, sur, arriba). */
function onSky(h, declination) {
  const sd = Math.sin(declination), cd = Math.cos(declination);
  const up = SIN_LAT * sd + COS_LAT * cd * Math.cos(h);
  const east = -cd * Math.sin(h);
  const north = COS_LAT * sd - SIN_LAT * cd * Math.cos(h);
  return { x: east, y: -north, z: up, elevation: Math.asin(Math.max(-1, Math.min(1, up))), azimuth: Math.atan2(east, north) };
}

/** El sol para la hora `u` del juego y el día del año `day` (o el de hoy). */
export function sunAt(u, day = null) {
  const S = solarDay(day);
  const h = hourAngle(u) + S.equationOfTime;
  return { ...onSky(h, S.declination), hourAngle: h };
}

/** La luna, que va detrás del sol tanto como dice su fase (0 nueva, 0,5 llena); `lit` es cuánta cara alumbrada. */
export function moonAt(u, phase, day = null) {
  const S = solarDay(day);
  const h = hourAngle(u) + S.equationOfTime - phase * TAU;
  const declination = Math.asin(Math.sin(TILT) * Math.sin(S.longitude + phase * TAU));
  return { ...onSky(h, declination), phase, lit: (1 - Math.cos(phase * TAU)) / 2 };
}

// Aproximación para el inicio de Recorrer. Luna nueva de referencia y mes medio
// https://eclipse.gsfc.nasa.gov/phase/phases1901.html (Fred Espenak, NASA/GSFC)
// https://eclipse.gsfc.nasa.gov/SEsaros/SEsaros.html
export function calendarMoonPhase(now = skyDate().getTime()) {
  const months = (now - Date.UTC(2000, 0, 6, 18, 14)) / (29.530589 * 86400000);
  return months - Math.floor(months);
}

// La luz sube de forma continua desde el horizonte. La fase es la misma
// fracción iluminada que dibuja el cielo. El techo de tormenta la atenúa.
export function lunarExposure(moon, night, storm) {
  const height = Math.max(0, Math.min(1, moon.z / 0.65));
  return night * moon.lit * height * (2 - height) * (1 - 0.95 * storm);
}
