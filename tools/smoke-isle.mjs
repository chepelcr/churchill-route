// CAMINAR LA ISLA DE LA MONTAÑA RUSA entera, sendero por sendero, de ida y de vuelta y con el control de verdad: que se llegue al
// final sin trabarse, que el pie vaya sobre el sendero (y no salte), que el ojo de la cámara nunca quede metido en el cerro, y
// que adentro esté lo que se perdió — una sola vez.
// CHAIR=1 recorre también la gruta hasta el pie de la escalera, en silla.
// Contra un servidor FRESCO (importa módulos fuente): node tools/smoke-isle.mjs http://localhost:8736/ [carpeta de fotos [cuáles] | sendero,sendero]
import { chromium } from "playwright";
import { onboard } from "./lib/onboarded.mjs";

const url = process.argv[2] || "http://localhost:8736/", last = process.argv[3], only = last && !last.includes("/") ? last.split(",") : null, shots = only ? null : last;
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM, args: ["--enable-unsafe-swiftshader"] }), page = await browser.newPage({ viewport: shots ? { width: 960, height: 540 } : { width: 640, height: 360 } }), errors = [];
page.on("pageerror", (e) => errors.push(String(e.stack || e)));
await onboard(page);
// El propio recorrido avanza la física a 30 Hz. Entre tramos no se adelanta
// la partida con el reloj del navegador.
if (!shots) await page.addInitScript(() => {
  const raf = requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (fn) => fn.name === "loop" ? 1 : raf(fn);
});
await page.goto(url, { waitUntil: "load" });
await page.waitForFunction(() => window.Game?.state && window.WORLD2D, null, { timeout: 60000 });
await page.evaluate(async (chair) => {
  const W = WORLD2D, F = W.FERIA[0], s = Game.state;
  Game.setAttract(false); Game.startExplore({ weather: "day", x: F.entrance.x, y: F.entrance.y - 60 });
  const [P, K, { isleOf }, { default: FERIA }, cams] = await Promise.all(["/src/game/parkWalk.js", "/src/game/isleWalk.js", "/src/domain/isle.js", "/src/render/c2d/feriaAssets.json?import", "/src/render/cameras/index.js"].map((m) => import(m)));
  await W.ready(F.cx, F.cy, 1600, 1200);
  const { normalizeAvatar, DEFAULT_AVATAR } = await import("/src/avatar/index.js");
  const { preparePlayer } = await import("/src/avatar/playerModels.js");
  Game.setPlayer({ name: "Prueba", avatar: normalizeAvatar({ ...DEFAULT_AVATAR, height: 2, weight: 2, wheelchair: { ...DEFAULT_AVATAR.wheelchair, enabled: chair }, hair: { style: "afro", color: "#222222" } }) });
  s.progress.holiday.gear = { hat: "santa" };
  preparePlayer(s.player, s.progress.holiday.gear);
  P.startDirectWalk({ place: "feria" }); s.paused = true;
  window.__isle = { LIFTS: (await import("/src/domain/stairLifts.js")).LIFTS, liftOffer: (await import("/src/game/stairLifts.js")).liftOffer, LIFE: await import("/src/game/feriaLife.js"), P, K, G: isleOf(FERIA.iriria.view3d), I: FERIA.iriria.view3d.isle, cams };
}, process.env.CHAIR === "1");
const trails = await page.evaluate(() => __isle.G.trails.map((t) => t.id));
let bad = 0;
// (las dos salidas de los juegos no se caminan sueltas: tienen su portón, y las mide `smoke:feriarides`)
for (const id of shots ? [] : trails.filter((x) => (!only || only.includes(x)) && x !== "salida" && x !== "muelle")) for (const back of [false, true]) {
  const r = await page.evaluate(({ id, back }) => {
    const { P, K, G, I, LIFE } = __isle, s = Game.state, w = s.parkWalk, rows = [...G.trails.find((t) => t.id === id).rows], ppm = WORLD2D.PX_PER_M; if (id === "estacion") rows.splice(0, 16);   // la punta es donde la gente hace fila para bajar
    if (s.player.avatar.wheelchair?.enabled && id === "cascada") rows.splice(rows.findIndex((q) => q.well));
    if (back) rows.reverse();
    const level = K.isleLevel(), a = w.actor, put = (q) => { [a.x, a.y] = K.fromIsle(q.p[0], q.p[1]); w.isleZ = level + q.p[2]; w.footHeightM = 0; w.vx = w.vy = 0; w.cam = null; };
    put(rows[2]); let i = 6, worst = 0, stuck = 0, t = 0; const off = []; w.seen = new Set();
    while (i < rows.length - 1 && t++ < 9000 && stuck < 240) {
      const q = rows[i], [x, y] = K.fromIsle(q.p[0], q.p[1]), d = Math.hypot(x - a.x, y - a.y) / ppm; if (d < 1.2) { i++; continue; }
      w.lookYaw = w.cameraFacing = Math.atan2(y - a.y, x - a.x); P.setParkWalkStick(0, -1); LIFE.advanceFeriaLife(1 / 30, P.feriaFooting, { x: a.x, y: a.y });
      const was = [a.x, a.y, w.isleZ]; P.updateParkWalk(1 / 30);
      stuck = Math.hypot(a.x - was[0], a.y - was[1]) < 0.02 * ppm ? stuck + 1 : 0; worst = Math.max(worst, Math.abs((w.isleZ ?? was[2]) - was[2]));
      const n = G.along(...K.toIsle(a.x, a.y), 2).map((o) => Math.abs(o.z + level - w.isleZ)); if (w.isleZ != null && n.length && Math.min(...n) > 0.9) off.push(i);
    }
    P.setParkWalkStick(0, 0);
    return { ok: i >= rows.length - 2, at: K.toIsle(a.x, a.y).map(Math.round), z: +(w.isleZ - level).toFixed(1), i, n: rows.length, worst: +worst.toFixed(2), off: off.length, seen: [...w.seen].join(",") };
  }, { id, back });
  const fail = !r.ok || r.worst > 0.8 || r.off > 3; if (fail) bad++;
  console.log(`${fail ? "MAL " : "ok  "}${id}${back ? " (de vuelta)" : ""}`, JSON.stringify(r));
}
// Caminar desde la gruta y la caverna, subir, salir de la losa y volver.
// El botón no debe aparecer al cruzar las mismas coordenadas a otro nivel.
if (!shots && (!only || only.includes("ascensor"))) {
  const checks = await page.evaluate(() => {
    const { P, K, I, cams } = __isle, w = Game.state.parkWalk, a = w.actor, base = K.isleLevel(), out = [];
    const move = (p) => {
      const [x, y] = K.fromIsle(...p);
      for (let i = 0; i < 220 && Math.hypot(x - a.x, y - a.y) > 0.34 * WORLD2D.PX_PER_M; i++) {
        w.lookYaw = w.cameraFacing = Math.atan2(y - a.y, x - a.x);
        P.setParkWalkStick(0, -0.7);
        P.updateParkWalk(1 / 30);
      }
      P.setParkWalkStick(0, 0);
      if (Math.hypot(x - a.x, y - a.y) > 0.5 * WORLD2D.PX_PER_M) throw Error("Paso obstruido hacia " + p + " desde " + K.toIsle(a.x, a.y));
    };
    for (const L of __isle.LIFTS) {
      if (!L.secret && !Game.state.player.avatar.wheelchair?.enabled) {
        for (const [x, y, z] of [L.bottom, L.top]) {
          [a.x, a.y] = K.fromIsle(x, y);
          w.isleZ = base + z;
          if (__isle.liftOffer(w)) throw Error("Salvaescaleras activado a pie");
        }
        continue;
      }
      const bottom = L.secret ? [L.at[0], L.at[1] - 5] : I.trails.find((t) => t.well).points.at(-1), top = L.secret ? [-93, 80.5] : [11.1, 54.5];
      [a.x, a.y] = K.fromIsle(...bottom);
      w.isleZ = base + L.bottom[2];
      w.vx = w.vy = w.footHeightM = 0;
      w.cam = null;
      for (const up of [true, false]) {
        if (__isle.liftOffer(w)) throw Error("Se ofrece lejos de la losa");
        move(up ? L.bottom : L.top);
        const offer = __isle.liftOffer(w);
        if (!offer) throw Error("Falta el salvaescaleras en " + L.hall);
        offer.run();
        let n = 0;
        while (w.lift && ++n < (L.durationS + 1) * 30) {
          const z = w.isleZ, x = a.x, y = a.y;
          P.updateParkWalk(1 / 30);
          if (Math.hypot(a.x - x, a.y - y) > WORLD2D.PX_PER_M * 0.14 || n > 27 && (w.isleZ - z) * (up ? 1 : -1) < -1e-6 || Math.abs(w.isleZ - z) > 0.14 || (w.lift && __isle.liftOffer(w))) throw Error("Salto de piso o doble activación " + [L.hall, up, n, z, w.isleZ]);
          if (n % 6 === 0) {
            const { pose } = cams.parkWalkPose({ x: w.actor.x, y: w.actor.y, zoom: 1, viewportWidth: 640, viewportHeight: 360 }, w, false, 1 / 30);
            if (![...pose.eye, ...pose.aim].every(Number.isFinite)) throw Error("Cámara del salvaescaleras inválida");
          }
        }
        const end = up ? L.top : L.bottom, [u, v] = K.toIsle(a.x, a.y);
        if (w.lift || Math.hypot(u - end[0], v - end[1], w.isleZ - base - end[2]) > 0.01 || !__isle.liftOffer(w)) throw Error("No llegó al descanso");
        move(up ? top : bottom);
        out.push(offer.key);
      }
    }
    if (!w.seen.has("star")) throw Error("Falta la estrella");
    return out;
  });
  console.log("salvaescaleras", checks);
}
// La cámara y el reflejo usan la posición del propio vagón en las dos vistas.
if (!shots && (!only || only.includes("boveda"))) {
  const vault = await page.evaluate(async () => {
    const { G, I, cams } = __isle, w = Game.state.parkWalk, H = I.hollow;
    const { rideAt } = await import("/src/game/feriaRides.js");
    const { toWorld } = await import("/src/game/feriaVisit.js");
    const { seatFrame } = await import("/src/game/feriaMotion.js");
    const { vaultView, starFlash } = await import("/src/domain/isleVault.js");
    const ride = rideAt(WORLD2D.ATTRACTIONS.find((a) => a.kind === "iriria")), { V } = ride;
    const { T } = G, results = [];
    const gold = toWorld(ride, [...H.at, H.floorM + H.highM * 0.58]);
    const distance = (a, b) => Math.hypot(...a.map((x, i) => (x - b[i]) / (i < 2 ? WORLD2D.PX_PER_M : 1)));
    const center = T.rows.findIndex((q) => starFlash(H, q.p) > 0.85);
    if (center < 0) throw Error("El tren no ve el disco");
    // Incluir una mirada lateral que cruza los 180° al doblar el túnel.
    for (const seat of [0, V.cars - 2]) for (const out of [0, 1]) for (const yaw of [0, out ? -0.8 : 0.45]) {
      const trip = w.visit = { feria: true, kind: "iriria", ride, stage: "ride", seat, out, inside: 1 - out,
        look: { yaw, pitch: 0 }, orbit: { yaw, pitch: 0 }, facing: 0, M: {} };
      let full = 0, back = 0, flash = 0, last = null, prevDir = null, maxDeg = 0;
      for (let i = center - 90; i <= center + 130; i++) {
        const s = i * T.L / T.N;
        trip.M.s = s + (seat + 1) * V.coaster.gapM;
        trip.M.v = T.at(s).v;
        const F = trip.seatFrame = seatFrame("coaster", V, ride.rM, trip.M, seat);
        [w.actor.x, w.actor.y] = toWorld(ride, F.p);
        const { pose } = cams.parkWalkPose({ x: w.actor.x, y: w.actor.y, zoom: 1, viewportWidth: 640, viewportHeight: 360 }, w, false, 1 / 45);
        if (![...pose.eye, ...pose.aim, pose.fovDeg].every(Number.isFinite)) throw Error("Cámara del vagón inválida");
        const k = vaultView(H, T, s), depth = distance(pose.aim, pose.eye);
        const dir = pose.aim.map((x, j) => (x - pose.eye[j]) / (j < 2 ? WORLD2D.PX_PER_M : 1) / depth);
        if (prevDir && (k > 0 || full && !back)) {
          const angle = Math.acos(Math.min(1, dir.reduce((a, x, j) => a + x * prevDir[j], 0))) * 180 / Math.PI;
          maxDeg = Math.max(maxDeg, angle);
        }
        prevDir = dir;
        if (k === 1) {
          if (distance(pose.aim, gold) > 0.05 || pose.fovDeg < 90) throw Error("La bóveda no quedó centrada");
          full++;
        }
        if (starFlash(H, F.p)) flash++;
        if (last && distance(last, pose.eye) > 2) throw Error("Salto del ojo del vagón");
        last = pose.eye;
        if (full && !k) {
          if (pose.fovDeg === 92) throw Error("No regresó la cámara");
          back++;
        }
      }
      if (!(maxDeg < (yaw ? 8 : 6))) throw Error(`Giro brusco de ${maxDeg}° en un paso del vagón`);
      if (!full || !back || !flash) throw Error("Falta un tramo de la vista del tren");
      results.push({ seat, out, yaw, full, flash, back, maxDeg: +maxDeg.toFixed(2) });
    }
    w.visit = null;
    return results;
  });
  console.log("bóveda", vault);
}
// lo que se perdió: se encuentra una vez, y las monedas también
const relic = await page.evaluate(() => {
  const { P, K, I } = __isle, s = Game.state, w = s.parkWalk, R = I.hollow.relic, had = s.progress.coins, tips = []; s.progress.gifts = s.progress.gifts.filter((g) => g !== "isle-relic");
  for (let k = 0; k < 2; k++) { const far = (q) => Math.hypot(q.p[0] - R.at[0], q.p[1] - R.at[1], q.p[2] - R.zM), end = __isle.G.trails.find((t) => t.id === "tesoro").rows.reduce((a, b) => (far(b) < far(a) ? b : a)).p; [w.actor.x, w.actor.y] = K.fromIsle(end[0], end[1]); w.isleZ = K.isleLevel() + end[2]; w.footHeightM = 0; w.discoverIn = 0; w.seen = new Set(["cave"]); P.updateParkWalk(1 / 30); tips.push(s.storyTip); }
  return { got: s.progress.coins - had, want: R.coins, tips };
});
if (relic.got !== relic.want) bad++;
console.log("lo perdido", JSON.stringify(relic));
if (shots) {
  await page.addStyleTag({ content: "body *:not(canvas):not(:has(#game-canvas)):not(:has(#game-perspective)) { display: none !important } canvas:not(#game-canvas):not(#game-perspective) { display: none !important } body *:not(canvas) { background: none !important; backdrop-filter: none !important } body *::before, body *::after { display: none !important }" });
  const spots = [["manglar", 24], ["cueva", 40], ["sabana", 8], ["cumbre", 120], ["cumbre", 300], ["hamaca", 60], ["casa", 40], ["playa", 200], ["relic", 0], ["seco", 30], ["colgante", 60], ["colgante", 185], ["bosque", 26], ["mirador", 60], ["tesoro", 30], ["cumbre", 158], ["balcon", 18], ["balcon", 40], ["alto", 4], ["tesoro", 44], ["mirador", 12]].filter((_, i) => !process.argv[4] || process.argv[4].split(",").includes(String(i)));
  for (const [k, [id, i]] of spots.entries()) {
    await page.evaluate(({ id, i }) => {
      const { K, G, I } = __isle, s = Game.state, w = s.parkWalk, a = w.actor, H = I.hollow, rows = id === "relic" ? null : G.trails.find((t) => t.id === id).rows, q = rows?.[Math.min(i, rows.length - 6)], n = rows?.[Math.min(i, rows.length - 6) + 5];
      const p = q ? q.p : [H.at[0], H.at[1] - 1, H.floorM], f = q ? [n.p[0] - q.p[0], n.p[1] - q.p[1]] : [0, 1];
      [a.x, a.y] = K.fromIsle(p[0], p[1]); w.isleZ = K.isleLevel() + p[2]; w.footHeightM = 0; w.lookYaw = w.cameraFacing = a.ang = Math.atan2(f[1], f[0]); w.lookPitch = w.cameraPitch = 0.12; w.cam = null; s.storyTip = null; s.paused = false;
    }, { id, i });
    await page.waitForTimeout(k ? 3500 : 14000); await page.screenshot({ path: `${shots}/isla-${id}-${i}.png` });
  }
}
if (errors.length) { bad++; console.log(errors.slice(0, 3).join("\n")); }
console.log(bad ? `[isla] ${bad} fallas` : "[isla] OK");
await browser.close(); process.exit(bad ? 1 : 0);
