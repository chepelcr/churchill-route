// ¿ESTÁ ABIERTA EL AGUA? — la Travesía, Recorrer el estero y las lanchas de la tienda, las tres juntas. Se decide en
// `progression.json → water.open`; `?estero` en la dirección la abre para probarla.
import PROGRESSION from "./progression.json" with { type: "json" };

export const waterOpen = PROGRESSION.water.open
  || (typeof location !== "undefined" && new URLSearchParams(location.search).has("estero"));
