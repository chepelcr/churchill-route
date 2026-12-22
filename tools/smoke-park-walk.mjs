// E2E del paseo público. Ejecutar contra Vite preview.
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { onboard } from "./lib/onboarded.mjs";

const base = new URL("?render=2d", process.argv[2] || "http://localhost:8799/").href;
const shots = process.argv[3];
if (shots) mkdirSync(shots, { recursive: true });
const browser = await chromium.launch({ args: ["--enable-unsafe-swiftshader"] });
const pageErrors = [];

// El parque ya no es una tarjeta de Recorrer: se llega manejando por la ciudad y, parado cerca, el juego
// ofrece bajarse (`parkWalk.js → maintainParkOffer`). La prueba pone el vehículo en la entrada sur — el
// mismo punto que usaba la tarjeta — y mide la oferta antes de bajarse.
async function enterPark(mobile) {
  const viewport = mobile ? { width: 844, height: 390 } : { width: 1100, height: 735 };
  const context = await browser.newContext({ viewport, isMobile: mobile, hasTouch: mobile, serviceWorkers: "block" });
  const page = await context.newPage();
  page.on("pageerror", (error) => pageErrors.push(error.message));
  await onboard(page); // la intro y la bienvenida, hechas (tools/lib/onboarded.mjs)
  await page.addInitScript(() => {
    localStorage.setItem("churchill_intro_seen_v1", "1");
    localStorage.setItem("churchill_lang_v1", "es");
  });
  await page.goto(base);
  await page.getByRole("button", { name: /^Recorrer/ }).click();
  assert.equal(await page.locator(".modes .mode").count(), 2, "Recorrer ofrece la ciudad y el estero; el parque no es una tarjeta");
  await page.locator(".modes .mode").first().click();
  await page.locator(".hero-play").click();
  await page.getByRole("button", { name: /^Jugar$/ }).click();
  await page.waitForFunction(() => Game.state.running && Game.state.mode === "explore");
  const opened = await page.evaluate(() => ({
    unlocked: [...Game.state.progress.unlocked],
    paseoWall: Game.state.barriers.some((b) => b.district === "paseo"),
  }));
  assert.ok(!opened.unlocked.includes("paseo"), "una partida nueva no tiene el Paseo en su progreso");
  assert.ok(!opened.paseoWall, "en Recorrer el Paseo está abierto desde el inicio");
  await page.evaluate(() => {
    const { state } = Game, ppm = WORLD2D.PX_PER_M;
    const park = WORLD2D.CENTRO.places.find((place) => place.id === "mora");
    const c = Math.cos(park.ang), s = Math.sin(park.ang);
    const x = park.ox + (7.8 * c - 55 * s) * ppm, y = park.oy + (7.8 * s + 55 * c) * ppm;
    Object.assign(state.p, { x, y, a: park.ang - Math.PI / 2, vx: 0, vy: 0, speed: 0, drift: 0 });
    state.cam.x = x; state.cam.y = y;
    state.carrying = null; state.pendingOrder = null;
  });
  await page.waitForFunction(() => WORLD2D.tileResident(Game.state.p.x, Game.state.p.y) && Game.state.parkOffer);
  await page.locator(".park-action").waitFor();
  // la sugerencia de parar sale UNA vez, al entrar andando; andando no hay botón
  // salir de la zona y volver a entrar andando, en el MISMO cuadro: separados, el cuadro de en medio
  // vuelve a entrar parado y ya no hay flanco que medir
  await page.evaluate(() => { Object.assign(Game.state, { parkZone: false, parkOfferHinted: false, storyTip: null }); Game.state.p.vx = 90; });
  await page.waitForFunction(() => Game.state.parkOfferHinted && /Pará/.test(Game.state.storyTip || ""));
  await page.waitForFunction(() => Game.state.parkOffer);
  await page.evaluate(() => { Object.assign(Game.state, { parkZone: false, storyTip: null }); Game.state.p.vx = 90; });
  await page.waitForFunction(() => Game.state.parkZone);
  assert.equal(await page.evaluate(() => Game.state.storyTip), null, "la sugerencia se repitió");
  await page.waitForFunction(() => Game.state.parkOffer);
  const before = await page.evaluate(() => ({ car: { ...Game.state.p }, unlocked: [...Game.state.progress.unlocked] }));
  if (mobile) await page.getByRole("button", { name: /Bajarte/ }).tap();
  else await page.keyboard.press("e");
  await page.waitForFunction(() => Game.state.parkWalk?.phase === "leaving");
  await page.waitForFunction(() => Game.state.parkWalk?.phase === "walking");
  await page.waitForFunction(() => document.querySelector("#game-perspective")?.style.visibility === "visible");
  return { context, page, before };
}

const pose = (page) => page.evaluate(() => {
  const { actor, cameraFacing, cameraPitch } = Game.state.parkWalk;
  return { x: actor.x, y: actor.y, yaw: cameraFacing, pitch: cameraPitch };
});
const moved = (page, before) => page.waitForFunction(({ x, y }) => {
  const actor = Game.state.parkWalk.actor;
  return Math.hypot(actor.x - x, actor.y - y) > 3;
}, before, { timeout: 9000 });

try {
  const desktop = await enterPark(false);
  const pc = desktop.page;
  if (shots) await pc.screenshot({ path: join(shots, "parque-pc.png") });
  const oldPc = await pose(pc);
  await pc.mouse.move(650, 350);
  await pc.mouse.down();
  await pc.mouse.move(602, 386, { steps: 6 });
  await pc.mouse.up();
  await pc.waitForFunction(({ yaw, pitch }) => {
    const walk = Game.state.parkWalk;
    return Math.abs(walk.cameraFacing - yaw) > 0.28 && Math.abs(walk.cameraPitch - pitch) > 0.14;
  }, oldPc);
  await pc.keyboard.down("w");
  await moved(pc, oldPc);
  await pc.keyboard.up("w");
  const stopped = await pc.evaluate(() => [Game.state.p.x, Game.state.p.y]);
  assert.deepEqual(stopped, [desktop.before.car.x, desktop.before.car.y]);
  await pc.keyboard.press("e");
  await pc.waitForFunction(() => !Game.state.parkWalk);
  await pc.waitForFunction(() => document.querySelector("#game-perspective")?.style.visibility !== "visible");
  assert.deepEqual(await pc.evaluate(() => Game.state.progress.unlocked), desktop.before.unlocked);
  console.log("[paseo] PC: Recorrer ciudad con el Paseo abierto, oferta al parar junto al parque, WASD, cámara con mouse y regreso a 2D");
  await desktop.context.close();

  const mobile = await enterPark(true);
  const phone = mobile.page;
  const area = await phone.locator(".park-stick").boundingBox();
  assert.ok(area);
  if (shots) await phone.screenshot({ path: join(shots, "parque-movil.png") });
  const cdp = await mobile.context.newCDPSession(phone);
  const stick = { x: area.x + area.width / 2, y: area.y + area.height / 2, id: 1 };
  const look = { x: 600, y: 220, id: 2 };
  const oldMobile = await pose(phone);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [stick, look] });
  await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [
    { ...stick, y: stick.y - area.width * 0.31 }, { ...look, x: look.x - 64, y: look.y - 24 },
  ] });
  await moved(phone, oldMobile);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  const walked = await pose(phone);
  assert.ok(Math.abs(walked.yaw - oldMobile.yaw) > 0.38 && Math.abs(walked.pitch - oldMobile.pitch) > 0.1);
  const speeds = await phone.evaluate(async () => {
    const { state } = Game, walk = state.parkWalk;
    const park = WORLD2D.CENTRO.places.find((place) => place.id === "mora"), ppm = WORLD2D.PX_PER_M;
    const x = park.ox + Math.sin(park.ang) * 32 * ppm;
    const y = park.oy - Math.cos(park.ang) * 32 * ppm;
    const heading = park.ang - Math.PI / 2;
    const rest = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    const test = async (travel) => {
      Object.assign(walk.actor, { x, y });
      Object.assign(walk, { vx: 0, vy: 0, lookYaw: heading, cameraFacing: heading });
      Game.setParkWalkStick(0, -travel);
      await rest(950);
      const speed = Math.hypot(walk.vx, walk.vy) / ppm;
      Game.setParkWalkStick(0, 0);
      return speed;
    };
    const deadzone = await test(0.08);
    const walking = await test(0.48);
    const jogging = await test(1);
    const running = await test(2.6);   // pasado el borde, hasta el aro de correr
    await rest(550);
    const stopped = Math.hypot(walk.vx, walk.vy) / ppm;
    return { deadzone, walking, jogging, running, stopped };
  });
  assert.equal(speeds.deadzone, 0);
  assert.ok(speeds.walking > 0.65 && speeds.walking < 1.5, JSON.stringify(speeds));
  assert.ok(speeds.jogging > 2.8 && speeds.stopped < 0.1, JSON.stringify(speeds));
  assert.ok(speeds.running > 4.5, `pasado el borde el peatón no corre: ${JSON.stringify(speeds)}`);
  console.log("[paseo] Joystick: zona muerta, paso, trote, carrera pasado el borde y frenado", speeds);
  // el pellizco: dos dedos en la escena acercan la cámara, y el ajuste de zoom no se toca
  const zoomBefore = await phone.evaluate(() => ({ walk: Game.state.walkZoom, setting: JSON.parse(localStorage.getItem("churchill_tuning_v1") || "{}").zoom ?? null }));
  const a = { x: 520, y: 200, id: 3 }, b = { x: 600, y: 200, id: 4 };
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [a, b] });
  await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ ...a, x: 470 }, { ...b, x: 650 }] });
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  const zoomAfter = await phone.evaluate(() => ({ walk: Game.state.walkZoom, setting: JSON.parse(localStorage.getItem("churchill_tuning_v1") || "{}").zoom ?? null }));
  assert.ok(zoomAfter.walk > zoomBefore.walk * 1.5, `el pellizco no acercó la cámara: ${JSON.stringify({ zoomBefore, zoomAfter })}`);
  assert.equal(zoomAfter.setting, zoomBefore.setting, "el pellizco cambió el ajuste de zoom");
  console.log("[paseo] Pellizco con dos dedos", zoomBefore.walk, "→", zoomAfter.walk.toFixed(2));
  await phone.getByRole("button", { name: /pausa/i }).tap();
  await phone.getByRole("button", { name: /continuar/i }).waitFor();
  assert.deepEqual(pageErrors, []);
  console.log("[paseo] Móvil: joystick y órbita con dos dedos, pausa táctil sin errores");
} finally {
  await browser.close();
}
