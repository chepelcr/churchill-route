// Progression / unlocks / wallet — persisted in localStorage.
import { WORLD2D as W } from "../world2d/index.js";
import { state, pushFloat } from "./state.js";
import { t } from "../i18n/index.js";
import { ensureEconomy } from "./economy.js";
import { analytics } from "../monetize/analytics.js";
import PROGRESSION from "../content/progression.json" with { type: "json" };

const STORAGE_KEY = "churchill_progress_v1";
// quien entró con su cuenta tiene su propia copia en el aparato; la de jugar sin cuenta queda aparte, tal como estaba
let ownerKey = "";
export const isGuestProgress = () => !ownerKey;

// ---- MVP gate (first Play Store release) ----------------------------------
// The wall used to stand at the playitas|cocal boundary, closing everything
// east of Las Playitas. It has MOVED EAST to the inland barrios: the coast road
// out through El Cocal, Mata de Limón and Caldera is open, which is what the
// beach accesses and the lancha to the north shore are for. Chacarita, El
// Roble, Barranca and Esparza stay closed — they are inland grids with no
// kiosks, customers or stages, so opening them would be empty driving.
// EL COCAL Y LO QUE SIGUE VUELVEN A CERRARSE. Those three districts hold
// stages 6, 7 and 8, and those levels are not designed yet — so they ship as
// PRÓXIMAMENTE rather than as something half-built you can walk into. The line
// lands where the pavement ends and the barro streets of El Cocal begin (the
// westernmost barro road is x≈20957, at the Playitas/Cocal seam), which is the
// same place the map stops being the town you can actually play.
//
// This is a SCOPE decision, not a geometry one: reopening them is adding the
// district back to this list, and the wall, the stage cards and the delivery
// clamp all follow from it.
export const MVP_LOCKED = PROGRESSION.unlocks.mvpLocked;

//: What a brand-new save can already reach. Written down ONCE — it was three
//: separate literals in this file (the no-save path, the empty-list repair and
//: the parse-failure path), which is three places to forget when a district
//: opens.
const STARTS_UNLOCKED = PROGRESSION.unlocks.startsUnlocked;
function freshProgress() {
  return { unlocked: [...STARTS_UNLOCKED], clearedStages: [], best: 0 };
}
export function isMvpLocked(id) { return MVP_LOCKED.includes(id); }
/**
 * ¿Está cerrado el nivel `i`? LOS NIVELES VAN EN ORDEN: cada uno abre cuando se gana el anterior, los de penales y la
 * Travesía incluidos. Uno que ya se ganó no se vuelve a cerrar, así que meter un nivel en medio de la cadena no le quita
 * a nadie los que ya había pasado. Lo preguntan la lista de niveles y el botón «Siguiente». Un nivel `openAlways` se
 * sale de la cadena por los dos lados: no se bloquea y no bloquea al que sigue.
 */
export function isStageLocked(i) {
  const stage = W.STAGES[i], gate = stageGate(i), cleared = state.progress.clearedStages;
  if (isMvpLocked(stage.district)) return true;
  return !stage.openAlways && !cleared.includes(stage.id) && !!gate && !cleared.includes(gate.id);
}
/** El nivel que hay que superar para abrir el `i`: el más cercano de atrás que sí cierra. */
export function stageGate(i) {
  return W.STAGES.slice(0, i).reverse().find((s) => !s.openAlways) || null;
}
//: LO QUE RECORRER YA TIENE ABIERTO sin que el progreso lo diga (`unlocks.exploreOpen`). Es una
//: pregunta del MODO y no del guardado: Historia conserva su orden y `progress.unlocked` no cambia.
const EXPLORE_OPEN = PROGRESSION.unlocks.exploreOpen || [];
const CLOSURES = PROGRESSION.unlocks.closures || {};
// HASTA DÓNDE LLEGAN LOS NIVELES, en x: el quiosco o el cliente más al este de cada uno. Las vallas de Recorrer salen de
// ahí y no de una lista de barrios: Mata de Limón y Caldera quedan pasando Chacarita, El Roble y Barranca, que ningún
// nivel abre, y con la lista la valla de Chacarita —en La Angostura— no se quitaba nunca, ni con todo ganado.
const eastOf = (stage) => Math.max(-Infinity, ...[...(stage.kiosks || []).map((id) => W.landmarkById(id)), ...(stage.customers || []).map((id) => W.customerById(id))].filter(Boolean).map((p) => p.x));
const deliveries = () => W.STAGES.map((s, i) => ({ s, i, east: eastOf(s) })).filter((r) => Number.isFinite(r.east));
/** ¿Se puede andar por este barrio en Recorrer? Lo desbloqueado, lo que el modo abre de entrada, y todo lo que queda de
 *  camino a un nivel que ya se puede jugar. Con todos los repartos ganados, el mapa entero. */
export function openInExplore(id) {
  if (EXPLORE_OPEN.includes(id) || state.progress?.unlocked.includes(id)) return true;
  const d = W.DISTRICTS.find((x) => x.id === id), runs = deliveries();
  return !!d && !!state.progress && (runs.some((r) => r.east > d.x0 && !isStageLocked(r.i))
    || runs.every((r) => state.progress.clearedStages.includes(r.s.id)));
}
/** El número del nivel que hay que ganar para que se quite la valla de un barrio: lo que dice su rótulo. */
export function opensAfter(d) {
  const runs = deliveries(), first = runs.find((r) => r.east > d.x0), opener = W.STAGES.find((s) => s.unlock === d.id);
  return Math.min(first ? stageGate(first.i)?.num ?? 0 : runs.at(-1).s.num, opener?.num ?? Infinity);
}
/**
 * The MVP gate, as the BARRIOS THEMSELVES rather than a line.
 *
 * This used to be one `x` — the westernmost locked district's `x0` — and in a
 * 2-D world that is simply the wrong shape. The four closed barrios are INLAND
 * and their x-ranges OVERLAP the coastal districts: Chacarita starts at 28642,
 * which is a third of the way into El Cocal (21625..42785). So the "wall" stood
 * across the coast road and fenced off El Cocal, Mata de Limón and Caldera —
 * the exact three districts the comment above says are open, and the three that
 * stages 6, 7 and 8 are set in. Driving east past Las Playitas met
 * "PRÓXIMAMENTE" for a place that ships today.
 *
 * The districts carry `y0/y1` too, and the barrios are narrow bands inland
 * (y 4467..15079) while the coastal ones span the whole map height. Fencing the
 * boxes closes what is meant to be closed and leaves the costanera open.
 */
export function mvpBarrierBoxes() {
  return W.DISTRICTS.filter((d) => isMvpLocked(d.id)).map((d) => ({
    district: d.id, mvp: true, x0: d.x0, x1: d.x1, y0: d.y0, y1: d.y1,
  }));
}

/** The old single-line gate. Kept ONLY for `delivery.js`'s "keep orders west of
 *  the gate" clamp, which wants one conservative number rather than a shape —
 *  and Infinity is the honest answer now that the barrios are fenced as boxes:
 *  there is no x beyond which the map is closed. */
export function mvpWallX() {
  return Infinity;
}

export function loadProgress(owner = ownerKey) {
  try {
    const s = localStorage.getItem(STORAGE_KEY + owner);
    if (!s) return ensureEconomy(freshProgress());
    const o = JSON.parse(s);
    if (!o.unlocked || !o.unlocked.length) o.unlocked = [...STARTS_UNLOCKED];
    return ensureEconomy(o); // silently adds coins/owned/upgrades/… to old saves
  } catch (e) { return ensureEconomy(freshProgress()); }
}

/** Cambia de partida: la de esta cuenta (`owner`), o la del aparato sin nadie. */
export function useProgressOf(owner = null) {
  if (state.progress) saveProgress();
  ownerKey = owner ? ":" + owner : "";
  state.progress = loadProgress();
}
/** La partida de jugar sin cuenta en este aparato, con el número que la distingue de otras al llevarla a una cuenta. */
export function guestProgress() {
  const p = ownerKey ? loadProgress("") : state.progress;
  if (!p.saveId) {
    p.saveId = Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => (b % 36).toString(36)).join("");
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(p)); } catch { /* sin espacio: el número dura la sesión */ }
  }
  return p;
}
export function saveProgress() {
  try {
    localStorage.setItem(STORAGE_KEY + ownerKey, JSON.stringify(state.progress));
    return true;
  } catch { return false; }
}

export function unlockDistrict(id) {
  if (isMvpLocked(id)) return; // gated until a future release
  if (!state.progress.unlocked.includes(id)) {
    state.progress.unlocked.push(id);
    saveProgress();
    pushFloat(state.p.x, state.p.y, 50, t("float.unlocked", { district: id.toUpperCase() }), "#ffe06b");
    analytics.track("district_unlock", { district: id });
  }
}

export function markStageCleared(stageId, score) {
  if (!state.progress.clearedStages.includes(stageId)) state.progress.clearedStages.push(stageId);
  state.progress.best = Math.max(state.progress.best || 0, score);
  saveProgress();
}

/** Best time and best catch for a crossing stage, or null if never finished.
 *  Kept beside the stage records in the same save; `crossings` is added to old
 *  saves lazily by the writer, so a missing key here is "never sailed it". */
export function crossingRecord(stageId) {
  return (state.progress && state.progress.crossings && state.progress.crossings[stageId]) || null;
}

/** How many times this crossing has been STARTED. Drives the condition
 *  rotation, so it counts attempts rather than clears — meeting the storm
 *  should not require beating the night first. */
export function crossingRuns(stageId) {
  return crossingRecord(stageId)?.runs || 0;
}

export function bumpCrossingRuns(stageId) {
  const p = state.progress;
  if (!p) return 0;
  if (!p.crossings || typeof p.crossings !== "object") p.crossings = {};
  const rec = p.crossings[stageId] || (p.crossings[stageId] = {});
  rec.runs = (rec.runs || 0) + 1;
  saveProgress();
  return rec.runs - 1;      // the index this run is sailed at
}

// Build the barrier list: the MVP wall applies in EVERY mode; the progression
// barriers (locked districts) only gate explore mode as before.
export function rebuildBarriers() {
  state.barriers = [];
  // The MVP gate applies in EVERY mode, as boxes around the closed barrios.
  for (const box of mvpBarrierBoxes()) state.barriers.push(box);
  if (state.mode !== "explore") return;
  for (let i = 0; i < W.DISTRICTS.length; i++) {
    const d = W.DISTRICTS[i];
    if (isMvpLocked(d.id)) continue; // already behind the MVP wall
    if (openInExplore(d.id)) continue;
    // por el medio de la cuadra si está dicho (`unlocks.closures`); si no, en el borde oeste del barrio
    const line = CLOSURES[d.id]?.map(([lat, lon]) => { const q = W.geoToWorld(lat, lon); return [q.x, q.y]; }) ?? [[d.x0 + 4, 0]];
    state.barriers.push({
      line, x: Math.min(...line.map((q) => q[0])),
      district: d.id,
      requiredStage: opensAfter(d),
    });
  }
}
