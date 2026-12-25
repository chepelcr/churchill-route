// src/avatar/art.js — LA ROPA QUE EL JUEGO LE SUMA AL PERSONAJE DE TSURU.
//
// El personaje y su 3D son del paquete `@chepelcr/tsuru-design-system` (ver ORIGEN.md). Lo que se compra o se gana en el
// juego —los uniformes de fútbol, las piezas de Urtech, los artistas— es data de aquí, y se registra una sola vez. Lo
// importan `index.js` y el worker que talla: quien dibuje sin pasar por ahí vería a la gente sin esa ropa.
import { defineArt } from "@chepelcr/tsuru-design-system/avatar3d";
import AVATARS from "../assets/avatars.json" with { type: "json" };
import FOOTBALL from "../content/football.json" with { type: "json" };

defineArt({ kits: FOOTBALL.kits, wear: AVATARS.wear, performers: AVATARS.performers });
