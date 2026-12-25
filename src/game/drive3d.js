// MANEJAR EN 3D, con la cámara detrás — los mandos y la marcha de cualquier vehículo. Puro: sin DOM ni mundo.
//
// LA PALANCA MANDA LA DIRECCIÓN Y LA MARCHA, no hay botón de reversa: hacia adelante anda; hacia atrás FRENA y, ya parado,
// empieza a ir en REVERSA; si iba en reversa y se empuja adelante, primero frena y después avanza. No hay más botones: cuanto
// más se empuja, más corre, y en el aro de afuera (`gas`, el mismo de correr a pie) saca toda la velocidad. Los go-karts del Faro son los primeros que lo usan.
export const DEAD = 0.18;          // por debajo de esto la palanca está quieta
const STILL = 0.25, SHIFT_S = 0.16;  // m/s que cuentan como parado, y lo que tarda en cambiar de marcha

/**
 * Un cuadro. `D`: { v (m/s, negativa en reversa), a (rumbo), wheel (-1..1), hold }. `In`: { right, ahead, gas } con la palanca en -1..1.
 * `K`: { cruiseMS, topMS, reverseMS, pickMS2, gasMS2, brakeMS2, dragMS2, turnRad, gripMS }. Mueve `D` y devuelve `{ brake, dir }`.
 */
export function stepDrive(D, In, K, dt) {
  const ahead = Math.max(-1, Math.min(1, In.ahead || 0)), right = Math.max(-1, Math.min(1, In.right || 0));
  const push = Math.abs(ahead) > DEAD ? Math.sign(ahead) : In.gas ? (D.v < -STILL ? -1 : 1) : 0;
  const against = push && D.v * push < 0;
  let brake = false;
  if (!push) D.v -= Math.sign(D.v) * Math.min(Math.abs(D.v), K.dragMS2 * dt);
  else if (against) { brake = true; D.v += push * Math.min(Math.abs(D.v), K.brakeMS2 * dt); if (Math.abs(D.v) < STILL) { D.v = 0; D.hold = SHIFT_S; } }
  else if (D.hold > 0) { D.hold -= dt; D.v = 0; brake = true; }
  else {
    const most = push > 0 ? (In.gas ? K.topMS : K.cruiseMS * Math.max(0.35, Math.abs(ahead))) : K.reverseMS * (In.gas ? 1.6 : Math.max(0.4, Math.abs(ahead)));
    const pick = In.gas ? K.gasMS2 : K.pickMS2, want = push * most, diff = want - D.v;
    // cerca de la velocidad que pide, el motor empuja menos; si sobra, se deja ir
    D.v += Math.sign(diff) * Math.min(Math.abs(diff), (diff * push > 0 ? pick * (1 - 0.6 * Math.min(1, Math.abs(D.v) / most)) : K.dragMS2) * dt);
  }
  // la dirección: rápido obedece menos, parado no gira, y en reversa gira al revés, como todo carro
  D.wheel += (right - D.wheel) * (1 - Math.exp(-dt * 9));
  const speed = Math.abs(D.v), bite = Math.min(1, speed / 2.4) / (1 + speed / K.gripMS);
  D.a += D.wheel * K.turnRad * bite * Math.sign(D.v) * dt;
  return { brake, dir: Math.sign(D.v) };
}
