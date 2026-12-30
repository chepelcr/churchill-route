// Contra Vite dev. El navegador entrega gestos reales y la simulación avanza
// a pasos fijos para poder comparar las tres velocidades en la misma calle.
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { onboard } from "./lib/onboarded.mjs";

const base = process.argv[2] || "http://127.0.0.1:8734/";
const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_CHROMIUM,
  args: ["--enable-unsafe-swiftshader", "--disable-gpu", "--disable-accelerated-2d-canvas"],
});
const errors = [];
try {
  const page = await browser.newPage({
    viewport: { width: 760, height: 360 }, hasTouch: true, isMobile: true, locale: "es-CR", serviceWorkers: "block",
  });
  page.setDefaultTimeout(90000);
  page.on("pageerror", (e) => errors.push(e.message));
  await onboard(page);
  await page.addInitScript(() => {
    if (window !== window.top) return;
    localStorage.setItem("churchill_lang_v1", "es");
    localStorage.setItem("churchill_tuning_v1", JSON.stringify({ resolution: "baja" }));
  });
  await page.goto(new URL("?editorPlay=1&x=24306&y=18910", base).href);
  const pad = page.locator(".drive-stick");
  await pad.waitFor();
  await page.evaluate(async () => {
    const [{ update }, { input }] = await Promise.all([import("/src/game/physics.js"), import("/src/game/input.js")]);
    // El HUD y la captura de los dedos siguen vivos. La física se avanza a
    // mano, sin gastar los cuadros intermedios en repintar el parque en 3D.
    const { tuning } = await import("/src/game/tuning.js");
    tuning.frameRateCap = () => 1 / 60;
    Game.setAttract(false);
    Game.startExplore({ weather: "sunny", vehicleKey: "scooter" });
    const s = Game.state, origin = { ...s.p }, { traffic, pedestrians } = Game.pools();
    s.paused = true;
    await WORLD2D.ready(origin.x, origin.y, 1200, 800);
    window.driveSteps = ({ frames, reset, rotation = 0, key = "scooter" }) => {
      if (reset) {
        s.vehicleKey = key;
        s.veh = Game.VEHICLES[key];
        s.p = { ...origin, a: reset === "spawn" ? origin.a : 0 };
        Object.assign(s.cam, { x: origin.x, y: origin.y, rot: rotation });
      }
      s.paused = false;
      let reverse = false;
      for (let i = 0; i < frames; i++) {
        traffic.length = pedestrians.length = 0;
        update(1 / 60);
        reverse ||= !!input.down;
      }
      s.paused = true;
      const { speed, a, vx } = s.p;
      return { ...input, reverse, speed, heading: a + s.cam.rot, along: vx };
    };
  });
  const steps = (frames, reset = false, rotation, key) => page.evaluate(
    (args) => window.driveSteps(args), { frames, reset, rotation, key });
  const cdp = await page.context().newCDPSession(page);
  const touch = async (type, ...touchPoints) => {
    await cdp.send("Input.dispatchTouchEvent", { type, touchPoints });
    // Chromium puede agrupar pointermove hasta el siguiente cuadro.
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => resolve())));
  };
  const area = await pad.boundingBox(), brake = await page.locator(".pedal.brake").boundingBox();
  const point = (x, y = 0) => ({ x: area.x + area.width / 2 * (1 + x), y: area.y + area.height / 2 * (1 + y), id: 1 });
  const stop = { x: brake.x + brake.width / 2, y: brake.y + brake.height / 2, id: 2 };

  // A la derecha del conductor y fuera del aviso de distrito, el minimapa y el freno.
  const map = { x: 625, y: 204, id: 1 };
  const target = () => page.evaluate(({ x, y }) => {
    const el = document.elementFromPoint(x, y);
    return el.id || el.className;
  }, map);
  assert.equal(await target(), "game-canvas");
  await touch("touchStart", map);
  assert.equal((await steps(6, true)).speed, 0, "el mapa no acelera");
  await touch("touchEnd");
  for (const dir of [1, -1]) {
    await touch("touchStart", point(dir * 0.85));
    const start = await steps(66, "spawn");
    assert.ok(!start.reverse && start.along * dir > 50, "salida del Faro " + JSON.stringify(start));
    await touch("touchEnd");
  }
  await touch("touchStart", point(0.05));
  assert.equal((await steps(6, true)).up, 0, "reposo");
  const speeds = [];
  const ring = pad.locator(".stick-outer");
  assert.equal(await ring.isVisible(), false);
  for (const [level, travel] of [[1, 0.37], [2, 0.78], [3, 1.3]]) {
    await touch("touchMove", point(travel));
    const r = await steps(54, true);
    assert.equal(r.stickLevel, level);
    assert.equal(await ring.isVisible(), level === 3);
    assert.equal(r.boost, level === 3 ? 1 : 0);
    assert.ok(!r.reverse && r.along > 0, JSON.stringify(r));
    speeds.push(Math.round(r.speed));
  }
  assert.ok(speeds[0] < speeds[1] && speeds[1] < speeds[2], speeds.join(" / "));
  console.log("[joystick] velocidades en la misma calle", speeds);
  await touch("touchMove", point(0.99));
  assert.equal((await steps(1)).boost, 1, "el margen en el borde evita parpadeos");
  await touch("touchMove", point(0.6));
  assert.equal((await steps(1)).boost, 0);
  assert.equal(await ring.isVisible(), false);
  await touch("touchMove", point(-0.78));
  const turn = await steps(42);
  assert.ok(!turn.reverse && Math.cos(turn.heading) < -0.97 && turn.along < 0, JSON.stringify(turn));
  await touch("touchStart", point(-0.78), stop);
  const stopped = await steps(24);
  assert.equal(stopped.brake, 1);
  assert.equal(stopped.speed, 0);
  await touch("touchCancel");
  const released = await steps(1);
  assert.equal(released.up + released.brake + released.boost + released.stickLevel, 0);

  // Cámara girada: abajo en pantalla equivale a la misma avenida al revés.
  await touch("touchStart", point(0, 0.7));
  const vehicles = await page.evaluate(() => Object.keys(Game.VEHICLES).filter(k => Game.VEHICLES[k].medium === "land"));
  assert.ok(vehicles.includes("scooter"));
  for (const key of vehicles) {
    const r = await steps(46, true, -Math.PI / 2, key);
    assert.ok(!r.reverse && Math.sin(r.heading) > 0.97 && r.along < 0, key + " " + JSON.stringify(r));
  }
  await touch("touchEnd");
  assert.equal((await steps(1)).up, 0);
  console.log("[joystick] media vuelta, freno simultáneo, cancelación y cámara girada en", vehicles.length, "vehículos");

  // La base visual se aparta de la esquina. Volver a mandar la misma posición
  // no debe desplazar el centro desde el que se mide el gesto.
  const face = pad.locator(".stick-face");
  const corner = point(-0.82, 0.82);
  await touch("touchStart", point(0));
  await touch("touchMove", corner);
  for (const dx of [0, 1, 0]) {
    await touch("touchMove", { ...corner, x: corner.x + dx });
    const r = await steps(3, true, 3 * Math.PI / 4);
    assert.equal(r.boost, 1);
    assert.ok(Math.abs(r.heading - 3 * Math.PI / 4) < 0.03);
  }
  await page.waitForFunction(() => {
    const pad = document.querySelector(".drive-stick"), r = pad.getBoundingClientRect();
    const f = pad.querySelector(".stick-face").getBoundingClientRect();
    return f.x > r.x && f.y < r.y;
  });
  assert.deepEqual(await pad.boundingBox(), area);
  const edge = await ring.boundingBox();
  assert.ok(edge.width > area.width && edge.x > 0 && edge.y + edge.height < page.viewportSize().height);
  await touch("touchEnd");
  assert.equal((await steps(1)).boost, 0);
  assert.equal(await ring.isVisible(), false);
  await page.waitForFunction(() => document.querySelector(".stick-face").getBoundingClientRect().x ===
    document.querySelector(".drive-stick").getBoundingClientRect().x);
  assert.deepEqual(await face.boundingBox(), area);
  console.log("[joystick] tercer aro en la esquina y regreso al centro");

  await touch("touchStart", point(0.7));
  await page.keyboard.press("p");
  await pad.waitFor({ state: "detached" });
  await touch("touchEnd");
  await page.getByRole("button", { name: "Ajustes" }).tap();
  await page.locator("#settings-tab-game").tap();
  await page.getByRole("button", { name: "Seguir el dedo" }).tap();
  await page.getByRole("button", { name: "← Volver", exact: true }).tap();
  await page.getByRole("button", { name: /Continuar/ }).tap();
  await page.locator(".pedal.brake").waitFor();
  assert.equal(await pad.count(), 0);
  assert.equal((await steps(1, true)).up, 0, "pausa libera la palanca");
  assert.equal(await target(), "game-canvas");
  await touch("touchStart", map);
  const classic = await steps(1, true);
  assert.ok(classic.up > 0, "se puede comparar con el control anterior " + JSON.stringify(classic));
  await touch("touchEnd");
  assert.equal((await steps(1)).up, 0);
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.churchill_tuning_v1).touchDrive), "point");
  console.log("[joystick] pausa y selección del control anterior sin reiniciar");

  await page.evaluate(async () => {
    const { updateParkWalk } = await import("/src/game/parkWalk.js");
    const park = WORLD2D.CENTRO.places.find(p => p.id === "mora"), ppm = WORLD2D.PX_PER_M;
    const x = park.ox + Math.sin(park.ang) * 32 * ppm, y = park.oy - Math.cos(park.ang) * 32 * ppm;
    const angle = park.ang - Math.PI / 2;
    await WORLD2D.ready(x, y, 1200, 1000);
    Game.startExplore({ x, y, angle, weather: "sunny", onFoot: true });
    Game.state.paused = true;
    window.walkSteps = () => {
      const w = Game.state.parkWalk;
      Object.assign(w.actor, { x, y, ang: angle });
      Object.assign(w, { vx: 0, vy: 0, lookYaw: angle, cameraFacing: angle });
      for (let i = 0; i < 30; i++) updateParkWalk(1 / 60);
      return { speed: Math.hypot(w.vx, w.vy) / ppm, running: w.running };
    };
  });
  const foot = page.locator(".park-stick");
  await foot.waitFor();
  assert.deepEqual(await foot.boundingBox(), area);
  const pace = [];
  await touch("touchStart", point(0));
  for (const travel of [0.38, 0.9, 1.4, 0.7]) {
    await touch("touchMove", point(0, -travel));
    const r = await page.evaluate(() => window.walkSteps());
    assert.equal(r.running, travel > 1);
    assert.equal(await foot.locator(".stick-outer").isVisible(), r.running);
    pace.push(r.speed);
  }
  assert.ok(pace[0] < pace[1] && pace[1] < pace[2] && pace[2] > pace[3], JSON.stringify(pace));
  await touch("touchCancel");
  assert.equal((await page.evaluate(() => window.walkSteps())).speed, 0);
  console.log("[joystick] caminar, trotar, correr y soltar", pace.map(n => n.toFixed(1)), "m/s");
  await page.evaluate(async () => {
    const { faroKarts, faroOffer } = await import("/src/game/faroPlay.js");
    const { x, y } = faroKarts()[0];
    await WORLD2D.ready(x, y, 1200, 900);
    Game.startExplore({ x, y, onFoot: true, place: "faro", weather: "sunny" });
    Game.state.paused = true;
    faroOffer(Game.state.parkWalk).run();
  });
  await page.locator(".ride-stick").waitFor();
  assert.equal(await page.evaluate(() => Game.state.parkWalk.play.kind), "kart");
  assert.equal(await page.locator(".speed-stick").count(), 0);
  assert.deepEqual(errors, []);
  console.log("[joystick] el kart conserva su propio control");
} finally {
  await browser.close();
}
