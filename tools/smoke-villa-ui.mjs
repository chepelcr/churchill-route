// Vite con VITE_SEASONS_API_URL y el catálogo v4 local. El álbum queda en un contexto temporal.
import { mkdir } from "node:fs/promises";
import assert from "node:assert/strict";
import { chromium } from "playwright";

const base = process.argv[2] || "http://127.0.0.1:8787/";
const dir = process.argv[3] || "logs/villa";
await mkdir(dir, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_CHROMIUM,
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const page = await browser.newPage({
    viewport: { width: 844, height: 440 }, isMobile: true, hasTouch: true, serviceWorkers: "block",
  });
  page.setDefaultTimeout(120000);
  const errors = [];
  page.on("pageerror", e => { errors.push(e.message); console.error(e.message); });
  page.on("console", m => {
    if (m.type() === "error" && /THREE.WebGLProgram|Shader Error/.test(m.text())) errors.push(m.text());
  });
  await page.addInitScript(() => localStorage.setItem("churchill_lang_v1","es"));
  await page.route("**/v1/seasons/active*", route => route.fulfill({
    path: "tests/fixtures/villa-mora-v4.json", contentType: "application/json",
  }));
  await page.goto(new URL("?editorPlay=1&x=28804&y=18471&render=2d", base).href);
  await page.waitForFunction(() => window.Game?.state.running);
  await page.evaluate(async () => {
    const { villa, offset } = await import("/src/content/seasons.js");
    window.testPack = villa;
    window.gate = offset;
  });
  await page.waitForFunction(() => window.testPack()?.nativity);
  await page.evaluate(async () => {
    const { x,y } = window.gate(window.testPack().nativity, 5, 20);
    await WORLD2D.ready(x,y,550,550);
    Game.startExplore({ x,y,weather: "night" });
    Game.setAttract(false);
    Game.state.storyTip = null;
  });
  await page.waitForFunction(() => Game.parkWalkAvailable());
  await page.getByRole("button", { name: /bajarte/i }).tap();
  await page.waitForFunction(() => Game.state.parkWalk?.phase === "walking" &&
    document.querySelector("#game-perspective")?.style.visibility === "visible");
  await page.evaluate(async () => {
    const { economy } = await import("/src/game/economy.js");
    const { band } = await import("/src/avatar/holiday.js");
    Game.state.player.avatar = { ...(await import("/src/avatar/index.js")).DEFAULT_AVATAR };
    Game.state.progress.coins = 800;
    if (!economy.buyHoliday("uniform") || !economy.saveGear(band)) throw Error("uniform");
  });
  const move = (kind,u,v) => page.evaluate(async ({kind,u,v}) => {
    const item = window.testPack().fixtures.find(p => p.kind === kind);
    const { x,y } = window.gate(item,u,v), facing = item.angle - Math.PI/2;
    const walk = Game.state.parkWalk;
    await WORLD2D.ready(x,y,550,550);
    Object.assign(walk.actor,{ x,y,ang:facing });
    Object.assign(walk,{ cameraPitch:0, lookPitch:0, cam:null, cameraFacing:facing, lookYaw:facing, vx:0, vy:0, footHeightM:0 });
  }, {kind,u,v});
  async function shot(name) {
    await page.evaluate(() => new Promise(ok => requestAnimationFrame(() => requestAnimationFrame(() => ok()))));
    await page.screenshot({ path: dir + "/" + name + ".png" });
    console.log(name);
  }
  const click = name => page.getByRole("button",{ name, exact:true }).first().tap();
  const snap = async () => {
    await click("Tomar foto");
    await page.waitForFunction(() => Game.state.parkWalk.photo?.status === "saved");
  };
  await move("villa-bell",-1.4,2.3);
  await page.locator(".villa-palette").waitFor();
  await shot("campana");
  await click("Cámara");
  await snap();
  await click("Retrato");
  await click("Centrar cámara");
  await shot("retrato");
  await snap();
  await page.keyboard.press("Escape");
  await page.waitForFunction(() => !Game.state.parkWalk.photo && !Game.state.paused);
  await move("lantern-workshop",0,7.6);
  await click("Cámara");
  await shot("taller");
  await page.keyboard.press("Escape");
  await move("lantern-workshop",0,2.36);
  await click("Taller de faroles");
  await click("Comprar farol · 150 Churchillmonedas");
  await page.getByLabel("Nombre del farol").fill("Brisa del Puerto");
  await click("Golfo");
  await page.locator(".villa-kit").evaluate(el => el.scrollIntoView({ block:"center" }));
  await shot("farol");
  await click("Guardar y llevar");
  await click("Fotos");
  await page.locator(".villa-print").first().waitFor();
  assert.equal(await page.locator(".villa-print").count(), 2);
  await page.locator(".villa-print").first().tap();
  await shot("biblioteca");
  await page.evaluate(async () => {
    const { listPhotos } = await import("/src/game/photos.js");
    const photos = await listPhotos();
    if (!photos[1].subject || photos[0].subject || photos.some(p => p.blob.size < 1000)) throw Error("photos");
    if (Game.state.progress.holiday.active !== 1) throw Error("kit");
  });
  await page.keyboard.press("Escape");
  await move("villa-bell",-1.4,2.3);
  await click("Tocar la campana");
  for (const [name,t] of [["parque",6.2],["arbol",10.52]]) {
    await page.evaluate(t => {
      const { parkWalk, villaClock, progress } = Game.state;
      if (parkWalk.lights.color !== progress.holiday.lanterns[0].color) throw Error("light color");
      parkWalk.lights.start = villaClock - t;
    }, t);
    await shot(name);
  }
  assert.deepEqual(errors, []);
  console.log("Villa UI OK");
} finally {
  await browser.close();
}
