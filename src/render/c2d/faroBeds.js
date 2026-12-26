import { WORLD2D as W } from "../../world2d/index.js";
import { DOOR_ANG, FARO, faroBeds, inBed, PLAZA_R, plazaPath, plazaStreet } from "../../domain/faro.js";
import { asTexture, ctx, flatMultiPath, hash01 } from "./gfx.js";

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
// LA PLAZOLETA DEL FARO (`domain/faro.js`): la concha de adoquín con su orla ocre, el aro ocre alrededor de la torre y las franjas rojas
// paralelas del lado del mar. `clip`: recortada al piso de la explanada, para no montarse en las piedras; sin él, la segunda pasada, con la
// acera ya pintada, la lleva hasta la calle igual que a las islas de arena
let faroPlaza = null;
export function plazaOf() {
  const f = W.landmarkById("faro"); if (!f) return null;
  if (faroPlaza?.x === f.x && faroPlaza.y === f.y) return faroPlaza;
  const Q = FARO.plaza, ppm = W.PX_PER_M, c = Math.cos(DOOR_ANG), s = Math.sin(DOOR_ANG), at = (u, v) => [f.x + (u * c - v * s) * ppm, f.y + (u * s + v * c) * ppm];
  const path = new Path2D();
  for (const [k, ...n] of plazaPath) { const p = []; for (let i = 0; i < n.length; i += 2) p.push(...at(n[i], n[i + 1])); path[{ M: "moveTo", L: "lineTo", Q: "quadraticCurveTo", C: "bezierCurveTo" }[k]](...p); }
  for (const p of plazaStreet) path.lineTo(...at(...p));
  path.closePath();
  const stripes = new Path2D();
  const { n, everyM, insetM, arcM } = Q.stripes;
  for (let i = 0; i < n; i++) { const v = (i - (n - 1) / 2) * everyM, u = insetM - arcM[0] * Math.sqrt(1 - (v / arcM[1]) ** 2), d = Q.stripeLenM, w = Q.stripeWM / 2, a = [[u, v - w], [u, v + w], [u + d, v + w], [u + d, v - w]].map((p) => at(...p)); a.forEach((p, i) => stripes[i ? "lineTo" : "moveTo"](...p)); stripes.closePath(); }
  // el adoquín, a mata junta
  const joints = new Path2D(), [L, H] = Q.brickM, R = PLAZA_R, FAR = FARO.grounds.beds[0].streetM;
  for (let v = -R; v <= R; v += H) { joints.moveTo(...at(-R, v)); joints.lineTo(...at(FAR, v)); }
  for (let v = -R, odd = 0; v < R; v += H, odd ^= 1) for (let u = -R + odd * L / 2; u <= FAR; u += L) { joints.moveTo(...at(u, v)); joints.lineTo(...at(u, v + H)); }
  const band = (W.MALECON || []).find((B) => B.style === "esplanade");
  return (faroPlaza = { x: f.x, y: f.y, path, stripes, joints, floor: band && flatMultiPath(band.polys?.length ? band.polys : [band.poly]) });
}
export function drawFaroPlaza(view, clip = false) {
  const f = W.landmarkById("faro"), ppm = W.PX_PER_M; if (!f || !seenDisc(view, f.x, f.y, 50 * ppm)) return;
  const P = plazaOf(), Q = FARO.plaza, [r0, r1] = Q.ringRM;
  ctx.save(); if (clip && P.floor) ctx.clip(P.floor, "evenodd"); ctx.clip(P.path);
  ctx.fillStyle = Q.brick; ctx.fill(P.path); ctx.fillStyle = Q.stripe; ctx.fill(P.stripes);
  ctx.strokeStyle = Q.border; ctx.lineWidth = Q.borderM * 2 * ppm; ctx.stroke(P.path);
  ctx.lineWidth = (r1 - r0) * ppm; ctx.beginPath(); ctx.arc(f.x, f.y, (r0 + r1) / 2 * ppm, 0, Math.PI * 2); ctx.stroke();
  // las juntas, sólo donde se alcanzan a ver
  if (asTexture() || ctx.getTransform().a > 2.4) { ctx.strokeStyle = Q.joint; ctx.lineWidth = 0.09 * ppm / 2; ctx.stroke(P.joints); }
  ctx.restore();
}
