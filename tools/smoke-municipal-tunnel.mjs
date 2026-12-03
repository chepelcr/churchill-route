import assert from "node:assert/strict";
import { chromium } from "playwright";

const dev = process.argv[2] || "http://127.0.0.1:8752/";
const production = process.argv[3];
const browser = await chromium.launch({ args: ["--enable-unsafe-swiftshader"] });
const page = await browser.newPage({ viewport: { width: 1120, height: 700 } });
const errors = [];
page.on("pageerror", error => errors.push(error.message));
page.on("console", event => {
  if (event.type() === "error" && event.text().includes("cámara de grabación")) errors.push(event.text());
});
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
  await page.goto(new URL("?capture3d", dev).href);
  await page.waitForFunction(() => window.Game && window.WORLD2D);
  const shot = async (eye, aim) => {
    await page.evaluate(async ({ eye, aim }) => {
      await WORLD2D.ready(aim[0], aim[1]);
      window.Game.setAttract(false);
      window.Game.startExplore({ x: aim[0], y: aim[1], weather: "sunny" });
      window.Game.state.paused = true;
      window.Game.setCaptureView({ eye, aim });
    }, { eye, aim });
    await page.waitForFunction(() => document.querySelector("#game-canvas")?.style.opacity === "0");
  };
  await shot([29275, 18980, 4], [29405, 18823, 6]);
  await shot([28795, 18540, 3], [28820, 18488, 3]);
  await shot([24135, 19218, 28], [23964, 19173, 0]);
  await page.evaluate(() => window.Game.setCaptureView(null));
  await page.waitForFunction(() => document.querySelector("#game-perspective")?.style.visibility === "hidden");

  if (production) {
    await page.goto(new URL("?capture3d", production).href);
    await page.waitForFunction(() => !!window.Game);
    assert.ok(await page.evaluate(() => !("setCaptureView" in Game) && !document.querySelector("#game-perspective")),
      "capture controls must be absent from production even with the query");
  }
  assert.deepEqual(errors, []);
  console.log("[túnel] 2D público, rampas y paso en ambos sentidos, grabación local en tres sitios");
} finally {
  await browser.close();
}
