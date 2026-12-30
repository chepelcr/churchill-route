// LAS PISCINAS EN EL LIENZO: se ve que son hondas —la pared del vaso y el fondo corrido por el pinhole de la cámara— y el agua es la
// misma de todo el juego: la hoja de la tarjeta (`seaSheet.js`) o, en 2D, el oleaje del lienzo bien abrigado. En la textura del
// suelo 3D el vaso se RECORTA: su fondo, sus paredes y su agua son de la escena (`three/sea.js → buildPool`).
import { POOL } from "../../domain/pools.js";
import { state } from "../../game/state.js";
import { liftPoint } from "./depth.js";
import { aabbInView, asTexture, ctx, flatPath, flatUnseen, mixColor, weatherColors } from "./gfx.js";
import { blitSea, hasSeaSheet } from "./seaSheet.js";
import { drawWaterPixels, drawSwell, poolCaustics } from "./water.js";

export function paintPool(p, view, t) {
  if (flatUnseen() || !aabbInView(p, view, 4)) return;
  if (!p._path) { p._path = flatPath(p.pts, true); }
  ctx.save(); ctx.clip(p._path);
  if (asTexture()) { ctx.globalCompositeOperation = "destination-out"; ctx.fillStyle = POOL.wall; ctx.fill(p._path); ctx.restore(); return; }
  if (hasSeaSheet()) {
    ctx.fillStyle = POOL.wall; ctx.fill(p._path);
    // el fondo, visto desde arriba: el contorno corrido por su hondura
    const mid = (POOL.depthM[0] + POOL.depthM[1]) / 2; ctx.fillStyle = POOL.tile; ctx.beginPath();
    for (let i = 0; i < p.pts.length; i += 2) { const q = liftPoint(state.cam, p.pts[i], p.pts[i + 1], -mid); i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]); }
    ctx.fill();
    blitSea();
  } else {
    const C = weatherColors(), g = ctx.createLinearGradient(p.x0, p.y0, p.x1, p.y1); g.addColorStop(0, C.waterTop); g.addColorStop(1, mixColor(C.waterTop, C.waterBot, 0.5));
    ctx.fillStyle = g; ctx.fill(p._path);
    drawWaterPixels(p, () => { drawSwell(p, t, 0.95); poolCaustics(p, t); });
  }
  ctx.restore();
}
