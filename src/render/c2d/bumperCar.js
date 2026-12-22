// El carrito chocón, aparte para que lo usen la pista (`feriaRides.js`) y quien quiera uno suelto.
const pick = (list, i) => list[((i % list.length) + list.length) % list.length];

/** UN CARRITO CHOCÓN: la llanta de hule alrededor, la carrocería con su trompa, el asiento, el
 *  chofer, y la vara que sube a la red del techo con su chispa. (u, v) en metros dentro del juego. */
export function bumperCar(R, u, v, ang, z, color, V, i, t, crew = null) {
  const I = V.inks, ca = Math.cos(ang), sa = Math.sin(ang);
  const L = (a, b) => [u + a * ca - b * sa, v + a * sa + b * ca];
  const [bl, bw] = V.bumperM, [cl, cw] = V.bodyM;
  R.at(z + 0.4, () => R.box(u, v, z, z + V.bumperHM, bl, bw, I.bumper, ang));
  R.at(z + 0.9, () => {
    R.box(u, v, z + V.bumperHM, z + V.bodyHM, cl, cw, { top: color, side: color }, ang);
    const [nu, nv] = L(cl / 2 - V.noseM[0] / 2 + 0.1, 0);
    R.box(nu, nv, z + V.bumperHM, z + V.noseHM, V.noseM[0], V.noseM[1], { top: color, side: color }, ang);
    const [su, sv] = L(-cl * 0.22, 0);
    R.box(su, sv, z + V.bodyHM, z + V.seatHM, V.seatM[0], V.seatM[1], I.seat, ang);
  });
  const [du, dv] = L(-cl * 0.05, 0);
  R.at(z + V.headHM, () => {
    // QUIEN MANEJA es una persona de Tsuru sentada (`car.person`), con los pies en el piso del carrito; a ratos suelta el
    // timón y levanta los brazos
    if (crew?.place(R, `car${i}`, V.person, du, dv, z + V.bumperHM, ang,
      { seated: true, arms: Math.sin(t * 0.7 + i * 2.1) > 0.35 ? "raised" : null })) return;
    const k = crew?.inks(`car${i}`, V.person);
    R.box(du, dv, z + V.bodyHM, z + V.headHM - V.headM, 0.5, 0.7, k ? k.body : pick(I.shirts, i), ang);
    R.poly(R.circle([du, dv, z + V.headHM], [1, 0, 0], [0, 1, 0], V.headM, 10), k ? k.skin : I.skin);
  });
  const [pu, pv] = L(-cl / 2 + 0.15, 0);
  R.at(z + V.poleM, () => {
    R.line([[pu, pv, z + V.bodyHM], [pu, pv, z + V.poleM]], V.poleWM, I.pole);
    if (!R.shadow && Math.sin(t * 9 + i * 2.3) > 0.6) R.dot([pu, pv, z + V.poleM], V.sparkM, I.spark);
  });
}
