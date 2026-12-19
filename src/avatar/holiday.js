// La ropa de Churchill se superpone al perfil de Tsuru. Al quitarla reaparece el atuendo original.
export const band = { suit: true, hat: "bandHat", drum: true };
export const products = { uniform: 200, bandHat: 50, drum: 75, santa: 75, lantern: 150, cane: 50, staff: 60 };
// Los dos bastones se llevan en la misma mano: el de caramelo (`cane`) o el de madera de José (`staff`).
export const STICKS = ["cane", "staff"];
export function dressForVilla(profile, gear, live = false) {
  if (!profile || !gear || !(gear.hat || gear.suit || gear.drum)) return profile;
  const result = { ...profile };
  if (gear.suit) Object.assign(result, {
    uniform: true, dress: null, bag: null,
    top: { id: "jacket", color: "#c52b3c" },
    bottom: { id: "trousers", color: "#193354" },
    shoes: { id: "boots", color: "#38222b" },
  });
  result.accessories = profile.accessories.filter(a => !(gear.hat && ["cap", "hat", "headband"].includes(a.id)));
  if (gear.hat) result.accessories.push({ id: gear.hat, color: "#cc283a" });
  if (gear.drum && !live) result.accessories.push({ id: "drum", color: "#b52039" });
  return result;
}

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
export function handItems(holiday, walk) {
  if (!holiday || walk?.visit?.ride || (walk && walk.phase !== "walking")) return {};
  if (holiday.gear.drum) return walk?.visit ? {} : { drum: true, hideRightStick: !!walk?.bellPull };
  const light = holiday.active && holiday.lanterns.find(l => l.ready && l.id === holiday.active);
  const stick = holiday.gear.staff ? "wood" : holiday.gear.cane ? "candy" : false;
  return { cane: !walk?.visit && !walk?.bellPull && stick, light };
}
