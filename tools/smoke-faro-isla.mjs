// Contra Vite en desarrollo. Se avanza el control a intervalos fijos para
// medir cada peldaño incluso en equipos que dibujan a menos de 30 fps.
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { onboard } from "./lib/onboarded.mjs";

const url = new URL(process.argv[2] || "http://localhost:8736/");
url.searchParams.set("render", "3d");
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM, args: ["--enable-unsafe-swiftshader"] });
try {
  const page = await browser.newPage({ viewport: { width: 480, height: 270 } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error" && m.text().includes("WebGLProgram")) errors.push(m.text());
  });
  await onboard(page);
  await page.addInitScript(() => {
    performance.setResourceTimingBufferSize(3000);
    const raf = requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (fn) => fn.name === "loop" ? (window.manualFrame = fn, 1) : raf(fn);
  });
  await page.goto(url.href);
  await page.waitForFunction(() => window.Game?.state && window.WORLD2D && window.manualFrame);
  await page.mouse.click(15, 15);
  const report = await page.evaluate(async () => {
    const W = WORLD2D, f = W.landmarkById("faro"), s = Game.state, ppm = W.PX_PER_M;
    Game.setAttract(false);
    // El arranque real queda del lado de la calle incluso después de
    // procesar la recogida automática. El punto explícito sigue teniendo prioridad.
    const { SURFACE } = await import("/src/game/surfaces.js");
    const { update } = await import("/src/game/physics.js");
    const bridge = W.PIERS.find((p) => p.id === "muelle_faro");
    const [x0, y0, x1, y1] = bridge.pts;
    const heading = Math.atan2(y1 - y0, x1 - x0);
    Game.startExplore({ weather: "day" });
    await W.ready(x0, y0, 1600, 1000);
    for (let i = 0; i < 30; i++) update(1 / 30, performance.now());
    const start = s.p, dx = x0 - start.x, dy = y0 - start.y;
    if (s.carrying || W.surfaceAt(start.x, start.y) !== SURFACE.ROAD ||
        Math.abs(heading - start.a) > 0.01 || dx * Math.cos(heading) + dy * Math.sin(heading) < 4 * ppm ||
        Math.hypot(dx, dy) > 10 * ppm) throw Error("Recorrer debe empezar en tierra frente al puente del faro, sin Churchill");
    Game.startExplore({ weather: "day", x: f.x + 90, y: f.y });
    if (s.p.x !== f.x + 90 || s.p.y !== f.y) throw Error("Se ignoró el punto explícito");
    s.paused = true;
    // Reutilizar la instancia que importó el juego, incluidos los sufijos de Vite.
    const load = (name) => {
      const path = "/src/" + name + ".js";
      return import(performance.getEntriesByType("resource").find((r) => new URL(r.name).pathname === path)?.name ?? path);
    };
    const [P, K, D, L, F, C, R, B, I, U, { sfx }] = await Promise.all([
      "game/parkWalk", "game/faroWalk", "domain/faro", "game/coastRails", "game/feriaSound",
      "game/coasterTrack", "game/feriaRides", "game/feriaMotion", "game/isleWalk", "game/surf", "game/audio",
    ].map(load));
    // Comprobar el audio con el contexto recién activado. El render 3D
    // manual en software puede retener la página varios segundos por cuadro.
    const wait = (ms) => new Promise((done) => setTimeout(done, ms));
    const until = async (step, ready) => {
      for (let i = 0; i < 80; i++) { step(); if (ready(sfx.mix)) return; await wait(50); }
      throw Error("No se oyó el efecto " + JSON.stringify(sfx.mix));
    };
    s.paused = false;
    Game.setAttract(false);
    await until(() => U.updateSurf(1.7), (m) => m.waves > 0 && m.swell > 0);
    s.paused = true;
    const A = W.ATTRACTIONS.find((a) => a.kind === "iriria"), { V } = R.rideAt(A);
    await W.ready(A.x, A.y, 1600, 1400);
    const M = R.motionOf(A, V, 0, 0), T = C.coasterTrack(V);
    Object.assign(M, { v: 3, want: 1, mine: 0, held: true, sim: true });
    let far = 0, distance = 0;
    for (let m = 0; m < T.L; m++) {
      M.s = m;
      const [x, y] = B.trainCar(V, M, 1).p, d = Math.hypot(x, y);
      if (d > distance) { distance = d; far = m; }
    }
    M.s = V.coaster.dockM + 4;
    await until(() => F.feriaSounds(A, 1 / 30, A.id), (m) => m.rides.some((r) => r.id === A.id && r.motor > 0));
    M.s = far;
    const q = B.trainCar(V, M, 1).p, [x, y] = I.fromIsle(...q);
    const p = { x, y, up: q[2], isleZ: I.isleLevel() + q[2] };
    for (const id of [A.id, null]) {
      sfx.quiet();
      await until(() => { F.feriaSounds(p, 1 / 30, id); F.isleSounds(p, 1 / 30, id); },
        (m) => m.isleBed > 0 && m.rides.some((r) => r.id === A.id && r.roll > 0));
    }
    for (const vehicle of ["scooter", "pickup"]) {
      await until(() => sfx.engine(0.65, false, vehicle), (m) => m.engine > 0.004);
    }
    await until(() => sfx.engine(0.65, false, "bici"), (m) => m.engine < 0.001);
    sfx.quiet();
    await until(() => {}, (m) => m.rides.every((r) => r.motor + r.air + r.roll < 0.001));
    await W.ready(f.x, f.y, 1300, 1000);
    const renderer = await load("render/Renderer");
    await renderer.prepareParkPerspective();
    Game.setAttract(false);
    renderer.render(performance.now() / 1000);
    if (document.querySelector("#game-perspective")?.nextElementSibling?.id !== "game-over") throw Error("Falta el faro en el mapa 3D");
    let rails = 0;
    for (const line of W.PUNTA.riprap) for (const run of L.edgeRails(line)) for (let i = 1; i < run.length; i++) {
      const [x, y] = run[i - 1], [u, v] = run[i];
      if (!L.hitsCoastRail((x + u) / 2, (y + v) / 2, 0.42)) throw Error("Baranda sin colisión");
      rails++;
    }
    P.startDirectWalk({ place: "faro" });
    const w = s.parkWalk, a = w.actor, base = W.groundZAt(f.x, f.y);
    for (const dir of [1, -1]) {
      const z = dir > 0 ? 0.01 : D.FLOOR_M - 0.01;
      const theta = D.angleOf(z / D.PITCH_M * 2 * Math.PI) + D.DOOR_ANG;
      a.x = f.x + Math.cos(theta) * 1.5 * ppm;
      a.y = f.y + Math.sin(theta) * 1.5 * ppm;
      w.towerZ = base + z;
      w.footHeightM = z;
      w.cameraFacing = w.lookYaw = a.ang = theta + dir * Math.PI / 2;
      w.stairForward = w.stairDir = null;
      w.vx = w.vy = 0;
      P.setParkWalkStick(0, -1);
      for (let i = 0; i < 600; i++) {
        const prev = w.towerZ;
        P.updateParkWalk(1 / 30);
        const delta = (w.towerZ - prev) * dir;
        if (!(delta > 0 && delta <= 0.29)) throw Error("Peldaño bloqueado a " + (prev - base));
        if (Math.abs(w.towerZ - base - (dir > 0 ? D.FLOOR_M : 0)) < 0.001) break;
        if (i === 100) renderer.render(performance.now() / 1000);
        const { eye } = K.stairPose(w, P.walkerTopM(), 1);
        if ((eye[0] - a.x) * Math.cos(a.ang) + (eye[1] - a.y) * Math.sin(a.ang) >= 0) throw Error("Cámara delante");
        if (i === 599) throw Error("No llegó al descansillo");
      }
    }
    P.setParkWalkStick(0, 0);
    // Llegar rodando desde la puerta, salir al balcón, regresar al
    // pulsador de arriba y volver a la calle sin soltar la silla.
    const { normalizeAvatar, DEFAULT_AVATAR } = await load("avatar/index");
    const { preparePlayer } = await load("avatar/playerModels");
    const { LIGHTHOUSE: lift } = await load("domain/stairLifts");
    const { liftOffer } = await load("game/stairLifts");
    for (const [u, v, z] of [lift.bottom, lift.top]) {
      [a.x, a.y] = K.fromFaro(u, v);
      w.towerZ = base + z;
      if (liftOffer(w)) throw Error("Salvaescaleras del faro activado a pie");
    }
    const { parkWalkPose } = await load("render/cameras/index");
    Game.setPlayer({ name: "Prueba", avatar: normalizeAvatar({ ...DEFAULT_AVATAR, height: 2, weight: 2,
      wheelchair: { ...DEFAULT_AVATAR.wheelchair, enabled: true, model: "sport" }, hair: { style: "afro", color: "#222222" } }) });
    s.progress.holiday.gear = { hat: "santa" };
    preparePlayer(s.player, s.progress.holiday.gear);
    const move = (where) => {
      const [x, y] = K.fromFaro(...where);
      for (let n = 0; n < 170 && Math.hypot(x - a.x, y - a.y) > 0.16 * ppm; n++) {
        w.lookYaw = w.cameraFacing = Math.atan2(y - a.y, x - a.x);
        P.setParkWalkStick(0, -0.8);
        P.updateParkWalk(1 / 30);
      }
      P.setParkWalkStick(0, 0);
      if (Math.hypot(x - a.x, y - a.y) > 0.22 * ppm) throw Error("Silla detenida en " + K.toFaro(a.x, a.y) + " hacia " + where);
    };
    const door = [3.6, 0], e = D.FARO.lantern.exitDeg * Math.PI / 180;
    const r = D.FARO.lantern.rM + 0.5, balcony = [r * Math.cos(e), r * Math.sin(e)];
    [a.x, a.y] = K.fromFaro(...door);
    w.towerZ = base;
    w.vx = w.vy = w.footHeightM = 0;
    w.cam = null;
    for (const up of [true, false]) {
      if (liftOffer(w)) throw Error("Botón lejos de la plataforma del faro");
      move(up ? lift.bottom : lift.top);
      const offer = liftOffer(w);
      if (!offer) throw Error("Falta el salvaescaleras en el faro");
      offer.run();
      for (let n = 0; w.lift && n <= lift.durationS * 30 + 1; n++) {
        const z = w.towerZ;
        P.updateParkWalk(1 / 30);
        if (Math.abs(z - w.towerZ) > 0.12 || (w.towerZ - z) * (up ? 1 : -1) < -1e-6) throw Error("Salto en la plataforma del faro");
        if (n === 180) renderer.render(performance.now() / 1000);
        if (n % 6 === 0) {
          const { pose } = parkWalkPose({ x: a.x, y: a.y, zoom: 1, viewportWidth: 640, viewportHeight: 360 }, w, !up, 1 / 30);
          if (![...pose.eye, ...pose.aim].every(Number.isFinite)) throw Error("Cámara del faro inválida");
        }
      }
      if (w.lift || Math.abs(w.towerZ - base - (up ? D.FLOOR_M : 0)) > 0.001 || !liftOffer(w)) throw Error("No llegó al descanso del faro");
      move(up ? balcony : door);
    }
    return { rails, distance };
  });
  assert.ok(report.rails && report.distance > 118);
  assert.deepEqual(errors, []);
  console.log("Faro e Iriria OK", report);
} finally {
  await browser.close();
}
