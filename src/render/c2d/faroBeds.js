import { WORLD2D as W } from "../../world2d/index.js";
import { DOOR_ANG, FARO, faroBeds, inBed } from "../../domain/faro.js";
import { ctx, hash01 } from "./gfx.js";

const seenDisc = (v, x, y, r) => x + r > v.x0 && x - r < v.x1 && y + r > v.y0 && y - r < v.y1;
// LAS ISLAS DE ARENA de los lados del abanico: la arena con su grano; los arbustos y el zacate se levantan en `faroGarden.js`
let faroSand = null;
/** `clip`: sólo dentro de ese contorno (la explanada). Sin él, hasta la calle: se llama otra vez con la acera ya pintada. */
export function drawFaroBeds(view, clip = null) {
  const f = W.landmarkById("faro"), G = FARO.grounds, ppm = W.PX_PER_M; if (!f || !seenDisc(view, f.x, f.y, 50 * ppm)) return;
  if (faroSand?.x !== f.x) {
    const c = Math.cos(DOOR_ANG), s = Math.sin(DOOR_ANG), at = (u, v) => [f.x + (u * c - v * s) * ppm, f.y + (u * s + v * c) * ppm], path = new Path2D(), grain = G.sand.grain.map(() => new Path2D());
    for (const B of faroBeds) {
      B.floor.forEach((p, i) => path[i ? "lineTo" : "moveTo"](...at(...p))); path.closePath();
      const us = B.ring.map((p) => p[0]), vs = B.ring.map((p) => p[1]), u0 = Math.min(...us), v0 = Math.min(...vs), w = Math.max(...us) - u0, h = Math.max(...vs) - v0;
      for (let i = 0; i < w * h * G.sand.grainPerM2; i++) { const u = u0 + hash01(i * 1.37 + v0) * w, v = v0 + hash01(i * 2.11 + 5) * h; if (!inBed(u, v)) continue; const [x, y] = at(u, v), r = 0.12 + hash01(i * 3.3) * 0.3, P = grain[i % grain.length]; P.moveTo(x + r, y); P.arc(x, y, r, 0, Math.PI * 2); }
    }
    faroSand = { x: f.x, path, grain };
  }
  ctx.save(); if (clip) ctx.clip(clip, "evenodd");
  ctx.fillStyle = G.sand.ink; ctx.fill(faroSand.path); G.sand.grain.forEach((ink, i) => { ctx.fillStyle = ink; ctx.fill(faroSand.grain[i]); });
  ctx.strokeStyle = G.sand.edge; ctx.lineWidth = 0.22 * ppm; ctx.stroke(faroSand.path); ctx.restore();
}
