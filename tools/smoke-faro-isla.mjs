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
    Game.startExplore({ weather: "day", x: f.x + 90, y: f.y });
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
      w.faroZ = base + z;
      w.footHeightM = z;
      w.cameraFacing = w.lookYaw = a.ang = theta + dir * Math.PI / 2;
      w.stairForward = w.stairDir = null;
      w.vx = w.vy = 0;
      P.setParkWalkStick(0, -1);
      for (let i = 0; i < 600; i++) {
        const prev = w.faroZ;
        P.updateParkWalk(1 / 30);
        const delta = (w.faroZ - prev) * dir;
        if (!(delta > 0 && delta <= 0.29)) throw Error("Peldaño bloqueado a " + (prev - base));
        if (Math.abs(w.faroZ - base - (dir > 0 ? D.FLOOR_M : 0)) < 0.001) break;
        if (i === 100) renderer.render(performance.now() / 1000);
        const { eye } = K.stairPose(w, P.walkerTopM(), 1);
        if ((eye[0] - a.x) * Math.cos(a.ang) + (eye[1] - a.y) * Math.sin(a.ang) >= 0) throw Error("Cámara delante");
        if (i === 599) throw Error("No llegó al descansillo");
      }
    }
    P.setParkWalkStick(0, 0);
    const wait = (ms) => new Promise((done) => setTimeout(done, ms));
    const until = async (step, ready) => {
      for (let i = 0; i < 80; i++) { step(); if (ready(sfx.mix)) return; await wait(50); }
      throw Error("No entró la muestra " + JSON.stringify(sfx.mix.samples));
    };
    s.paused = false;
    Game.setAttract(false);
    await until(() => U.updateSurf(1.7), (m) => m.waves > 0 && m.samples.includes("olas"));
    s.paused = true;
    s.parkWalk = null;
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
    await until(() => F.feriaSounds(A, 1 / 30, A.id), (m) => m.samples.includes("cadena"));
    M.s = far;
    const q = B.trainCar(V, M, 1).p, [x, y] = I.fromIsle(...q);
    const p = { x, y, up: q[2], isleZ: I.isleLevel() + q[2] };
    for (const id of [A.id, null]) {
      sfx.quiet();
      await until(() => { F.feriaSounds(p, 1 / 30, id); F.isleSounds(p, 1 / 30, id); },
        (m) => m.samples.includes("rieles") && m.samples.includes("isla") && m.rides.some((r) => r.id === A.id));
    }
    for (const [vehicle, sample] of [["scooter", "moto"], ["pickup", "carro"]]) {
      await until(() => sfx.engine(0.65, false, vehicle), (m) => m.samples.includes(sample));
    }
    sfx.engine(0.65, false, "bici");
    if (sfx.mix.samples.some((key) => key === "moto" || key === "carro")) throw Error("Bicicleta con motor");
    sfx.quiet();
    return { rails, distance, playing: sfx.mix.samples };
  });
  assert.ok(report.rails && report.distance > 118);
  assert.deepEqual(report.playing, []);
  assert.deepEqual(errors, []);
  console.log("Faro e Iriria OK", report);
} finally {
  await browser.close();
}
