// La plataforma viaja en horizontal. El centro, las ruedas de arrastre, la
// cámara y los pulsadores siguen la misma guía, en metros de cada lugar.
import FERIA from "../render/c2d/feriaAssets.json" with { type: "json" };
import { FARO, FARO_TOWER, FLOOR_M } from "./faro.js";
import { TANK, TANK_TOWER } from "./tank.js";
import { WELL } from "./isleHouse.js";

const I = FERIA.iriria.view3d.isle, RAD = Math.PI / 180;
const islandDeck = { radius: 1.76, halfWidth: 1, halfLength: 0.82, guide: 0.59 };

function route({ hall, tower = null, at, lowM, topM, fromDeg, turnDeg, durationS, lead, landing, deck, secret = false }) {
  // Adelantar la subida para que la esquina delantera libre incluso la
  // contrahuella siguiente. Al llegar arriba el último tramo va a nivel.
  const from = (fromDeg - lead) * RAD, turn = (turnDeg + lead + landing) * RAD;
  const point = (k, radius = deck.radius) => {
    const a = from + turn * k, rise = Math.min(1, k * turn / (turnDeg * RAD));
    return [at[0] + radius * Math.cos(a), at[1] + radius * Math.sin(a), lowM + (topM - lowM) * rise];
  };
  return { hall, tower, secret, at, durationS, from, turn, deck, point, bottom: point(0), top: point(1) };
}

export const STAIRS = route({ ...WELL, hall: "woods", lowM: I.trails.find((t) => t.well).points.at(-1)[2], topM: I.house.floorM + 0.06,
  lead: 61, landing: 36, deck: islandDeck });
export const PASSAGE = route({ ...I.passage, hall: "hollow", lowM: I.hollow.floorM,
  lead: 0, landing: 0, deck: islandDeck, secret: true });
export const LIFTS = [STAIRS, PASSAGE];
export const LIGHTHOUSE = route({
  hall: "faro", tower: FARO_TOWER, at: [0, 0], lowM: 0, topM: FLOOR_M, fromDeg: FARO.stairs.startDeg,
  turnDeg: 360 * FARO.stairs.turns, durationS: FARO.stairs.durationS, lead: 68, landing: 34,
  deck: { radius: 1.52, halfWidth: 1, halfLength: 0.78, guide: 0.44 },
});

export const WATER_TOWER = route({
  hall: "tanque", tower: TANK_TOWER, at: [0, 0], lowM: 0, topM: TANK.floorM, fromDeg: TANK.stairs.startDeg,
  turnDeg: 360 * TANK.stairs.turns, durationS: TANK.stairs.durationS, lead: 68, landing: 34,
  deck: { radius: 1.82, halfWidth: 1, halfLength: 0.78, guide: 0.68 },
});

// Acelera y frena durante el primer y último segundo. En la parte central
// la velocidad angular es constante, aun cuando cambia la tasa de cuadros.
export const BOARD_S = 0.9;
export function liftProgress(L, seconds) {
  const duration = L.durationS - 2 * BOARD_S;
  const t = Math.max(0, Math.min(duration, seconds - BOARD_S));
  if (t < 1) return t * t / (2 * (duration - 1));
  if (t > duration - 1) return 1 - (duration - t) ** 2 / (2 * (duration - 1));
  return (t - 0.5) / (duration - 1);
}
