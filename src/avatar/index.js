// src/avatar/index.js — LA ÚNICA PUERTA A LOS AVATARES.
//
// La persona, su dibujo, su cuerpo en vóxeles y su paso son del paquete compartido con Tsuru Account (ver ORIGEN.md).
// El juego los importa de aquí y nunca del paquete directo: así la ropa del juego (`art.js`) ya está registrada y el
// tallado corre en su worker, antes de que alguien dibuje.
import "./art.js";
import { useCarverWorker, wearIds } from "@chepelcr/tsuru-design-system/avatar3d";

useCarverWorker(() => new Worker(new URL("./worker.js", import.meta.url), { type: "module" }));

export * from "@chepelcr/tsuru-design-system/avatar3d";
/** Las piezas de la tienda que se ponen encima, en el orden en que se pintan. */
export const WEAR = wearIds();
export { randomAvatar, seedOf } from "./random.js";
export { avatarInks, identityOf, inMood, lookFor } from "./people.js";
export { portraitHead } from "./busts.js";
export { nativityProfile } from "./nativityCast.js";
