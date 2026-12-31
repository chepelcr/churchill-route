import "./art.js";
import { dressInGear } from "@chepelcr/tsuru-design-system/avatar3d";
import { lanternDesign } from "../domain/villaLights.js";
import ECONOMY from "../content/economy.json" with { type: "json" };

// La ropa de Churchill se superpone al perfil de Tsuru. Al quitarla reaparece el atuendo original.
export const band = { suit: true, hat: "bandHat", drum: true };
export const products = ECONOMY.villa.prices;
// Los dos bastones se llevan en la misma mano: el de caramelo (`cane`) o el de madera de José (`staff`).
export const STICKS = ["cane", "staff"];
/** ¿Lleva puesto el tambor en este momento? En una visita o en un juego, no. */
export const carriesDrum = (holiday, walk) => !!handItems(holiday, walk).drum;

/** `bare`: vestido sin el tambor (quien maneja, quien anda en un juego). Qué tapa qué es del paquete: Tsuru Account viste igual. */
export const dressForVilla = dressInGear;

// Equipar cambia la selección. Subir a una atracción sólo libera las manos durante la visita.
export function selectGear(holiday, gear) {
  holiday.gear = { ...gear };
  if (gear.drum) {
    holiday.gear.cane = false;
    holiday.gear.staff = false;
    holiday.active = null;
  }
}
export function selectLight(holiday, id) {
  holiday.active = id;
  if (id != null) holiday.gear = { ...holiday.gear, drum: false };
}
/** Lo que lleva en las manos un personaje QUIETO —el perfil, el editor, la tienda—, para el visor 3D. */
export function heldFor(gear, holiday) {
  if (!gear || gear.drum) return null;
  const kit = holiday?.active && holiday.lanterns?.find(l => l.ready && l.id === holiday.active);
  const cane = gear.staff ? "wood" : gear.cane ? "candy" : null;
  return cane || kit ? { cane, lantern: kit ? lanternDesign(kit) : null } : null;
}
export function handItems(holiday, walk) {
  if (!holiday || walk?.visit?.ride || walk?.visit?.feria || walk?.play?.kind === "kart" || (walk && walk.phase !== "walking")) return {};
  if (holiday.gear.drum) return walk?.visit ? {} : { drum: true, hideRightStick: !!walk?.bellPull };
  const light = holiday.active && holiday.lanterns.find(l => l.ready && l.id === holiday.active);
  const stick = holiday.gear.staff ? "wood" : holiday.gear.cane ? "candy" : false;
  return { cane: !walk?.visit && !walk?.bellPull && stick, light };
}
