// El perfil, la persona a pie y quien se monta pueden llevar ropa distinta.
// Cada combinación tiene su propia entrada en la caché de Tsuru.
import { modelFor, modelNow, prefetchModel } from "./index.js";
import { dressForVilla } from "./holiday.js";

function looks(player, gear) {
  const base = player?.avatar;
  if (!base) return [];
  const worn = dressForVilla(base, gear);
  return gear?.drum ? [worn, dressForVilla(base, gear, true), base] : [worn, base];
}

export function preloadPlayer(player, gear) {
  for (const look of looks(player, gear)) prefetchModel(look);
}

export function playerReady(player, gear) {
  return looks(player, gear).every((look) => !!modelFor(look));
}

// Al abrir el visor o entrar a pie no hay que esperar la cola de los peatones.
// modelNow comparte la caché del worker y sólo talla si todavía falta ese aspecto.
export function preparePlayer(player, gear) {
  for (const look of looks(player, gear)) modelNow(look);
}
