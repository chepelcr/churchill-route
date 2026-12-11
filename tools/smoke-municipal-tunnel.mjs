import assert from "node:assert/strict";
import { chromium } from "playwright";
import { onboard } from "./lib/onboarded.mjs";

const dev = process.argv[2] || "http://127.0.0.1:8752/";
const production = process.argv[3];
const browser = await chromium.launch({ args: ["--enable-unsafe-swiftshader"] });
const page = await browser.newPage({ viewport: { width: 1120, height: 700 } });
const errors = [];
page.on("pageerror", error => errors.push(error.message));
page.on("console", event => {
  if (event.type() === "error" && /^(THREE\.|No se pudo iniciar la cámara de grabación)/.test(event.text())) {
    errors.push(event.text());
  }
});
await onboard(page); // la intro y la bienvenida, hechas (tools/lib/onboarded.mjs)
await page.addInitScript(() => localStorage.setItem("churchill_intro_seen_v1", "1"));
try {
  await page.goto(dev);
  await page.waitForFunction(() => window.Game && window.WORLD2D);
  const runs = await page.evaluate(async () => {
    const { keys } = await import("/src/game/input.js");
    const { update } = await import("/src/game/physics.js");
    const { traffic, parked } = await import("/src/game/state.js");
    const { tunnelAt, tunnelLength, tunnelPoints, tunnelSection, tunnelSpec } = await import("/src/game/municipalTunnel.js");
    await WORLD2D.ready(...tunnelPoints[0]);
    const { state, VEHICLES } = Game;
    const runs = [];
    const mouthSurfaces = [1, -1].map(dir => {
      const p = tunnelSection(dir > 0 ? 0 : tunnelLength);
      return [-4.5, 4.5].map(d => WORLD2D.surfaceAt(p.x + p.ny * d * dir, p.y - p.nx * d * dir));
    });
    for (const [key, vehicle] of Object.entries(VEHICLES).filter(([, v]) => v.medium === "land")) {
      for (const direction of [1, -1]) {
        const start = direction > 0 ? 0 : tunnelLength;
        const at = tunnelSection(start);
        const heading = Math.atan2(-at.nx, at.ny) + (direction > 0 ? 0 : Math.PI);
        Game.setAttract(false);
        Game.startExplore({ x: at.x - Math.cos(heading) * 16, y: at.y - Math.sin(heading) * 16, angle: heading, weather: "sunny" });
        Object.assign(state, { running: false, veh: vehicle, vehicleKey: key, barriers: [], grade: 0 });
        let deepest = 0, entered = false, reached = false, exitTurn = false, track = start;
        for (let frame = 0; frame < 1900; frame++) {
          traffic.length = parked.length = 0;
          const p = state.p;
          const t = tunnelAt(p.x, p.y);
          if (t) track = t.s;
          const target = tunnelSection(track + direction * 10);
          if (entered && (direction === 1 ? track > tunnelLength - 2 : track < 2)) exitTurn = true;
          const [ex, ey] = direction === 1 ? tunnelPoints.at(-1) : tunnelPoints[0];
          const onStreet = exitTurn && (direction === 1 ? p.y > ey + 9 : p.x < ex - 9);
          const tx = exitTurn ? ex + (direction === 1 ? (onStreet ? 45 : 0) : -11) : target.x;
          const ty = exitTurn ? ey + (direction === 1 ? 11 : (onStreet ? -45 : 0)) : target.y;
          const aim = Math.atan2(ty - p.y, tx - p.x);
          const error = Math.atan2(Math.sin(aim - p.a), Math.cos(aim - p.a));
          keys.w = p.speed < 25;
          keys.a = error < -0.04;
          keys.d = error > 0.04;
          update(1 / 60);
          if (state.inMunicipalTunnel) {
            entered = true;
            deepest = Math.max(deepest, WORLD2D.groundZAt(state.p.x, state.p.y) - state.zM);
          } else if (exitTurn && WORLD2D.surfaceAt(p.x, p.y) === 3) {
            reached = true;
            break;
          }
        }
        runs.push({ key, direction, reached, deepest: +deepest.toFixed(2), track: Math.round(track), x: Math.round(state.p.x), y: Math.round(state.p.y) });
      }
    }
    keys.w = keys.a = keys.d = false;
    return { runs, mouthSurfaces, clearance: tunnelSpec.insideHeightM, publicCanvas: !document.querySelector("#game-perspective") };
  });
  console.log(runs.runs);
  assert.deepEqual(runs.mouthSurfaces, [[3, 6], [3, 6]], "both ramps must start directly at the road-facing sidewalk edge");
  assert.ok(runs.publicCanvas, "the tunnel must play on Canvas without loading WebGL");
  assert.ok(runs.runs.every(r => r.reached && r.deepest >= 4), "every land vehicle must traverse both ways");
  const assertCaptureOff = async (tab) => {
    await tab.waitForFunction(() => window.Game && document.querySelector("#game-canvas"));
    assert.ok(await tab.evaluate(() => !("setCaptureView" in Game) && !document.querySelector("#game-perspective")),
      "regular play must start in 2D without capture controls");
  };
  const assertCaptureOn = async (url) => {
    await page.goto(new URL("?capture3d", url).href);
    await page.waitForFunction(() => window.Game && window.WORLD2D);
    const driver = await page.evaluate(async () => {
      const x = 28820, y = 18488;
      await WORLD2D.ready(x, y);
      window.Game.setAttract(false);
      window.Game.startExplore({ x, y, weather: "sunny" });
      window.Game.state.paused = true;
      return window.Game.setCaptureView("driver");
    });
    assert.equal(driver, true);
    await page.waitForFunction(() => document.querySelector("#game-canvas")?.style.opacity === "0");
    for (const [eye, aim] of [
      [[29275, 18980, 4], [29405, 18823, 6]],
      [[28795, 18540, 3], [28820, 18488, 3]],
      [[24135, 19218, 28], [23964, 19173, 0]],
    ]) {
      await page.evaluate(async ({ eye, aim }) => {
        await WORLD2D.ready(aim[0], aim[1]);
        window.Game.setAttract(false);
        window.Game.startExplore({ x: aim[0], y: aim[1], weather: "sunny" });
        window.Game.state.paused = true;
        if (!window.Game.setCaptureView({ eye, aim, blend: 0 })) throw new Error("capture view rejected");
      }, { eye, aim });
      await page.waitForFunction(() => document.querySelector("#game-perspective")?.style.visibility === "hidden");
      await page.evaluate(({ eye, aim }) => window.Game.setCaptureView({ eye, aim, blend: 1 }), { eye, aim });
      await page.waitForFunction(() => document.querySelector("#game-canvas")?.style.opacity === "0");
    }
    await page.evaluate(() => window.Game.setCaptureView(null));
    await page.waitForFunction(() => document.querySelector("#game-perspective")?.style.visibility === "hidden"
      && document.querySelector("#game-canvas")?.style.opacity === "1");
  };
  await assertCaptureOff(page);
  await assertCaptureOn(dev);
  if (production) {
    await page.goto(production);
    await assertCaptureOff(page);
    await assertCaptureOn(production);
    const native = await browser.newPage();
    await native.addInitScript(() => { window.Capacitor = { isNativePlatform: () => true }; });
    await native.goto(new URL("?capture3d", production).href);
    await assertCaptureOff(native);
    await native.close();
  }
  assert.deepEqual(errors, []);
  console.log("[túnel] 2D por defecto, rampas en ambos sentidos y captura opcional en tres sitios");
} finally {
  await browser.close();
}
