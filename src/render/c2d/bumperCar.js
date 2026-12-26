// El carrito chocón, aparte para que lo usen la pista (`feriaRides.js`) y quien quiera uno suelto.
import { piece } from "./rigPiece.js";
import { toReach, wheelGrips, wheelLines } from "../../domain/steering.js";
import { frame, hinge, inside } from "../../game/feriaMotion.js";

const pick = (list, i) => list[((i % list.length) + list.length) % list.length];

/** UN CARRITO CHOCÓN en el marco `F` (su piso): la llanta de hule alrededor, la carrocería con su trompa y sus faros, el
 *  asiento, el timón, y la vara que sube a la red del techo con su chispa. */
export function bumperCar(R, F, color, tint, V, i, t, crew = null, guest = null, doors = null) {
  const I = V.inks, [bl, bw] = V.bumperM, [cl, cw] = V.bodyM, [d0, d1] = V.doorM, spark = Math.sin(t * 9 + i * 2.3) > 0.6;
  piece(R, `chocon:${tint}:${spark ? 1 : 0}`, F, (R) => {
    const wall = V.wallM;
    R.at(0.4, () => { R.box(0, 0, 0, V.bumperHM, bl - 0.7, bw, I.bumper); R.box(0, 0, 0, V.bumperHM, bl, bw - 0.7, I.bumper); });
    R.at(0.9, () => {
      const z0 = V.bumperHM, h = V.bodyHM;
      R.box(0, 0, z0, V.floorM, cl, cw, I.seat);
      // cada costado con el hueco de su puerta y su estribo
      for (const e of [-1, 1]) {
        for (const [a, b] of [[-cl / 2, d0], [d1, cl / 2]]) R.box((a + b) / 2, e * (cw - wall) / 2, z0, h, b - a, wall, color);
        R.box((d0 + d1) / 2, e * (bw / 2 + V.stepM[1] / 2), V.stepM[0] - 0.08, V.stepM[0], d1 - d0, V.stepM[1], I.pole);
      }
      R.box(-(cl - wall) / 2, 0, z0, h, wall, cw, color);
      R.box(cl / 2 - V.noseM[0] / 2, 0, z0, V.noseHM + 0.1, V.noseM[0], V.noseM[1], color);
      R.box(cl / 2 - V.noseM[0], 0, z0, h + 0.12, 0.18, cw - 0.1, color);
      R.box(-cl * 0.24, 0, z0 + 0.1, V.driverAtM[1], V.seatM[0], V.seatM[1], I.seat); R.box(-cl * 0.24 - V.seatM[0] / 2, 0, z0, V.seatHM, 0.2, V.seatM[1], I.seat);
      if (R.shadow) return;
      const L = wheelLines(V.wheel.at, V.wheel);
      R.line(L.rim, V.wheel.tubeM, I.bumper); for (const p of [...L.spokes, L.column]) R.line(p, V.wheel.tubeM * 0.9, I.pole);
      for (const e of [-1, 1]) R.glow([cl / 2 + 0.02, e * V.noseM[1] * 0.32, V.noseHM - 0.12], 0.13, I.spark);
    });
    R.at(V.poleM, () => {
      R.line([[-cl / 2 + 0.15, 0, V.bodyHM], [-cl / 2 + 0.15, 0, V.poleM]], V.poleWM, I.pole);
      if (!R.shadow && spark) R.glow([-cl / 2 + 0.15, 0, V.poleM], V.sparkM, I.spark);
    });
  });
  for (const e of [-1, 1]) piece(R, `chocon:puerta:${tint}`, hinge(F, [d1, e * (cw - V.wallM) / 2, V.floorM + 0.02], -1, e, doors?.(e) || 0), (R) => R.at(0.5, () => {
    const w = d1 - d0, h = V.bodyHM - V.floorM - 0.02;
    R.box(w / 2, 0, 0, h, w - 0.04, 0.12, color); for (const s of [-1, 1]) R.line([[w - 0.3, s * 0.09, h - 0.16], [w - 0.12, s * 0.09, h - 0.16]], 0.05, I.pole);
  }));
  // quien maneja, con las manos al timón; a ratos suelta y levanta los brazos
  R.at(F.p[2] + V.headHM, () => crew?.sit(R, `car${i}`, V.person, inside(F, frame([V.driverAtM[0], 0, V.driverAtM[1] - 0.41])),
    Math.sin(t * 0.7 + i * 2.1) > 0.55 ? { guest, arms: "raised" } : { guest, reach: V.hands ??= toReach(wheelGrips(V.wheel.at, V.wheel), [V.driverAtM[0], 0, V.driverAtM[1] - 0.41]) }));
}
