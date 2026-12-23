// EL NIVEL DE PENALES de Historia (`content/world/stages.json → penaltyStages`): se maneja de `start` a `venue`, sin
// entregas ni reloj, y se gana ganando la tanda. La tanda es la misma de Recorrer (`shootout.js`); aquí sólo está lo
// que la vuelve un nivel: a dónde apunta el ancla, qué se anota y cuándo queda superado.
import FOOTBALL from "../content/football.json" with { type: "json" };
import { STAGE_KIND } from "../domain/vocabulary.generated.js";
import { WORLD2D as W } from "../world2d/index.js";
import { markStageCleared } from "./progress.js";
import { state } from "./state.js";
import { analytics } from "../monetize/analytics.js";

export const PENALTY_KICKS = FOOTBALL.penalties.kicks;
export const isPenaltyStage = (stage) => stage?.kind === STAGE_KIND.PENALTIES;

/** A dónde va el jugador en este nivel, o null si el nivel es de otra cosa. */
export function penaltyVenue() {
  return isPenaltyStage(state.stage) && !state.won ? W.landmarkById(state.stage.venue) || null : null;
}

/** Terminó la tanda y con ella el nivel: ganada, superado; perdida, perdido. Los resultados salen cuando la cámara vuelva arriba. */
export function settlePenaltyStage(g, rival, coins) {
  if (!isPenaltyStage(state.stage)) return;
  const S = FOOTBALL.penalties.stageScore, scored = g.kicks[0].filter(Boolean).length, against = g.kicks[1].filter(Boolean).length;
  state.runCoins += coins;
  state.penaltyResult = { scored, against, rival };
  state.won = g.winner === 0;
  state.over = true;
  state.score = scored * S.goal + (g.kicks[1].length - against) * S.stop + (state.won ? S.win : 0);
  if (!state.won) return;
  markStageCleared(state.stage.id, state.score);
  analytics.track("stage_clear", { stage_id: state.stage.id, score: state.score });
}
