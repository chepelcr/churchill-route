import { surfGain } from "../domain/surf.js";
import { PX_PER_M as ppm } from "../domain/units.js";
import { metresToWater } from "../render/coast.js";
import { insideFaro } from "./faroWalk.js";
import { isleCoastM } from "./isleWalk.js";
import { stormLevel } from "./daynight.js";
import { sfx } from "./audio.js";
import { state } from "./state.js";

// La distancia cambia despacio. La envolvente, en cambio, se evalúa una
// vez por cuadro con el mismo tiempo de presentación que recibe el mar.
let last = null;
export function updateSurf(t) {
  if (!sfx.ready || state.paused || state.over) return;
  const w = state.parkWalk, p = w?.actor || state.p;
  if (!p || state.arriving || state.inMunicipalTunnel && !w) {
    sfx.waves(0);
    return;
  }
  const { x, y } = p;
  if (!last || t - last.t > 0.18 || Math.hypot(x - last.x, y - last.y) > ppm * 1.5) {
    const island = w?.place === "feria" ? isleCoastM(x, y) : null;
    last = { x, y, t, distance: island ?? metresToWater(x, y) };
  }
  const indoor = w?.towerZ != null && insideFaro(p, w.towerZ);
  const height = Math.max(0, w?.footHeightM || 0);
  const loss = indoor ? 0.18 : w?.visit?.feria ? 0.36 : 1;
  sfx.waves(loss * surfGain(Math.hypot(last.distance, height), t, stormLevel()));
}
