// src/avatar/models.js — LOS AVATARES TALLADOS, UNA VEZ POR ASPECTO.
//
// Tallar un avatar cuesta de 20 a 60 ms (`voxel.js`): hecho en el cuadro, traba el juego cada vez que aparece
// alguien nuevo. Así que se talla en un WORKER y se guarda por aspecto (`avatarKey`): dos personas vestidas
// igual comparten la malla. Mientras tanto `modelFor` devuelve null y quien dibuja espera un cuadro — la
// persona aparece cuando está lista, en vez de que el juego se detenga a esperarla.
//
// Sin Worker (Node, un WebView viejo) se talla aquí mismo, pero UNO por cuadro (`pump`), nunca una fila
// entera de golpe. El caché guarda `LIMIT` aspectos y suelta el que hace más que nadie pide.
import { carveAvatar } from "./voxel.js";
import { avatarKey } from "./tsuru/schema.js";

const LIMIT = 128; // más que la gente distinta que cabe en una vista 3D (los grupos de `wardrobes` suman ~210)
const cache = new Map();        // key → { carved | null, pending: bool, used: frame }
const queue = [];               // sin worker: lo que falta tallar, en orden
let worker = null;
let noWorker = typeof Worker === "undefined";
let tick = 0;

function startWorker() {
  if (worker || noWorker) return worker;
  try {
    worker = new Worker(new URL("./worker.js", import.meta.url), { type: "module" });
    worker.onmessage = ({ data }) => {
      const entry = cache.get(data.key);
      if (!entry) return;
      entry.pending = false;
      entry.carved = data.carved || null;
      if (data.error) entry.error = data.error;
    };
    worker.onerror = () => { noWorker = true; worker = null; for (const [key, e] of cache) if (e.pending) queue.push(key); };
  } catch {
    noWorker = true;
    worker = null;
  }
  return worker;
}

function evict() {
  if (cache.size <= LIMIT) return;
  let oldest = null, age = Infinity;
  for (const [key, e] of cache) if (!e.pending && e.used < age) { age = e.used; oldest = key; }
  if (oldest) cache.delete(oldest);
}

/**
 * El modelo tallado de un perfil, o null si todavía se está tallando (se pide solo). `profile` es un perfil v2
 * de Tsuru ya normalizado.
 */
export function modelFor(profile) {
  const key = avatarKey(profile);
  let entry = cache.get(key);
  if (!entry) {
    entry = { carved: null, pending: true, used: tick, profile };
    cache.set(key, entry);
    const w = startWorker();
    if (w) w.postMessage({ key, profile });
    else queue.push(key);
    evict();
  }
  entry.used = tick;
  return entry.carved;
}

/** Que se vaya tallando antes de que haga falta (el jugador, al acercarse al parque). */
export function prefetchModel(profile) {
  if (profile) modelFor(profile);
}

/** ¿Ya está tallado? (o no se pudo: tampoco hay que esperarlo) */
export const modelReady = (profile) => !profile || cache.get(avatarKey(profile))?.pending === false;

/**
 * Una vez por cuadro: sin worker, talla UNO de la fila. Devuelve cuántos faltan. `now` avanza el reloj del
 * caché (lo que no se pide en mucho tiempo es lo primero que se suelta).
 */
export function pumpModels() {
  tick++;
  if (!noWorker || !queue.length) return queue.length;
  const key = queue.shift(), entry = cache.get(key);
  if (entry?.pending) {
    try { entry.carved = carveAvatar(entry.profile); } catch (error) { entry.error = String(error); }
    entry.pending = false;
  }
  return queue.length;
}

/** Para las pruebas y la hoja de arte: el modelo YA, tallado aquí si hace falta. */
export function modelNow(profile) {
  const key = avatarKey(profile);
  const entry = cache.get(key);
  if (entry?.carved) return entry.carved;
  const carved = carveAvatar(profile);
  cache.set(key, { carved, pending: false, used: tick, profile });
  evict();
  return carved;
}

export const modelStats = () => ({ cached: cache.size, pending: [...cache.values()].filter((e) => e.pending).length, worker: !!worker });
