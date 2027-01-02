// LA MÚSICA DE LA ORQUESTA, en el juego de verdad: cada emisora de canciones baja su grabación, suena grabada y avanza; al cambiar de emisora
// la otra se calla y suelta lo suyo; en pausa no se pierde el lugar. Y los parlantes del Faro, en Año Nuevo, con la cimarrona.
// Contra `vite preview`:   node tools/smoke-music.mjs [url]
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { onboard } from "./lib/onboarded.mjs";

const url = process.argv[2] || "http://localhost:8799/";
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM, args: ["--enable-unsafe-swiftshader", "--autoplay-policy=no-user-gesture-required"] });
try {
  const page = await browser.newPage({ viewport: { width: 740, height: 340 }, locale: "es-CR" }), errors = [], files = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("response", (r) => { if (r.url().endsWith(".ogg")) files.push([r.url().split("/").pop(), r.status()]); });
  await onboard(page);
  const day = new Date("2027-01-02T20:00:00-06:00");      // la fiesta de la feria va hasta Reyes, y el juego le cree a la fecha del servidor
  await page.clock.setSystemTime(day);
  await page.route((u) => u.searchParams.has("villa-hora"), (route) => route.fulfill({ status: 200, headers: { date: day.toUTCString() } }));
  await page.goto(`${url}#inicio`);
  await page.locator("[data-mode=city]").click({ timeout: 40000 });
  await page.waitForFunction(() => document.body.dataset.gameScreen === "playing" && Game.state.story && !Game.state.arriving, null, { timeout: 60000 });
  const levels = () => page.evaluate(() => Game.sfx.mix);
  // Historia empieza a pie en el Faro: ahí tocan los parlantes de la playa
  await page.waitForFunction(() => Game.sfx.mix.beachSong, null, { timeout: 30000 });
  console.log(`  el Faro: ${(await levels()).beachSong}`);
  const drive = (x, y) => page.evaluate(async ([x, y]) => { Game.startExplore({ vehicleKey: Game.state.vehicleKey, x, y, angle: 0, story: true, weather: "sunny" }); await WORLD2D.ready(x, y, 1600, 1000); }, [x, y]);
  await drive(...await page.evaluate(() => WORLD2D.landmarkById(WORLD2D.STAGES[0].kiosks[0]).spawn));
  const stations = await page.evaluate(() => Game.sfx.stations.filter((s) => ["tropical", "marimba", "cimarrona", "fiesta"].includes(s)));
  assert.equal(stations.length, 4);
  for (const id of stations) {
    await page.evaluate((s) => Game.sfx.setStation(s), id);
    await page.waitForFunction(() => { const l = Game.sfx.mix; return l.radioRecorded && l.radio > 0.2; }, null, { timeout: 30000 });
    const l = await levels();
    console.log(`  ${id}: ${l.radioSong} a ${l.radio.toFixed(2)}`);
  }
  // la del Faro cuenta: si la cimarrona abre con «El Año Viejo», ya está abajo
  assert.ok(files.length >= 4 && files.every(([, s]) => s === 200 || s === 206), JSON.stringify(files));
  await page.evaluate(() => Game.sfx.setStation("retro"));
  await page.waitForFunction(() => { const l = Game.sfx.mix; return l.radioSong === null && l.radio > 0.1; }, null, { timeout: 15000 });      // las de sintetizador siguen ahí
  // y la orquesta en la tarima de la feria, al pie de ella
  await page.evaluate(() => Game.sfx.setStation("off"));
  await drive(...await page.evaluate(() => { const d = WORLD2D.ATTRACTIONS.find((a) => a.kind === "dj"); return [d.x + Math.cos(d.ang) * d.r * 1.8, d.y + Math.sin(d.ang) * d.r * 1.8]; }));
  await page.waitForFunction(() => Game.sfx.mix.djRecorded && Game.sfx.mix.dj > 0.1, null, { timeout: 30000 });
  console.log(`  la tarima: ${(await levels()).djSong}`);
  // y pegado a ella toca la orquesta, no los parlantes: la mesa en vivo arranca en el build de verdad
  await drive(...await page.evaluate(() => { const d = WORLD2D.ATTRACTIONS.find((a) => a.kind === "dj"); return [d.x + Math.cos(d.ang) * d.r * 1.15, d.y + Math.sin(d.ang) * d.r * 1.15]; }));
  await page.waitForFunction(() => Game.sfx.mix.djNear > 0.3, null, { timeout: 30000 });
  const near = await levels(); assert.ok(near.djNear > near.dj, `${near.djNear} contra ${near.dj}`);
  console.log(`  de cerca: la orquesta a ${near.djNear.toFixed(2)}, los parlantes a ${near.dj.toFixed(2)}`);
  assert.deepEqual(errors, []);
  console.log("la orquesta suena en la radio: bien");
} finally { await browser.close(); }
