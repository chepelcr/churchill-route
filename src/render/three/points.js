// Un punto del mundo (px y metros de alto) en los ejes de three. Aparte de `geometry.js`, que se usa también en el hilo
// que arma la isla (`still.worker.js`) y no puede traer el mundo.
import { PX_PER_M } from "../../domain/units.js";

export function surfacePoint(x, y, height) {
  return [x / PX_PER_M, height, y / PX_PER_M];
}

export function polygonPoints(pts, height) {
  const points = [];
  for (let i = 0; i < pts.length; i += 2) points.push(surfacePoint(pts[i], pts[i + 1], height));
  return points;
}
