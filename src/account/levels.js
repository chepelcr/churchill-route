// LOS NIVELES Y EL PASAPORTE DE UNA PARTIDA Y LOS DE LA CUENTA, juntos: sólo suman. Un nivel ganado no se pierde y repetir la unión no cambia nada.
// Es la misma regla de la base (`churchill-route-backend/migrations/…_players.sql → save_progress, merge_crossings`). Puro.
import { addEarned, earnedOf } from "../domain/port.js";

const both = (a = [], b = []) => [...new Set([...a, ...b])];
const num = (v) => (Number.isFinite(v) ? v : 0);

export function mergeCrossings(a = {}, b = {}) {
  const out = {};
  for (const id of both(Object.keys(a), Object.keys(b))) {
    const x = a[id] || {}, y = b[id] || {}, rec = {};
    const times = [x.bestTime, y.bestTime].filter((v) => v > 0);
    if (times.length) rec.bestTime = Math.min(...times);
    for (const k of ["bestFish", "bestStreak", "runs"]) if (k in x || k in y) rec[k] = Math.max(num(x[k]), num(y[k]));
    out[id] = rec;
  }
  return out;
}
/** Lo que se manda a la cuenta. */
export const levelsOf = (p) => ({ cleared: p.clearedStages || [], unlocked: p.unlocked || [], best: Math.max(0, Math.round(p.best || 0)), crossings: p.crossings || {}, port: earnedOf(p.port) });
/** Suma a `p` los niveles de otra copia; dice si algo cambió. */
export function addLevels(p, other) {
  if (!other) return false;
  const before = JSON.stringify(levelsOf(p));
  p.clearedStages = both(p.clearedStages, other.cleared);
  p.unlocked = both(p.unlocked, other.unlocked);
  p.best = Math.max(num(p.best), num(other.best));
  p.crossings = mergeCrossings(p.crossings, other.crossings);
  addEarned(p, other.port);
  return JSON.stringify(levelsOf(p)) !== before;
}
