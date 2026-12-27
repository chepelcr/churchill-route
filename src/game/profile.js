// El perfil del invitado vive en este aparato, separado del perfil de cuenta.
//
// `churchill_player_v1` = { v: 1, name, age, avatar, onboarding }, con edad
// opcional y un avatar v2 de Tsuru.
//
// La bienvenida (los mensajes del puerto, el nombre, el personaje) se muestra a quien
// tenga guardada una versión menor que `progression.json → onboarding.version`. Si el
// almacenamiento falla (modo privado), se muestra una vez por sesión y no bloquea: la
// sesión recuerda que ya pasó por ella.
//
// Sin DOM fuera de `localStorage`, y siempre dentro de un try.

import AVATARS from "../assets/avatars.json" with { type: "json" };
import PROGRESSION from "../content/progression.json" with { type: "json" };
import { normalizeAvatar, randomAvatar, validateAvatar } from "../avatar/index.js";

export const PLAYER_KEY = "churchill_player_v1";
export const ONBOARDING_VERSION = PROGRESSION.onboarding.version;
export const NAME_MIN = AVATARS.player.nameMin;
export const NAME_MAX = AVATARS.player.nameMax;
export const AGE_MAX = 120;
export const validAge = (age) => Number.isInteger(age) && age >= 1 && age <= AGE_MAX;

/** Lo que un nombre puede tener: letras (con tilde, ñ…), números, espacio y guion. */
const NAME_CHAR = /[\p{L}\p{M}\p{N} -]/u;
const NOT_NAME_CHAR = /[^\p{L}\p{M}\p{N} -]/gu;

/** Cuenta caracteres como los ve una persona, no unidades de UTF-16. */
const length = (s) => [...s].length;

/** Lo que se va escribiendo: sin caracteres ajenos, sin espacios al inicio ni repetidos, con tope. */
export function typedName(raw) {
  const s = String(raw ?? "").normalize("NFC").replace(NOT_NAME_CHAR, "").replace(/ {2,}/g, " ").replace(/^ +/, "");
  return [...s].slice(0, NAME_MAX).join("");
}

/** El nombre como se guarda: el que se escribió, sin bordes. */
export function cleanName(raw) {
  return typedName(raw).trim();
}

/** null si el nombre sirve; si no, por qué: "empty" | "long" | "chars". */
export function nameProblem(raw) {
  const s = String(raw ?? "").normalize("NFC").trim();
  if (length(s) < NAME_MIN) return "empty";
  if (length(s) > NAME_MAX) return "long";
  for (const ch of s) if (!NAME_CHAR.test(ch)) return "chars";
  return null;
}

let sessionOnboarded = false;
let memory = null; // la última versión buena, por si el almacenamiento no responde

// qué accesorios son del jugador lo dice la tienda al cargarse (`economy.js`): el perfil se lee también sin el mundo
let ownsWear = () => true;
export const setWearOwner = (fn) => { ownsWear = fn; };

/** Un personaje nuevo al azar: la semilla es una tirada de dados de esta instalación. */
export function freshAvatar() {
  const roll = (globalThis.crypto?.getRandomValues?.(new Uint32Array(1))[0]) ?? Date.now();
  const look = randomAvatar(`player:${roll}`);
  // sólo con accesorios que ya son del jugador: los demás se compran
  return { ...look, accessories: look.accessories.filter((a) => ownsWear(a.id)) };
}

function sanitize(raw) {
  if (!raw || typeof raw !== "object") return null;
  const avatar = normalizeAvatar(raw.avatar);
  return {
    v: 1,
    name: nameProblem(raw.name) ? "" : cleanName(raw.name),
    age: validAge(raw.age) ? raw.age : null,
    avatar,
    onboarding: Number.isInteger(raw.onboarding) ? raw.onboarding : 0,
  };
}

// quien entró con su cuenta: mientras tanto, «el jugador» es ese y no el del aparato
let signedIn = null;
export const setAccountPlayer = (player) => { signedIn = player; };

/** El jugador guardado, o null si nunca pasó por la bienvenida en este aparato. */
export function loadPlayer() {
  try {
    const raw = localStorage.getItem(PLAYER_KEY);
    if (raw) return (memory = sanitize(JSON.parse(raw)));
  } catch { /* privado o corrupto: lo de la sesión */ }
  return memory;
}

/** Guarda al jugador; false si el aparato no dejó (la sesión lo recuerda igual). */
export function savePlayer(player) {
  const clean = sanitize(player);
  if (!clean) return false;
  memory = clean;
  if (clean.onboarding >= ONBOARDING_VERSION) sessionOnboarded = true;
  try {
    localStorage.setItem(PLAYER_KEY, JSON.stringify(clean));
    return true;
  } catch {
    return false;
  }
}

/** ¿Hay que mostrarle la bienvenida? Sin perfil, con uno viejo o sin nombre: sí. */
export function needsOnboarding(player = loadPlayer()) {
  if (sessionOnboarded) return false;
  return !player || player.onboarding < ONBOARDING_VERSION || !!nameProblem(player.name)
    || validateAvatar(player.avatar).length > 0;
}

/**
 * El jugador para jugar: el guardado o, si no hay, uno de paso con un personaje al azar
 * que dura la sesión (la bienvenida lo muestra y lo deja cambiar antes de guardarlo).
 */
export function currentPlayer() {
  return signedIn || loadPlayer() || (memory = { v: 1, name: "", age: null, avatar: freshAvatar(), onboarding: 0 });
}

/** Para las pruebas: olvida lo que la sesión recuerda. */
export function resetPlayerSession() {
  sessionOnboarded = false;
  memory = null;
}
