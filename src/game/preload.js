// EL FARO, LA FERIA Y LA VILLA SE VAN CARGANDO MIENTRAS SUBE EL MAR DEL ARRANQUE (`ui/screens/BootScreen.jsx`) y detrás de los menús, para
// que al tocarlas ya estén: Three y tu personaje, los mosaicos del mundo, el suelo de la isla y sus tres piezas grandes en
// su hilo (`render/three/stills.js`). Nada bloquea. `wanted` lo enciende el menú (`setAttract`) y lo apaga una partida que
// empieza en otro lado, que suelta lo guardado: un nivel no carga con la isla. Perillas: `effects.json → view3d.preload`.
import { WORLD2D as W } from "../world2d/index.js";
import EFFECTS from "../assets/effects.json" with { type: "json" };
import { villa } from "../content/seasons.js";
import { PIRI } from "../domain/port.js";
import { lookFor } from "../avatar/people.js";
import { prefetchModel } from "../avatar/index.js";
import { playerReady, preloadPlayer, preparePlayer } from "../avatar/playerModels.js";
import { perspectiveReady, prepareParkPerspective, worldRenderMode } from "../render/Renderer.js";
import { dropStills, keepStills, stillsLeft } from "../render/three/stills.js";
import { lookOfPlayer, playersOf } from "../render/c2d/bandStage.js";
import FERIA from "../render/c2d/feriaAssets.json" with { type: "json" };
import { isOrchestra } from "./stageAct.js";
import { tuning } from "./tuning.js";
import { isleWarm, warmIsle } from "./isleWalk.js";
import { state } from "./state.js";

const P = EFFECTS.view3d.preload;
let wanted = false, full = false, checked = -Infinity;
const tiles = new Map();   // lugar → ¿ya están sus mosaicos?

/** Los lugares a los que se entra de una vez, con su punto de llegada. La villa, sólo en temporada. */
function places() {
  const gate = W.FERIA?.[0]?.entrance, bell = villa()?.fixtures.find((f) => f.kind === "villa-bell");
  return [["faro", W.landmarkById("faro")], ["feria", gate], ["villa", bell]].filter(([, at]) => at);
}
function holdTiles() {
  for (const [id, at] of places()) {
    if (tiles.has(id)) continue;
    tiles.set(id, false);
    W.hold(id, at.x, at.y, P.viewPx, P.viewPx).then(() => { if (tiles.has(id)) tiles.set(id, true); });
  }
}

/** Empezar a adelantar (o seguir): se puede llamar cuantas veces se quiera. En calidad baja, Three y las piezas esperan a
 *  que la persona ande cerca de entrar (`near`: abrió Recorrer, o vino por un enlace al lugar). */
export function preloadPlaces(near = false) {
  if (!wanted) { wanted = true; holdTiles(); warmIsle(); }
  if (full || (!near && worldRenderMode() === "2d")) return;
  full = true;
  prepareParkPerspective();
  preloadPlayer(state.player, state.progress?.holiday?.gear);
  prefetchModel(lookFor("puerto", PIRI.seed));
  // El perfil y el editor usan el mismo visor. Si falla WebGL, el visor se encarga del modo plano.
  import("../render/three/turntable.js").catch(() => {});
  keepStills(true);
  // la orquesta entera, al final de la fila: son quince personas de una vez
  const B = FERIA.dj.view3d.band;
  if (isOrchestra()) for (const P of playersOf(B, tuning.quality().band)) prefetchModel(lookOfPlayer(B, P));
}

/** Cada cuadro (`index.js → loop`): la temporada llega después del arranque, y una partida lejos suelta todo. */
export function preloadTick(now) {
  if (!wanted) return;
  if (state.running) {
    if (state.arriving || state.parkWalkLoading) return;    // entrando a pie: lo adelantado es justo lo que se va a usar
    wanted = full = false;
    for (const id of tiles.keys()) W.release(id);
    tiles.clear();
    keepStills(false);
    // la partida puede ser ahí mismo: entonces sigue (`attractions.js → warmStills`)
    const far = EFFECTS.view3d.stills.warmM * W.PX_PER_M;
    if ((W.ATTRACTIONS || []).every((A) => Math.hypot(A.x - state.p.x, A.y - state.p.y) > far)) dropStills();
  } else if (now - checked > 1000) {
    checked = now;
    holdTiles();
    const gear = state.progress?.holiday?.gear;
    if (full && !playerReady(state.player, gear)) preparePlayer(state.player, gear);
  }
}

/** Los lugares guardados ahora mismo (para los checks de tools/). */
export const preloadHeld = () => [...tiles.keys()];

/** Qué parte de cada cosa está lista, de 0 a 1. */
export function preloadParts() {
  const parts = Object.fromEntries([...tiles].map(([id, there]) => [id, Number(there)]));
  parts.isle = isleWarm();
  const three = full ? perspectiveReady() : null;     // null: no se pudo, y no hay piezas que esperar
  if (three !== null) Object.assign(parts, { three: Number(three), player: Number(playerReady(state.player, state.progress?.holiday?.gear)), stills: three ? 1 - stillsLeft() : 0 });
  return parts;
}
/** Cuánto hay listo, de 0 a 1: lo mira la barra del arranque. */
export function preloadProgress() {
  if (!wanted) return 1;
  const parts = Object.values(preloadParts());
  return parts.reduce((a, b) => a + b, 0) / parts.length;
}
