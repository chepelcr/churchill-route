// EL VOLANTE Y LOS PUÑOS: dónde están y cómo se agarran. Pura, sin DOM: con la misma cuenta se dibuja el aro
// (`render/vehicleModels.js → rigBoxes`, los go-karts, los chocones) y se le llevan las manos a quien maneja, así que
// no se pueden separar. Todo en metros, en el marco de quien maneja: [adelante, a su derecha, arriba].
const TAU = Math.PI * 2;

/**
 * UN ARO: `tiltDeg` es cuánto se acuesta (0, parado frente al pecho; 90, como una mesa) y `turn` cuánto va girado.
 * Devuelve el punto a `a` radianes de la derecha hacia arriba y a `r` del centro.
 */
export function wheelPoint([x, y, z], tiltDeg, turn, r, a) {
  const t = tiltDeg * Math.PI / 180, q = a - turn, s = Math.sin(q) * r;
  return [x + s * Math.sin(t), y + Math.cos(q) * r, z + s * Math.cos(t)];
}
/** Lo mismo con el punto en el plano del volante: `x` a la derecha, `y` hacia arriba y `out` hacia quien maneja. */
export function wheelAt(c, tiltDeg, turn, [x, y, out = 0]) {
  const t = tiltDeg * Math.PI / 180, p = wheelPoint(c, tiltDeg, turn, Math.hypot(x, y), Math.atan2(y, x));
  return [p[0] - Math.cos(t) * out, p[1], p[2] + Math.sin(t) * out];
}
/** Los trazos del volante: el aro cerrado, sus tres rayos y la barra que baja al tablero. */
export function wheelLines(c, { rM, tiltDeg, columnM = 0.3 }, turn = 0, n = 18) {
  const t = tiltDeg * Math.PI / 180, at = (r, a) => wheelPoint(c, tiltDeg, turn, r, a);
  return {
    rim: Array.from({ length: n + 1 }, (_, i) => at(rM, (i % n) / n * TAU)),
    spokes: [0, Math.PI, -Math.PI / 2].map((a) => [c, at(rM, a)]),
    column: [c, [c[0] + Math.cos(t) * columnM, c[1], c[2] - Math.sin(t) * columnM]],
  };
}
/** Las dos manos en el aro, un poco arriba de los lados, con el pulgar a lo largo de él hacia arriba. */
export function wheelGrips(c, { rM, tubeM, tiltDeg, handDeg = 14, race }, turn = 0) {
  const h = handDeg * Math.PI / 180, out = { hold: {} };
  // al girar mucho las manos no cruzan de lado: acompañan el aro hasta donde el brazo da
  const go = Math.max(-0.7, Math.min(0.7, turn));
  for (const [s, a, dir] of [["R", h, 1], ["L", Math.PI - h, -1]]) {
    // el de carreras se agarra de sus puños (`race.grip`: de abajo a arriba, en fracción de `rM`), a los lados
    const at = (k) => wheelAt(c, tiltDeg, go, [0, 1].map((i) => (race.grip[0][i] + (race.grip[1][i] - race.grip[0][i]) * k) * rM * (i ? 1 : dir)));
    const p = race ? at(0.5) : wheelPoint(c, tiltDeg, go, rM, a), q = race ? at(0.6) : wheelPoint(c, tiltDeg, go, rM, a + dir * 0.01);
    out[s] = p; out.hold[s] = { along: q.map((v, i) => v - p[i]), r: tubeM / 2 };
  }
  return out;
}
/** Los dos puños de un manubrio: `bar` es el de la derecha, de la punta de afuera a la de adentro (hacia donde va el pulgar). */
export function barGrips([outer, inner], rM, turnPoint = (p) => p) {
  const out = { hold: {} };
  for (const [s, k] of [["R", 1], ["L", -1]]) {
    const [a, b] = [outer, inner].map(([u, v, z]) => turnPoint([u, v * k, z]));
    out[s] = a.map((v, i) => (v + b[i]) / 2); out.hold[s] = { along: b.map((v, i) => v - a[i]), r: rM };
  }
  return out;
}
/** Del marco de aquí al de las manos de un avatar (adelante, arriba, derecha), desde el punto donde va sentado. */
export function toReach(g, [u, v, z] = [0, 0, 0]) {
  const swap = (p) => [p[0], p[2], p[1]], out = { hold: {} };
  for (const s of ["R", "L"]) { out[s] = swap([g[s][0] - u, g[s][1] - v, g[s][2] - z]); out.hold[s] = { along: swap(g.hold[s].along), r: g.hold[s].r }; }
  return out;
}
