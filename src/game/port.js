import { WORLD2D as W } from "../world2d/index.js";
import { acceptVisit, atVisitHeight, earned, findOf, observe, passport, redeem, stamps, stopVisit, target } from "../domain/port.js";
import { FARO_DESTINATION, balconyPortrait, faroLevel, inviteToDrive } from "./faroWalk.js";
import { study } from "../app/phaseZero.js";
import { economy } from "./economy.js";
import { saveProgress } from "./progress.js";
import { state } from "./state.js";
import { sfx } from "./audio.js";

// El pasaporte de la partida abierta: la del aparato, o la copia de la cuenta (`account/levels.js` la junta con Tsuru).
export function portBook() {
  return state.progress ? passport(state.progress) : null;
}

// Posar sólo para el cuadro que se guarda. La cámara mira hacia la linterna
// desde fuera del balcón. El personaje jugable nunca se mueve del descansillo.
function souvenir(item, date, shot) {
  const photo = { pending: true, date, stamp: item.id, subject: !!state.parkWalk };
  photo.shown = new Promise((show) => { photo.show = show; });   // la hoja la enseña sin esperar a que se guarde
  const walk = state.parkWalk;
  if (walk && item.id === FARO_DESTINATION) {
    const { x, y, ang, z: h, floor } = balconyPortrait();
    const d = W.PX_PER_M * 5.4;
    photo.actor = { x, y, ang };
    photo.floor = floor;
    photo.pose = { eye: [x + d * Math.cos(ang), y + d * Math.sin(ang), h + 2.65],
      aim: [x, y, h + 1.65], up: [0, 0, 1], fovDeg: 45, free: 1 };
  } else if (walk && shot) {
    Object.assign(photo, shot);
  } else if (walk) {
    photo.actor = { ...walk.actor, ang: walk.cameraFacing + Math.PI };
  }
  return photo;
}

function award(book, attempt, shot) {
  const item = redeem(book, attempt);
  if (!item) return;
  if (item.id === FARO_DESTINATION) book.intro = "drive";
  if (!item.reward.coins || !economy.claimGift(findOf(item), { coins: item.reward.coins })) saveProgress();
  if (item.type === "visit") {
    study?.port("finish");
    sfx.play("perfect");
  } else study?.port("achievement");
  state.portPrize = { item, until: performance.now() + 4300,
    photo: item.type === "visit" ? souvenir(item, book.entries[item.id].completedAt, shot) : null };
}

export function finishIntro() {
  const book = portBook();
  if (book?.intro !== "drive") return;
  book.intro = "done";
  saveProgress();
}

export function achievement(id) {
  const book = portBook();
  if (!book) return;
  const attempt = observe(book, { type: "achievement", id });
  if (attempt) award(book, attempt);
}

/** UN SELLO QUE SE ENCUENTRA, sin hito en el mapa. `shot`: cómo se toma su foto ({ actor, pose }). */
export function findStamp(id, shot) {
  const book = portBook();
  if (!book || !acceptVisit(book, id)) return;
  const attempt = observe(book, { type: "visit", id, meters: 0 });
  if (attempt) award(book, attempt, shot);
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
  const book = portBook(), at = walk?.actor || state.p;
  if (!book || !at) return;
  for (const place of stamps) {
    const tower = place.id === FARO_DESTINATION;
    const practice = tower && walk?.revisit;
    if (!practice && earned(book, place.id)) continue;
    if (tower && (walk?.place !== FARO_DESTINATION || walk.towerZ == null)) continue;
    const lm = W.landmarkById(place.location);
    if (!lm) continue;
    const meters = Math.hypot(lm.x - at.x, lm.y - at.y) / W.PX_PER_M;
    if (!(meters <= place.radiusM)) continue;
    const heightM = tower ? walk.towerZ - faroLevel() : null;
    if (practice) {
      // Repetir la conversación sin abrir un intento ni tocar la foto o el saldo.
      if (atVisitHeight(place, heightM)) inviteToDrive(walk);
      return;
    }
    const started = acceptVisit(book, place.id);
    study?.port("start");
    const attempt = observe(book, { id: place.id, type: "visit", meters, heightM });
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
