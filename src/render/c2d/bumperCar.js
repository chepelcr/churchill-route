// El carrito chocón, aparte para que lo usen la pista (`feriaRides.js`) y quien quiera uno suelto.
import { piece } from "./rigPiece.js";
import { frame, inside } from "../../game/feriaMotion.js";

const pick = (list, i) => list[((i % list.length) + list.length) % list.length];

/** UN CARRITO CHOCÓN en el marco `F` (su piso): la llanta de hule alrededor, la carrocería con su trompa y sus faros, el
 *  asiento, el timón, y la vara que sube a la red del techo con su chispa. */
export function bumperCar(R, F, color, tint, V, i, t, crew = null, guest = null) {
  const I = V.inks, [bl, bw] = V.bumperM, [cl, cw] = V.bodyM, spark = Math.sin(t * 9 + i * 2.3) > 0.6;
  piece(R, `chocon:${tint}:${spark ? 1 : 0}`, F, (R) => {
    const wall = V.wallM;
    R.at(0.4, () => { R.box(0, 0, 0, V.bumperHM, bl - 0.7, bw, I.bumper); R.box(0, 0, 0, V.bumperHM, bl, bw - 0.7, I.bumper); });
    R.at(0.9, () => {
      const z0 = V.bumperHM, h = V.bodyHM;
      R.box(0, 0, z0, z0 + 0.1, cl, cw, I.seat);
      for (const e of [-1, 1]) R.box(0, e * (cw - wall) / 2, z0, h, cl, wall, color);
      R.box(-(cl - wall) / 2, 0, z0, h, wall, cw, color);
      R.box(cl / 2 - V.noseM[0] / 2, 0, z0, V.noseHM + 0.1, V.noseM[0], V.noseM[1], color);
      R.box(cl / 2 - V.noseM[0], 0, z0, h + 0.12, 0.18, cw - 0.1, color);
      R.box(-cl * 0.24, 0, z0 + 0.1, V.driverAtM[1], V.seatM[0], V.seatM[1], I.seat); R.box(-cl * 0.24 - V.seatM[0] / 2, 0, z0, V.seatHM, 0.2, V.seatM[1], I.seat);
      if (R.shadow) return;
      const w = cl / 2 - V.noseM[0] - 0.42, c = R.circle([w, 0, h + 0.2], [0.35, 0, 0.94], [0, 1, 0], 0.3, 14);
      R.line([...c, c[0]], 0.07, I.bumper); R.line([[w + 0.35, 0, h - 0.15], [w, 0, h + 0.2]], 0.07, I.pole);
      for (const e of [-1, 1]) R.glow([cl / 2 + 0.02, e * V.noseM[1] * 0.32, V.noseHM - 0.12], 0.13, I.spark);
    });
    R.at(V.poleM, () => {
      R.line([[-cl / 2 + 0.15, 0, V.bodyHM], [-cl / 2 + 0.15, 0, V.poleM]], V.poleWM, I.pole);
      if (!R.shadow && spark) R.glow([-cl / 2 + 0.15, 0, V.poleM], V.sparkM, I.spark);
    });
  });
  // quien maneja, con las manos al timón; a ratos suelta y levanta los brazos
  R.at(F.p[2] + V.headHM, () => crew?.sit(R, `car${i}`, V.person, inside(F, frame([V.driverAtM[0], 0, V.driverAtM[1] - 0.41])),
    Math.sin(t * 0.7 + i * 2.1) > 0.55 ? { guest, arms: "raised" } : { guest, reach: V.hands }));
}
