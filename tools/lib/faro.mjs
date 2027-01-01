import { DOOR_ANG, FLOOR_M, angleOf, PITCH_M } from "../../src/domain/faro.js";

// Saltar sólo el tramo de escaleras. La visita y el premio pasan por la física real.
export { FLOOR_M };
export function onStair(page, z) {
  return page.evaluate(([angle, height]) => {
    const W = window.WORLD2D, f = W.landmarkById("faro"), w = Game.state.parkWalk;
    Object.assign(w.actor, { x: f.x + Math.cos(angle) * W.PX_PER_M * 1.5,
      y: f.y + Math.sin(angle) * W.PX_PER_M * 1.5, ang: angle + Math.PI / 2 });
    w.towerZ = W.groundZAt(f.x, f.y) + height;
    w.footHeightM = height;
    w.cameraFacing = w.lookYaw = w.actor.ang;
    w.vx = w.vy = 0;
    w.stairForward = w.stairDir = null;
  }, [angleOf(z / PITCH_M * 2 * Math.PI) + DOOR_ANG, z]);
}
