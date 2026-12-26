// EL BRINCO EN UN TRAMPOLÍN: una persona, su lona y sus volteretas. Puro: sin DOM ni mundo; la misma cuenta para vos y para quienes brincan al lado.
//
// EN EL AIRE manda la gravedad. AL CAER la lona frena como un resorte y se hunde lo que pide la velocidad. Sin hacer nada, cada brinco devuelve
// una parte (`keepK`) y uno se va quedando quieto. PRESIONAR dobla las rodillas y carga: entre más tiempo, más alto. EL IMPULSO es agarrarle el tiempo:
// quien viene cayendo las dobla, llega al fondo y suelta ahí, conserva casi todo lo que traía (`pumpK`) y le suma lo cargado; quien se queda
// abajo lo pierde. DÓNDE se pisa importa (`feelAt`): el centro devuelve todo, la orilla es dura y empuja hacia adentro, y en el colchón de colores
// no se brinca. De un brinco al otro uno se corre con la palanca; la red lo devuelve.
// LA VOLTERETA es de la palanca, en el aire (adelante o atrás). Al soltarla el cuerpo busca caer de pie; si cae torcido, se cae.
const TAU = Math.PI * 2, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/** `z`: los pies sobre la lona en reposo; `lean`: lo que va volteado (radianes, + hacia adelante); `H`: el alto del último brinco. */
export const newJumper = (u = 0, v = 0) => ({ u, v2: v, du: 0, dv: 0, pad: false, late: 9, bend: 0, phase: "rest", z: 0, v: 0, H: 0, charge: 0, lean: 0, spin: 0, turned: 0, fall: 0 });
/** Qué da la lona en ese punto (m desde el centro): `{ pad, gain, keep, dip, push }`, con `push` lo que empuja hacia adentro (m/s). */
export function feelAt(u, v, K) {
  const r = Math.hypot(u, v), k = Math.min(1, r / K.matR), e = k * k; return { pad: r > K.matR, gain: 1 - (1 - K.edge.gainK) * e, keep: 1 - (1 - K.edge.keepK) * e, dip: 1 - (1 - K.edge.dipK) * e, push: K.edge.pushMS * e };
}
/** Lo que tarda en volver a la lona. */
export const landsIn = (B, K) => (B.phase === "air" ? (B.v + Math.sqrt(Math.max(0, B.v * B.v + 2 * K.gravity * Math.max(0, B.z)))) / K.gravity : 0);
/** Alguien cayó cerca: la lona le devuelve un poco de su golpe a quien la está pisando. */
export function nudge(B, H, K) { if (B.phase !== "air" && !B.pad) B.H = Math.min(K.topM, B.H + H * K.shareK); }

/**
 * Un cuadro. `In`: { press, flip (-1..1), twist (-1..1), move: [u, v] (hacia dónde, -1..1) }. Mueve `B` y devuelve lo que pasó, en orden: `{ kind: "launch", H }`,
 * `{ kind: "land", H, flips, clean, pad }`, `{ kind: "fall" }`. `B.twist` es lo que hay que sumarle al rumbo.
 */
export function stepJumper(B, In, K, dt) {
  const out = []; B.twist = 0;
  for (let left = Math.min(dt, 0.1); left > 1e-6;) { const h = Math.min(left, 1 / 240); left -= h; sub(B, In, K, h, out); }
  return out;
}
function launch(B, K, out) {
  const F = feelAt(B.u, B.v2, K), was = B.charge, pump = was > 0.03 ? Math.max(0, 1 - B.late / K.pumpS) : 0;
  const H = Math.min(K.topM, (B.H * (K.keepK + (K.pumpK - K.keepK) * pump)) * F.keep + was * K.gainM * F.gain); B.charge = 0;
  if (H < K.stillM) { B.phase = "rest"; B.H = 0; return; }
  const r = Math.hypot(B.u, B.v2) || 1; B.du -= B.u / r * F.push; B.dv -= B.v2 / r * F.push;
  B.H = H; B.phase = "rise"; B.push = K.gravity * H / Math.max(0.12, -B.z);          // v² = 2·g·H al pasar por el nivel de la lona
  B.v = 0; out.push({ kind: "launch", H, charge: was, pump });
}
/** Correrse: caminando sobre la lona, o cambiando de rumbo en el aire. La red devuelve a quien llega. */
function shift(B, In, K, h) {
  const air = B.phase === "air" || B.phase === "rise", [mu, mv] = In.move || [0, 0], m = Math.max(1, Math.hypot(mu, mv)), top = B.fall > 0 ? 0 : air ? K.airMS : In.press ? 0 : K.walkMS;
  const k = Math.min(1, h * (air ? (mu || mv ? K.airRate : 0.5) : 9)); B.du += (mu / m * top - B.du) * k; B.dv += (mv / m * top - B.dv) * k;
  B.u += B.du * h; B.v2 += B.dv * h; const r = Math.hypot(B.u, B.v2);
  if (r > K.netR) { const nu = B.u / r, nv = B.v2 / r, out = B.du * nu + B.dv * nv; B.u = nu * K.netR; B.v2 = nv * K.netR; if (out > 0) { B.du -= nu * out * 1.35; B.dv -= nv * out * 1.35; } }
}
function sub(B, In, K, h, out) {
  shift(B, In, K, h);
  const F = feelAt(B.u, B.v2, K), down = B.phase !== "air" || B.v < 0, press = !!In.press && !(B.fall > 0) && !B.pad && down;
  if (press && B.phase !== "rise") B.charge = Math.min(1, B.charge + h / K.chargeS); else if (B.phase === "air") B.charge = 0;
  B.bend += ((press && B.phase !== "rise" ? 0.45 + 0.55 * B.charge : 0) - B.bend) * Math.min(1, h * 14);
  if (B.phase === "air") {
    B.v -= K.gravity * h; B.z += B.v * h;
    const f = clamp(In.flip || 0, -1, 1), T = Math.max(0.12, landsIn(B, K));
    // con el botón suelto, la vuelta se cierra sola: a la entera más cercana de donde iba a quedar
    const want = Math.abs(f) > 0.25 ? f * K.flipRad : clamp((Math.round((B.lean + B.spin * T * 0.45) / TAU) * TAU - B.lean) / T, -K.flipRad * 1.25, K.flipRad * 1.25);
    B.spin += (want - B.spin) * Math.min(1, h * K.gripS); B.lean += B.spin * h; B.twist += (In.twist || 0) * K.twistRad * h;
    if (B.z <= (F.pad ? K.padZM : 0) && B.v < 0) {
      const flips = Math.round(Math.abs(B.lean) / TAU), off = Math.abs(wrap(B.lean)), clean = off < K.cleanRad; B.lean = wrap(B.lean); B.spin = 0; B.late = 0;
      const fell = off > K.fallRad; if (fell) { B.fall = K.fallS; B.H *= 0.25; }
      // el colchón no devuelve nada: ahí se queda parado
      if (F.pad) { B.pad = true; B.z = K.padZM; B.v = B.H = B.charge = 0; B.phase = "rest"; B.du *= 0.2; B.dv *= 0.2; } else { B.z = 0; B.phase = "sink"; }
      out.push(fell ? { kind: "fall", pad: F.pad } : { kind: "land", H: B.H, flips, clean, pad: F.pad });
    }
    return;
  }
  // con los pies en la lona, el cuerpo se endereza; quien se cayó tarda en pararse
  B.fall = Math.max(0, B.fall - h); if (B.fall < K.fallS * 0.45) B.lean -= B.lean * Math.min(1, h * 9);
  if (B.phase === "sink") {
    B.v += K.spring / (F.dip * F.dip) * -B.z * h; B.z += B.v * h;
    if (B.v >= 0) { if (press) B.phase = "held"; else launch(B, K, out); }
  } else if (B.phase === "held") {
    const deep = -(K.sagM + B.charge * K.dipM) * F.dip; B.v = 0; B.late += h; B.z += (deep - B.z) * Math.min(1, h * 9);
    if (!press) launch(B, K, out);
  } else if (B.phase === "rise") {
    B.v += B.push * h; B.z += B.v * h;
    if (B.z >= 0) { B.v = Math.sqrt(2 * K.gravity * B.H); B.phase = "air"; }
  } else {
    B.pad = F.pad; B.v = 0; B.late = 9; B.z += ((F.pad ? K.padZM : -K.sagM * F.dip) - B.z) * Math.min(1, h * 8); if (press) B.phase = "held";
  }
}
// cada quien se mueve por su pedazo de lona: `M.home` [u, v], y no se aleja de él
function homeward(M, B, K) { const [hu, hv] = M.home || [0, 0], w = K.mind.roamM, u = hu + (M.go?.[0] || 0) * w - B.u, v = hv + (M.go?.[1] || 0) * w - B.v2; return [clamp(u * 1.4, -1, 1), clamp(v * 1.4, -1, 1)]; }
/** Quien brinca solo: cuánto presiona y si da voltereta, por número de brinco. `seed`, distinto para cada quien. `K.mind`: { pressS: [de, a], flipAt, flipK }. */
export function mindOf(M, B, seed, K, dt) {
  const roll = (k) => { const s = Math.sin((M.n || 0) * 12.9898 + seed * 78.233 + k * 37.719) * 43758.5453; return s - Math.floor(s); };
  if (B.phase === "air") {
    M.held = 0; M.up ??= B.v > 0 && B.H > K.mind.flipAt && roll(2) < K.mind.flipK ? (roll(3) < 0.6 ? 1 : -1) : 0; M.go ??= [roll(6) * 2 - 1, roll(7) * 2 - 1];
    const turns = B.H > K.mind.flipAt * 2.8 ? 2 : 1; return { press: false, flip: M.up && Math.abs(B.lean) < TAU * turns - 2 ? M.up : 0, twist: roll(4) < 0.3 ? roll(5) * 2 - 1 : 0, move: homeward(M, B, K) };
  }
  if (M.up !== undefined) { M.up = M.go = undefined; M.n = (M.n || 0) + 1; }
  const [a, b] = K.mind.pressS; M.held = B.phase === "rest" && M.held > b + 0.3 ? 0 : (M.held || 0) + dt;
  return { press: B.phase !== "rise" && M.held < a + (b - a) * roll(1), flip: 0, twist: 0, move: B.pad ? homeward(M, B, K) : [0, 0] };
}
