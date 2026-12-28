// Contra Vite, sin la red ni el bucle del juego. La síntesis del mundo debe
// sonar desde el primer gesto y apagarse por completo al volver al menú.
import { chromium } from "playwright";
import assert from "node:assert/strict";

const url = new URL("/sfx-test", process.argv[2] || "http://localhost:8734/");
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM });
try {
  const page = await browser.newPage();
  await page.route(url.href, (route) => route.fulfill({ contentType: "text/html", body: "<title>SFX</title>" }));
  await page.goto(url.href);
  await page.evaluate(async () => { window.sfx = (await import("/src/game/audio.js")).sfx; });
  const requests = [];
  page.on("request", (req) => requests.push(req.url()));
  await page.context().setOffline(true);
  await page.mouse.click(10, 10);
  await page.waitForFunction(() => sfx.ready);
  const result = await page.evaluate(async () => {
    const cues = [], wait = (ms) => new Promise((done) => setTimeout(done, ms));
    sfx.playAt = (cue) => cues.push(cue);
    const S = { drive: 1, roll: 1, air: 0.5, rub: 0, pitch: 0.5, cues: [["ride_clack", 1], ["ride_gate", 1]] };
    const train = { id: "iriria", form: "coaster", level: 1, S };
    sfx.engine(0.6, false, "scooter");
    sfx.isle([{ id: "bosque", kind: "bosque", level: 1, cues: ["isle_yiguirro"] }]);
    sfx.rides([train]);
    sfx.waves(0.35);
    await wait(650);
    const low = sfx.mix;
    sfx.engine(0.6, false, "pickup");
    sfx.rides([{ ...train, S: { ...S, drive: 0, cues: [["ride_release", 1], ["ride_hiss", 1]] } }]);
    sfx.waves(0.95);
    await wait(650);
    const high = sfx.mix;
    sfx.quiet();
    await wait(350);
    return { low, high, cues, silent: sfx.mix };
  });
  const { low, high, cues, silent } = result;
  assert.deepEqual(requests, []);
  assert.ok(low.engine > 0.004 && high.engine > 0.004 && low.isleBed > 0.001);
  assert.ok(low.rides[0].motor > 0.001 && high.rides[0].motor < 0.001);
  assert.ok(high.rides[0].air > 0.001 && high.rides[0].roll > 0.001);
  assert.ok(low.swell > 0 && low.foam > 0 && high.swell > low.swell && high.foam / low.foam > high.swell / low.swell);
  assert.deepEqual(cues, ["isle_yiguirro", "ride_clack", "ride_gate", "ride_release", "ride_hiss"]);
  assert.ok(silent.foam + silent.swell + silent.engine + silent.isleBed + silent.rides[0].roll < 0.001);
  console.log("SFX OK", { cues, foam: [low.foam, high.foam] });
} finally {
  await browser.close();
}
