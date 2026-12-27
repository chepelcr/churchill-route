// EL AGUA DE LA TARJETA SOBRE EL LIENZO: en el mundo mixto el agua del mapa la dibuja el mismo sombreador que la vista de abajo
// (`three/sea.js → paintOnMap`), a plomo, y aquí se pone sobre el suelo del lienzo, que lleva la arena del fondo. Sin hoja
// (calidad baja, 2D), el lienzo pinta su propia agua (`water.js`).
import { ctx } from "./gfx.js";
let sheet = null;
export function setSeaSheet(s) { sheet = s; }
export const hasSeaSheet = () => !!sheet;
/** Pone la hoja en su sitio, recortada a `path` (coordenadas del mundo) si viene. */
export function blitSea(path = null) {
  if (!sheet) return false;
  ctx.save(); if (path) ctx.clip(path);
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.imageSmoothingEnabled = false;
  ctx.drawImage(sheet.canvas, sheet.sx, sheet.sy, sheet.sw, sheet.sh, 0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.restore(); return true;
}
