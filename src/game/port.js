import { WORLD2D as W } from "../world2d/index.js";
import { acceptVisit, earned, observe, passport, redeem, stamps, stopVisit, target } from "../domain/port.js";
import { FARO_DESTINATION, faroLevel } from "./faroWalk.js";
import { study } from "../app/phaseZero.js";
import { economy } from "./economy.js";
import { isGuestProgress, saveProgress } from "./progress.js";
import { state } from "./state.js";
import { sfx } from "./audio.js";

// La fase local no emite operaciones a una billetera de cuenta.
export function localBook() {
  return state.progress && isGuestProgress() && !economy.linked ? passport(state.progress) : null;
}

function award(book, attempt) {
  const item = redeem(book, attempt);
  if (!item) return;
  if (item.reward.coins) economy.addCoins(item.reward.coins, "passport");
  else saveProgress();
  if (item.type === "visit") {
    study?.port("finish");
    sfx.play("perfect");
  } else study?.port("achievement");
  state.portPrize = { item, until: performance.now() + 4300 };
}

export function achievement(id) {
  const book = localBook();
  if (!book) return;
  const attempt = observe(book, { type: "achievement", id });
  if (attempt) award(book, attempt);
}

// Las visitas nacen del recorrido libre. No se eligen destinos ni se
// transmiten coordenadas. Al entrar a la torre empieza el intento y al
// salir sin subir termina. Los demás sellos se descubren en el mismo paso.
export function checkVisit() {
  if (state.mode !== "explore" || state.exploreRealm !== "ciudad" || state.paused || state.over ||
      state.arriving || state.portPrize?.item.type === "visit") return;
  const walk = state.parkWalk;
  if (walk && (walk.phase !== "walking" || walk.greeting || walk.play || walk.visit ||
      walk.photo || walk.library || walk.lift)) return;
  const book = localBook(), at = walk?.actor || state.p;
  if (!book || !at) return;
  for (const place of stamps) {
    if (earned(book, place.id)) continue;
    const tower = place.id === FARO_DESTINATION;
    if (tower && (walk?.place !== FARO_DESTINATION || walk.faroZ == null)) continue;
    const lm = W.landmarkById(place.location);
    if (!lm) continue;
    const meters = Math.hypot(lm.x - at.x, lm.y - at.y) / W.PX_PER_M;
    if (!(meters <= place.radiusM)) continue;
    const started = acceptVisit(book, place.id);
    study?.port("start");
    const attempt = observe(book, { id: place.id, type: "visit", meters,
      heightM: tower ? walk.faroZ - faroLevel() : null });
    if (attempt) award(book, attempt);
    else if (started) saveProgress();
    return;
  }
  if (target(book)) {
    stopVisit(book);
    study?.port("stop");
    saveProgress();
  }
}
