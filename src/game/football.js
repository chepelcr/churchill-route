// EL PARTIDO DE FÚTBOL — la simulación, sin mundo ni dibujo.
//
// Todo está en METROS del marco de la cancha: `u` a lo largo (los arcos en ±L), `v` a lo ancho (±W). Quien la pone en
// el mundo es `matches.js`. Las perillas —tiempos, velocidades, formaciones— son `content/football.json → match`.
//
// Las fases: preparación → primer tiempo → descanso → segundo tiempo y, empatados, los dos tiempos extra y los
// penales. Se cambia de lado en cada tiempo. El equipo 0 es el local.
//
// `step` avanza un cuadro; `fastForward` lo que pasó mientras nadie miraba, a puro reloj y probabilidad. Lo que hay que
// oír o ver afuera (un pitazo, un gol, un remate) sale por `events`, que quien llama vacía. Puro: corre en Node.
import FOOTBALL from "../content/football.json" with { type: "json" };

const M = FOOTBALL.match;
const G = 9.8;
export const PLAY = ["first", "second", "extra1", "extra2"];
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const hyp = Math.hypot;

/** Cuánto dura cada fase, en segundos de verdad (los penales duran lo que duren). */
export const DURATION = {
  prep: M.prepS, first: M.halfS, half: M.breakS, second: M.halfS, extraWait: M.breakS, extra1: M.extraS,
  extraHalf: M.breakS / 2, extra2: M.extraS, shootWait: M.breakS / 2, over: M.overS,
};
const NEXT = { prep: "first", first: "half", half: "second", extraWait: "extra1", extra1: "extraHalf", extraHalf: "extra2", shootWait: "shootout" };

/** Cuántos juegan por equipo (con el portero) en una cancha de ese largo. */
export const sideFor = (lenM) => M.playersByLen.filter(([from]) => lenM >= from).at(-1)[1];

/** Un partido nuevo. `L`, `W`: medio largo y medio ancho de juego; `goal`: medio ancho del arco. */
export function newMatch({ L, W, goal, home, away }, rng = Math.random) {
  const side = sideFor(2 * L), shape = M.formations[side - 1];
  const m = {
    L, W, goal, rng, teams: [home, away], score: [0, 0], phase: "prep", t: 0, flip: 1,
    ball: { u: 0, v: 0, z: 0, du: 0, dv: 0, dz: 0, owner: null, last: 0, roll: 0 },
    players: [], ref: { u: 0, v: -W * 0.5, du: 0, dv: 0, ang: 0, sp: 0, whistle: 0 }, events: [],
    piece: null, party: null, shot: null, pens: null, done: false, winner: null,
  };
  for (const team of [0, 1]) for (let i = 0; i < side; i++) {
    const at = i ? shape[i - 1] : [0.02, 0];
    m.players.push({ team, n: i, gk: i === 0, fu: at[0], fv: at[1], u: 0, v: 0, du: 0, dv: 0, ang: 0, sp: 0,
      cool: 0, lock: 0, think: 0, cheer: 0, pace: 0.92 + rng() * 0.16 });
  }
  settle(m);
  kickoff(m, 0, 0);
  return m;
}

/** Hacia dónde ataca un equipo ahora mismo (+1 hacia +u); su propia mitad de cancha es el lado contrario. */
export const attackDir = (m, team) => (team === 0 ? 1 : -1) * m.flip;

/** El minuto que se muestra. */
export function minuteOf(m) {
  const at = (from, len, dur) => Math.min(from + len, from + Math.floor(m.t / dur * len) + 1);
  switch (m.phase) {
    case "first": return at(0, 45, M.halfS);
    case "half": return 45;
    case "second": return at(45, 45, M.halfS);
    case "extraWait": return 90;
    case "extra1": return at(90, 15, M.extraS);
    case "extraHalf": return 105;
    case "extra2": return at(105, 15, M.extraS);
    case "shootWait": case "shootout": return 120;
    default: return m.phase === "over" ? (m.extra ? 120 : 90) : 0;
  }
}

/** Una tanda de penales: ¿ya se decidió? `k`: los tiros de cada lado, `true` si entró. -1 si sigue. */
export function shootoutWinner(k, kicks = FOOTBALL.penalties.kicks) {
  const goals = k.map((s) => s.filter(Boolean).length), left = k.map((s) => Math.max(0, kicks - s.length));
  if (left[0] || left[1]) {
    if (goals[0] > goals[1] + left[1]) return 0;
    if (goals[1] > goals[0] + left[0]) return 1;
    return -1;
  }
  return k[0].length === k[1].length && goals[0] !== goals[1] ? (goals[0] > goals[1] ? 0 : 1) : -1;
}

const emit = (m, type, data) => { m.events.push({ type, ...data }); };
function whistle(m, n = 1) { m.ref.whistle = 0.7 + n * 0.35; emit(m, "whistle", { n }); }

// dónde se para cada quien: su puesto, corrido con la bola
function postOf(m, p, own = false) {
  const d = attackDir(m, p.team), b = m.ball;
  let u = -m.L + p.fu * 2 * m.L, v = p.fv * m.W;
  if (own) u = Math.min(u * 0.55 - m.L * 0.24, -1.2);
  else {
    const attacking = b.owner?.team === p.team;
    u = u * 0.72 + b.u * d * 0.5 + (attacking ? m.L * 0.1 : -m.L * 0.07);
    v = v * 0.86 + b.v * 0.26;
  }
  return [clamp(u, -m.L + 2, m.L - 2) * d, clamp(v, -m.W + 1, m.W - 1)];
}
function settle(m) {
  for (const p of m.players) {
    [p.u, p.v] = p.gk ? [-attackDir(m, p.team) * (m.L - 1), 0] : postOf(m, p, true);
    p.du = p.dv = p.sp = 0; p.ang = attackDir(m, p.team) > 0 ? 0 : Math.PI;
  }
}

function piece(m, kind, team, u, v, wait = M.restartS) {
  const b = m.ball;
  Object.assign(b, { u, v, z: 0, du: 0, dv: 0, dz: 0, owner: null });
  m.shot = null;
  const mates = m.players.filter((p) => p.team === team && p.gk === (kind === "goalkick"));
  mates.sort((a, c) => hyp(a.u - u, a.v - v) - hyp(c.u - u, c.v - v));
  m.piece = { kind, team, wait, taker: mates[0] };
}
function kickoff(m, team, wait = M.kickoffS) { piece(m, "kickoff", team, 0, 0, wait); }

// ---------------------------------------------------------------- las fases
function enter(m, phase) {
  m.phase = phase; m.t = 0; m.party = null; m.shot = null;
  if (phase === "second" || phase === "extra2") m.flip = -m.flip;
  if (phase === "extra1") { m.flip = m.rng() < 0.5 ? 1 : -1; m.extra = true; }
  if (PLAY.includes(phase)) kickoff(m, phase === "first" || phase === "extra1" ? 0 : 1);
  if (phase === "shootout") {
    m.piece = null;
    m.pens = { k: [[], []], team: m.rng() < 0.5 ? 0 : 1, end: m.rng() < 0.5 ? 1 : -1, state: "walk", t: 0, scored: false };
  }
  if (phase === "over") {
    m.piece = null;
    const byPens = m.pens ? shootoutWinner(m.pens.k) : -1;
    m.winner = byPens >= 0 ? byPens : m.score[0] === m.score[1] ? null : m.score[0] > m.score[1] ? 0 : 1;
    emit(m, "final", { winner: m.winner });
  }
  emit(m, "phase", { phase });
}
function finish(m) {
  const tie = m.score[0] === m.score[1];
  if (m.phase === "second") { whistle(m, 3); enter(m, tie ? "extraWait" : "over"); }
  else if (m.phase === "extra2") { whistle(m, 3); enter(m, tie ? "shootWait" : "over"); }
  else if (m.phase === "over") m.done = true;
  else { if (PLAY.includes(m.phase)) whistle(m, 2); enter(m, NEXT[m.phase]); }
}

function goal(m, team) {
  m.score[team]++;
  const b = m.ball, scorer = b.last === team ? b.kicker : null;
  m.party = { team, t: M.celebrateS, scorer };
  m.shot = null;
  whistle(m, 2);
  emit(m, "goal", { team, u: b.u, v: b.v });
}

// ---------------------------------------------------------------- la bola
function strike(m, p, du, dv, dz = 0) {
  const b = m.ball;
  Object.assign(b, { owner: null, du, dv, dz, z: Math.max(b.z, 0.05), last: p.team, kicker: p });
  p.lock = 0.4;
  emit(m, "kick", { u: b.u, v: b.v });
}
function pass(m, p, q) {
  const b = m.ball, lead = 0.35, tu = clamp(q.u + q.du * lead, -m.L + 1, m.L - 1), tv = clamp(q.v + q.dv * lead, -m.W + 1, m.W - 1);
  const d = hyp(tu - b.u, tv - b.v) || 1, sp = Math.min(M.passMS * (d > 24 ? 1.35 : 1), d * M.ballDrag + 4.2);
  strike(m, p, (tu - b.u) / d * sp, (tv - b.v) / d * sp, d > 17 ? 3.4 + d * 0.06 : 0);
}
function shoot(m, p) {
  const b = m.ball, d0 = attackDir(m, p.team), gu = d0 * m.L;
  const far = hyp(gu - b.u, b.v) / m.L;
  const tv = (m.rng() * 2 - 1) * m.goal * M.shotSpread * (0.72 + far * 0.6), d = hyp(gu - b.u, tv - b.v) || 1;
  const T = -Math.log(Math.max(0.2, 1 - M.ballDrag * 0.35 * d / M.shotMS)) / (M.ballDrag * 0.35);
  const tz = m.rng() ** 1.6 * 2.6;
  strike(m, p, (gu - b.u) / d * M.shotMS, (tv - b.v) / d * M.shotMS, tz / T + G * T / 2);
  m.shot = { team: p.team, tv, seen: new Set(), tried: false };
  emit(m, "shot", { u: b.u, v: b.v });
}

function moveBall(m, dt) {
  const b = m.ball;
  if (b.owner) {
    const o = b.owner, r = o.gk ? 0.45 : 0.62, u = o.u + Math.cos(o.ang) * r, v = o.v + Math.sin(o.ang) * r;
    b.roll += hyp(u - b.u, v - b.v); b.heading = o.ang;
    b.u = u; b.v = v; b.z = o.gk && o.hold > 0 ? 1.05 : 0; b.du = o.du; b.dv = o.dv; b.dz = 0; b.last = o.team;
    return;
  }
  const k = Math.exp(-M.ballDrag * (m.shot ? 0.35 : b.z > 0.3 ? 0.55 : 1) * dt);
  b.du *= k; b.dv *= k;
  b.u += b.du * dt; b.v += b.dv * dt;
  b.roll += hyp(b.du, b.dv) * dt;
  if (hyp(b.du, b.dv) > 0.5) b.heading = Math.atan2(b.dv, b.du);
  b.dz -= G * dt; b.z += b.dz * dt;
  if (b.z <= 0) { b.z = 0; b.dz = b.dz < -1.5 ? -b.dz * 0.48 : 0; }
}

// ¿salió, entró?
function judge(m) {
  const b = m.ball;
  if (b.owner || m.piece || m.party) return;
  if (Math.abs(b.u) >= m.L) {
    const side = Math.sign(b.u), attacker = attackDir(m, 0) === side ? 0 : 1;
    if (Math.abs(b.v) < m.goal && b.z < 2.5) { b.u = side * (m.L + 1.1); b.du *= 0.1; b.dv *= 0.1; goal(m, attacker); return; }
    if (m.shot) emit(m, "miss", {});
    if (b.last === attacker) piece(m, "goalkick", 1 - attacker, side * (m.L - 3), clamp(b.v, -3, 3));
    else { whistle(m); piece(m, "corner", attacker, side * (m.L - 0.6), Math.sign(b.v || 1) * (m.W - 0.6), M.restartS * 1.4); }
  } else if (Math.abs(b.v) >= m.W) {
    piece(m, "throw", 1 - b.last, clamp(b.u, -m.L + 2, m.L - 2), Math.sign(b.v) * (m.W - 0.2));
  }
}

// ---------------------------------------------------------------- los jugadores
function go(p, tu, tv, speed, dt, look = null) {
  const eu = tu - p.u, ev = tv - p.v, d = hyp(eu, ev);
  const want = Math.min(speed * p.pace, d * 3.2), a = M.accel * dt;
  const wu = d > 0.05 ? eu / d * want : 0, wv = d > 0.05 ? ev / d * want : 0;
  const cu = wu - p.du, cv = wv - p.dv, c = hyp(cu, cv), k = c > a ? a / c : 1;
  p.du += cu * k; p.dv += cv * k;
  p.u += p.du * dt; p.v += p.dv * dt;
  p.sp = hyp(p.du, p.dv);
  const to = p.sp > 0.9 ? Math.atan2(p.dv, p.du) : look ? Math.atan2(look.v - p.v, look.u - p.u) : p.ang;
  p.ang += Math.atan2(Math.sin(to - p.ang), Math.cos(to - p.ang)) * Math.min(1, dt * 11);
}
const nearest = (list, u, v) => list.reduce((b, p) => { const d = hyp(p.u - u, p.v - v); return d < b.d ? { p, d } : b; }, { p: null, d: Infinity });

function decide(m, p) {
  const d = attackDir(m, p.team), far = hyp(d * m.L - p.u, p.v), foes = m.players.filter((q) => q.team !== p.team);
  p.think = M.decideS[0] + m.rng() * (M.decideS[1] - M.decideS[0]);
  if (!p.gk && far < Math.min(26, 2 * m.L * M.shotRangeK) && m.rng() < 0.6 + 0.4 * (1 - far / 26)) { shoot(m, p); return; }
  if (!p.gk && nearest(foes, p.u, p.v).d > 4 && m.rng() < 0.45) return;      // hay campo: sigue
  let best = null;
  for (const q of m.players) {
    if (q === p || q.team !== p.team || q.gk) continue;
    const dist = hyp(q.u - p.u, q.v - p.v);
    if (dist < 4 || dist > 42) continue;
    const s = (q.u - p.u) * d * 0.5 + Math.min(8, nearest(foes, q.u, q.v).d) * 1.3 - Math.abs(dist - 13) * 0.22 + m.rng() * 6;
    if (!best || s > best.s) best = { q, s };
  }
  if (best) pass(m, p, best.q);
}

function take(m, p) {
  const b = m.ball;
  b.owner = p; m.shot = null;
  p.think = p.gk ? 1.3 : M.decideS[0] + m.rng() * 0.5;
  p.hold = p.gk ? 1.1 : 0;
}

function keeper(m, p, dt) {
  const b = m.ball, side = -attackDir(m, p.team);
  if (b.owner === p) {
    p.hold -= dt; p.think -= dt;
    go(p, side * (m.L - 5), p.v, M.jogMS, dt, { u: 0, v: 0 });
    if (p.think <= 0) decide(m, p);
    return;
  }
  const mine = m.shot && m.shot.team !== p.team;
  const depth = Math.abs(b.u - side * m.L) < 14 ? 1.4 : 2.6;
  const tv = mine ? m.shot.tv : b.v * 0.3;
  go(p, side * (m.L - depth), clamp(tv, -m.goal, m.goal), mine ? M.keeperMS * 1.25 : M.keeperMS * 0.7, dt, b);
  if (mine && !m.shot.tried && hyp(b.u - p.u, 0) < 1.3 && Math.abs(b.v) < m.goal + 1) {
    m.shot.tried = true;
    if (Math.abs(b.v - p.v) < M.saveM && b.z < 2.5 && m.rng() < M.saveP) {
      emit(m, "save", { team: p.team }); p.dive = 0.6;
      if (m.rng() < 0.62) take(m, p);
      else { b.du *= -0.35; b.dv = (b.dv || m.rng() - 0.5) * 0.5 + (m.rng() - 0.5) * 6; b.last = p.team; m.shot = null; }
    }
  } else if (!m.shot && !b.owner && b.z < 2 && hyp(b.u - p.u, b.v - p.v) < 1.2) take(m, p);
}

function play(m, dt, car) {
  const b = m.ball, field = m.players.filter((p) => !p.gk);
  // el que la busca, por equipo: el más cercano a donde va a estar
  const lead = b.owner ? 0 : 0.45, bu = b.u + b.du * lead, bv = b.v + b.dv * lead;
  const chaser = [0, 1].map((t) => nearest(field.filter((p) => p.team === t && !(p.lock > 0)), bu, bv).p);
  for (const p of m.players) {
    p.cool -= dt; p.lock -= dt; p.dive = Math.max(0, (p.dive || 0) - dt);
    if (m.piece) { waitPiece(m, p, dt); continue; }
    if (p.gk) { keeper(m, p, dt); continue; }
    if (b.owner === p) {
      const d = attackDir(m, p.team), foe = nearest(m.players.filter((q) => q.team !== p.team && (q.u - p.u) * d > -0.5), p.u, p.v);
      const dodge = foe.p && foe.d < 5 ? (p.v >= foe.p.v ? 1 : -1) * 5 : 0;
      go(p, clamp(p.u + d * 7, -m.L + 1.5, m.L - 1.5), clamp(p.v * 0.85 + dodge, -m.W + 1.2, m.W - 1.2), M.dribbleMS, dt);
      p.think -= dt;
      if (p.think <= 0) decide(m, p);
      continue;
    }
    if (chaser[p.team] === p && (!b.owner || (b.owner.team !== p.team && !b.owner.gk))) {
      go(p, clamp(bu, -m.L + 0.5, m.L - 0.5), clamp(bv, -m.W + 0.3, m.W - 0.3), M.runMS, dt, b);
      const near = hyp(b.u - p.u, b.v - p.v);
      if (b.owner && near < M.tackleM && p.cool <= 0) {
        p.cool = M.tackleCoolS;
        if (m.rng() < M.tackleP) { b.owner.lock = 0.8; take(m, p); emit(m, "tackle", {}); }
      }
    } else {
      const [u, v] = postOf(m, p), away = hyp(u - p.u, v - p.v);
      go(p, u, v, away > 7 ? M.runMS * 0.92 : M.jogMS, dt, b);
    }
    // la que va suelta la agarra quien la tenga al pie; un remate, rara vez
    if (!b.owner && b.z < 1.3 && p.lock <= 0 && hyp(b.u - p.u, b.v - p.v) < M.interceptM) {
      if (!m.shot) take(m, p);
      else if (!m.shot.seen.has(p)) { m.shot.seen.add(p); if (p.team !== m.shot.team && m.rng() < M.blockP) take(m, p); }
    }
  }
  if (m.piece) runPiece(m, dt);
  if (car) carOnPitch(m, car, dt);
  moveBall(m, dt);
  judge(m);
}

// el que saca va a la bola; los demás a su puesto (en el saque de centro, cada quien en su mitad)
function waitPiece(m, p, dt) {
  const P = m.piece, b = m.ball, d = attackDir(m, p.team);
  if (P.taker === p) { go(p, b.u - d * (P.kind === "kickoff" ? 0.6 : 0.4), b.v, M.runMS, dt, { u: b.u + d, v: b.v }); return; }
  const [u, v] = p.gk ? [-d * (m.L - 1.6), 0] : postOf(m, p, P.kind === "kickoff");
  go(p, u, v, M.runMS * 0.8, dt, b);
}
function runPiece(m, dt) {
  const P = m.piece, b = m.ball;
  P.wait -= dt;
  const there = hyp(P.taker.u - b.u, P.taker.v - b.v) < 1;
  if (P.wait > 0 || (!there && P.wait > -5)) return;
  if (P.kind === "kickoff") whistle(m);
  m.piece = null;
  P.taker.ang = P.kind === "throw" || P.kind === "corner" ? Math.atan2(-b.v, -b.u) : attackDir(m, P.team) > 0 ? 0 : Math.PI;
  b.owner = P.taker; b.last = P.team;
  P.taker.think = 0; P.taker.hold = 0;
  decide(m, P.taker);
}

// UN VEHÍCULO EN LA CANCHA: patea la bola que toca y los jugadores se le corren. `car`: { u, v, du, dv, r }
function carOnPitch(m, car, dt) {
  const b = m.ball, sp = hyp(car.du, car.dv);
  for (const p of m.players) {
    const eu = p.u - car.u, ev = p.v - car.v, d = hyp(eu, ev) || 1, room = car.r + 1.4 + Math.min(3, sp * 0.18);
    if (d < room) { const k = (room - d) * Math.min(1, dt * 9); p.u += eu / d * k; p.v += ev / d * k; }
  }
  if (m.piece || m.party || sp < 1.5 || b.z > 1.4 || hyp(b.u - car.u, b.v - car.v) > car.r + 0.5) return;
  if (b.owner) b.owner.lock = 0.6;
  Object.assign(b, { owner: null, du: car.du * 1.3 + (b.u - car.u) * 2, dv: car.dv * 1.3 + (b.v - car.v) * 2, dz: Math.min(5, sp * 0.3), z: 0.1 });
  m.shot = null;
  emit(m, "kick", { u: b.u, v: b.v, car: true });
}

// ---------------------------------------------------------------- la fiesta, los descansos y los penales
function celebrate(m, dt) {
  const P = m.party, s = P.scorer, side = Math.sign(m.ball.u) || 1;
  P.t -= dt;
  m.players.forEach((p, i) => {
    if (p.team === P.team && !p.gk) {
      const a = i * 2.4, cu = s ? side * (m.L - 5) : 0, cv = s ? Math.sign(s.v || 1) * (m.W - 5) : 0;
      go(p, cu + (p === s ? 0 : Math.cos(a) * 2), cv + (p === s ? 0 : Math.sin(a) * 2), M.runMS, dt, s || m.ball);
      p.cheer = p.sp < 2 || p === s ? 1 : 0;
    } else { const [u, v] = p.gk ? [-attackDir(m, p.team) * (m.L - 1.6), 0] : postOf(m, p, true); go(p, u, v, M.jogMS, dt, m.ball); }
  });
  moveBall(m, dt);
  if (P.t > 0) return;
  for (const p of m.players) p.cheer = 0;
  m.party = null;
  kickoff(m, 1 - P.team);
}

function rest(m, dt) {
  const b = m.ball;
  m.players.forEach((p, i) => {
    if (m.phase === "over") {
      const won = m.winner === p.team, a = i * 2.4, r = 1.6 + (i % 4) * 0.8;
      const cu = m.winner === null ? 0 : (won ? 1 : -1) * attackDir(m, p.team) * m.L * 0.22;
      go(p, cu + Math.cos(a) * r, Math.sin(a) * r, won ? M.runMS * 0.8 : M.jogMS * 0.6, dt, { u: cu, v: 0 });
      p.cheer = won && p.sp < 1.5 ? 1 : 0;
      return;
    }
    if (m.phase === "prep" || (m.phase !== "shootWait" && m.t > DURATION[m.phase] * 0.55)) {
      // de vuelta a la cancha, ya del lado que le toca
      const flips = m.phase === "half" || m.phase === "extraHalf" ? -1 : 1;
      const [u, v] = p.gk ? [-attackDir(m, p.team) * (m.L - 1.6), 0] : postOf(m, p, true);
      go(p, u * flips, v, M.runMS * 0.8, dt, b);
    } else {
      const a = i * 2.1, r = 1.2 + (i % 3) * 0.9;
      go(p, (p.team ? 1 : -1) * m.L * 0.22 + Math.cos(a) * r, m.W * 0.62 + Math.sin(a) * r * 0.6, M.jogMS, dt, { u: (p.team ? 1 : -1) * m.L * 0.22, v: m.W * 0.62 });
    }
  });
  if (m.phase !== "over") Object.assign(b, { u: b.u * 0.9, v: b.v * 0.9, z: 0, owner: null });
}

const spot = (m) => m.pens.end * (m.L - Math.min(M.spotM, m.L * 0.42));
function shootout(m, dt) {
  const P = m.pens, b = m.ball, own = m.players.filter((p) => p.team === P.team && !p.gk);
  const shooter = own[P.k[P.team].length % own.length], gk = m.players.find((p) => p.gk && p.team !== P.team), su = spot(m);
  P.t += dt;
  m.players.forEach((p, i) => {
    if (p === shooter) {
      const back = P.state === "walk" ? 3 : P.state === "run" ? -0.2 : 1;
      go(p, su - P.end * back, P.state === "walk" ? 0.7 : 0, P.state === "walk" ? M.runMS * 0.75 : M.runMS, dt, { u: P.end * m.L, v: 0 });
      p.cheer = P.state === "done" && P.scored ? 1 : 0;
    } else if (p === gk) {
      const dive = P.state === "fly" || P.state === "done";
      go(p, P.end * (m.L - 0.5), dive ? P.guess : Math.sin(P.t * 3) * 0.8, dive ? M.runMS * 1.3 : M.jogMS, dt, b);
      p.dive = P.state === "fly" ? 0.4 : 0;
    } else {
      const row = p.gk ? 0 : p.n, k = p.team ? 1 : -1;
      if (p.gk) go(p, P.end * (m.L - 2), m.goal + 4, M.jogMS, dt, b);
      else go(p, k * 0.8, k * (1.4 + row * 1.15), M.jogMS * 1.4, dt, b);
      p.cheer = P.state === "done" && P.scored && p.team === P.team ? 1 : 0;
    }
  });
  if (P.state === "walk") {
    Object.assign(b, { u: su, v: 0, z: 0, du: 0, dv: 0, dz: 0, owner: null });
    if (P.t > M.penaltyS && (hyp(shooter.u - su, shooter.v) < 4 || P.t > 9)) { whistle(m); P.state = "run"; P.t = 0; }
  } else if (P.state === "run") {
    if (P.t < 0.75) return;
    const side = m.rng() < 0.5 ? -1 : 1, tv = side * m.goal * (0.35 + m.rng() * 0.55), in_ = m.rng() < M.penaltyP, T = 0.62;
    P.scored = in_;
    const wide = !in_ && m.rng() < 0.3;
    P.guess = in_ ? (m.rng() < 0.35 ? tv * 0.3 : -tv * 0.8) : wide ? tv * 0.6 : tv;
    P.stop = !in_ && !wide;
    const at = wide ? side * (m.goal + 0.9) : tv;
    Object.assign(b, { du: (P.end * m.L - su) / T, dv: at / T, dz: (0.3 + m.rng() * 1.3) / T + G * T / 2, last: P.team, kicker: shooter });
    emit(m, "kick", { u: b.u, v: b.v });
    P.state = "fly"; P.t = 0;
  } else if (P.state === "fly") {
    b.u += b.du * dt; b.v += b.dv * dt; b.dz -= G * dt; b.z = Math.max(0, b.z + b.dz * dt); b.roll += 20 * dt;
    if (P.t < (P.stop ? 0.58 : 0.66)) return;
    b.du = P.stop ? -P.end * 3 : 0; b.dv = P.stop ? 2 : 0;
    P.k[P.team].push(P.scored);
    emit(m, P.scored ? "penaltyGoal" : "miss", { team: P.team, u: b.u, v: b.v });
    P.state = "done"; P.t = 0;
  } else {
    b.u += b.du * dt; b.v += b.dv * dt; b.z = Math.max(0, b.z - 4 * dt);
    if (P.t < 1.7) return;
    for (const p of m.players) p.cheer = 0;
    if (shootoutWinner(P.k) >= 0) { whistle(m, 3); enter(m, "over"); return; }
    P.team = 1 - P.team; P.state = "walk"; P.t = 0;
  }
}

function referee(m, dt) {
  const r = m.ref, b = m.ball;
  r.whistle = Math.max(0, r.whistle - dt);
  let u = b.u - Math.sign(b.u || 1) * 5, v = b.v + (b.v > 0 ? -6 : 6);
  if (m.phase === "shootout") { u = spot(m) - m.pens.end; v = -6; }
  else if (m.phase !== "over" && m.piece?.kind === "kickoff") { u = 3; v = -4; }
  else if (!PLAY.includes(m.phase)) { u = 0; v = -2.5; }
  r.pace = 1;
  go(r, clamp(u, -m.L + 2, m.L - 2), clamp(v, -m.W + 1.5, m.W - 1.5), hyp(u - r.u, v - r.v) > 6 ? M.runMS * 0.95 : M.jogMS, dt, b);
}

/** Un cuadro. `car`: el vehículo del jugador, si anda en la cancha. */
export function step(m, dt, car = null) {
  if (m.done) return;
  m.t += dt;
  if (m.phase === "shootout") shootout(m, dt);
  else if (m.party) celebrate(m, dt);
  else if (PLAY.includes(m.phase)) play(m, dt, car);
  else rest(m, dt);
  referee(m, dt);
  // el pitazo final de un tiempo espera a que se resuelva lo que va en el aire
  if (m.phase !== "shootout" && m.t >= DURATION[m.phase] && !m.party && !m.shot) finish(m);
}

/** Lo que pasó mientras nadie miraba: el reloj, las fases y los goles; todos quedan en su puesto. */
export function fastForward(m, seconds) {
  const chance = M.goalChancePerMin * 45 / M.halfS;
  m.party = null; m.shot = null;
  for (let left = seconds; left > 0 && !m.done; left--) {
    if (m.phase === "shootout") {
      left -= 4;
      const P = m.pens;
      if (P.state === "done") P.team = 1 - P.team;
      P.k[P.team].push(m.rng() < M.penaltyP);
      P.team = 1 - P.team; P.state = "walk"; P.t = 0;
      if (shootoutWinner(P.k) >= 0) enter(m, "over");
      continue;
    }
    m.t += 1;
    if (PLAY.includes(m.phase)) for (const team of [0, 1]) if (m.rng() < chance) m.score[team]++;
    if (m.t >= DURATION[m.phase]) finish(m);
  }
  m.events.length = 0;
  m.ref.whistle = 0;
  if (m.done) return;
  settle(m);
  for (const p of m.players) p.cheer = 0;
  if (PLAY.includes(m.phase)) kickoff(m, m.rng() < 0.5 ? 0 : 1, 0.4);
}
