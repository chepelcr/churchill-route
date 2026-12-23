// LAS GAVIOTAS: cómo vuelan, dónde se paran y cómo le caen encima al churchill.
//
// Cada una es un ave de verdad con su lugar en el aire —`x, y` en px de mundo, `z` en metros sobre el suelo— y su rumbo; lo
// que se pinta (`c2d/gulls.js`) sale de esto. Perillas: `simulation.json → gulls`. Hacen cuatro cosas:
//   * la SUELTA da vueltas sobre el agua y la playa, planeando y aleteando a ratos;
//   * la BANDADA está parada en la arena; si algo se le arrima levanta el vuelo, se va y vuelve a posarse más allá;
//   * las del ATAQUE dan vueltas sobre el vehículo y cada tanto una se tira: marca en el suelo dónde va a caer, baja, y
//     si el vehículo sigue ahí le roba un poco del pedido. Siempre vuelve a subir. Se esquiva doblando o frenando.
// Quién ataca y cuánto lo dice el nivel (`stages.json → hazards.gullRaid`, por entregas hechas) o, en Recorrer y Arcade,
// una visita al azar (`gulls.visits`).
//
// Sin mundo adentro: `advanceGulls` recibe por dónde se puede posar una bandada y qué hacer cuando una acierta.
import SIM from "../content/simulation.json" with { type: "json" };

// px de mundo por metro: lo pone el juego (`spawns.js`); así este archivo no carga el mundo y se prueba en Node
let ppm = 1;
export const scaleGulls = (k) => { ppm = k; };

const G = SIM.gulls, TAU = Math.PI * 2;
const { cos, sin, hypot, atan2, min, max, exp } = Math;
const rnd = (a, b) => a + Math.random() * (b - a);
const mix = (a, b, k) => a + (b - a) * k;
const turn = (a, b) => atan2(sin(b - a), cos(b - a));
const ease = (k) => k * k * (3 - 2 * k);

/** Una gaviota en (x, y), a `z` metros. `mode`: "fly" | "stand". */
export const newGull = (x, y, z, mode = "fly") => ({ x, y, z, ang: rnd(0, TAU), bank: 0, pitch: 0, ph: rnd(0, TAU), flap: 0, fold: mode === "stand" ? 1 : 0, mode, seed: Math.random(), rest: rnd(0, 3) });

/** La suelta: da vueltas alrededor de su punto. */
export function newLoner(x, y) {
  const b = newGull(x, y, rnd(...G.fly.heightM));
  return Object.assign(b, { home: { x, y }, ring: rnd(...G.fly.ringM) * ppm, way: Math.random() < 0.5 ? 1 : -1, level: b.z });
}
/** La bandada, posada alrededor de (x, y). */
export function newFlock(x, y) {
  const n = Math.round(rnd(...G.flock.birds)), birds = [];
  // repartidas como se paran de verdad: cada una con su espacio
  for (let i = 0; i < n; i++) birds.push(newGull(x, y, 0, "stand"));
  const F = { x, y, r: G.flock.radiusM * ppm, birds, calm: 0 };
  spread(F); for (const b of birds) { b.x = x + b.dx; b.y = y + b.dy; }
  return F;
}
function spread(F) {
  F.birds.forEach((b, i) => { const a = i * 2.39996 + b.seed, r = Math.sqrt((i + 0.6) / F.birds.length) * F.r; b.dx = cos(a) * r; b.dy = sin(a) * r; });
}

// vuela hacia un rumbo: dobla con su radio, se ladea en la curva y sube o baja sin saltos
function steer(b, want, level, speedMS, dt) {
  const d = turn(b.ang, want), top = G.fly.turnDegS * Math.PI / 180, w = max(-top, min(top, d * 2.2));
  b.ang += w * dt;
  b.bank = mix(b.bank, w / top * G.fly.bankDeg * Math.PI / 180, 1 - exp(-dt * 4));
  const dz = level - b.z, vz = max(-G.fly.climbMS, min(G.fly.climbMS, dz * 0.9)); b.z = max(0, b.z + vz * dt);
  b.pitch = mix(b.pitch, atan2(vz, speedMS), 1 - exp(-dt * 5));
  b.x += cos(b.ang) * speedMS * ppm * dt; b.y += sin(b.ang) * speedMS * ppm * dt;
  // aletea para subir y a ratos; lo demás es planear
  b.rest -= dt; if (b.rest < -G.fly.flapS) b.rest = rnd(...G.fly.glideS);
  beat(b, vz > 0.6 || b.rest < 0 ? 1 : 0, dt);
}
function beat(b, on, dt, hz = G.fly.beatHz) {
  b.flap = mix(b.flap, on, 1 - exp(-dt * 6)); b.fold = max(0, b.fold - dt * 4);
  b.ph += dt * TAU * hz * (0.35 + 0.65 * b.flap);
}

export function advanceLoner(b, dt) {
  const dx = b.x - b.home.x, dy = b.y - b.home.y, d = hypot(dx, dy) || 1;
  steer(b, atan2(dy, dx) + b.way * (Math.PI / 2 + max(-1, min(1, (d - b.ring) / b.ring))), b.level + sin(b.ph * 0.05) * 0.8, G.fly.speedMS, dt);
}

/** La bandada. `near(F)`: a cuántos px pasa algo que asuste; `land(F)`: otro lugar donde posarse, o null. */
export function advanceFlock(F, dt, near, land) {
  F.calm = max(0, F.calm - dt);
  if (!F.calm && near(F) < F.r + G.flock.scareM * ppm) {
    const to = land(F); if (to) { F.x = to.x; F.y = to.y; } spread(F); F.calm = G.flock.calmS;
    F.birds.forEach((b) => { b.go = rnd(0, G.flock.staggerS); b.mode = "stand"; }); F.took = true;
  }
  for (const b of F.birds) {
    const tx = F.x + b.dx, ty = F.y + b.dy, d = hypot(tx - b.x, ty - b.y) / ppm;
    if (b.go != null && (b.go -= dt) <= 0) { b.go = null; b.mode = "fly"; b.ang = atan2(ty - b.y, tx - b.x) + rnd(-0.7, 0.7); }
    if (b.mode === "stand") {
      b.fold = min(1, b.fold + dt * 3); b.flap = b.bank = 0; b.pitch = mix(b.pitch, 0, min(1, dt * 6)); b.z = 0;
      // parada: se acomoda y da unos pasitos
      b.rest -= dt; if (b.rest < 0) { b.rest = rnd(1.5, 6); b.face = b.ang + rnd(-1.4, 1.4); }
      if (b.face != null) b.ang += turn(b.ang, b.face) * min(1, dt * 3);
      b.peck = b.seed > 0.4 && b.rest > 1 && b.rest < 1.5 ? 1 : 0;
    } else {
      const level = d > 14 ? G.flock.heightM : G.flock.heightM * d / 14, speed = G.fly.speedMS * (d > 6 ? 1 : max(0.35, d / 6));
      const face = atan2(ty - b.y, tx - b.x);
      if (d > 6) steer(b, face, level, speed, dt);
      else { // ya llegando: derecho a su lugar, frenando con las alas
        const go = min(d, speed * dt) * ppm; b.x += cos(face) * go; b.y += sin(face) * go; b.ang += turn(b.ang, face) * min(1, dt * 7); b.bank *= exp(-dt * 6); b.pitch = mix(b.pitch, 0.35, min(1, dt * 4)); beat(b, 1, dt);
      }
      if (d < 14) b.z = min(b.z, max(level, b.z - 6 * dt));
      if (d < 0.15 && b.z < 0.15) { b.x = tx; b.y = ty; b.z = 0; b.mode = "stand"; b.rest = rnd(0.5, 2); }
    }
  }
}

// ── EL ATAQUE ──
/** El ataque vacío. `birds`: las que hay encima; `next`: segundos para la próxima picada. */
export const newRaid = () => ({ birds: [], next: 0, visit: null, wait: null, tip: false });

/** Cuántas y cada cuánto, ahora: por entregas en un nivel; en una visita, las que tocaron. */
export function raidPlan(raid, { hazard, deliveries = 0, mode, dt }) {
  if (hazard) { const step = (l) => l[min(l.length - 1, deliveries)]; return { birds: step(hazard.birds), everyS: step(hazard.everyS) }; }
  const V = G.visits[mode]; if (!V) return null;
  raid.wait ??= rnd(...V.everyS) * 0.5;
  if (raid.visit) { raid.visit.left -= dt; if (raid.visit.left <= 0) { raid.visit = null; raid.wait = rnd(...V.everyS); } }
  else if ((raid.wait -= dt) <= 0) raid.visit = { left: rnd(...V.lastS), birds: Math.round(rnd(...V.birds)), everyS: rnd(...V.diveS) };
  return raid.visit;
}

/**
 * Un paso del ataque sobre `p` (el vehículo: x, y, vx, vy en px). `plan` { birds, everyS } o null: las que sobran se van.
 * `on.dive(b)` al tirarse, `on.hit(b)` si acierta, `on.miss(b)` si la esquivaron.
 */
export function advanceRaid(raid, p, plan, dt, on = {}) {
  const D = G.dive, C = G.circle, want = plan ? plan.birds : 0, here = raid.birds.filter((b) => !b.leaving);
  for (let i = here.length; i < want; i++) {
    const a = rnd(0, TAU), b = newGull(p.x + cos(a) * C.fromM * ppm, p.y + sin(a) * C.fromM * ppm, C.heightM + rnd(2, 5));
    b.ang = a + Math.PI; b.level = C.heightM + rnd(-1.2, 1.6); b.way = i % 2 ? 1 : -1; b.ring = C.radiusM * rnd(0.8, 1.25) * ppm; raid.birds.push(b);
  }
  for (const b of here.slice(want)) if (!b.dive) b.leaving = true;
  raid.next = min(raid.next, plan?.everyS ?? Infinity) - dt;
  const ready = here.filter((b) => !b.dive && !b.leaving && hypot(b.x - p.x, b.y - p.y) < C.radiusM * 1.8 * ppm);
  if (plan && raid.next <= 0 && ready.length) {
    raid.next = plan.everyS * rnd(0.75, 1.25);
    // la que viene de frente, para que se la vea: la más metida hacia donde va el vehículo
    const go = atan2(p.vy, p.vx), b = ready.sort((m, n) => cos(turn(go, atan2(n.y - p.y, n.x - p.x))) - cos(turn(go, atan2(m.y - p.y, m.x - p.x))))[0];
    const T = D.warnS + D.downS, at = [p.x + p.vx * T * D.leadK, p.y + p.vy * T * D.leadK];
    b.dive = { t: 0, from: [b.x, b.y, b.z], at, out: null, hit: false }; on.dive?.(b);
  }
  for (const b of raid.birds) {
    if (b.dive) { diveStep(b, p, dt, on); continue; }
    const dx = b.x - p.x, dy = b.y - p.y, d = hypot(dx, dy) || 1;
    if (b.leaving) steer(b, atan2(dy, dx), C.heightM + 9, G.fly.speedMS * 1.4, dt);
    // de vuelta sobre el vehículo, más rápido entre más lejos quedó
    else steer(b, atan2(dy, dx) + b.way * Math.PI / 2 + b.way * max(-1, min(1.4, (d - b.ring) / b.ring)), b.level, max(G.fly.speedMS, min(C.chaseMS, hypot(p.vx, p.vy) / ppm * 0.9 + max(0, d - b.ring) / ppm)), dt);
  }
  raid.birds = raid.birds.filter((b) => !(b.leaving && hypot(b.x - p.x, b.y - p.y) > C.goneM * ppm));
}
/** La picada: avisa quieta en el aire, baja con las alas recogidas, pasa rozando y vuelve a subir. */
function diveStep(b, p, dt, on) {
  const D = G.dive, V = b.dive; V.t += dt;
  const [x0, y0, z0] = V.from, face = atan2(V.at[1] - y0, V.at[0] - x0), old = [b.x, b.y, b.z];
  if (V.t < D.warnS) {
    b.ang += turn(b.ang, face) * min(1, dt * 7); b.bank *= exp(-dt * 6); b.pitch = mix(b.pitch, 0.25, min(1, dt * 5)); beat(b, 1, dt, G.fly.beatHz * 1.5); b.z = z0 + sin(V.t / D.warnS * Math.PI) * 0.8;
    return;
  }
  const k = (V.t - D.warnS) / D.downS;
  if (k < 1) {
    const e = ease(k) * 0.35 + k * 0.65;
    b.x = mix(x0, V.at[0], e); b.y = mix(y0, V.at[1], e); b.z = mix(z0, D.lowM, e ** 1.35); b.fold = min(D.tuckK, b.fold + dt * 5); b.flap *= exp(-dt * 8);
  } else {
    const q = min(1, (k - 1) * D.downS / D.upS); V.out ??= [b.ang, hypot(V.at[0] - x0, V.at[1] - y0) / D.downS];
    const s = max(G.fly.speedMS * ppm, V.out[1] * (1 - q * 0.5));
    b.x += cos(V.out[0]) * s * dt; b.y += sin(V.out[0]) * s * dt; b.z = mix(D.lowM, b.level, ease(q)); beat(b, q > 0.12 ? 1 : 0, dt, G.fly.beatHz * 1.4);
    if (q >= 1) { b.dive = null; if (!V.hit) on.miss?.(b); return; }
  }
  const vx = (b.x - old[0]) / dt / ppm, vy = (b.y - old[1]) / dt / ppm, vz = (b.z - old[2]) / dt;
  b.ang += turn(b.ang, atan2(vy, vx)) * min(1, dt * 12); b.pitch = mix(b.pitch, atan2(vz, hypot(vx, vy) || 1), min(1, dt * 9)); b.bank *= exp(-dt * 6);
  if (!V.hit && b.z < D.reachM && hypot(b.x - p.x, b.y - p.y) < D.hitM * ppm) { V.hit = true; on.hit?.(b); }
}
/** Dónde va a caer la que se está tirando, y cuánto falta (1 → 0), para marcarlo en el suelo; null si ya pasó. */
export function diveMark(b) { const D = G.dive, k = b.dive ? 1 - b.dive.t / (D.warnS + D.downS) : 0; return k > 0 ? { x: b.dive.at[0], y: b.dive.at[1], k } : null; }
