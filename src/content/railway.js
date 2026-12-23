// ¿SALE EL TREN AL PUERTO EN EL MENÚ? Se decide en `progression.json → railway.open`; `?tren` en la dirección lo muestra para probarlo.
import PROGRESSION from "./progression.json" with { type: "json" };

export const railwayOpen = PROGRESSION.railway.open
  || (typeof location !== "undefined" && new URLSearchParams(location.search).has("tren"));
