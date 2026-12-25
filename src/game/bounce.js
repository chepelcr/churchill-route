// EL BRINCO EN UN TRAMPOLÍN: una persona, su lona y sus volteretas. Puro: sin DOM ni mundo; la misma cuenta para vos y para quienes brincan al lado.
//
// EN EL AIRE manda la gravedad. AL CAER la lona frena como un resorte y se hunde lo que pide la velocidad. Sin hacer nada, cada brinco devuelve
// una parte (`keepK`) y uno se va quedando quieto. PRESIONAR carga: mientras se mantiene, uno se agacha y hunde la lona, y al soltar sale con lo
// cargado más lo que traía; entre más tiempo, más alto. Se puede presionar desde el aire: la carga se usa al tocar la lona.
// LA VOLTERETA es de la palanca, en el aire (adelante o atrás). Al soltarla el cuerpo busca caer de pie; si cae torcido, se cae.
const TAU = Math.PI * 2, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/** `z`: los pies sobre la lona en reposo; `lean`: lo que va volteado (radianes, + hacia adelante); `H`: el alto del último brinco. */
export const newJumper = () => ({ phase: "rest", z: 0, v: 0, H: 0, charge: 0, lean: 0, spin: 0, turned: 0, fall: 0 });
/** Lo que tarda en volver a la lona. */
export const landsIn = (B, K) => (B.phase === "air" ? (B.v + Math.sqrt(Math.max(0, B.v * B.v + 2 * K.gravity * Math.max(0, B.z)))) / K.gravity : 0);
/** Alguien cayó cerca: la lona le devuelve un poco de su golpe a quien la está pisando. */
export function nudge(B, H, K) { if (B.phase !== "air") B.H = Math.min(K.topM, B.H + H * K.shareK); }

/**
 * Un cuadro. `In`: { press, flip (-1..1), twist (-1..1) }. Mueve `B` y devuelve lo que pasó, en orden: `{ kind: "launch", H }`,
 * `{ kind: "land", H, flips, clean }`, `{ kind: "fall" }`. `B.twist` es lo que hay que sumarle al rumbo.
 */
export function stepJumper(B, In, K, dt) {
  const out = []; B.twist = 0;
  for (let left = Math.min(dt, 0.1); left > 1e-6;) { const h = Math.min(left, 1 / 240); left -= h; sub(B, In, K, h, out); }
  return out;
}
function launch(B, K, out) {
  const H = Math.min(K.topM, B.H * K.keepK + B.charge * K.gainM), was = B.charge; B.charge = 0;
  if (H < K.stillM) { B.phase = "rest"; B.H = 0; return; }
  B.H = H; B.phase = "rise"; B.push = K.gravity * H / Math.max(0.12, -B.z);          // v² = 2·g·H al pasar por el nivel de la lona
  B.v = 0; out.push({ kind: "launch", H, charge: was });
}
function sub(B, In, K, h, out) {
  const press = !!In.press && !(B.fall > 0);
  if (press) B.charge = Math.min(1, B.charge + h / K.chargeS);
  if (B.phase === "air") {
    B.v -= K.gravity * h; B.z += B.v * h;
    const f = clamp(In.flip || 0, -1, 1), T = Math.max(0.12, landsIn(B, K));
    // con la palanca suelta, la vuelta se cierra sola: a la entera más cercana de donde iba a quedar
    const want = Math.abs(f) > 0.25 ? f * K.flipRad : clamp((Math.round((B.lean + B.spin * T * 0.45) / TAU) * TAU - B.lean) / T, -K.flipRad * 1.25, K.flipRad * 1.25);
    B.spin += (want - B.spin) * Math.min(1, h * K.gripS); B.lean += B.spin * h; B.twist += (In.twist || 0) * K.twistRad * h;
    if (B.z <= 0 && B.v < 0) {
      const flips = Math.round(Math.abs(B.lean) / TAU), off = Math.abs(wrap(B.lean)), clean = off < K.cleanRad; B.z = 0; B.phase = "sink"; B.lean = wrap(B.lean); B.spin = 0;
      if (off > K.fallRad) { B.fall = K.fallS; B.H *= 0.25; B.charge = 0; out.push({ kind: "fall" }); } else out.push({ kind: "land", H: B.H, flips, clean });
    }
    return;
  }
  // con los pies en la lona, el cuerpo se endereza; quien se cayó tarda en pararse
  B.fall = Math.max(0, B.fall - h); if (B.fall < K.fallS * 0.45) B.lean -= B.lean * Math.min(1, h * 9);
  if (B.phase === "sink") {
    B.v += K.spring * -B.z * h; B.z += B.v * h;
    if (B.v >= 0) { if (press) B.phase = "held"; else launch(B, K, out); }
  } else if (B.phase === "held") {
    const deep = -(K.sagM + B.charge * K.dipM); B.v = 0; B.z += (deep - B.z) * Math.min(1, h * 9);
    if (!press) launch(B, K, out);
  } else if (B.phase === "rise") {
    B.v += B.push * h; B.z += B.v * h;
    if (B.z >= 0) { B.v = Math.sqrt(2 * K.gravity * B.H); B.phase = "air"; }
  } else {
    B.v = 0; B.z += (-K.sagM - B.z) * Math.min(1, h * 8); if (press) B.phase = "held";
  }
}
/** Quien brinca solo: cuánto presiona y si da voltereta, por número de brinco. `seed`, distinto para cada quien. `K.mind`: { pressS: [de, a], flipAt, flipK }. */
export function mindOf(M, B, seed, K, dt) {
  const roll = (k) => { const s = Math.sin((M.n || 0) * 12.9898 + seed * 78.233 + k * 37.719) * 43758.5453; return s - Math.floor(s); };
  if (B.phase === "air") {
    M.held = 0; M.up ??= B.v > 0 && B.H > K.mind.flipAt && roll(2) < K.mind.flipK ? (roll(3) < 0.6 ? 1 : -1) : 0;
    const turns = B.H > K.mind.flipAt * 2.8 ? 2 : 1; return { press: false, flip: M.up && Math.abs(B.lean) < TAU * turns - 2 ? M.up : 0, twist: roll(4) < 0.3 ? roll(5) * 2 - 1 : 0 };
  }
  if (M.up !== undefined) { M.up = undefined; M.n = (M.n || 0) + 1; }
  const [a, b] = K.mind.pressS; M.held = B.phase === "rest" && M.held > b + 0.3 ? 0 : (M.held || 0) + dt;
  return { press: B.phase !== "rise" && M.held < a + (b - a) * roll(1), flip: 0, twist: 0 };
}
