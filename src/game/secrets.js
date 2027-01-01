// LOS SECRETOS DEL PUERTO QUE ESTÁN FUERA DE LA ISLA: cosas que ya se pueden hacer y que el juego no anuncia. Aquí sólo se mira si
// están pasando; cuáles son y qué dan, `domain/port.js → achievements`; lo que dice la pista, `secret.<id>` en i18n. Los de la isla los
// avisa quien los encuentra (`isleWalk.js → discover`, `stairLifts.js`).
import { WORLD2D as W } from "../world2d/index.js";
import { earned } from "../domain/port.js";
import { achievement, portBook } from "./port.js";
import { PARK_DESTINATION } from "./parkWalk.js";
import { TANK_AT, towerLevel } from "./towerWalk.js";
import { state } from "./state.js";

const WATCH_S = 5, DEEP_M = 2, FLIPS = 2, FAR_SHORE = 1;   // mirando el sol, bajo el nivel de la calle, vueltas de un brinco, el muelle del otro lado

const HAPPENS = {
  s6: (walk) => walk?.play?.kind === "sunset" && walk.play.t > WATCH_S,
  s7: (walk) => !!walk?.dance,
  s8: (walk) => walk?.play?.kind === "jump" && walk.play.note?.n >= FLIPS,
  s9: (walk) => !walk && state.inMunicipalTunnel && W.groundZAt(state.p.x, state.p.y) - state.zM > DEEP_M,
  s10: (walk) => walk?.place === PARK_DESTINATION && walk.towerZ != null && walk.towerZ - towerLevel(TANK_AT) > TANK_AT.D.FLOOR_M - 0.05,
  // a la otra orilla sólo se llega por el pasaje del muelle (`modes.js → crossTheEstero`)
  s11: (walk) => !walk && state.passageMuelle === FAR_SHORE,
};

/** Una vez por cuadro. Mientras se enseña un sello nuevo espera: lo que se está haciendo sigue pasando después. */
export function checkSecrets() {
  if (!state.running || state.attract || state.paused || state.over || state.arriving || state.tutorial || state.portPrize?.item.type === "visit") return;
  const book = portBook();
  if (book) for (const id in HAPPENS) if (!earned(book, id) && HAPPENS[id](state.parkWalk)) { achievement(id); return; }
}
