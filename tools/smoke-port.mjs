// Perfil nuevo y controles reales. Situar al avatar al pie y en el último
// tramo del caracol para comprobar las dos cotas en la misma planta.
import { onStair, FLOOR_M } from "./lib/faro.mjs";
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { skipNativity } from "./lib/onboarded.mjs";

const url = new URL(process.argv[2] || "http://127.0.0.1:8799/");
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM, args: ["--enable-unsafe-swiftshader"] });
const page = await browser.newPage({ viewport: { width: 802, height: 360 }, hasTouch: true, isMobile: true,
  serviceWorkers: "block", locale: "es-CR" });
const errors = [];
page.on("pageerror", e => { console.error(e); errors.push(e.message); });
page.setDefaultTimeout(180000);
const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem("churchill_progress_v1")));
// la hoja que va en el aire lleva una copia de la página: se cuenta cuando ya cayó
const tap = async selector => {
  await page.locator(selector).first().tap();
  await page.locator(".port-flip").waitFor({ state: "detached" });
};
const show = selector => page.locator(selector).first().waitFor({ state: "visible" });
const shot = async name => {
  console.log(name);
  if (process.env.PORT_SHOTS) await page.screenshot({ path: process.env.PORT_SHOTS + "/" + name + ".png" });
};
try {
  await skipNativity(page);
  if (process.env.PORT_LOW) await page.addInitScript(() => {
    if (!localStorage.getItem("churchill_tuning_v1")) localStorage.setItem("churchill_tuning_v1", '{"resolution":"baja"}');
  });
  await page.route("**/*", r => new URL(r.request().url()).origin === url.origin ? r.continue() : r.abort());
  await page.goto(url.href);
  await show(".intro-host .avatar-head");
  assert.match(await page.locator(".intro-host").innerText(), /Piri/i);
  await tap(".intro-page .btn.secondary");
  await page.locator(".profile-name-input:not(.profile-age-input)").fill("Mar");
  await tap(".profile-main .btn.gold");
  await tap(".avatar-foot .btn.gold");
  await show('.port-talk[data-step="hello"]');
  await page.locator(".arrival").waitFor({ state: "hidden" });
  assert.match(await page.locator(".port-talk").innerText(), /Mar/i);
  assert.equal(await page.locator(".drive-tuning").count(), 0);
  assert.ok(await page.evaluate(() => {
    const s = window.Game.state;
    return s.parkWalk.place === "faro" && s.parkWalk.host.id === "piri" && !s.attract && !s.tutorial && s.player.name === "Mar";
  }));
  await shot("welcome");
  await tap(".port-talk .btn.gold");
  await show(".park-walk-controls");
  assert.equal(await page.locator(".port-goal, .port-notice, .port-book").count(), 0);
  const before = await page.evaluate(() => ({ coins: Game.state.progress.coins }));
  console.log("walking");
  await onStair(page, .01);
  await page.waitForFunction(() => Game.state.progress.port.entries.faro?.status === "in_progress");
  assert.equal((await saved()).port.xp, 0);
  assert.equal(await page.locator(".port-book").count(), 0);
  console.log("stairs");
  await onStair(page, FLOOR_M - .7);
  await page.keyboard.down("w");
  await show('.port-book[data-award="true"]');
  await page.keyboard.up("w");
  await page.waitForFunction(() => Game.state.paused);
  assert.ok(await page.evaluate(height => {
    const W = WORLD2D, f = W.landmarkById("faro");
    return Math.abs(Game.state.parkWalk.towerZ - W.groundZAt(f.x, f.y) - height) < .001;
  }, FLOOR_M));
  await show(".port-memory img");
  const reveal = await page.locator(".port-memory img").evaluate(async img => {
    const anim = img.getAnimations().find(a => a.animationName === "port-develop");
    if (!anim) return false;
    const frames = anim.effect.getKeyframes();
    await anim.finished;
    return frames[0].opacity === "0" && frames.at(-1).opacity === "1" && img.naturalWidth > 0;
  });
  assert.ok(reveal);
  await shot("stamp");
  const after = await saved();
  assert.equal(after.port.xp, 50);
  assert.equal(after.coins, before.coins + 20);
  assert.equal(after.port.entries.faro.status, "rewarded");
  assert.equal(await page.locator(".port-print.fresh").count(), 1);
  assert.doesNotMatch(await page.locator(".port-book").innerHTML(), /Balneario|Iglesia del Carmen|Catedral/i);
  assert.equal(after.port.intro, "drive");
  await tap(".port-book .port-close");
  await show('.port-talk[data-step="drive"]');
  assert.ok(await page.evaluate(() => {
    const { parkWalk: walk, paused } = Game.state;
    return !paused && walk.host.id === "piri" && Math.abs(walk.host.z - walk.towerZ) < .001;
  }));
  await shot("piri");
  await tap(".port-talk .btn.gold");
  await show(".drive-tuning");
  assert.equal(await page.locator(".drive-setup input[type=range]").count(), 2);
  assert.equal(await page.locator(".drive-setup .btn").count(), 1);
  await shot("tuning");
  await tap(".drive-setup .btn.gold");
  const finishLesson = async () => {
    await page.waitForFunction(() => Game.state.tutorial?.step === 0 && Game.state.stage?.id === "s1");
    assert.equal(await page.evaluate(() => Game.state.timeLeft), null, "mientras aprende no corre el reloj");
    // Adelantar el recorrido. El cierre de la lección, el reloj, la entrega final, el guardado y la salida son reales.
    await page.evaluate(() => {
      const s = Game.state, t = s.tutorial;
      s.stageDeliveries = 1; t.step = t.total - 1; t.doneT = 4;
    });
    await page.waitForFunction(() => !Game.state.tutorial && Game.state.timeLeft > 100);
    await page.evaluate(() => {
      const s = Game.state, { x, y } = s.p;
      s.stageDeliveries = 2; s.carrying = { kioskId: "kios_faro", product: "churchill", customer: { name: "Mar", x, y }, melt: 0, total: 60 };
    });
    await show(".continue-driving");
    await show(".return-plaza");
    assert.match(await page.locator(".page-card").innerText(), /Felicidades, Mar/i);
    assert.match(await page.locator(".page-card").innerText(), /MISIÓN 1/i);
    assert.ok((await saved()).clearedStages.includes("s1"));
    assert.equal((await saved()).port.intro, "done");
  };
  await finishLesson();
  await shot("finish");
  const taught = await saved();   // la misión paga su entrega y deja su secreto
  assert.ok(taught.coins > after.coins);
  const vehicle = await page.evaluate(() => Game.state.vehicleKey);
  const stop = await page.evaluate(() => [Game.state.p.x, Game.state.p.y]);
  await tap(".continue-driving");
  await show(".hud-btn");
  assert.equal(await page.evaluate(() => Game.state.mode), "explore");
  assert.equal(await page.evaluate(() => Game.state.vehicleKey), vehicle);
  assert.ok(await page.evaluate(([x, y]) => Math.hypot(Game.state.p.x - x, Game.state.p.y - y) < 10, stop));
  assert.ok(await page.evaluate(() => !Game.state.tutorial && !Game.state.parkWalk && !Game.state.paused));
  await tap('.hud-btn[aria-label="PAUSA"]');
  await show(".pause-page .port-cover");
  await tap(".pause-page .port-see");
  await show(".port-folio");
  assert.match(await page.locator(".port-folio").innerText(), /página 1/i);
  await shot("passport");
  assert.equal(await page.locator(".port-print").count(), 1);
  assert.equal(await page.locator(".port-print.fresh").count(), 0);
  await tap(".port-return");
  await tap(".port-library");
  await show(".library-page.port-wide");
  assert.ok(await page.evaluate(() => Game.state.paused));
  await tap(".library-page .page-head > button");
  await show(".pause-page");
  await page.evaluate(() => history.replaceState(null, "", "#inicio"));
  await page.reload();
  await show(".title-page");
  await shot("title");
  const restored = await saved();
  assert.equal(restored.coins, taught.coins);
  assert.deepEqual(restored.port.entries, taught.port.entries);
  await tap(".title-tools .port-tool");
  await tap(".port-see");
  await show(".port-memory img");
  assert.equal(await page.locator(".port-memory img").evaluate(img => img.getAnimations().length), 0);
  await tap(".port-return");
  assert.doesNotMatch(await page.locator(".profile-page").innerText(), /volver a la bienvenida/i);
  await tap(".profile-menu .btn:last-child");
  await tap('.title-tools button[aria-label="Tutorial de bienvenida"]');
  await show('.port-talk[data-step="hello"]');
  assert.ok(await page.evaluate(() => Game.state.parkWalk.revisit && !Game.state.tutorial));
  await tap(".port-talk .btn.gold");
  await show(".park-walk-controls");
  console.log("replay");
  await onStair(page, FLOOR_M);
  await show('.port-talk[data-step="drive"]');
  assert.equal(await page.locator(".port-book").count(), 0);
  const replayed = await saved();
  assert.equal(replayed.coins, restored.coins);
  assert.deepEqual(replayed.port, restored.port);
  await tap(".port-talk .btn.gold");
  await tap(".drive-setup .btn.gold");
  await finishLesson();
  await tap(".return-plaza");
  await show(".park-walk-controls");
  const position = await page.evaluate(() => {
    const w = Game.state.parkWalk;
    return [w.actor.x, w.actor.y];
  });
  await page.keyboard.down("w");
  await page.waitForFunction(([x, y]) => {
    const w = Game.state.parkWalk;
    return !Game.state.paused && w.place === "faro" && Math.hypot(w.actor.x - x, w.actor.y - y) > 1;
  }, position);
  await page.keyboard.up("w");
  await shot("plaza");
  await page.evaluate(() => history.replaceState(null, "", location.pathname + location.search));
  await page.reload();
  // con el sello del Faro la bienvenida ya no sale: el juego abre en la portada (`App.jsx → pastEntry`)
  await show(".title-page");
  assert.equal(await page.locator(".port-talk, .arrival, .drive-tuning").count(), 0);
  assert.deepEqual(errors, []);
  console.log("OK · invitado, Piri, foto, sello, conducción, ambas salidas, movimiento y regreso");
} catch (error) {
  console.log(await page.evaluate(() => [document.body.dataset.gameScreen, document.body.innerText.slice(0,400)]).catch(() => null));
  await shot("error").catch(() => {});
  throw error;
} finally {
  await browser.close();
}
