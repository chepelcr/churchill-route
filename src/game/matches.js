// LOS PARTIDOS DEL PUERTO: qué canchas tienen uno, quién juega, y su puente con el mundo.
//
// La simulación es `football.js`, en metros de la cancha; aquí cada campo de fútbol del mundo (`W.FIELDS`) con tamaño
// para ello lleva el suyo. Cerca de la cámara se juega cuadro por cuadro; lejos no cuesta nada y, al volver, se le
// adelanta el reloj lo que pasó. Puntarenas siempre es local; el rival cambia en cada partido.
//
// De aquí sale lo que el jugador ve y oye: los jugadores y el árbitro con su uniforme (en píxeles de mundo, para que
// los pinte `c2d/entities.js → drawMatch`), el pito y la barra según la distancia, las monedas del gol en la mitad de
// cancha de quien lo metió, y `state.match`, el partido que muestra el marcador.
import FOOTBALL from "../content/football.json" with { type: "json" };
import PROPS from "../assets/world-props.json" with { type: "json" };
import { WORLD2D as W } from "../world2d/index.js";
import { FIELD_SPORT_ROLE, GAME_MODE } from "../domain/vocabulary.generated.js";
import { goalMouth, pitchOf } from "../domain/pitch.js";
import { randomAvatar } from "../avatar/random.js";
import { kitColor, wearKit } from "../avatar/index.js";
import { t } from "../i18n/index.js";
import { attackDir, fastForward, minuteOf, newMatch, step } from "./football.js";
import { pushFloat, state } from "./state.js";
import { sfx } from "./audio.js";
import { penaltyVenue } from "./penaltyStage.js";

const C = FOOTBALL.match, COINS = FOOTBALL.goalCoins;
const ppm = W.PX_PER_M, STADIUMS = PROPS.stadiums3d || {};
export const teamById = Object.fromEntries(FOOTBALL.teams.map((team) => [team.id, team]));
const rivals = FOOTBALL.teams.filter((team) => team.id !== FOOTBALL.home);

// ---------------------------------------------------------------- las canchas
let grounds = null;
function groundsOf() {
  if (grounds) return grounds;
  grounds = [];
  for (const S of W.FIELDS || []) {
    // una plaza por secciones (Playitas) es una base: juega su cancha, no la plaza entera
    if (S.parts || !S.footprint || FIELD_SPORT_ROLE.COURT.includes(S.sport)) continue;
    const id = S.id || (W.LANDMARKS || []).find((l) => l.type === "stadium" && Math.hypot(l.x - S.cx, l.y - S.cy) < 6)?.id || `${Math.round(S.cx)}:${Math.round(S.cy)}`;
    const F = pitchOf(S, id, ppm), { mouth, depth } = goalMouth(F.hh);
    const half = [F.hw / ppm, F.hh / ppm];
    if (2 * half[0] < C.minLenM || 2 * half[1] < C.minWidM) continue;
    const ground = { id, S, F, ca: Math.cos(F.ang), sa: Math.sin(F.ang), hw: half[0], hh: half[1],
      L: (F.hw - depth) / ppm, W: half[1] - 0.7, goal: mouth / ppm, seats: 0, match: null, seen: 0 };
    S._ground = ground;
    grounds.push(ground);
  }
  return grounds;
}
/** Por dónde anda la gente de una cancha: el césped si tiene anillo —su huella llega debajo de la tribuna—, o la huella. */
export const roamOf = (S) => { groundsOf(); const F = S._ground?.F; return F?.ring ? F.poly : S.footprint; };
// LA TRIBUNA TECHADA ES PARED TAMBIÉN DONDE SE METE EN LA CUADRA (`stadiums3d → innerM`): el mundo sólo estampó su franja
let tribunes = null;
function tribunesOf() {
  if (tribunes) return tribunes;
  tribunes = [];
  for (const lm of W.LANDMARKS || []) {
    const cfg = STADIUMS[lm.id];
    if (!cfg?.sides || !lm.stands) continue;
    lm.stands.quads.forEach((q, i) => {
      const inner = cfg.sides[lm.stands.sides?.[i]]?.innerM;
      if (!inner) return;
      const ex = q[2] - q[0], ey = q[3] - q[1], L = Math.hypot(ex, ey) || 1;
      let n = [-ey / L, ex / L];
      if (n[0] * (lm.x - q[0]) + n[1] * (lm.y - q[1]) < 0) n = [-n[0], -n[1]];
      tribunes.push({ x: q[0], y: q[1], u: [ex / L, ey / L], n, L, d: inner * ppm });
    });
  }
  return tribunes;
}
/** ¿(x, y) px cae bajo la parte de una tribuna techada que se mete en la cuadra? */
export function inTribune(x, y) {
  for (const T of tribunesOf()) {
    const dx = x - T.x, dy = y - T.y, v = dx * T.n[0] + dy * T.n[1];
    if (v < 0 || v > T.d) continue;
    const u = dx * T.u[0] + dy * T.u[1];
    if (u >= 0 && u <= T.L) return true;
  }
  return false;
}
export const groundById = (id) => groundsOf().find((g) => g.id === id) || null;
const toWorld = (g, u, v) => [g.F.cx + (u * g.ca - v * g.sa) * ppm, g.F.cy + (u * g.sa + v * g.ca) * ppm];
const toField = (g, x, y) => { const dx = (x - g.F.cx) / ppm, dy = (y - g.F.cy) / ppm; return [dx * g.ca + dy * g.sa, dy * g.ca - dx * g.sa]; };
/** Metros de un punto del mundo al borde de la cancha (0 adentro). */
export function groundDistM(g, x, y) {
  const [u, v] = toField(g, x, y);
  return Math.hypot(Math.max(0, Math.abs(u) - g.hw), Math.max(0, Math.abs(v) - g.hh));
}

/** Lo mismo, de la cancha `id`; infinito si no es una. */
export const fieldDistM = (id, x, y) => { const g = groundById(id); return g ? groundDistM(g, x, y) : Infinity; };
/** La esquina por donde se entra a la cancha `id`, viendo al centro (`football.json → penalties.corner`); null si no es una. */
export function pitchCorner(id) {
  const g = groundById(id), K = FOOTBALL.penalties.corner; if (!g) return null;
  const [x, y] = toWorld(g, K.at[0] * (g.hw + K.outM[0]), K.at[1] * (g.hh + K.outM[1]));
  return { x, y, a: Math.atan2(g.F.cy - y, g.F.cx - x) };
}

// ---------------------------------------------------------------- quién juega
// el aspecto de cada puesto sale de un grupo chico: el mismo delantero en todas las canchas, vestido de su equipo
const looks = new Map();
function lookOf(kit, slot) {
  const key = `${kit}:${slot}`;
  let look = looks.get(key);
  if (!look) {
    const base = randomAvatar(`cancha:${slot}`, "aficion");
    look = wearKit({ ...base, accessories: [], bag: null, dress: null, wheelchair: { ...base.wheelchair, enabled: false } },
      { shirt: kit, shorts: kit, socks: kit, shoes: FOOTBALL.boots[slot % FOOTBALL.boots.length] });
    looks.set(key, look);
  }
  return look;
}
function begin(g, not = null) {
  const pool = rivals.filter((team) => team.id !== not), away = pool[Math.floor(Math.random() * pool.length)];
  const m = newMatch({ L: g.L, W: g.W, goal: g.goal, home: FOOTBALL.home, away: away.id });
  g.match = m;
  g.players = m.players.map((p) => ({ p, ring: kitColor(p.gk ? FOOTBALL.keepers[p.team] : teamById[m.teams[p.team]].kit), ph: Math.random() * 6, hue: 200, x: 0, y: 0, ang: 0, kind: "futbolista",
    _avatar: lookOf(p.gk ? FOOTBALL.keepers[p.team] : teamById[m.teams[p.team]].kit, p.gk ? 8 + p.team : p.n % 6 + p.team) }));
  g.referee = { p: m.ref, ph: 0, hue: 50, x: 0, y: 0, ang: 0, kind: "arbitro", _avatar: lookOf(FOOTBALL.referee, 11) };
  g.ball = { x: 0, y: 0, zM: 0, roll: 0, heading: 0 };
  return m;
}
/** Dónde lo tiene el partido, en el mundo. */
export const matchSpot = (g, o) => toWorld(g, o.p.u, o.p.v);
/** El uniforme de un equipo sobre un perfil. */
export const wearTeam = (profile, kit) => wearKit({ ...profile, dress: null, bag: null }, { shirt: kit, shorts: kit, socks: kit, shoes: FOOTBALL.boots[0] });
/** La visita pasa a ser `id`, sin cambiar a nadie de lugar: con quien se escoge jugar los penales (`shootout.js`). */
export function dressTeam(g, id) {
  if (g.match.teams[1] === id) return;
  g.match.teams[1] = id;
  for (const o of g.players) if (o.p.team === 1 && !o.p.gk) { o._avatar = lookOf(teamById[id].kit, o.p.n % 6 + 1); o.ring = kitColor(teamById[id].kit); }
}
/** Si hay grito cerca de un punto (las graderías de un estadio): 0 nada, 1 por la visita, 2 por Puntarenas. */
export function cheerNear(x, y) {
  for (const g of grounds || []) if (g.cheer && Math.hypot(g.F.cx - x, g.F.cy - y) < 130 * ppm) return g.cheer.team === 0 ? 2 : 1;
  return 0;
}
function place(g, dt) {
  for (const o of [...g.players, g.referee]) {
    [o.x, o.y] = toWorld(g, o.p.u, o.p.v);
    o.ang = o.p.ang + g.F.ang;
    o.ph += dt * (2 + (o.p.sp || 0) * 1.6);
  }
  const b = g.match.ball;
  [g.ball.x, g.ball.y] = toWorld(g, b.u, b.v);
  g.ball.zM = b.z; g.ball.roll = b.roll; g.ball.heading = (b.heading || 0) + g.F.ang;
}

// ---------------------------------------------------------------- lo que se oye y se gana
function goalCoins(g, team) {
  // en la mitad de cancha de quien lo metió (`goalCoins`): la que defiende
  const m = g.match, own = -attackDir(m, team);
  state.arcadeCoins ||= [];
  for (let i = 0; i < COINS.n; i++) {
    const u = own * g.L * (0.14 + 0.74 * ((i + Math.random() * 0.8) / COINS.n)), v = (Math.random() * 2 - 1) * g.W * 0.82;
    const [x, y] = toWorld(g, u, v);
    state.arcadeCoins.push({ x, y, t: Math.random() * 6, rain: COINS.ttlS + Math.random() * 2, v: COINS.valueEach, silver: true });
  }
}
function hear(g, near, live) {
  const m = g.match, k = near > C.soundM ? 0 : (1 - near / C.soundM) ** 1.6;
  for (const e of m.events) {
    if (e.type === "goal") {
      g.cheer = { team: e.team, t: C.celebrateS };
      if (!live) continue;
      goalCoins(g, e.team);
      // el grito, sobre el jugador: el arco puede estar fuera de cuadro
      const who = state.parkWalk?.actor || state.p;
      pushFloat(who.x, who.y, 34, t("match.goal", { team: teamById[m.teams[e.team]].name }), kitColor(teamById[m.teams[e.team]].kit));
      sfx.playAt("crowd_goal", k);
    } else if (e.type === "penaltyGoal") { g.cheer = { team: e.team, t: 1.6 }; if (live) sfx.playAt("crowd_goal", k * 0.7); }
    else if (!live) continue;
    else if (e.type === "whistle") for (let i = 0; i < e.n; i++) setTimeout(() => sfx.playAt("whistle", k), i * 420);
    else if (e.type === "kick") sfx.playAt("kick", k * 0.7);
    else if (e.type === "save" || e.type === "miss") sfx.playAt("crowd_ooh", k);
  }
  m.events.length = 0;
}

let clock = 0;
/** Los partidos de este cuadro. `eye`: lo que mira la cámara; `live`: si hay un jugador manejando o a pie. */
export function advanceMatches(dt, eye, live) {
  clock += dt;
  let shown = null, best = C.boardM;
  const who = state.parkWalk?.actor || state.p;
  for (const g of groundsOf()) {
    const away = Math.hypot(g.F.cx - eye.x, g.F.cy - eye.y) / ppm - g.hw;
    g.active = away < C.activeM;
    if (!g.active) continue;
    if (!g.match) { begin(g); fastForward(g.match, Math.random() * (C.halfS * 2 + C.breakS)); }
    else if (clock - g.seen > 1) {
      let gone = Math.min(clock - g.seen, 600);
      // el partido que se dejó de ver pudo terminar: el que se encuentra es otro
      while (gone > 0) { const m = g.match, before = gone; fastForward(m, gone); gone = m.done ? before - 240 : 0; if (m.done) begin(g, m.teams[1]); }
    }
    if (g.match.done) begin(g, g.match.teams[1]);
    g.seen = clock;
    const near = who ? groundDistM(g, who.x, who.y) : away;
    let car = null;
    if (live && !state.parkWalk && state.p && near < 6) {
      const [u, v] = toField(g, state.p.x, state.p.y), vx = (state.p.vx || 0) / ppm, vy = (state.p.vy || 0) / ppm;
      car = { u, v, du: vx * g.ca + vy * g.sa, dv: vy * g.ca - vx * g.sa, r: (state.veh?.w || 26) / 2 / ppm * 0.8 };
    }
    // en pedazos cortos: un cuadro lento no puede pasar la bola de un lado al otro del portero
    for (let left = Math.min(dt, 0.25); left > 1e-4; left -= 1 / 30) step(g.match, Math.min(left, 1 / 30), car);
    if (g.cheer && (g.cheer.t -= dt) <= 0) g.cheer = null;
    hear(g, near, live);
    place(g, dt);
    if (live && near < best) { best = near; shown = g; }
  }
  state.match = shown;
}
/** PARADO junto a una cancha con penales (`football.json → penalties.fields`), se ofrece bajarse a tirarlos. No en
 *  lancha ni en una etapa de Historia, que tiene lo suyo — salvo el nivel que es de esto, y ahí sólo en su cancha. */
export function maintainPenaltyOffer(p) {
  const P = FOOTBALL.penalties, venue = penaltyVenue();
  const fields = venue ? [venue.id] : state.mode === GAME_MODE.STORY ? [] : P.fields;
  state.penaltyOffer = state.running && !state.tutorial && !state.afloat
    && Math.hypot(p.vx || 0, p.vy || 0) <= P.stopSpeed && fields.some((id) => fieldDistM(id, p.x, p.y) <= P.offerM);
  if (venue) hintPark(venue.id, p, state.penaltyOffer);
}
/** Cómo se entra a la cancha, una vez, al llegar; con el botón a la vista (`offered`) el aviso ya sobra. */
export function hintPark(id, p, offered) {
  const text = t("penalties.park");
  if (!state.penaltyHinted && !offered && fieldDistM(id, p.x, p.y) <= FOOTBALL.penalties.hintM) { state.penaltyHinted = true; state.storyTip = text; }
  if (offered && state.storyTip === text) state.storyTip = null;
}
/** Los que se están jugando a la vista, para el pintor. */
export const activeGrounds = () => (grounds || []).filter((g) => g.active && g.match);

/** Lo que dice el marcador. */
export function scoreboard(g = state.match) {
  if (!g?.match) return null;
  const m = g.match, side = (i) => { const team = teamById[m.teams[i]]; return { ...team, color: kitColor(team.kit), score: m.score[i], pens: m.pens?.k[i] || null }; };
  return { home: side(0), away: side(1), minute: minuteOf(m), phase: m.phase, winner: m.winner, cheer: g.cheer?.team ?? null };
}

// ---------------------------------------------------------------- la afición, en la raya
/** Con partido, la gente de la cancha lo mira desde las dos rayas de banda, y salta con el gol. */
export function watchMatch(pe, dt) {
  const g = pe.stadium._ground;
  if (!g?.active || !g.match) return false;
  if (pe.seat === undefined) {
    pe.seat = g.seats++;
    // uno de cada dos anda la naranja puesta
    if (pe.kind !== "mascot" && pe.seat % 2 === 0) pe._avatar = wearKit(randomAvatar(`cancha:barra:${pe.seat % 8}`, "aficion"), { shirt: FOOTBALL.teams[0].kit });
  }
  const side = pe.seat % 2 ? 1 : -1, k = ((pe.seat >> 1) * 0.382 + 0.11) % 1;
  const u = (k * 2 - 1) * g.hw * 0.86, v = side * (g.hh + (g.F.ring ? C.sideM : -0.35));
  const [x, y] = toWorld(g, u, v);
  if (!pe.watching) { pe.watching = true; pe.x = x; pe.y = y; }   // recién llegada: ya está en su lugar, no cruza la cancha
  const dx = x - pe.x, dy = y - pe.y, d = Math.hypot(dx, dy);
  const cheer = g.cheer && (g.cheer.team === 0 || pe.seat % 2);
  pe.cheering = !!cheer && d < 3;
  if (d > 2) {
    const v0 = Math.max(pe.v, 3 * ppm) * dt;
    pe.x += dx / d * Math.min(d, v0); pe.y += dy / d * Math.min(d, v0);
    pe.ang = Math.atan2(dy, dx); pe.ph += dt * 6;
  } else { pe.ang = Math.atan2(g.ball.y - pe.y, g.ball.x - pe.x); pe.ph += dt * (cheer ? 5 : 0.6); }
  return true;
}
