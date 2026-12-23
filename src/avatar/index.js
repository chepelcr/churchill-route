// src/avatar/index.js — LA ÚNICA PUERTA A LOS AVATARES.
//
// El juego importa de aquí y nunca de `./tsuru/`: el port de Tsuru se puede volver a
// sacar entero (ver ORIGEN.md) sin tocar a ninguno de sus lectores.

export {
  ALL_LAYERS, FRAMES, HEAD_ROWS, INK, PAD, SPRITE_SIZE, composeAvatar, cropSprite,
} from "./tsuru/compose.js";
export {
  DEFAULT_AVATAR, avatarKey, catalog, item, normalizeAvatar, pieceColor, poseFor, validateAvatar,
} from "./tsuru/schema.js";
export { randomAvatar, seedOf } from "./random.js";
export { Raster } from "./tsuru/raster.js";
export { avatarInks, identityOf, lookFor } from "./people.js";
export { crownRows, statureOf } from "./voxel.js";
export { portraitHead } from "./busts.js";
export { kitColor, kitOf, wearKit } from "./kits.js";
export { performerLook } from "./performers.js";
export { WEAR, toggleWear, toggleAccessory } from "./wear.js";
