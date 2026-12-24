// ¿HAY UNA VERSIÓN NUEVA? — el juego se da cuenta solo de que se publicó otra, y la instala con un botón.
//
// Recargar no alcanzaba para estrenar un despliegue: el `index.html` podía salir de la caché HTTP del navegador o del
// CDN, y una pestaña abierta desde antes seguía con el build viejo para siempre. Cada build publica `/version.json`
// con su identificador (`vite.config.js → versionFile`) y lleva el mismo adentro (`__BUILD_ID__`). Este módulo lo pide
// SIN caché cada `services.json → updates.pollMinutes`, al volver a la pestaña y al recuperar la red; si no es el
// suyo, avisa (`onUpdate`) y `applyUpdate()` hace la actualización entera: el service worker nuevo, la caché vacía y
// la página recargada con una URL que ninguna caché tiene. En el APK la página viene dentro de la app: se pregunta al
// sitio publicado de su rama (con el HTTP nativo, que no pasa por CORS) y el botón baja el APK nuevo, que es lo único que la actualiza.
import { isNative } from "./native.js";
import SERVICES from "../content/services.json" with { type: "json" };

const U = SERVICES.updates || {};
const BUILD = typeof __BUILD_ID__ !== "undefined" ? __BUILD_ID__ : "dev";
const CHANNEL = typeof __RELEASE_CHANNEL__ !== "undefined" ? __RELEASE_CHANNEL__ : null;
const NATIVE = isNative();
// el parámetro con que se recarga una versión nueva: se quita de la barra en cuanto la página arranca
const BUST = "v";

/** De dónde se pregunta: el propio sitio en la web, el sitio de su rama en el APK (sin rama no hay a quién). */
function origin() {
  if (!NATIVE) return "";
  return U.sites?.[CHANNEL] || null;
}

let latest = null, timer = null;
const listeners = new Set();

/** Avísame cuando haya una versión nueva: `fn({ build, native })`. Devuelve cómo dejar de escuchar. */
export function onUpdate(fn) {
  listeners.add(fn);
  if (latest) fn(latest);
  return () => listeners.delete(fn);
}

/** Pregunta una vez. Responde la versión nueva o null (la misma, sin red, o en el servidor de desarrollo). */
export async function checkForUpdate() {
  const base = origin();
  if (BUILD === "dev" || base === null) return null;
  try {
    const { build } = await readVersion(`${base}/version.json?t=${Date.now()}`);
    if (!isNewer(build)) return null;
    // EN LA WEB SE AVISA SÓLO CUANDO RECARGAR TRAE OTRO CÓDIGO: el CDN puede seguir sirviendo el `index.html` viejo un
    // rato después de publicar (no mira los parámetros de la dirección), y entonces `version.json` ya dice «nueva»
    // pero la recarga vuelve a abrir la misma — el aviso salía otra vez después de cada «Actualizar». Se pide la
    // página y se mira qué módulo de entrada nombra: si es el que ya corre, todavía no hay nada que instalar
    if (!NATIVE) {
      const next = await servedEntry();
      if (!next || next === runningEntry()) return null;
      // y si ya se intentó instalar ESTA y la recarga no la trajo, no se vuelve a ofrecer en esta pestaña
      if (sessionStorage.getItem(TRIED) === next) return null;
      latest = { build, native: false, entry: next };
    } else latest = { build, native: true };
    for (const fn of listeners) fn(latest);
    return latest;
  } catch {
    return null;
  }
}

// SÓLO SE OFRECE LO MÁS NUEVO, nunca lo distinto: el CDN alterna entre copias de `version.json` y una vieja también es
// «otra». El identificador termina en la hora del build en base 36 (`vite.config.js → BUILD_ID`)
const builtAt = (id) => parseInt(String(id).split("-").pop(), 36);
export const isNewer = (build, mine = BUILD) => !!build && builtAt(build) > builtAt(mine);

// EN EL APK SE PREGUNTA CON EL HTTP NATIVO (`CapacitorHttp`): la página de la app vive en `https://localhost` y el
// sitio publicado no la deja leer su `version.json` por CORS; una petición nativa no pasa por esa regla del navegador
async function readVersion(url) {
  if (NATIVE) {
    const { CapacitorHttp } = await import("@capacitor/core");
    const res = await CapacitorHttp.get({ url, headers: { "Cache-Control": "no-cache" } });
    if (res.status !== 200) return {};
    return typeof res.data === "string" ? JSON.parse(res.data) : res.data || {};
  }
  const res = await fetch(url, { cache: "no-store" });
  return res.ok ? res.json() : {};
}

/**
 * LA HORA DEL SITIO, en milisegundos: la de la red y nunca la del aparato. `Date` es de cuándo el CDN guardó su copia
 * (`s-maxage` de un año: puede tener horas o semanas), y `Age` dice cuántos segundos lleva guardada: la hora es la
 * suma. Con `Date` solo, un estreno programado no llegaba nunca. En el APK se le pregunta al sitio publicado.
 */
export async function siteTime(signal) {
  let get;
  if (NATIVE) {
    const base = origin();
    if (!base) return NaN;
    const { CapacitorHttp } = await import("@capacitor/core");
    const { headers = {} } = await CapacitorHttp.get({ url: `${base}/version.json?hora=${Date.now()}`, headers: { "Cache-Control": "no-cache" } });
    const lower = Object.fromEntries(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v]));
    get = (name) => lower[name];
  } else {
    const res = await fetch("/?villa-hora", { method: "HEAD", cache: "no-store", signal, credentials: "omit" });
    if (!res.ok) return NaN;
    get = (name) => res.headers.get(name);
  }
  return Date.parse(get("date")) + (Number(get("age")) || 0) * 1000;
}

// el módulo de entrada de la página: el que corre (en su `<script>`) y el que sirve hoy el sitio (en su `index.html`)
const ENTRY = /\/assets\/index-[\w-]+\.js/;
const TRIED = "churchill_update_tried";
function runningEntry() {
  const el = [...document.querySelectorAll("script[type=module][src]")].find((s) => ENTRY.test(s.src));
  return el ? el.src.match(ENTRY)[0] : null;
}
async function servedEntry() {
  const res = await fetch(`/index.html?t=${Date.now()}`, { cache: "no-store" });
  if (!res.ok) return null;
  const m = (await res.text()).match(ENTRY);
  return m ? m[0] : null;
}

/** Empieza a vigilar: al rato de arrancar, cada `pollMinutes`, al volver a la pestaña y al recuperar la red. */
export function startUpdateChecks() {
  if (typeof window === "undefined" || timer) return;
  stripBust();
  const minutes = Math.max(1, U.pollMinutes || 5);
  setTimeout(checkForUpdate, 15000);
  timer = setInterval(checkForUpdate, minutes * 60000);
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") checkForUpdate(); });
  window.addEventListener("online", checkForUpdate);
}

/**
 * INSTALA LA VERSIÓN NUEVA. En la web: que el service worker busque el suyo y lo active, vaciar la caché del juego
 * (lo viejo no puede contestar más) y recargar con `?v=<build>`, una URL que ninguna caché HTTP tiene guardada. En
 * el APK: abrir la descarga del APK nuevo del sitio de su rama.
 */
export async function applyUpdate() {
  if (NATIVE) {
    const base = origin();
    if (base) window.open(`${base}${U.apkPath || "/churchill.apk"}`, "_system");
    return;
  }
  try {
    const reg = await navigator.serviceWorker?.getRegistration?.();
    await reg?.update?.();
    reg?.waiting?.postMessage?.({ type: "skip-waiting" });
  } catch { /* sin service worker se recarga igual */ }
  try {
    for (const key of await caches.keys()) await caches.delete(key);
  } catch { /* sin Cache Storage, igual */ }
  if (latest?.entry) sessionStorage.setItem(TRIED, latest.entry);
  const url = new URL(window.location.href);
  // por `/index.html`, que el CDN guarda aparte de `/`; `stripBust` devuelve la barra a la raíz
  if (url.pathname === "/") url.pathname = "/index.html";
  url.searchParams.set(BUST, latest?.build || String(Date.now()));
  window.location.replace(url.toString());
}

// la recarga deja `?v=…` en la barra: se quita sin recargar, para que un enlace copiado no arrastre la versión
function stripBust() {
  try {
    const url = new URL(window.location.href);
    if (!url.searchParams.has(BUST)) return;
    url.searchParams.delete(BUST);
    if (url.pathname === "/index.html") url.pathname = "/";
    window.history.replaceState(window.history.state, "", url.toString());
  } catch { /* nada */ }
}
