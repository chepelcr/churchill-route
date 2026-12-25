// src/avatar/nativityCast.js — EL REPARTO DEL PESEBRE como personas de Tsuru. Sus trajes los cuelga el paquete
// (`costumePieces`); quién es cada quien es data del juego. Puro: sin DOM.
import { headProfile } from "@chepelcr/tsuru-design-system/avatar3d";
import AVATARS from "../assets/avatars.json" with { type: "json" };

/**
 * LA FIGURA DEL PESEBRE como persona de Tsuru: el perfil (su peinado, su barba, su estatura del reparto en
 * `avatars.json → nativity.cast`; su piel, su pelo y su túnica de las tintas del pesebre) para el papel `role`.
 * `people` es `materials.json → seasons.nativity.people`.
 */
export function nativityProfile(role, people) {
  const cast = AVATARS.nativity.cast[role], look = people[role];
  if (!cast || !look) return null;
  return {
    v: 2, body: "standard", height: cast.height || 0, weight: 0,
    ...headProfile(cast, look),
    // El vestido largo da la forma del cuerpo de la túnica y sus pliegues.
    top: null, bottom: null, dress: { id: "long", color: look.robe[2] },
    shoes: { id: "sandals", color: look.robe[0] }, bag: null, accessories: [],
    wheelchair: { enabled: false, model: "classic", color: "#2b2f36" },
  };
}
