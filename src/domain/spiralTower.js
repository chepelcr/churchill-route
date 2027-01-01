// UNA TORRE CON CARACOL POR DENTRO: qué pisos hay en cada punto, qué techo, dónde cabe un cuerpo. Geometría pura, en METROS, en el marco de
// la torre: `u` sale por la puerta. La usan el Faro (`faro.js`) y el tanque del parque (`tank.js`); lo de cada una —su cuarto de arriba,
// su balcón, dónde está la puerta— llega como dato.
const TAU = Math.PI * 2, RAD = Math.PI / 180, wrap = (a) => ((a % TAU) + TAU) % TAU, mix = (a, b, k) => a + (b - a) * k;
// El pelo y los hombros son más anchos que el círculo de los pies. A la altura
// de la cabeza el fuste se estrecha y en el último tramo ya asoma la losa.
const HEAD_M = 3.2, shoulder = (body) => body + 0.35;

export function spiralTower({ floorM: FLOOR_M, stairs: S, innerR, door, top: L, deck, covers, pathRM, eyeRM }) {
  const PITCH_M = FLOOR_M / S.turns, START = S.startDeg * RAD, WELL = S.wellDeg * RAD, outAng = L.exitDeg * RAD;
  /** El giro de la escalera en (u, v), 0..2π desde su primer escalón. */
  const turnAt = (u, v) => wrap(Math.atan2(v, u) - START);
  const reach = (z, body) => Math.min(innerR(z + HEAD_M) - 0.1,
    mix(innerR(0), L.rM * 0.9, Math.min(1, Math.max(0, z) / (FLOOR_M - HEAD_M - L.slabM)))) - shoulder(body);
  /** Lo que se aparta (u, v) del eje de la salida al balcón, y cuánto avanza por él. */
  const gateway = (u, v) => [u * Math.cos(outAng) + v * Math.sin(outAng), Math.abs(-u * Math.sin(outAng) + v * Math.cos(outAng))];
  /** ¿En el pasillo de la puerta de abajo? */
  const inDoor = (u, v, gapM) => u > 0 && Math.abs(v - door.v) <= door.halfM - gapM;

  /** Los pisos que hay en (u, v), de abajo arriba. */
  function floors(u, v) {
    const r = Math.hypot(u, v), a = turnAt(u, v), out = [0];
    if (r <= innerR(0)) for (let k = 0; k < S.turns; k++) out.push((k + a / TAU) * PITCH_M);
    if (r >= L.rM * 0.9 || a <= WELL) out.push(FLOOR_M);
    return out;
  }
  /** El piso bajo quien tiene los pies a `z`: el más alto al que alcanza de un paso. */
  function floorAt(u, v, z = 0) {
    let best = 0;
    for (const f of floors(u, v)) if (f <= z + (f === FLOOR_M ? 0.29 : 0.5) && f > best) best = f;
    return best;
  }
  /** El cielo raso sobre (u, v) para quien pisa a `z`, o null al aire libre. */
  function roofAt(u, v, z) {
    const r = Math.hypot(u, v);
    if (z > FLOOR_M - 0.4) return r < L.rM ? L.topM : null;
    if (r > innerR(z)) return null;
    let top = turnAt(u, v) <= WELL ? FLOOR_M : L.topM;   // sobre el último tramo está abierto
    for (const f of floors(u, v)) if (f > z + 1.4 && f < top) top = f;
    return top - 0.15;
  }
  /** ¿Cabe un cuerpo de radio `body` en (u, v) con los pies a `z`? Sólo adentro de la torre y en el balcón. */
  function standsAt(u, v, z, body) {
    const r = Math.hypot(u, v), f = floorAt(u, v, z);
    if (Math.abs(f - z) > 0.29) return false;
    if (r < S.coreRM + 0.25 + shoulder(body)) return false;  // también los apliques del eje
    if (f === FLOOR_M) {
      const out = deck(u, v, body); if (out !== undefined) return out;
      if (r < L.coreRM + shoulder(body)) return false;
      const [ahead, aside] = gateway(u, v);
      // El vano permite cruzar el marco exterior. Cerca del eje todavía
      // manda la baranda radial que protege el hueco del caracol.
      if (r >= L.innerRM - shoulder(body) && ahead > 0 && aside < L.exitHalfM - body - 0.1) return true;
      const a = turnAt(u, v);
      // La baranda del hueco es un segmento radial, no una pared circular.
      return r <= L.innerRM - shoulder(body) && a <= WELL && r * Math.sin(Math.min(Math.PI / 2, WELL - a)) > body + 0.13;
    }
    if (f === 0 && inDoor(u, v, shoulder(body)) && r > reach(0, body) - 0.35) return true;
    if (r > reach(f, body)) return false;
    // Debajo del primer tramo tiene que caber también la cabeza.
    const low = turnAt(u, v) / TAU * PITCH_M;
    return f > 0 || low < 0.001 || low >= HEAD_M + 0.25;
  }
  const on = (a, r) => [Math.cos(a) * r, Math.sin(a) * r];
  return { FLOOR_M, PITCH_M, START, innerR, door, top: L, stairs: S, pathRM, eyeRM, turnAt, angleOf: (a) => a + START, wellTurn: WELL, gateway, inDoor, floorAt, roofAt, standsAt, covers,
    rise: PITCH_M / S.stepsPerTurn, doorPoint: [door.outM, door.v], exitPoint: on(outAng, L.rM + 0.5) };
}
