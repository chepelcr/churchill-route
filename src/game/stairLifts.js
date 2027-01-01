// Un mismo viaje en los dos caracoles y en el pasaje secreto. Las
// coordenadas locales se convierten al mundo sólo al mover a quien viaja.
import { achievement } from "./port.js";
import { BOARD_S, LIGHTHOUSE, LIFTS, liftProgress } from "../domain/stairLifts.js";
import { DOOR_ANG, FARO } from "../domain/faro.js";
import { isleOf } from "../domain/isle.js";
import { fromIsle, isleAngle, isleLevel, toIsle } from "./isleWalk.js";
import { faroLevel, fromFaro, toFaro } from "./faroWalk.js";
import FERIA from "../render/c2d/feriaAssets.json" with { type: "json" };
import { state } from "./state.js";
import { t } from "../i18n/index.js";

const V = FERIA.iriria.view3d, I = V.isle, { hypot, sin, cos, min, max } = Math;
const TOWER = [LIGHTHOUSE], approach = I.trails.find((t) => t.well).points.at(-1);
const balconyR = FARO.lantern.rM + 0.5;
const balcony = FARO.lantern.exitDeg * Math.PI / 180;

// El pasaje de oro es una atracción. Los caracoles sólo ofrecen la
// plataforma cuando el avatar utiliza silla, también al ejecutar la acción.
const available = (L) => L.secret || state.player?.avatar?.wheelchair?.enabled;

// Los pulsadores están en los descansos, en sitios distintos en cada piso.
export function liftOffer(walk) {
  if (walk?.phase !== "walking" || walk.play || walk.lift || walk.visit || walk.trail || walk.photo || walk.library) return null;
  const tower = walk.faroZ != null;
  if (!tower && walk.isleZ == null) return null;
  const [u, v] = (tower ? toFaro : toIsle)(walk.actor.x, walk.actor.y);
  const z = tower ? walk.faroZ - faroLevel() : walk.isleZ - isleLevel();
  for (const L of tower ? TOWER : LIFTS) {
    if (!available(L)) continue;
    const up = Math.abs(z - L.bottom[2]) < 0.22, stop = up ? L.bottom : L.top;
    if (Math.abs(z - stop[2]) >= 0.22 || hypot(u - stop[0], v - stop[1]) > (L.secret ? 1 : 1.65)) continue;
    return {
      key: L.secret ? up ? "isle.secretUp" : "isle.secretDown" : up ? "isle.liftUp" : "isle.liftDown",
      run() {
        if (walk.lift || !available(L)) return;
        const rot = tower ? DOOR_ANG : isleAngle();
        walk.lift = { L, rot, up, u, v, z, facing: walk.actor.ang, yaw: walk.cameraFacing, elapsed: 0, focus: 0, k: up ? 0 : 1 };
        walk.vx = walk.vy = walk.stride = 0;
        walk.running = false;
        state.storyTip = null;
      },
    };
  }
}

const easeLift = (x) => { const k = min(1, max(0, x)); return k * k * (3 - 2 * k); };
const face = (a, b, k) => a + Math.atan2(sin(b - a), cos(b - a)) * k;

export function advanceLift(walk, dt, ground) {
  const ride = walk.lift, { L, up, u, v, z } = ride, a = walk.actor;
  const time = ride.elapsed += dt, remaining = L.durationS - time;
  const board = easeLift(time / BOARD_S), exit = easeLift(1 - remaining / BOARD_S);
  ride.focus = board * (1 - exit);
  const k = liftProgress(L, time);
  ride.k = up ? k : 1 - k;
  const [x, y, h] = L.point(ride.k);
  const tower = L === LIGHTHOUSE;
  [a.x, a.y] = (tower ? fromFaro : fromIsle)(u + (x - u) * board, v + (y - v) * board);
  const height = (tower ? faroLevel() : isleLevel()) + z + (h - z) * board;
  if (tower) walk.faroZ = height;
  else walk.isleZ = height;
  walk.footHeightM = height - ground(a.x, a.y);

  // La silla sigue la tangente sin inclinarse. Al salir queda mirando hacia
  // la puerta, la estrella o el camino de regreso, según el descanso.
  const rot = ride.rot, radial = ride.radial = rot + L.from + L.turn * ride.k;
  const tangent = radial + (up ? 1 : -1) * Math.PI / 2;
  let angle = radial;
  if (tower) angle = rot + (up ? Math.atan2(balconyR * sin(balcony) - y, balconyR * cos(balcony) - x) : Math.atan2(-y, FARO.tower.baseRM - x));
  else if (!L.secret) angle = rot + (up ? I.house.doorDeg * Math.PI / 180 : Math.atan2(approach[1] - y, approach[0] - x));
  const heading = face(tangent, angle, exit);
  a.ang = board === 1 ? heading : face(ride.facing, heading, board);
  walk.lookYaw = walk.cameraFacing = board === 1 ? heading : face(ride.yaw, heading, board);
  if (remaining <= 0) {
    delete walk.lift;
    walk.discoverIn = 0;
    if (L.secret && up) {
      (walk.seen ??= new Set()).add("star");
      achievement("s5");
      walk.seen.add(isleOf(V).biome(x, y, h));
      state.storyTip = t("isle.star");
    }
  }
}
