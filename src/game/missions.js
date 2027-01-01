// LAS MISIONES DENTRO DE HISTORIA. Son los mismos niveles de «Misiones» (`content/world/stages.json`), en el mismo orden, pero se llega
// manejando: el ancla lleva al puesto donde empieza la que sigue —la de penales, a su cancha—, ahí se ofrece, arranca donde uno está y al
// terminar se sigue en la misma ciudad. Distancia y velocidad para ofrecerla: `progression.json → missions`.
import PROGRESSION from "../content/progression.json" with { type: "json" };
import FOOTBALL from "../content/football.json" with { type: "json" };
import { STAGE_KIND } from "../domain/vocabulary.generated.js";
import { WORLD2D as W } from "../world2d/index.js";
import { fieldDistM, hintPark } from "./matches.js";
import { isPenaltyStage } from "./penaltyStage.js";
import { isStageLocked } from "./progress.js";
import { state } from "./state.js";
import { stageName, t } from "../i18n/index.js";

const { offerM, stopSpeed, tipS } = PROGRESSION.missions;

/** La misión que sigue: { idx, stage, at } con el puesto donde empieza, o null si ya no queda ninguna. La Travesía va en lancha y no entra. */
export function nextMission() {
  const cleared = state.progress?.clearedStages;
  if (!cleared) return null;
  const idx = W.STAGES.findIndex((s, i) => s.kind !== STAGE_KIND.CROSSING && !cleared.includes(s.id) && !isStageLocked(i));
  if (idx < 0) return null;
  const stage = W.STAGES[idx], at = W.landmarkById(stage.start || stage.kiosks?.[0]);
  return at ? { idx, stage, at } : null;
}
/** La misión pendiente de quien anda en Historia, o null en cualquier otro modo. */
export const storyMission = () => (state.story && state.mode === "explore" ? nextMission() : null);
/** ¿Este puesto guarda la misión que sigue? Entonces no da un pedido suelto: ahí se ofrece la misión. */
export const keepsMission = (lm) => !!lm && storyMission()?.at.id === lm.id;

/** PARADO en el puesto de la misión y sin pedido encima, se ofrece. El puesto de la arena se atiende desde su calle (`spawn`); la de penales, junto a la
 *  cancha, y mientras sea su turno ahí sólo sale ella: la tanda suelta vuelve cuando esté ganada. */
export function maintainMissionOffer(p) {
  const M = state.running ? storyMission() : null, pitch = !!M && isPenaltyStage(M.stage);
  const near = pitch ? fieldDistM(M.at.id, p.x, p.y) <= FOOTBALL.penalties.offerM
    : !!M && [[M.at.x, M.at.y], M.at.spawn].some((q) => q && Math.hypot(q[0] - p.x, q[1] - p.y) <= offerM * W.PX_PER_M);
  state.missionOffer = near && !state.carrying && Math.hypot(p.vx || 0, p.vy || 0) <= stopSpeed ? M.idx : null;
  if (!pitch) return;
  state.penaltyOffer = false;
  if (!state.carrying) hintPark(M.at.id, p, state.missionOffer !== null);
}
/** CUÁL SIGUE Y A DÓNDE IR, unos segundos (`tipS`): es un aviso. El rótulo de la misión sale sólo mientras se hace (`HUD.jsx → stageProgress`). */
export function tellMission() {
  const M = storyMission(); if (!M) return false;
  const text = t(state.parkWalk ? "mission.walk" : isPenaltyStage(M.stage) ? "mission.pitch" : "mission.drive", { n: M.stage.num, name: stageName(M.stage) });
  state.storyTip = text; state.missionTold = { text, left: tipS };
  return true;
}
export function ageMissionTip(dt) {
  const T = state.missionTold; if (!T || state.arriving || state.parkWalk?.intro) return;
  const said = state.storyTip === T.text;
  if (said && (T.left -= dt) > 0) return;
  if (said) state.storyTip = null;
  state.missionTold = null;
}
