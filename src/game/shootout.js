// LA TANDA DENTRO DEL ESTADIO — el puente entre el modelo de los penales (`penalties.js`) y la cancha del mundo.
//
// Al entrar no se cambia de escena: la cámara baja desde la vista del juego (`cameras/index.js → shootoutPose`, el
// mismo paso que el del parque) y, mientras baja, la gente del partido deja lo que hacía y se acomoda corriendo: los
// dos equipos a la línea del medio, el portero rival al arco, el que tira por ellos al borde del área, el árbitro a un
// lado, la bola al punto, y vos desde tu vehículo. Al salir es el mismo camino de vuelta y el partido sigue donde
// estaba. NADIE APARECE NI DESAPARECE: son las mismas personas de `matches.js`, movidas aquí mientras el mundo está en
// pausa. Las perillas, `football.json → penalties.world`.
import FOOTBALL from "../content/football.json" with { type: "json" };
import { WORLD2D as W } from "../world2d/index.js";
import { penaltySpot } from "../domain/pitch.js";
import { pedestrians, state } from "./state.js";
import { dressTeam, groundById, matchSpot, teamById, wearTeam } from "./matches.js";
import { doorTowards, passDoor } from "./parkWalk.js";
import { RULES as P, hands, newShootout } from "./penalties.js";

const ppm = W.PX_PER_M, S = P.world;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const turn = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

/** Metros de la tanda (`x` a lo ancho del arco, `z` del arco hacia la cancha, `y` arriba) → mundo. */
export function shotPoint(shoot, x, y, z) {
  const { G, end, kx, ky, kz } = shoot, u = end * (G.L - z * kz), v = end * x * kx;
  return [G.F.cx + (u * G.ca - v * G.sa) * ppm, G.F.cy + (u * G.sa + v * G.ca) * ppm, y * ky];
}
const heading = (shoot, u, v) => Math.atan2(v * shoot.end * shoot.G.ca + u * shoot.end * shoot.G.sa, u * shoot.end * shoot.G.ca - v * shoot.end * shoot.G.sa);

// ---------------------------------------------------------------- estacionar
/** Una curva de donde está el vehículo a su lugar junto a la raya, saliendo y llegando derecho. */
function parkingPath(G, end) {
  const p = state.p, dx = (p.x - G.F.cx) / ppm, dy = (p.y - G.F.cy) / ppm;
  const u = dx * G.ca + dy * G.sa, v = dy * G.ca - dx * G.sa;
  // en la mitad del arco de la tanda, entre la línea del medio y el área, pegado a la raya que tenga más cerca
  const pu = end * clamp(end * u, S.parkFromM, Math.max(S.parkFromM, G.L - S.parkToM)), pv = (v < 0 ? -1 : 1) * (G.hh - S.parkInM);
  const x = G.F.cx + (pu * G.ca - pv * G.sa) * ppm, y = G.F.cy + (pu * G.sa + pv * G.ca) * ppm;
  const along = Math.atan2(y - p.y, x - p.x), d = Math.hypot(x - p.x, y - p.y);
  // paralelo a la raya, en el sentido en que venga llegando
  const a = Math.abs(turn(d > 3 * ppm ? along : p.a, G.F.ang)) < Math.PI / 2 ? G.F.ang : G.F.ang + Math.PI;
  const k = d * 0.45, from = { x: p.x, y: p.y, a: p.a };
  const c1 = [p.x + Math.cos(p.a) * k, p.y + Math.sin(p.a) * k], c2 = [x - Math.cos(a) * k, y - Math.sin(a) * k];
  return { from, to: { x, y, a }, c1, c2, s: clamp(d / ppm / S.parkMS, 0.35, S.parkMaxS), t: 0 };
}
function stepParking(path, dt, still) {
  path.t = still ? path.s : Math.min(path.s, path.t + dt);
  const p = state.p, q = path.t / path.s, k = q * q * (3 - 2 * q), j = 1 - k, { from, to, c1, c2 } = path;
  const at = (i, A, B) => j * j * j * A[i] + 3 * j * j * k * c1[i] + 3 * j * k * k * c2[i] + k * k * k * B[i];
  const x = at(0, [from.x], [to.x]), y = at(1, [0, from.y], [0, to.y]), d = Math.hypot(x - p.x, y - p.y);
  if (d > 0.05) p.a += turn(p.a, Math.atan2(y - p.y, x - p.x)) * Math.min(1, dt * 10);
  // los últimos metros, derecho a la raya
  p.a += turn(p.a, to.a) * (q > 0.8 ? Math.min(1, (q - 0.8) / 0.2) : 0);
  p.x = x; p.y = y;
  // la cámara del juego lo acompaña (el mundo está en pausa y no la mueve nadie)
  state.cam.x += (p.x - state.cam.x) * Math.min(1, dt * 3.5); state.cam.y += (p.y - state.cam.y) * Math.min(1, dt * 3.5);
  return path.t >= path.s;
}

/**
 * Arranca la tanda en la cancha `id`. `me`: tu perfil, como venías vestido. LAS ETAPAS (`stage`): `park` (el vehículo se
 * estaciona solo y los del partido ya se van acomodando) → `off` (te bajás) → `run` (corrés al punto y AHÍ baja la
 * cámara) → `play`; y al salir `back` (corrés al vehículo y la cámara sube) → `on` (te subís) → se acabó.
 */
export function beginShootout(id, me) {
  const G = groundById(id);
  if (!G?.match) return null;
  const spotPx = penaltySpot(G.F.hw, G.F.hh, G.F.boxes);
  const theirs = G.players.find((o) => o.p.gk && o.p.team === 1), end = theirs.p.u < 0 ? -1 : 1;   // el arco que ya cuida su portero
  Object.assign(state.p, { vx: 0, vy: 0, speed: 0, drift: 0 });
  const shoot = {
    G, me, end, stage: "park", path: parkingPath(G, end), door: null,
    kx: G.goal / (P.goalWM / 2), ky: S.goalHeightM / P.goalHM, kz: (G.L - (G.F.hw - spotPx) / ppm) / P.spotM,
    progress: 0, leaving: false, settled: false, turn: 0, view: 0, g: newShootout(), clock: 0,
    shooter: { x: state.p.x, y: state.p.y, ang: state.p.a, ph: 0, hue: 200, _avatar: me },
    ball0: { ...G.ball },
  };
  state.shootout = shoot;
  G.cheer = null;
  setShootoutTeams(shoot, FOOTBALL.home, G.match.teams[1], false);
  return shoot;
}

/** Con quién jugás: Puntarenas siempre está en la cancha, así que el partido queda contra el otro equipo. */
export function setShootoutTeams(shoot, mine, rival, dress = true) {
  const away = mine === FOOTBALL.home ? rival : mine;
  shoot.mine = mine; shoot.foe = rival;
  dressTeam(shoot.G, away);
  if (dress) shoot.shooter._avatar = wearTeam(shoot.me, teamById[mine].kit);
  // el que tira y el que ataja por ellos salen del equipo rival; tu portero le deja el arco a vos
  const team = mine === FOOTBALL.home ? 1 : 0, them = shoot.G.players.filter((o) => o.p.team === team);
  shoot.keeper = them.find((o) => o.p.gk);
  shoot.kicker = them.filter((o) => !o.p.gk).at(-1);
}

/** Otra tanda, sin salir de la cancha. */
export function restartShootout(shoot) { shoot.g = newShootout(); shoot.settled = false; shoot.started = true; }

/** De vuelta a la vista del juego: cada quien a lo suyo mientras la cámara sube. */
export function leaveShootout() {
  const shoot = state.shootout;
  if (!shoot || shoot.leaving) return;
  shoot.leaving = true; shoot.settled = false;
  // si ni se había bajado, no hay a dónde correr
  shoot.stage = shoot.stage === "park" ? "done" : shoot.stage === "off" ? "on" : "back";
  if (shoot.stage === "on") Object.assign(shoot.door, { phase: "boarding", start: { ...shoot.door.actor } });
}

// ---------------------------------------------------------------- el lugar de cada quien
function placesOf(shoot) {
  const { G, g } = shoot, out = new Map(), at = (o, x, z, u, v) => { const [wx, wy] = shotPoint(shoot, x, 0, z); out.set(o, [wx, wy, heading(shoot, u, v)]); };
  if (shoot.leaving) {
    for (const o of [...G.players, G.referee]) { const [x, y] = matchSpot(G, o); out.set(o, [x, y, o.p.ang + G.F.ang]); }
    if (shoot.stage === "back") out.set(shoot.shooter, [shoot.door.step.x, shoot.door.step.y, shoot.door.facing]);
    return out;
  }
  // la línea del medio: Puntarenas de un lado y la visita del otro, mirando al arco
  const row = [0, 0], mid = G.L / shoot.kz;
  for (const o of G.players) {
    if (o === shoot.keeper || o === shoot.kicker) continue;
    const side = o.p.team ? 1 : -1, n = row[o.p.team]++;
    at(o, side * (S.lineGapM * (n + 0.8)) / shoot.kx, mid + 0.8, 1, 0);
  }
  at(G.referee, -S.refereeAtM[0] / shoot.kx, S.refereeAtM[1] / shoot.kz, 0, 1);
  const mine = g.turn === 0, up = [1, 0], down = [-1, 0];
  const [kick, keep] = mine ? [shoot.shooter, shoot.keeper] : [shoot.kicker, shoot.shooter];
  at(kick, g.shooter.x * S.runK / shoot.kx, g.shooter.z, ...up);
  if (!g.keeper.dive) at(keep, g.keeper.x, S.keeperOutM / shoot.kz, ...down);
  // el que espera: el tirador rival al borde del área, y su portero junto al palo cuando te toca a vos
  const wait = mine ? [shoot.kicker, S.waitAtM, up] : [shoot.keeper, S.asideAtM, down];
  at(wait[0], wait[1][0] / shoot.kx, wait[1][1] / shoot.kz, ...wait[2]);
  return out;
}

function advanceStage(shoot, dt, still) {
  const me = shoot.shooter, long = still ? 99 : dt;
  if (shoot.stage === "park") {
    const parked = stepParking(shoot.path, dt, still);
    me.x = state.p.x; me.y = state.p.y; me.ang = state.p.a;
    if (!parked) return;
    const [x, y] = shotPoint(shoot, 0, 0, P.spotM), door = doorTowards(x, y);
    shoot.door = { ...door, phase: "leaving", progress: 0, actor: { ...door.seat, ang: state.p.a, ph: 0 }, facing: state.p.a + door.side * Math.PI / 2, footHeightM: 0 };
    shoot.stage = "off";
  } else if (shoot.stage === "off" || shoot.stage === "on") {
    const seated = passDoor(shoot.door, long);
    me.x = shoot.door.actor.x; me.y = shoot.door.actor.y; me.ang = shoot.door.actor.ang;
    if (shoot.stage === "off" && shoot.door.phase === "walking") shoot.stage = "run";
    if (shoot.stage === "on" && seated) shoot.stage = "done";
  }
}
/** ¿Falta alguien por volver a su puesto del partido? */
const astray = (shoot) => shoot.G.players.some((o) => { const [x, y] = matchSpot(shoot.G, o); return Math.hypot(x - o.x, y - o.y) > ppm; });

/** Un cuadro del acomodo. Lo llama el lazo del juego (`game/index.js`) aunque el mundo esté en pausa. */
export function advanceShootout(dt, still = false) {
  const shoot = state.shootout;
  if (!shoot) return;
  const { G, g } = shoot;
  shoot.clock += dt;
  advanceStage(shoot, dt, still);
  const down = shoot.stage === "run" || shoot.stage === "play";
  shoot.progress = still ? +down : clamp(shoot.progress + (down ? dt : -dt) / S.descentS, 0, 1);
  // la cámara pasa de detrás del que tira a detrás del portero girando, no de un corte
  const view = g.turn === 0 ? 0 : 1;
  shoot.view = still ? view : clamp(shoot.view + Math.sign(view - shoot.view) * dt / S.turnS, 0, 1);
  if (g.turn !== shoot.turn) { shoot.turn = g.turn; shoot.settled = false; }
  const live = g.phase === "run" || g.phase === "fly" || g.phase === "result" || g.phase === "over";
  let late = false;
  const busy = !shoot.leaving && !down;   // estacionando o bajándose: tu personaje todavía no corre
  for (const [o, [x, y, ang]] of placesOf(shoot)) {
    if (busy && o === shoot.shooter) { late = true; continue; }
    const dx = x - o.x, dy = y - o.y, d = Math.hypot(dx, dy), key = o === shoot.shooter || o === shoot.keeper || o === shoot.kicker;
    // corriendo; al que le queda lejos, lo que haga falta para llegar con la cámara
    if (!o._from || o._goal !== key + ":" + shoot.leaving + g.turn) { o._goal = key + ":" + shoot.leaving + g.turn; o._from = Math.max(S.runMS * ppm, d / (shoot.leaving ? S.descentS * 0.85 : S.gatherS)); }
    const go = still || (live && key && !shoot.leaving) ? d : Math.min(d, o._from * dt);
    if (d > 0.01) { o.x += dx / d * go; o.y += dy / d * go; }
    o.ph += dt * (d > 1 ? 8 : 0.6);
    o.ang += turn(o.ang, d > ppm * 0.6 && !live ? Math.atan2(dy, dx) : ang) * Math.min(1, dt * 12);
    if (key && d > ppm * 0.4) late = true;
  }
  // la bola: rueda al punto, y en la tanda va donde el modelo dice
  const b = G.ball, [bx, by, bz] = shoot.leaving ? [shoot.ball0.x, shoot.ball0.y, shoot.ball0.zM] : shotPoint(shoot, g.ball.x, g.ball.y - P.ballR, g.ball.z);
  const bd = Math.hypot(bx - b.x, by - b.y), rolling = !still && !shoot.leaving && live ? bd : Math.min(bd, Math.max(S.runMS * ppm, bd * 2.4) * dt);
  if (bd > 0.01) { b.x += (bx - b.x) / bd * rolling; b.y += (by - b.y) / bd * rolling; b.roll += rolling / ppm; if (!live || bd > 2) b.heading = Math.atan2(by - b.y, bx - b.x); }
  b.zM = live && !shoot.leaving ? bz : Math.max(0, b.zM - dt * 6);
  shoot.settled = !shoot.leaving && shoot.progress === 1 && shoot.view === view && !late && bd < ppm * 0.4;
  // la barra de la raya sigue mirando, y salta con lo suyo
  const cheer = shootoutCheer(shoot);
  for (const pe of pedestrians) if (pe.stadium?._ground === G) { pe.ph += dt * (cheer ? 5 : 0.6); pe.cheering = cheer && pe.seat % 3 > 0; pe.ang = Math.atan2(b.y - pe.y, b.x - pe.x); }
  if (shoot.stage === "run" && shoot.settled) shoot.stage = "play";
  if (shoot.stage === "back" && !late && shoot.progress < 0.25) {
    shoot.stage = "on";
    Object.assign(shoot.door, { phase: "boarding", progress: 1, start: { x: shoot.shooter.x, y: shoot.shooter.y, ang: shoot.shooter.ang } });
  }
  if (shoot.stage === "done" && shoot.progress === 0 && (still || !astray(shoot))) {
    for (const o of G.players) { delete o._from; delete o._goal; }
    delete G.referee._from; delete G.referee._goal;
    state.shootout = null;
  }
}

/** ¿Está saltando la gradería? Con lo que le sirve a Puntarenas. */
export function shootoutCheer(shoot) {
  const { g } = shoot;
  if (g.phase !== "result" && g.phase !== "over") return false;
  const good = g.phase === "over" ? g.winner === 0 : (g.outcome === "goal") === (g.turn === 0);
  return good === (shoot.mine === FOOTBALL.home);
}

/** Cómo está cada uno, para el pintor: el portero en el aire, el que celebra. En metros de su cuerpo. */
export function stanceOf(shoot, o) {
  const { g } = shoot, K = g.keeper, keeping = o === (g.turn === 0 ? shoot.keeper : shoot.shooter), kicking = o === (g.turn === 0 ? shoot.shooter : shoot.kicker);
  if (shoot.leaving) return null;
  if (keeping && !K.dive && shoot.settled && g.phase !== "result") return { reach: { R: [0.6, 1.5, 0.72], L: [0.6, 1.5, -0.72] } };
  if (keeping && K.dive) {
    // tirado: el cuerpo se acuesta hacia su lado y las manos van a la bola
    const h = hands(K), flat = Math.min(1, Math.abs(K.dive.x) / 1.9) * K.k, side = Math.sign(K.dive.x || 1), chair = o._avatar.wheelchair?.enabled;
    const [x, y] = shotPoint(shoot, h.x - side * flat * 1.4, 0, S.keeperOutM / shoot.kz);
    const down = g.phase === "result" || g.phase === "over" ? Math.min(1, g.t * 3) : 0;
    const rise = (Math.max(0, h.y - 1.05) * K.k + Math.sin(Math.min(1, K.k) * Math.PI) * 0.25 * flat) * shoot.ky * (1 - down);
    return { x, y, ang: heading(shoot, -1, 0), baseM: rise + flat * Math.min(0.5, h.y * 0.35), roll: chair ? 0 : -side * flat * 1.3, raised: true };
  }
  const scored = g.phase === "result" && g.outcome === "goal", mineWon = g.phase === "over" && (g.winner === 0) === (o === shoot.shooter);
  if (kicking && scored || (g.phase === "over" && mineWon && (o === shoot.shooter || o === shoot.kicker))) return { raised: true, jump: 0.5 };
  return null;
}
