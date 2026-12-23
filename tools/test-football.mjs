// EL PARTIDO, EN NODE: node --test tools/test-football.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { DURATION, attackDir, fastForward, minuteOf, newMatch, shootoutWinner, sideFor, step } from "../src/game/football.js";
import FOOTBALL from "../src/content/football.json" with { type: "json" };

const lcg = (s) => () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 2 ** 32);
const field = (L, W, seed) => newMatch({ L, W, goal: Math.max(1.6, Math.min(5.7, W * 0.24)), home: "puntarenas", away: "saprissa" }, lcg(seed));
function run(m, dt = 1 / 30, each = null) {
  const seen = [m.phase], events = [];
  let s = 0;
  while (!m.done && s < 1200) {
    step(m, dt); s += dt;
    if (m.phase !== seen.at(-1)) seen.push(m.phase);
    events.push(...m.events.splice(0));
    each?.(m);
  }
  return { seen, events, s };
}

test("un partido entero: tiempos en orden, nadie se sale, goles creíbles", () => {
  let goals = 0, games = 0, longest = 0;
  for (const [L, W] of [[44, 31], [20, 12], [30, 18]]) for (let seed = 1; seed <= 8; seed++) {
    const m = field(L, W, seed * 77);
    const { seen, events, s } = run(m, 1 / 30, () => {
      for (const p of m.players) {
        assert.ok(Number.isFinite(p.u + p.v), "un jugador en NaN");
        assert.ok(Math.abs(p.u) < L + 3 && Math.abs(p.v) < W + 6, `fuera de la cancha: ${m.phase} ${p.u} ${p.v}`);
      }
      assert.ok(minuteOf(m) >= 0 && minuteOf(m) <= 120);
    });
    assert.ok(m.done, `no terminó: ${seen}`);
    assert.deepEqual(seen.slice(0, 4), ["prep", "first", "half", "second"]);
    const scored = events.filter((e) => e.type === "goal").length;
    assert.equal(scored, m.score[0] + m.score[1]);
    if (!seen.includes("extra1")) assert.notEqual(m.score[0], m.score[1]);
    if (seen.includes("shootout")) {
      assert.equal(m.score[0], m.score[1]);
      assert.ok(seen.includes("extra2"));
      assert.equal(shootoutWinner(m.pens.k), m.winner);
    }
    assert.notEqual(m.winner, null, "un partido siempre tiene ganador");
    goals += scored; games++; longest = Math.max(longest, s);
  }
  console.log(`# ${games} partidos, ${(goals / games).toFixed(2)} goles por partido, el más largo ${longest.toFixed(0)} s`);
  assert.ok(goals / games > 0.8 && goals / games < 6, `${goals / games} goles por partido`);
});

test("empate a cero: tiempos extra y después penales", () => {
  const m = field(40, 26, 5);
  m.phase = "second"; m.t = DURATION.second; m.score = [0, 0]; m.piece = null; m.shot = null;
  step(m, 1 / 60);
  assert.equal(m.phase, "extraWait");
  m.phase = "extra2"; m.t = DURATION.extra2; m.piece = null;
  step(m, 1 / 60);
  assert.equal(m.phase, "shootWait");
  run(m);
  assert.ok(m.pens && shootoutWinner(m.pens.k) >= 0);
});

test("la tanda: se corta cuando no alcanza y sigue a muerte súbita", () => {
  const T = true, F = false;
  assert.equal(shootoutWinner([[T, T, T], [F, F, F]]), 0);
  assert.equal(shootoutWinner([[T, T, T], [F, F]]), -1);
  assert.equal(shootoutWinner([[T, T, T, T, T], [T, T, T, T, T]]), -1);
  assert.equal(shootoutWinner([[T, T, T, T, T, T], [T, T, T, T, T]]), -1);
  assert.equal(shootoutWinner([[T, T, T, T, T, F], [T, T, T, T, T, T]]), 1);
});

test("sin mirar también avanza, y los lados se cambian en el segundo tiempo", () => {
  const m = field(30, 18, 9), first = attackDir(m, 0);
  fastForward(m, DURATION.prep + DURATION.first + DURATION.half + 5);
  assert.equal(m.phase, "second");
  assert.equal(attackDir(m, 0), -first);
  let goals = 0;
  for (let i = 0; i < 200; i++) { const g = field(30, 18, i); fastForward(g, 5000); assert.ok(g.done); goals += g.score[0] + g.score[1]; }
  assert.ok(goals / 200 > 1 && goals / 200 < 5, `${goals / 200}`);
});

test("un carro en la cancha patea la bola y los jugadores se corren", () => {
  const m = field(40, 26, 3);
  for (let i = 0; i < 400; i++) step(m, 1 / 60);
  m.piece = null; m.party = null; m.ball.owner = null; m.ball.z = 0;
  const p = m.players[3]; p.u = m.ball.u + 1; p.v = m.ball.v;
  m.events.length = 0;
  step(m, 1 / 60, { u: m.ball.u - 1, v: m.ball.v, du: 14, dv: 0, r: 1.4 });
  assert.ok(m.events.some((e) => e.type === "kick" && e.car));
  assert.ok(m.ball.du > 10);
});

test("los equipos: Puntarenas en casa, cada quien con su camiseta, y formaciones completas", () => {
  assert.equal(FOOTBALL.home, "puntarenas");
  const ids = FOOTBALL.teams.map((t) => t.id);
  assert.ok(ids.includes(FOOTBALL.home) && new Set(ids).size === ids.length);
  for (const t of FOOTBALL.teams) assert.ok(FOOTBALL.kits[t.kit], t.id);
  for (const len of [30, 61, 99]) assert.equal(FOOTBALL.match.formations[sideFor(len) - 1].length, sideFor(len) - 1);
});

test("los penales: una tanda contra la máquina se termina y se puede ganar y perder", async () => {
  const { RULES, dive, newShootout, prize, pull, release, stepShootout } = await import("../src/game/penalties.js");
  const tanda = (seed, skill) => {
    const rng = lcg(seed), g = newShootout(rng);
    for (let i = 0; i < 60 * 400 && g.phase !== "over"; i++) {
      if (g.phase === "aim") {
        const k = skill ? 0.7 : 1, a = (rng() < 0.5 ? -1 : 1) * 0.48;
        pull(g, Math.sin(a) * k, Math.cos(a) * k); release(g);
      }
      // quien sabe, lee la bola en el aire; quien no, no se tira
      if (skill && g.phase === "fly" && g.turn === 1 && g.t > 0.4) dive(g, g.shot.x);
      stepShootout(g, 1 / 60);
    }
    assert.equal(g.phase, "over");
    return g;
  };
  let good = 0, bad = 0;
  for (let s = 1; s <= 60; s++) {
    const a = tanda(s * 31, true), b = tanda(s * 31, false);
    good += a.winner === 0; bad += b.winner === 0;
    assert.ok(prize(a) >= 0 && prize(a) <= RULES.win + a.kicks[0].length * RULES.goal);
  }
  console.log(`# gana ${good}/60 quien sabe, ${bad}/60 quien no`);
  assert.ok(good > 40 && bad < 25);
});

test("los penales: atajar es escoger el lado, y tarde ya no", async () => {
  const { dive, newShootout, stepShootout } = await import("../src/game/penalties.js");
  const kick = (seed, wait, same) => {
    const g = newShootout(lcg(seed), 1);
    for (let i = 0; i < 60 * 10 && !g.outcome; i++) { if (g.phase === "fly" && g.t >= wait) dive(g, same ? g.shot.x : -g.shot.x); stepShootout(g, 1 / 60); }
    return g.outcome;
  };
  const rate = (wait, same) => { let on = 0, saved = 0; for (let s = 1; s <= 200; s++) { const o = kick(s * 17, wait, same); if (o !== "out") { on++; saved += o === "save"; } } return saved / on; };
  assert.equal(rate(0.6, true), 1, "medio segundo mirando la bola alcanza");
  assert.equal(rate(0, false), 0, "al otro lado es gol");
  assert.ok(rate(1.04, true) < 0.5, "tarde es gol casi siempre");
});

test("los penales: se jala hacia atrás y sale para el otro lado, más duro entre más atrás", async () => {
  const { newShootout, pull, release } = await import("../src/game/penalties.js");
  const kick = (dx, dy) => { const g = newShootout(() => 0.5); pull(g, dx, dy); return release(g) ? g.shot : null; };
  assert.ok(kick(0.3, 0.6).x < -1 && kick(-0.3, 0.6).x > 1, "sale al lado contrario");
  assert.ok(kick(0, 0.8).T < kick(0, 0.3).T && kick(0, 0.8).y > kick(0, 0.3).y, "más atrás: más duro y más alto");
  assert.equal(kick(0, 0.05), null, "un toque no es un tiro");
  assert.equal(kick(0.2, -0.6), null, "hacia adelante no se tira");
});

test("el árbitro sigue la jugada y nunca se pierde", () => {
  const m = field(47, 33, 5);
  for (let i = 0; i < 1800; i++) {
    step(m, 1 / 30);
    assert.ok(Math.abs(m.ref.u) <= 47 && Math.abs(m.ref.v) <= 33, `árbitro en ${m.ref.u}, ${m.ref.v}`);
  }
});
