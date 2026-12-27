// Contra Vite. Medir las ganancias de Web Audio sin que el bucle del juego
// modifique los controles durante la prueba de carga y de respaldo.
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { statSync } from "node:fs";

const url = new URL("/sfx-test", process.argv[2] || "http://localhost:8734/");
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM });
try {
  for (const missing of [[], ["cadena", "aire", "isla", "moto"], ["rieles"]]) {
    const page = await browser.newPage();
    await page.route(url.href, (route) => route.fulfill({ contentType: "text/html", body: "<title>SFX</title>" }));
    await page.goto(url.href);
    await page.evaluate(async () => { window.sfx = (await import("/src/game/audio.js")).sfx; });
    const requests = [];
    page.on("request", (req) => requests.push(req.url()));
    await page.context().setOffline(true);
    await page.mouse.click(10, 10);
    await page.waitForFunction(() => sfx.ready);
    // Rechazar sólo la decodificación de las muestras indicadas.
    const sizes = missing.map((name) => statSync(new URL("../src/audio/sfx/" + name + ".mp3", import.meta.url)).size);
    const result = await page.evaluate(async ({ missing, sizes }) => {
      const decode = AudioContext.prototype.decodeAudioData;
      AudioContext.prototype.decodeAudioData = function (data) {
        if (sizes.includes(data.byteLength)) return Promise.reject(new Error("Sin códec"));
        return decode.call(this, data);
      };
      const cues = [], wait = (ms) => new Promise((done) => setTimeout(done, ms));
      sfx.playAt = (cue) => cues.push(cue);
      const start = AudioBufferSourceNode.prototype.start;
      let releases = 0;
      AudioBufferSourceNode.prototype.start = function (...args) {
        if (!this.loop) releases++;
        return start.apply(this, args);
      };
      const S = { drive: 1, roll: 1, air: 0.5, rub: 0, pitch: 0.5, cues: [] };
      const train = { id: "iriria", form: "coaster", level: 1, S };
      const forest = { id: "bosque", kind: "bosque", level: 1, cues: [] };
      const play = () => {
        sfx.engine(0.6, false, "scooter");
        sfx.isle([forest], 1);
        sfx.rides([train]);
      };
      const levels = () => {
        const mix = sfx.mix, ride = mix.rides.find((r) => r.id === train.id);
        return { moto: mix.engine, isla: mix.isleBed, cadena: ride.motor, rieles: ride.roll };
      };
      play();
      await wait(400);
      const before = levels();
      for (let i = 0; i < 100; i++) {
        play();
        if (sfx.mix.samples.length === 4 - missing.filter((k) => k !== "aire").length) break;
        await wait(50);
      }
      await wait(500);
      const after = levels(), wind = sfx.mix.rides[0].air;
      forest.cues = ["isle_yiguirro"];
      S.cues = [["ride_clack", 1], ["ride_gate", 1]];
      play();
      for (const cue of ["ride_release", "ride_hiss"]) {
        Object.assign(S, { drive: 0, release: true, cues: [[cue, 1]] });
        sfx.rides([train]);
      }
      S.release = false;
      sfx.rides([train]); // freno independiente de la cadena
      for (let i = 0; i < 100; i++) {
        sfx.waves(0.8);
        sfx.engine(0.6, false, "pickup");
        if (["olas", "carro"].every((key) => sfx.mix.samples.includes(key))) break;
        await wait(50);
      }
      return { before, after, wind, cues, releases, samples: sfx.mix.samples };
    }, { missing, sizes });
    assert.deepEqual(requests, []);
    for (const name of ["olas", "carro"]) assert.ok(result.samples.includes(name), name);
    for (const key in result.before) {
      assert.ok(result.before[key] > 0.001, key + " sin respaldo durante la carga");
      assert.equal(result.after[key] > 0.0001, missing.includes(key), key + " " + JSON.stringify(result));
    }
    const expected = ["isle_yiguirro", "ride_gate", "ride_hiss"];
    if (missing.includes("cadena")) expected.push("ride_clack");
    if (missing.includes("aire")) expected.push("ride_release", "ride_hiss");
    assert.deepEqual(result.cues.sort(), expected.sort());
    assert.equal(result.releases, missing.includes("aire") ? 0 : 2);
    assert.ok(result.wind > 0.01);
    console.log("SFX OK", { missing, gains: result.after });
    await page.close();
  }
} finally {
  await browser.close();
}
