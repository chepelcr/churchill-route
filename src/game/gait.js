// src/game/gait.js — EL PASO: CAMINAR, TROTAR Y CORRER CON LOS PIES EN EL SUELO.
//
// Dos mitades, y la división es lo que hace que los pies no resbalen:
//
// * `advanceGait` es del JUEGO: corre con la física y avanza la fase con la DISTANCIA que la persona de
//   verdad recorrió (no con el tiempo), así que contra una pared no camina en el lugar y a más velocidad
//   el paso se alarga solo. Guarda el largo del paso en METROS (`stepM`).
// * `gaitPose` es del DIBUJO: con esa fase y ese largo pone cada pie en un objetivo del suelo —fijo
//   mientras apoya, en un arco mientras vuela— y resuelve cadera y rodilla con un IK de dos huesos. Como el
//   pie que apoya retrocede exactamente lo que el cuerpo avanza, no resbala.
//
// La tabla es del registro (`avatars.json → gait`): caminar, trotar y correr se MEZCLAN por velocidad, sin
// saltos entre uno y otro. Puro: sin DOM ni three.js.
import AVATARS from "../assets/avatars.json" with { type: "json" };

const G = AVATARS.gait;
/**
 * LA EXAGERACIÓN DE LA CÁMARA LIBRE: cuánto más grande que de verdad se ve todo lo que toma sus proporciones
 * reales —la gente a pie y el vehículo del jugador—, el MISMO número para los dos. Era un 1,8 aparte para el
 * vehículo (la exageración de la gente de 3,2 m) y, con la gente a 2 m, la moto quedaba más alta que su chofer.
 */
export const FREE_K = G.scale.walkTopM / G.scale.humanM;
const STEPS = [G.walk, G.jog, G.run];
const KEYS = ["duty", "liftK", "bobK", "leanDeg", "armSwingDeg", "elbowDeg", "twistDeg", "swingReachK", "liftEarly"];
const RAD = Math.PI / 180;
// lo que un tramo de la tabla puede no decir: el pie en el aire llega hasta donde apoya y sube parejo
const DEFAULTS = { swingReachK: 1, liftEarly: 1 };
const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (t) => t * t * (3 - 2 * t);

/** Los parámetros del paso a una velocidad (m/s): cada tramo de la tabla, mezclado con el siguiente. */
export function gaitParams(speed, out = {}) {
  let lo = G.standMS, k = 0;
  for (; k < STEPS.length - 1 && speed > STEPS[k].upToMS; k++) lo = STEPS[k].upToMS;
  const S = STEPS[k], t = clamp((speed - lo) / Math.max(1e-6, S.upToMS - lo), 0, 1);
  out.stride = mix(S.stride[0], S.stride[1], t);
  // los demás parámetros se funden hacia el tramo siguiente en el último quinto del tramo
  const N = STEPS[Math.min(k + 1, STEPS.length - 1)], blend = k < STEPS.length - 1 ? smooth(clamp((t - 0.8) / 0.2, 0, 1)) : 0;
  for (const key of KEYS) out[key] = mix(S[key] ?? DEFAULTS[key], N[key] ?? DEFAULTS[key], blend);
  return out;
}

/** Un estado de paso nuevo (quieto). */
export function newGait() {
  return { phase: 0, speed: 0, stepM: 0, t: 0 };
}

/**
 * Avanza el paso: `movedM` metros recorridos en `dt` segundos por alguien con la cadera a `hipM` metros. La
 * velocidad se suaviza (la del jugador cambia de golpe con el joystick y el paso no tiene que hacerlo).
 */
export function advanceGait(st, movedM, dt, hipM) {
  st.t += dt;
  const raw = dt > 0 ? movedM / dt : 0;
  st.speed += (raw - st.speed) * (1 - Math.exp(-dt * 10));
  const P = gaitParams(st.speed);
  // el paso de la tabla, acortado si el pie que apoya tendría que alejarse más de `sweepMaxK` (sweep = paso × duty)
  st.stepM = Math.max(0.2 * hipM, Math.min(P.stride * hipM, G.sweepMaxK * hipM / P.duty));
  // UNA vuelta de fase son DOS pasos: el cuerpo avanza 2 × paso
  st.phase = (st.phase + movedM / (2 * st.stepM)) % 1;
  return st;
}

/**
 * La pose: rotaciones de los 16 huesos (`out.rot`, x/y/z por hueso, en el orden de `voxel.js → BONES`) y el
 * corrimiento de la cadera (`out.root`, en celdas). `rig` sale del modelo tallado: alturas de cadera, rodilla
 * y tobillo en celdas, y `cellM` metros por celda a la estatura con que se dibuja.
 * `opts.seated` sienta a la persona (silla de ruedas, banca, vehículo).
 */
export function gaitPose(st, rig, out = { rot: new Float32Array(48), root: [0, 0, 0] }, opts = {}) {
  const rot = out.rot;
  rot.fill(0);
  out.root[0] = out.root[1] = out.root[2] = 0;
  out.legs = null;
  const a = rig.hip - rig.knee, b = rig.knee - rig.ankle, L = a + b;
  if (opts.seated) { seatPose(rig, out, a, b, opts.feet); armsPose(rot, opts.arms, st.t, opts.ph); return out; }
  // quien va montado se mueve con su montura, no con sus pies: sentado, el paso se apaga entero (piernas, brazos y rebote)
  legsAndArms(opts.rider ? { ...st, speed: st.speed * (1 - opts.rider.seated) } : st, rig, out, a, b, L);
  // La reverencia se articula desde la cintura, con ambos pies plantados.
  if (st.bow) {
    rot[5] -= st.bow;           // columna
    rot[11] -= st.bow * 0.35;  // cabeza
  }
  if (opts.rider) {
    const { seated, swing, bench, side = 1 } = opts.rider;
    const k = Math.max(seated, swing);
    // La pelvis se apoya a la altura de la silla. Muslo hacia afuera y rodilla doblada hacia el estribo.
    for (const i of [10, 13]) {
      const sign = i === 10 ? 1 : -1;
      const pass = sign === side ? swing : 0;
      rot[i * 3] = -sign * (bench ? 0 : 0.82 * seated + 1.68 * pass);
      rot[i * 3 + 2] = mix(rot[i * 3 + 2], (bench ? 86 : 62) * RAD, seated) - pass * 0.65;
      rot[(i + 1) * 3 + 2] = mix(rot[(i + 1) * 3 + 2], -86 * RAD, seated) - pass * 0.65;
      rot[(i + 2) * 3] = sign * (bench ? 0 : 0.7 * seated);
      rot[(i + 2) * 3 + 2] = seated * (bench ? 0 : 0.42);
    }
    // en el banco del trineo la que se apoya es la PERSONA, no la articulación: la cadera sube lo que queda del
    // muslo y la pelvis por debajo de ella (`voxel.js → seatDropOf`), o se hundía en el asiento
    out.root[1] = mix(out.root[1], (typeof bench === "number" ? bench : 0.41) / rig.cellM - rig.hip + (bench ? rig.seatDrop || 0 : 0), seated);
    // EN EL BANCO, RODILLAS EN ESCUADRA Y LOS PIES EN EL PISO DEL TRINEO (la raíz): con la canilla a plomo, a la
    // estatura del juego el pie atravesaba el piso
    if (bench && seated > 0.5) {
      const [th, kn, ft] = seatedLegs(out, a, b, rig.hip + out.root[1] - rig.ankle, rig);
      for (const i of [10, 13]) {
        if ((i === 10 ? 1 : -1) === side && swing > 0) continue;
        rot[i * 3 + 2] = mix(rot[i * 3 + 2], th, seated); rot[(i + 1) * 3 + 2] = mix(rot[(i + 1) * 3 + 2], kn, seated);
        rot[(i + 2) * 3 + 2] = mix(rot[(i + 2) * 3 + 2], ft, seated);
      }
    }
    if (opts.rider.girthM && seated > 0) astride(rig, out, a, b, opts.rider, side);
    rot[5] = -0.19 * swing - 0.05 * k;
  }
  if (DANCES[opts.arms]) DANCES[opts.arms](rig, out, a, b, opts.ph || 0, !!opts.reach && !opts.reach.R);
  else armsPose(rot, opts.arms, st.t, opts.ph);
  return out;
}

/**
 * LOS BAILES (el público y el DJ de la feria): el cuerpo entero, no sólo los brazos. `ph` es el compás —una vuelta, dos
 * tiempos—, así que toda la gente cae junta en el golpe. `stand` mueve la cadera (corrida a un lado, abajo y arriba, en
 * celdas) y dobla las piernas para que los pies se queden en su sitio.
 */
function stand(rig, out, a, b, side, dip, hop = 0) {
  const rot = out.rot, L = a + b, tilt = Math.asin(clamp(side / L, -0.4, 0.4)), bend = Math.acos(clamp(1 - dip / L, 0.5, 1));
  out.root[1] += hop - dip; out.root[2] += side;
  for (const i of [10, 13]) {
    rot[i * 3] = tilt; rot[i * 3 + 2] = bend; rot[(i + 1) * 3 + 2] = -2 * bend; rot[(i + 2) * 3] = -tilt; rot[(i + 2) * 3 + 2] = bend;
  }
}
const arm = (rot, k, out, up, elbow) => { rot[k * 3] = (k === 4 ? -1 : 1) * out; rot[k * 3 + 2] = up; rot[(k + 1) * 3 + 2] = elbow; };
const DANCES = {
  // de lado a lado, un brazo arriba y el otro al pecho, cambiando con la cadera
  groove(rig, out, a, b, ph) {
    const w = Math.sin(ph), hit = Math.abs(Math.sin(ph)), rot = out.rot;
    stand(rig, out, a, b, w * 2.2, 0.6 + 1.6 * (1 - hit));
    rot[3] = -w * 0.2; rot[4] = w * 0.35; rot[9] = w * 0.22; rot[11] = -0.12 * hit;
    for (const [k, s] of [[4, 1], [7, -1]]) { const u = smooth(0.5 + 0.5 * s * w); arm(rot, k, mix(0.45, 2.45, u), mix(0.9, 0.25, u), mix(1.5, 0.25, u)); }
  },
  // brincando con los dos brazos arriba
  party(rig, out, a, b, ph) {
    const up = Math.abs(Math.sin(ph)), rot = out.rot;
    stand(rig, out, a, b, 0, 2.2 * (1 - up) ** 2, 4.5 * up);
    rot[4] = 0.25 * Math.sin(ph); rot[11] = 0.15 * up;
    for (const k of [4, 7]) arm(rot, k, 2.2 + 0.3 * up, 0.2, 0.7 - 0.6 * up);
  },
  // la cabeza y el torso al golpe, un puño en alto que baja con él
  rage(rig, out, a, b, ph) {
    const down = 0.5 + 0.5 * Math.cos(2 * ph), rot = out.rot;
    stand(rig, out, a, b, 0.7 * Math.sin(ph), 0.8 + 1.8 * down);
    rot[5] = -0.08 - 0.34 * down; rot[8] = -0.12 * down; rot[11] = 0.12 - 0.5 * down;
    arm(rot, 4, 2.4, 0.3 + 0.5 * down, 0.1 + 0.8 * down); arm(rot, 7, 0.5, 0.5, 1.5);
  },
  // mezclando (el DJ): inclinado sobre la mesa, la cabeza abajo asintiendo al golpe y los brazos al frente. En 3D las manos
  // van a la controladora (`djStage.js → djReach`), y cuando suelta una, esta pose la tiene en alto
  mix(rig, out, a, b, ph, free) {
    const hit = 0.5 + 0.5 * Math.cos(2 * ph), w = Math.sin(ph), rot = out.rot;
    stand(rig, out, a, b, 0.9 * w, 0.4 + 1.1 * hit);
    rot[3] = -0.05 * w; rot[4] = 0.08 * w; rot[5] = -0.16 - 0.05 * hit; rot[11] = -0.12 - 0.2 * hit; rot[10] = 0.16 * Math.sin(ph * 0.5);
    if (free) arm(rot, 4, 2.5 + 0.12 * hit, 0.3 + 0.25 * hit, 0.15 + 0.5 * hit); else arm(rot, 4, 0.1, 0.75, 0.75 + 0.1 * w);
    arm(rot, 7, 0.1, 0.75, 0.75 - 0.1 * w);
  },
  // las palmas al frente, abriendo bien los brazos
  clap(rig, out, a, b, ph) {
    const w = Math.sin(ph), shut = Math.abs(Math.sin(ph)) ** 2, rot = out.rot;
    stand(rig, out, a, b, w * 1.4, 0.5 + 1.3 * (1 - shut));
    rot[3] = -w * 0.12; rot[9] = w * 0.15;
    for (const k of [4, 7]) arm(rot, k, mix(1.5, 0.1, shut), mix(0.7, 1.5, shut), 0.6);
  },
};
/** EN LA GRADA (sólo las piernas; el resto del cuerpo, `fans.js`): sentada como quien va en una moto o en bici (`seatedLegs`: el muslo largo desde detrás de la pelvis, la
 *  rodilla al ras y la canilla a plomo hasta su piso), con el asiento en 0 en vez de los pies y el escalón de abajo a
 *  `sit.dropM`; las rodillas casi juntas. `sit`: `football.json`. */
export function benchPose(rig, pose, sit) {
  const st = newGait(), seat = rig.hip + gaitPose(st, rig, pose, { seated: true }).root[1] - rig.seatDrop;
  const floor = [null, seat - sit.dropM / rig.cellM], rot = pose.rot;
  gaitPose(st, rig, pose, { seated: true, feet: { R: floor, L: floor } });
  for (const [t, s] of [[10, -1], [13, 1]]) rot[t * 3 + 1] = s * sit.kneesDeg * RAD;
  const { thigh, knee, shift } = pose.legs;
  pose.offset = { 10: [-shift, 0], 13: [-shift, 0], 11: [0, knee / thigh], 14: [0, knee / thigh] };
  pose.root[1] -= seat;
  return pose;
}

export const isDance = (arms) => !!DANCES[arms];

/**
 * A CABALLO, UNA PIERNA A CADA LADO (los venados de la villa): el muslo cruza el lomo hacia afuera y adelante, y la canilla
 * cae por el costado, por FUERA del animal (`girthM`, la mitad de su ancho en la montura). Las piernas de Tsuru son más
 * cortas que medio lomo: sin estirar el muslo, los pies quedaban adentro del cuerpo. Y se apoya la persona, no su cadera.
 */
const ASTRIDE = { yaw: 1.05, legCells: 3, maxK: 4, kneeDeg: 88, shinK: [0.6, 2.2] };
function astride(rig, out, a, b, { seated, swing, girthM, stirrupM = 0 }, side) {
  const rot = out.rot, A = ASTRIDE;
  const kT = mix(1, clamp((girthM / rig.cellM + A.legCells - (rig.hipZ || 0)) / (a * Math.sin(A.yaw)), 1, A.maxK), seated);
  out.root[1] += (rig.seatDrop || 0) * seated;
  // la planta, en el estribo (`stirrupM` sobre la raíz)
  const kS = mix(1, clamp((rig.hip + out.root[1] - rig.ankle - stirrupM / rig.cellM) / b, ...A.shinK), seated);
  out.legs = { thigh: kT, shin: kS };
  for (const i of [10, 13]) {
    const sign = i === 10 ? 1 : -1, pass = sign === side ? swing : 0, put = (k, v) => { rot[k] = mix(rot[k], v, seated * (1 - pass)); };
    put(i * 3, 0); put(i * 3 + 1, -sign * A.yaw); put(i * 3 + 2, A.kneeDeg * RAD);
    put((i + 1) * 3, 0); put((i + 1) * 3 + 2, -A.kneeDeg * RAD);
    put((i + 2) * 3, 0); put((i + 2) * 3 + 1, sign * A.yaw); put((i + 2) * 3 + 2, 0);
  }
}

/**
 * LAS PIERNAS DE QUIEN VA SENTADO, CON UN SOLO QUIEBRE: el muslo sale horizontal del asiento y la canilla baja en
 * escuadra hasta el piso. Las piernas de Tsuru son cortas (la cadera a `gait.scale.hipK` del alto): el muslo apenas
 * asomaba del torso, la canilla sobresalía delante de él —dos escalones— y no llegaba al piso. Sentada, el muslo
 * se alarga `seat.thighK`, la rodilla se corre atrás lo que la canilla sobresale (`voxel.js → shinFrontOf`) y la
 * canilla se alarga lo que falte para tocar el piso (hasta `seat.shinMaxK`): `out.legs` lleva los estirones y el
 * corrimiento para los huesos (`three/avatars.js`). Si el piso queda más arriba que la canilla, la rodilla sube.
 */
function seatedLegs(out, a, b, h, rig) {
  const S = G.seat, kT = S.thighK || 1, back = Math.min(rig.shinFront || 0, a * kT * 0.5);
  const kS = clamp(h / b, 1, S.shinMaxK || 1);
  // la rodilla corrida hacia atrás lo que la canilla sobresale delante de ella: el frente de la canilla queda al ras
  // del final del muslo, y la silueta es una sola: muslo adelante y canilla abajo
  // y EL MUSLO ARRANCA DETRÁS, donde termina la pelvis (`voxel.js → hipsBackOf`): la rodilla no se mueve, el muslo
  // se alarga hacia atrás lo que se corre su arranque
  const shift = rig.hipsBack || 0;
  out.legs = { thigh: (a * kT + shift) / a, shin: kS, knee: back, shift };
  return squareKnee(a * kT - back, b * kS, h);
}

/**
 * LA RODILLA EN ESCUADRA: el muslo baja θ desde la horizontal y la canilla va a 90° de él, con el tobillo a `h`
 * celdas bajo la cadera (`a` muslo, `b` canilla). a·sen θ + b·cos θ = h. Si el piso queda más arriba que la canilla,
 * θ es negativo y las rodillas suben; si queda más abajo, el muslo se queda horizontal y el pie cuelga. Devuelve las tres
 * rotaciones (muslo, rodilla, pie plano).
 */
function squareKnee(a, b, h) {
  const R = Math.hypot(a, b), phi = Math.atan2(b, a);
  // el muslo nunca baja de la horizontal: con el piso más lejos que la canilla, los pies cuelgan con la rodilla en
  // escuadra (sentado como en una silla alta), en vez de que la canilla se vaya para atrás
  const theta = Math.min(0, Math.asin(clamp(h / R, -1, 1)) - phi);
  const thigh = Math.PI / 2 - theta, knee = -Math.PI / 2;
  return [thigh, knee, -(thigh + knee)];
}

/**
 * LO QUE HACE CON LOS BRAZOS (`people3d.js → motionOf`): la afición con los brazos arriba, la clienta que
 * saluda, al teléfono, con papeles enfrente o tecleando sentada. Pisa sólo los brazos: las piernas siguen
 * caminando o sentadas.
 */
function armsPose(rot, arms, t = 0, ph = 0) {
  if (!arms) return;
  const set = (bone, x, z) => { rot[bone * 3] = x; rot[bone * 3 + 2] = z; };
  const R = 4, L = 7; // brazo derecho e izquierdo (`voxel.js → BONES`)
  if (arms === "raised") {
    for (const [k, s] of [[R, -1], [L, 1]]) {
      set(k, s * 0.28, Math.PI - 0.3 + 0.12 * Math.sin(t * 6 + s));
      set(k + 1, 0, 0.2 + 0.2 * Math.sin(t * 6 + s + ph));
    }
  } else if (arms === "wave") {
    set(R, -0.35, 2.65);
    set(R + 1, 0, 0.45 + 0.45 * Math.sin(t * 9 + ph));
  } else if (arms === "phone") {
    set(R, -0.55, 0.55);
    set(R + 1, 0, 2.35);
  } else if (arms === "carry") {
    for (const k of [R, L]) { set(k, 0, 0.65); set(k + 1, 0, 1.05); }
  } else if (arms === "type") {
    for (const [k, s] of [[R, -1], [L, 1]]) { set(k, s * 0.12, 0.55); set(k + 1, 0, 1.05 + 0.09 * Math.sin(t * 14 + s * 1.6 + ph)); }
  } else if (arms === "swim") {
    // NADANDO (el balneario): crol, un brazo adelante por encima del agua mientras el otro tira atrás
    for (const [k, s] of [[R, 0], [L, Math.PI]]) { const w = Math.sin(t * 3.2 + ph + s); set(k, 0, 1.55 + 1.45 * w); set(k + 1, 0, 0.35 - 0.3 * w); }
  }
}

function legsAndArms(st, rig, out, a, b, L) {
  const rot = out.rot;
  const P = gaitParams(st.speed);
  const moving = smooth(clamp((st.speed - G.standMS * 0.5) / G.standMS, 0, 1));
  const S = (st.stepM || 0) / rig.cellM;               // el paso en celdas
  const sweep = S * P.duty * moving;                   // el pie que apoya va de +sweep a -sweep
  const flight = clamp((0.5 - P.duty) / 0.15, 0, 1);   // al trotar y correr, los dos pies en el aire
  // la cadera: baja lo justo para que el pie más lejano llegue, y sube y baja con el paso (arriba a media
  // pisada al caminar, como un péndulo; abajo a media pisada al correr, que es cuando amortigua)
  // (de pie, la pierna recta; andando, un pelo doblada para que el IK no se trabe en la singularidad)
  const reach = Math.sqrt(Math.max(0, (L * (1 - 0.015 * moving)) ** 2 - sweep * sweep));
  const m = st.phase - P.duty / 2;
  const bob = P.bobK * L * Math.cos(2 * TAU * m) * (1 - 2 * flight) * moving;
  // NO SE AGACHA (`gait.hipDropK`): la cadera baja a lo sumo eso para alcanzar el pie lejano; si el pie queda más
  // lejos, la pierna se estira hacia él y el pie apoya de talón (adelante) o de punta (atrás)
  // y el rebote sólo SUBE desde ahí: a media pisada al caminar, en el vuelo al correr; nunca la hunde
  const hipY = Math.min(L, Math.max(L * (1 - (0.015 + G.hipDropK) * moving), Math.min(L, reach)) + Math.max(0, bob));
  out.root[1] = hipY - L;
  const feet = [];
  for (const [side, offset] of [["R", 0], ["L", 0.5]]) {
    const f = (st.phase + offset) % 1;
    let x, lift;
    if (f < P.duty) { x = sweep * (1 - 2 * (f / P.duty)); lift = 0; }
    else {
      // EN EL AIRE, EL PIE NO VUELVE POR DEBAJO DE LA CADERA. Al correr primero patea hacia atrás (talón a la
      // cola: el alto llega temprano, `liftEarly`) y después la pierna se estira adelante, más lejos de lo que
      // apoya (`swingReachK`). Con el pie subiendo justo bajo la cadera, y los dos en el aire a la vez, la
      // persona corría con las dos rodillas al frente: en cuclillas
      const s = (f - P.duty) / (1 - P.duty);
      x = sweep * (-1 + 2 * smooth(s)) - (P.swingReachK - 1) * sweep * Math.sin(TAU * s);
      lift = P.liftK * L * Math.sin(Math.PI * s ** P.liftEarly) * moving;
    }
    feet.push(x);
    // IK de dos huesos en el plano de la marcha (X adelante, Y arriba), desde la cadera
    const dx = x, dy = lift - hipY;
    const far = Math.hypot(dx, dy), d = Math.min(far, L * 0.9999);
    // lo que le falta a la pierna estirada para llegar al suelo lo pone el pie: talón adelante, punta atrás
    const over = lift > 0 ? 0 : Math.max(0, far - L * 0.9999);
    const roll = over > 0 ? (x > 0 ? Math.asin(clamp(over / G.heelCells, 0, 0.6)) : -Math.asin(clamp(over / G.toeCells, 0, 0.6))) : 0;
    const phi = Math.atan2(dx, -dy);
    const alpha = Math.acos(clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1));
    const gamma = Math.acos(clamp((a * a + b * b - d * d) / (2 * a * b), -1, 1));
    const thigh = phi + alpha, knee = -(Math.PI - gamma);
    const ti = side === "R" ? 10 : 13;
    rot[ti * 3 + 2] = thigh;
    rot[(ti + 1) * 3 + 2] = knee;
    // el pie plano en el suelo; al despegar, la punta sigue un poco abajo
    rot[(ti + 2) * 3 + 2] = -(thigh + knee) + roll - (lift > 0 ? 0.25 * Math.sin(Math.PI * clamp(lift / (P.liftK * L + 1e-6), 0, 1)) : 0);
  }
  // los brazos, al revés que la pierna de su lado; el codo dobla más cuanto más rápido
  const swing = P.armSwingDeg * RAD, elbow = P.elbowDeg * RAD;
  for (const [side, k, foot] of [["R", 4, feet[0]], ["L", 7, feet[1]]]) {
    const u = sweep > 1e-6 ? foot / sweep : 0;
    rot[k * 3 + 2] = -swing * u * moving;
    rot[k * 3] = (side === "R" ? -1 : 1) * G.idle.armOutDeg * RAD;   // un poco hacia afuera: no rozar el torso
    rot[(k + 1) * 3 + 2] = mix(0.12, elbow, moving) + 0.12 * Math.max(0, u) * moving;
  }
  // el torso se inclina al correr y gira contra la cadera; la cabeza compensa la inclinación
  const lean = P.leanDeg * RAD * moving, twist = P.twistDeg * RAD * moving * (sweep > 1e-6 ? feet[0] / sweep : 0);
  const breath = G.idle.breathDeg * RAD * Math.sin(TAU * G.idle.breathHz * st.t) * (1 - moving);
  rot[1 * 3 + 2] = -lean + breath;
  rot[1 * 3 + 1] = twist;
  rot[0 * 3 + 1] = -twist * 0.6;
  rot[3 * 3 + 2] = lean * 0.6 - breath * 0.5;
  return out;
}

/**
 * EL MUSLO ESTIRADO, CON LA RODILLA A CUALQUIER ÁNGULO (la bici). El estirón de un hueso le llega a sus hijos en el eje
 * del MUSLO, no en el de ellos: con la rodilla en escuadra sólo engorda la canilla, pero casi recta también la alarga y
 * la tuerce, y el pie pasaba de largo del pedal. Aquí se busca el giro y la escala propios de la canilla y del pie que,
 * con el estirón encima, los dejan donde los puso el IK, con su largo, su grueso y el pie plano (`skeleton.js → legScale`).
 */
function stretchedLeg(out, ti, thigh, kn, kT, kS) {
  const k2 = Math.atan2(kT * Math.sin(kn), Math.cos(kn)), c = Math.cos(k2), s = Math.sin(k2);
  const sx = 1 / Math.hypot(c, kT * s), sy = kS / Math.hypot(s, kT * c);
  // la matriz de la canilla en el mundo, en el plano de la marcha: giro del muslo · estirón · giro · escala
  const ct = Math.cos(thigh), st = Math.sin(thigh);
  const m = (x, y) => { const u = c * x * sx - s * y * sy, v = kT * (s * x * sx + c * y * sy); return [ct * u - st * v, st * u + ct * v]; };
  const X = m(1, 0), Y = m(0, 1), det = X[0] * Y[1] - X[1] * Y[0];
  // el pie: el giro que deja su largo horizontal
  const ft = Math.atan2(-X[1] / det, Y[1] / det), cf = Math.cos(ft), sf = Math.sin(ft);
  out.rot[(ti + 1) * 3 + 2] = k2;
  out.rot[(ti + 2) * 3 + 2] = ft;
  (out.legs.sides ??= {})[ti] = { shin: [sx, sy], foot: [1 / Math.hypot(...m(cf, sf)), 1 / Math.hypot(...m(-sf, cf))] };
}

/** Sentada: muslos al frente, canillas abajo, pies planos y las manos en el regazo. */
function seatPose(rig, out, a, b, feet = null) {
  const rot = out.rot, S = G.seat;
  const hip = S.hipDeg * RAD, knee = S.kneeDeg * RAD;
  for (const ti of [10, 13]) {
    rot[ti * 3 + 2] = hip;
    rot[(ti + 1) * 3 + 2] = -knee;
    rot[(ti + 2) * 3 + 2] = -(hip - knee);
  }
  // la cadera baja hasta que el tobillo, con el muslo al frente y la canilla abajo, queda donde estaba de pie
  // (en el suelo o en el apoyapiés): Δ = a·(cos θ − 1) + b·(cos(θ − κ) − 1)
  out.root[1] = a * (Math.cos(hip) - 1) + b * (Math.cos(hip - knee) - 1);
  // LOS PIES SOBRE SU APOYO (`feet` = { R: [x, y], L: [x, y] }: la PLANTA, en celdas desde la raíz, x adelante e
  // y arriba): el piso de la scooter, el pedal de la bici. Con la canilla siempre a plomo el pie bajaba hasta donde
  // estaría el suelo y se metía en la carrocería. La cadera no se mueve (el asiento manda); la pierna se dobla
  // hacia el punto con el mismo IK de dos huesos que el paso, y el pie queda plano
  if (feet) {
    const hy = rig.hip + out.root[1], hx = rig.hipX || 0;
    // EN LA BICI (`hub`, el eje de los pedales): las MISMAS piernas de la gradería (`seatedLegs`) —el muslo sale largo y
    // recto desde detrás de la pelvis, la rodilla en escuadra y la canilla a plomo—, medidas sobre el eje: con ese
    // largo, los pies siguen su pedal y las rodillas suben y bajan solas
    let kS = 1, kT = 1, shift = 0, back = 0;
    if (feet.hub) {
      shift = rig.hipsBack || 0; back = rig.shinFront || 0;
      const A = clamp(feet.hub[0] - hx + shift, a, a * (S.thighK || 1) + shift);
      kT = (A + back) / a;
      kS = clamp((hy - feet.hub[1] - rig.ankle) / b, S.shinMinK, S.shinMaxK || 1);
      out.legs = { thigh: kT, shin: kS, knee: back, shift };
    }
    for (const [side, ti] of [["R", 10], ["L", 13]]) {
      const f = feet[side];
      if (!f) continue;
      // sólo el piso (`x` null): rodilla en escuadra, el pie donde caiga
      if (f[0] == null) {
        const [th, kn, ft] = seatedLegs(out, a, b, hy - (f[1] + rig.ankle), rig);
        rot[ti * 3 + 2] = th; rot[(ti + 1) * 3 + 2] = kn; rot[(ti + 2) * 3 + 2] = ft;
        continue;
      }
      const dx = f[0] - hx + shift, dy = f[1] + rig.ankle - hy;
      const far = Math.hypot(dx, dy), A = a * kT - back, B = b * kS, d = Math.min(far, (A + B) * 0.9999);
      const phi = Math.atan2(dx, -dy);
      const alpha = Math.acos(clamp((A * A + d * d - B * B) / (2 * A * d), -1, 1));
      const gamma = Math.acos(clamp((A * A + B * B - d * d) / (2 * A * B), -1, 1));
      const thigh = phi + alpha, kn = -(Math.PI - gamma);
      rot[ti * 3 + 2] = thigh;
      rot[(ti + 1) * 3 + 2] = kn;
      rot[(ti + 2) * 3 + 2] = -(thigh + kn);
      if (feet.hub) stretchedLeg(out, ti, thigh, kn, kT, kS);
    }
  }
  for (const k of [4, 7]) {
    rot[k * 3 + 2] = S.armDeg * RAD;
    rot[(k + 1) * 3 + 2] = S.elbowDeg * RAD;
  }
  return out;
}
