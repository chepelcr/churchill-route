// MONTARSE EN CADA JUEGO DE LA FERIA, de principio a fin y sin esperar el reloj: el paso de la simulación se corre a mano.
// Antes, LA GENTE (`game/feriaLife.js`): que rote — se monte, compre, baile y pasee—, sin brincos y por portones abiertos.
// Para cada juego con vuelta: se ofrece al llegar, cobra una vez, frena con un asiento libre frente a uno, uno queda
// EN su asiento (y no a medio camino) toda la vuelta, el juego se mueve de verdad, y al bajar uno está de pie en el
// tablado, afuera del juego, con el juego otra vez andando solo.
// Contra un servidor FRESCO (importa módulos fuente): node tools/smoke-feria-rides.mjs http://localhost:8736/
import { chromium } from "playwright";
import { onboard } from "./lib/onboarded.mjs";

// Un tercer argumento escoge los juegos (`iriria,barco`) y se salta la gente: así se corre por partes a la vez.
const url = process.argv[2] || "http://localhost:8736/", only = process.argv[3]?.split(",") || null;
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM });
const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
const errors = [];
page.on("pageerror", (e) => errors.push(String(e.stack || e)));
await onboard(page);
await page.goto(url, { waitUntil: "load" });
await page.waitForFunction(() => window.Game?.state && window.WORLD2D, null, { timeout: 60000 });
const rows = await page.evaluate(async (only) => {
  const W = WORLD2D, F = W.FERIA[0], s = Game.state;
  Game.setAttract(false); Game.startExplore({ x: F.entrance.x, y: F.entrance.y - 60 });
  const [{ updateParkWalk, feriaFooting }, V, { newGait }, { economy }, R, { attractionContact }, G, { gatesOf }, { gateK }, { pedestrians }, life, { floorAt }] = await Promise.all(
    ["parkWalk", "feriaVisit", "gait", "economy", "feriaRides", "attractionContact", "feriaGuests", "feriaGates", "feriaMotion", "state", "feriaLife", "feriaTrip"].map((m) => import(m === "gait" ? "/src/avatar/index.js" : `/src/game/${m}.js`)));
  const { toIsle } = await import("/src/game/isleWalk.js"), { isleCrowd } = await import("/src/game/isleLife.js");
  await W.ready((F.x0 + F.x1) / 2, (F.y0 + F.y1) / 2, 1600, 1200);
  s.paused = true; s.p.x = F.x0 - 400;
  const ppm = W.PX_PER_M, out = [];
  // el reloj del dibujo y el de la gente, a mano: `world(dt)` avanza los juegos y sus filas
  const rides = W.ATTRACTIONS.filter((A) => R.rideAt(A)?.ride), cam = { x: (F.x0 + F.x1) / 2, y: (F.y0 + F.y1) / 2 };
  let clock = 1000;
  const world = (dt) => { clock += dt; for (const A of rides) R.motionOf(A, R.rideAt(A).V, clock, 0); life.advanceFeriaLife(dt, feriaFooting, cam); };
  for (const A of rides) R.motionOf(A, R.rideAt(A).V, clock, 0);
  // LA FILA: en unos minutos, en cada juego alguien se baja y alguien se sube, sin brincos y con el portón abierto
  const fila = {}, was = new Map(), did = {}, visited = new Map(), plans = new Map(), crowd = { id: "la gente", fila: true, bad: [] }; let thin = 99, food = 0;
  for (const A of rides) fila[A.id] = { kind: A.kind, up: 0, down: 0, bad: [] };
  for (let i = 0, at = {}; i < (only && only[0] !== "gente" ? 0 : 260 * 30); i++) {
    world(1 / 30);
    for (const A of rides) {
      const f = G.lineOf(A.id), r = fila[A.id], M = R.liveMotion(A); if (!f) { r.bad.push("sin fila"); continue; }
      r.n = f.marks.length;
      // arranca lleno; al pasar por un portón, está abierto; y no se mueve con alguien subiéndose o levantándose
      if (at[A.id] !== f.rides) { if (f.rides) { r.up++; const on = Object.values(M.seats).filter(Boolean).length; r.fills = [...(r.fills || []), on]; } at[A.id] = f.rides; }
      r.down = Math.max(r.down, f.movers.filter((m) => m.dir === "out").length);
      for (const m of f.movers) {
        const g = gatesOf(m.ride.V)[m.dir], [gx, gy] = V.toWorld(m.ride, [...g.p, 0]), key = (m.ride.A.station ? "top" : "") + m.dir;
        if (!m.pe.hidden && Math.hypot(m.pe.x - gx, m.pe.y - gy) < 0.4 * ppm && gateK(M, key) < 0.8) r.bad.push("cruzó el portón cerrado");
        if (!M.docked && (m.dir === "in" ? m.up : m.k > 0 && m.k < 1)) r.bad.push("el juego se movió con alguien sentándose");
      }
      if (f.queue.length + f.coming > f.marks.length) r.bad.push("la fila se rebalsó");
    }
    {
      const Lf = life.feriaLife(), r = crowd; if (!Lf) { r.bad.push("no hay gente"); break; }
      for (const g of Lf.groups) if (g.plan && plans.get(g) !== g.plan) { plans.set(g, g.plan); did[g.does] = (did[g.does] || 0) + 1; for (const pe of g.people) visited.set(pe, (visited.get(pe) || new Set()).add(g.plan.id || g.does)); }
      thin = Math.min(thin, Lf.spots.filter((q) => q.pe?.rave).length); food = Math.max(food, Lf.people.filter((pe) => pe.food).length);
      for (const pe of Lf.people) {
        if (pe.hidden) { was.delete(pe); continue; }
        const p = [pe.x / ppm, pe.y / ppm, floorAt(pe.x, pe.y) + pe.foot], q = was.get(pe); was.set(pe, p);
        if (!p.every(Number.isFinite)) r.bad.push("NaN");
        if (q && Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) > 0.3) r.bad.push(`brincó en ${pe.group.at}/${pe.group.does} (${Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]).toFixed(1)} m)`);
      }
    }
  }
  if (!only || only[0] === "gente") { for (const does of ["ride", "eat", "dance", "play", "watch", "chat", "stroll"]) if (!did[does]) crowd.bad.push(`nadie: ${does}`);
  const rotan = [...visited.values()].filter((v) => v.size > 1).length;
  if (rotan < visited.size * 0.5) crowd.bad.push(`sólo ${rotan} de ${visited.size} cambiaron de lugar`);
  if (thin < 4) crowd.bad.push(`la pista del DJ quedó con ${thin}`); if (food < 2) crowd.bad.push("nadie anda comiendo");
  crowd.bad = [...new Set(crowd.bad)]; out.push({ ...crowd, did, rotan, thin, food });
  for (const r of Object.values(fila)) { r.bad = [...new Set(r.bad)]; if (!r.up || !r.down) r.bad.push("nadie subió o nadie bajó"); if (r.kind !== "teleferico" && r.fills?.some((n) => n < r.n * 0.6)) r.bad.push("arrancó medio vacío"); if (r.n < 2) r.bad.push("la fila no cabe"); out.push({ ...r, fila: true }); } }
  for (const A of W.ATTRACTIONS) {
    if (!R.rideAt(A)?.ride || only && !only.includes(A.kind)) continue;
    for (let q = 0; q < 4; q++) {
      const row = { id: A.id, kind: A.kind, from: q, bad: [] };
      let at = null;
      // se ofrece SÓLO en la entrada: un lugar pisable a unos metros de su puerta, por los cuatro costados
      const ride0 = R.rideAt(A), gates = gatesOf(ride0.V), by = (g, d, side) => { const [x, y] = V.toWorld(ride0, [g.p[0] + g.n[0] * d - g.n[1] * side, g.p[1] + g.n[1] * d + g.n[0] * side, 0]); return feriaFooting(x, y) ? { x, y } : null; };
      at = by(gates.in, 1 + q * 0.7, (q - 1.5) * 0.8);
      const exit = by(gates.out, 1.2, 0), idle = { place: "feria", phase: "walking" };
      if (exit && V.rideOffer({ ...idle, actor: exit })?.id === A.id) row.bad.push("se ofrece en la salida");
      if (exit && !V.entranceHint({ ...idle, actor: exit }) && !V.rideOffer({ ...idle, actor: exit })) row.bad.push("en la salida no dice por dónde se entra");
      const walk = { place: "feria", phase: "walking", progress: 1, actor: { ...at, ang: 0, ph: 0 }, footHeightM: 0, stride: 0, gait: 0, vx: 0, vy: 0, gaitState: newGait(), cameraFacing: 0, cameraPitch: 0.2, lookYaw: 0, lookPitch: 0.2 };
      if (!at || V.rideOffer(walk)?.id !== A.id) { row.skip = true; out.push(row); continue; }
      s.parkWalk = walk; s.paused = false;
      economy.addCoins(100); const coins = economy.coins;
      // hasta dónde puede llevarlo a uno: la montaña rusa, hasta el punto más lejano de su propia vía
      const far = Math.max(60, ...(R.rideAt(A).V.coaster?.points || (R.rideAt(A).V.line ? [[250, 10]] : [])).map((q) => Math.hypot(q[0], q[1]) + 15));
      const ok = V.mountRide(walk, feriaFooting), trip = walk.visit, dt = 1 / 30, seen = {};
      if (!ok) { row.bad.push("no se montó"); out.push(row); s.parkWalk = null; s.paused = true; continue; }
      row.paid = coins - economy.coins; row.seat = trip.seat;
      let last = null, travel = 0, top = 0, flip = 1, feet = null;
      // vos salís de primero: nadie te atraviesa, ni caminando ni cuando ya quedaste parado (quien sigue en su asiento, al lado de tu paso, no cuenta; quien pasea suelto se aparta con `crowd.js`, que aquí no corre)
      const touch = (when) => { const me = walk.actor, z = floorAt(me.x, me.y) + walk.footHeightM; for (const pe of life.feriaLife()?.people || []) { if (pe.hidden || pe.rider || pe.basis || pe.loose) continue; const d = Math.hypot(pe.x - me.x, pe.y - me.y) / ppm; if (d < (row.near ?? 9) && Math.abs(floorAt(pe.x, pe.y) + (pe.foot || 0) - z) < 1.5) { row.near = +d.toFixed(2); row.nearIn = `${when} ${trip.ride.form} ${pe.trek ? "sendero" : pe.queued ? "fila" : pe.loose ? "suelto" : "saliendo"}`; } } };
      for (let i = 0; i < 15000 && walk.visit; i++) {
        world(dt); updateParkWalk(dt); if (trip.stage === "away") touch("saliendo");
        // el martillo y el carrusel preguntan por cuál carro o carreta: se prueban todos
        const sides = V.sideChoice(trip); if (sides) V.chooseSide(walk, row.side = sides[q % sides.length]);
        // esperando, de cara a la entrada y con la cámara suelta
        if (trip.stage === "walk" && trip.there && (row.wait = (row.wait || 0) + dt) > 1.5 && trip.may !== "in") { const n = trip.gates.in.n, to = Math.atan2(-n[1], -n[0]) + trip.ride.rot, off = Math.abs(Math.atan2(Math.sin(to - walk.actor.ang), Math.cos(to - walk.actor.ang))); if (off > 0.2) row.bad.push("no mira a la entrada"); const y0 = trip.wait.yaw; V.lookFromRide(trip, 5, 0); if (trip.wait.yaw === y0) row.bad.push("la cámara no gira esperando"); }
        // la montaña rusa pregunta por dónde se sale: dos veces por la rampa de la feria y dos por el puente a la isla
        if (V.exitChoice(trip)) { V.chooseExit(walk, q % 2 ? "isla" : "feria"); row.to = trip.to; }
        // de la puerta al asiento y de vuelta, sin brincos: cada cuadro, un paso
        { const n = [walk.actor.x / ppm, walk.actor.y / ppm, floorAt(walk.actor.x, walk.actor.y) + walk.footHeightM]; if (feet && ["enter", "board", "leave", "away"].includes(trip.stage) && Math.hypot(n[0] - feet[0], n[1] - feet[1], n[2] - feet[2]) > 0.4) row.bad.push(`brincó en ${trip.stage}`); feet = n; }
        // por la puerta que toca, y abierta
        for (const [st, key] of [["enter", "in"], ["away", "out"]]) if (trip.stage === st) {
          const g = gatesOf(trip.ride.V)[key], g0 = V.toWorld(trip.ride, [...g.p, 0]), d = Math.hypot(walk.actor.x - g0[0], walk.actor.y - g0[1]) / ppm;
          if (d < 0.5) { row[key] = true; if (gateK(trip.M, (trip.ride.A.station ? "top" : "") + key) < 0.8) row.bad.push(`portón cerrado (${key})`); }
        }
        seen[trip.stage] = (seen[trip.stage] || 0) + dt;
        const p = V.toWorld(trip.ride, [0, 0, 0]);
        if (![walk.actor.x, walk.actor.y, walk.footHeightM].every(Number.isFinite)) { row.bad.push(`NaN en ${trip.stage}`); break; }
        if (trip.stage === "ride") {
          const lift = trip.rider?.armLift;
          if (trip.drive) {
            if (!trip.reach?.hold?.R || !trip.reach?.hold?.L || lift != null) row.bad.push("soltó el volante");
          } else {
            if (trip.reach || !(lift >= 0 && lift <= 1)) row.bad.push("postura de pasajero incorrecta");
            if (trip.M.docked && lift) row.bad.push("levantó los brazos en el andén");
            row.lift = Math.max(row.lift || 0, lift);
          }
          const g = V.toWorld(trip.ride, trip.seatFrame.p), h = [walk.actor.x, walk.actor.y, walk.footHeightM];
          if (Math.hypot(g[0] - h[0], g[1] - h[1]) > 0.5) row.bad.push("fuera del asiento");
          if (last) travel += Math.hypot((h[0] - last[0]) / ppm, (h[1] - last[1]) / ppm, h[2] - last[2]);
          last = h; top = Math.max(top, h[2]); flip = Math.min(flip, trip.seatFrame.up[2]);
          if (trip.drive) { const k = Math.floor(trip.elapsed / 2) % 4; Game.setParkWalkStick([0, 0.6, 0, -0.6][k], -0.9); }
        }
        if (Math.hypot(walk.actor.x - p[0], walk.actor.y - p[1]) / ppm > far) { row.bad.push("se fue volando"); break; }
      }
      Game.setParkWalkStick(0, 0);
      { const f = G.lineOf(A.id); let i = 0; for (; i < 900 && walk.trail; i++) { world(dt); updateParkWalk(dt); touch("sendero"); } row.trailS = +(i * dt).toFixed(1); if (i) row.end = toIsle(walk.actor.x, walk.actor.y).map((n) => +n.toFixed(1));
        for (i = 0; i < 360; i++) { world(dt); updateParkWalk(dt); touch("parado"); } row.wait = f.movers.filter((m) => m.dir === "out").length + isleCrowd().filter((p) => p.trek.halt).length;
        if (row.near < 0.6) row.bad.push(`alguien te pasó por encima (${row.near} m, ${row.nearIn})`);
        const trail = row.to === "isla" ? ride0.V.landing.bridge.isle.trail : A.kind === "tuca" ? ride0.V.gates.trail : null;
        const goal = trail && R.rideAt(W.ATTRACTIONS.find((a) => a.kind === "iriria")).V.isle.trails.find((t) => t.id === trail).points.at(-1);
        if (goal && !(Math.hypot(row.end?.[0] - goal[0], row.end?.[1] - goal[1]) < 1)) row.bad.push("la salida no llega al final del sendero"); }
      row.s = Object.fromEntries(Object.entries(seen).map(([k, v]) => [k, +v.toFixed(1)]));
      row.travelM = Math.round(travel); row.topM = +top.toFixed(1); row.flip = +flip.toFixed(2); row.bumps = trip.bumped;
      if (!row.in || !row.out && row.to !== "isla") row.bad.push("no usó las dos puertas");
      if (walk.visit) row.bad.push(`no terminó: ${trip.stage}`);
      else if (row.to === "isla" ? walk.isleZ == null : !feriaFooting(walk.actor.x, walk.actor.y)) row.bad.push("quedó parado donde no se pisa");
      if (row.paid !== V.RIDES.price) row.bad.push(`cobró ${row.paid}`);
      if (travel < 25) row.bad.push("casi no se movió");
      if (!trip.drive && (trip.ride.form === "cableway" ? row.lift !== 0 : !(row.lift > 0.5))) row.bad.push("gesto fuera de ritmo");
      if (trip.M.sim || trip.M.mine != null) row.bad.push("el juego no volvió a andar solo");
      row.bad = [...new Set(row.bad)];
      s.parkWalk = null; s.paused = true; out.push(row);
    }
  }
  return out;
}, only);
await browser.close();
const kinds = new Set(rows.map((r) => r.kind)), tried = new Set(rows.filter((r) => !r.skip).map((r) => r.kind));
let failed = errors.length > 0;
for (const r of rows.filter((r) => r.fila)) { console.log(r.bad.length ? "✗ fila" : "✓ fila", JSON.stringify(r)); failed ||= r.bad.length > 0; }
rows.splice(0, rows.length, ...rows.filter((r) => !r.fila));
for (const r of rows) { if (!r.skip) console.log(r.bad.length ? "✗" : "✓", r.kind, JSON.stringify({ ...r, id: undefined, kind: undefined })); failed ||= r.bad.length > 0; }
for (const k of kinds) if (!tried.has(k)) { console.log(`✗ ${k}: no se ofrece desde ningún lado`); failed = true; }
if (!only && kinds.size < 9) { console.log(`✗ sólo ${kinds.size} juegos con vuelta`); failed = true; }
// el martillo de verdad da la vuelta entera
if (!only && !rows.some((r) => r.kind === "martillo" && r.flip < -0.9)) { console.log("✗ el martillo no se volteó"); failed = true; }
for (const e of errors) console.log("ERROR", e);
console.log(failed ? "✗ MONTARSE EN LA FERIA" : "✓ MONTARSE EN LA FERIA");
process.exit(failed ? 1 : 0);
