import MATERIALS from "../assets/materials.json" with { type: "json" };
import { VEHICLE_MEDIUM } from "../domain/vocabulary.generated.js";
import { ferries } from "../game/ferries.js";
import { state } from "../game/state.js";
import { WORLD2D as W } from "../world2d/index.js";
import { coverTarget, createCoverVeil, vehicleCoverDepth } from "./coverVeil.js";

const model = MATERIALS.structure.ferry.model;
const { rampM, fadeS } = MATERIALS.tunnelVeil;
const veils = new Map();

// Huella de la losa en metros locales del ferry. La usa tanto la receta como el velo.
export function ferryCanopyBounds(L, B, M) {
  return { halfLength: L * M.upper.lenK, v0: -B, v1: B * M.superK[0] };
}

export function ferryVeilTarget(f, p = state.p, veh = state.veh) {
  if (!p || veh?.medium === VEHICLE_MEDIUM.WATER) return 0;
  const ppm = W.PX_PER_M;
  const { halfLength, v0, v1 } = ferryCanopyBounds(f.dl / (2 * ppm), f.dw / (2 * ppm), model);
  const c = Math.cos(f.a), s = Math.sin(f.a);
  const depth = vehicleCoverDepth(p, veh, (x, y) => {
    const dx = (x - f.x) / ppm, dy = (y - f.y) / ppm;
    const u = dx * c + dy * s, v = -dx * s + dy * c;
    return Math.min(halfLength - Math.abs(u), v - v0, v1 - v);
  });
  return coverTarget(depth, rampM);
}

export function updateFerryVeils(tSeconds) {
  if (!model.upper) return;
  for (const f of ferries()) {
    if (!veils.has(f.id)) veils.set(f.id, createCoverVeil(fadeS, model.upper.fadeK));
    veils.get(f.id).update(tSeconds, ferryVeilTarget(f));
  }
}

export const ferryVeilAlpha = (id) => veils.get(id)?.alpha() ?? 1;
