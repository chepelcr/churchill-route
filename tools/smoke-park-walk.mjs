// E2E del paseo público. Ejecutar contra Vite preview.
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";

const base = new URL("?render=2d", process.argv[2] || "http://localhost:8799/").href;
const shots = process.argv[3];
if (shots) mkdirSync(shots, { recursive: true });
const browser = await chromium.launch({ args: ["--enable-unsafe-swiftshader"] });
const pageErrors = [];

async function enterPark(mobile) {
  const viewport = mobile ? { width: 844, height: 390 } : { width: 1100, height: 735 };
  const context = await browser.newContext({ viewport, isMobile: mobile, hasTouch: mobile, serviceWorkers: "block" });
  const page = await context.newPage();
  page.on("pageerror", (error) => pageErrors.push(error.message));
  await page.addInitScript(() => {
    localStorage.setItem("churchill_intro_seen_v1", "1");
    localStorage.setItem("churchill_lang_v1", "es");
  });
  await page.goto(base);
  await page.getByRole("button", { name: /^Recorrer/ }).click();
  await page.getByRole("button", { name: /Parque Mora y Cañas/ }).click();
  await page.locator(".hero-play").click();
  await page.getByRole("button", { name: /Vamos/ }).click();
  await page.waitForFunction(() => Game.state.running && Game.state.publicParkVisit && WORLD2D.tileResident(Game.state.p.x, Game.state.p.y));
  const before = await page.evaluate(() => ({ car: { ...Game.state.p }, unlocked: [...Game.state.progress.unlocked] }));
  assert.ok(!before.unlocked.includes("paseo"));
  if (mobile) await page.getByRole("button", { name: /Estacionar/ }).tap();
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
  const turned = await pose(pc);
  assert.ok(Math.abs(turned.yaw - oldPc.yaw) > 0.28 && Math.abs(turned.pitch - oldPc.pitch) > 0.14);
  await pc.keyboard.down("w");
  await moved(pc, oldPc);
  await pc.keyboard.up("w");
  const stopped = await pc.evaluate(() => [Game.state.p.x, Game.state.p.y]);
  assert.deepEqual(stopped, [desktop.before.car.x, desktop.before.car.y]);
  await pc.keyboard.press("e");
  await pc.waitForFunction(() => !Game.state.parkWalk);
  await pc.waitForFunction(() => document.querySelector("#game-perspective")?.style.visibility !== "visible");
  assert.deepEqual(await pc.evaluate(() => Game.state.progress.unlocked), desktop.before.unlocked);
  console.log("[paseo] PC: partida nueva, WASD, cámara con mouse y regreso a 2D desde el vehículo");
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
  await phone.getByRole("button", { name: /pausa/i }).tap();
  await phone.getByRole("button", { name: /continuar/i }).waitFor();
  assert.deepEqual(pageErrors, []);
  console.log("[paseo] Móvil: joystick y órbita con dos dedos, pausa táctil sin errores");
} finally {
  await browser.close();
}
