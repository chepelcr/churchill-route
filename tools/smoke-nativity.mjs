// Run against Vite with VITE_SEASONS_API_URL and a published schema 3 catalog.
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { NATIVITY, nativityHeight } from "../src/domain/nativity.js";

const base = process.argv[2] || "http://localhost:8799/";
const browser = await chromium.launch({ args: ["--enable-unsafe-swiftshader"] });
const errors = [];
const { figures, upper, lower } = NATIVITY;
const crib = figures.find(({ role }) => role === "nino");
for (const role of ["melchor", "gaspar", "baltasar", "vaca", "burro", "oveja"]) {
  const { u, v, angle } = figures.find((figure) => figure.role === role);
  const direction = Math.atan2(u - crib.u, crib.v - v);
  assert.equal(angle, direction, `${role} mira hacia la cuna`);
}
const deckProbes = [];
for (const [u0, u1, v0, v1, height] of [[-12, 11, -13, -2, upper.height], [-12, 11, 4, 11, lower.height]]) {
  for (let u = u0; u <= u1; u += 0.25) {
    for (let v = v0; v <= v1; v += 0.25) {
      if (nativityHeight(u, v, -1.1) === height) deckProbes.push([u, v]);
    }
  }
}

async function start(mobile) {
  const context = await browser.newContext({
    viewport: mobile ? { width: 844, height: 390 } : { width: 1100, height: 735 },
    isMobile: mobile, hasTouch: mobile, serviceWorkers: "block",
  });
  const page = await context.newPage();
  page.on("pageerror", (error) => errors.push(error.stack));
  const active = page.waitForResponse((response) => response.ok()
    && response.url().includes("/v1/seasons/active?schemaVersion=3"));
  await page.goto(new URL("?editorPlay=1&x=28804&y=18471&render=2d", base).href);
  const catalog = await (await active).json();
  const pack = catalog.seasons.find(({ pack }) => pack.assets.some(({ kind }) => kind === "nativity")).pack;
  const scene = pack.placements.find(({ asset }) => pack.assets.some(({ id, kind }) => id === asset && kind === "nativity"));
  const radioAssets = pack.assets.filter(({ kind, channel }) => kind === "park-speaker" && channel === "radio-puerto-navidad");
  assert.equal(pack.placements.filter(({ asset }) => radioAssets.some(({ id }) => id === asset)).length, 14);
  await page.waitForFunction(() => window.Game?.state.running);
  await page.evaluate(async ({ scene, deckProbes }) => {
    const W = window.WORLD2D, site = W.CENTRO.places.find(({ id }) => id === "mora");
    const project = (u, v) => ({
      x: site.ox + W.PX_PER_M * (u * Math.cos(site.ang) - v * Math.sin(site.ang)),
      y: site.oy + W.PX_PER_M * (u * Math.sin(site.ang) + v * Math.cos(site.ang)),
    });
    const origin = project(scene.u, scene.v), angle = site.ang + scene.angle * Math.PI / 180;
    const point = (u, v) => ({
      x: origin.x + W.PX_PER_M * (u * Math.cos(angle) - v * Math.sin(angle)),
      y: origin.y + W.PX_PER_M * (u * Math.sin(angle) + v * Math.cos(angle)),
    });
    window.nativitySmoke = { origin, angle, point };
    const { x, y } = point(5, 20);
    await W.ready(x, y, 550, 550);
    for (const [u, v] of deckProbes) {
      const probe = point(u, v);
      if (W.surfaceAt(probe.x, probe.y) !== 1) throw Error(`Terraza fuera del césped en ${u}, ${v}`);
    }
    Game.startExplore({ x, y, weather: "night" });
    Game.setAttract(false);
    Game.state.storyTip = null;
  }, { scene, deckProbes });
  if (mobile) await page.getByRole("button", { name: /estacionar|park and walk/i }).tap();
  else await page.keyboard.press("e");
  await page.waitForFunction(() => Game.state.parkWalk?.phase === "walking"
    && document.querySelector("#game-perspective")?.style.visibility === "visible");
  return { context, page };
}

async function position(page, u, v, north) {
  await page.evaluate(({ u, v, north }) => {
    const { point, angle } = window.nativitySmoke, walk = Game.state.parkWalk;
    const facing = angle + Math.PI / 2 * (north ? -1 : 1);
    Object.assign(walk.actor, point(u, v), { ang: facing });
    Object.assign(walk, { lookYaw: facing, cameraFacing: facing, vx: 0, vy: 0 });
  }, { u, v, north });
}

async function reach(page, target, north) {
  try {
    await page.waitForFunction(({ target, north }) => {
      const { origin, angle } = window.nativitySmoke, { actor } = Game.state.parkWalk;
      const v = ((actor.y - origin.y) * Math.cos(angle) - (actor.x - origin.x) * Math.sin(angle)) / WORLD2D.PX_PER_M;
      return north ? v < target : v > target;
    }, { target, north }, { timeout: 32000 });
  } catch (error) {
    const walk = await page.evaluate(() => {
      const { origin, angle } = window.nativitySmoke;
      const { actor, footHeightM, vx, vy } = Game.state.parkWalk;
      const dx = (actor.x - origin.x) / WORLD2D.PX_PER_M, dy = (actor.y - origin.y) / WORLD2D.PX_PER_M;
      return { u: dx * Math.cos(angle) + dy * Math.sin(angle), v: dy * Math.cos(angle) - dx * Math.sin(angle), footHeightM, vx, vy };
    });
    throw new Error(`No se alcanzó v=${target}: ${JSON.stringify(walk)}`, { cause: error });
  }
  await page.waitForTimeout(230);
  return page.evaluate(() => Game.state.parkWalk.footHeightM);
}

try {
  const desktop = await start(false);
  const pc = desktop.page;
  await position(pc, 0, 17.4, true);
  await pc.keyboard.down("w");
  assert.ok(await reach(pc, 7.8, true) > 0.2, "La rampa de entrada debe elevar al peatón");
  const upperHeight = await reach(pc, -2.55, true);
  assert.ok(upperHeight > 1.75, "La escalera debe llevar a la terraza superior");
  await pc.keyboard.up("w");
  await position(pc, -7, -2.7, false);
  await pc.keyboard.down("w");
  const descending = await reach(pc, 4.6, false);
  await pc.keyboard.up("w");
  assert.ok(descending < upperHeight - 0.78, "La rampa oeste debe bajar hasta la primera terraza");
  await position(pc, 0, -13.3, false);
  await pc.keyboard.down("w");
  await pc.waitForTimeout(900);
  await pc.keyboard.up("w");
  assert.ok(await pc.evaluate(() => Game.state.parkWalk.footHeightM) < 0.2, "La terraza no se puede atravesar por detrás");
  await desktop.context.close();

  const mobile = await start(true);
  const phone = mobile.page;
  await position(phone, 6.65, 4.35, true);
  const rect = await phone.locator(".park-stick").boundingBox();
  const touch = await mobile.context.newCDPSession(phone);
  const x = rect.x + rect.width / 2, y = rect.y + rect.height / 2;
  await touch.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y, id: 1 }] });
  await touch.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x, y: y - rect.height * 0.4, id: 1 }] });
  assert.ok(await reach(phone, -2.55, true) > 1.75, "La rampa este debe funcionar con joystick");
  await touch.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  assert.deepEqual(errors, []);
  console.log("[smoke:nativity] 14 parlantes, acceso, escalera y ambas rampas verificados con teclado y joystick");
} finally {
  await browser.close();
}
