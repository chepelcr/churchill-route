// Guía del tutorial de manejo. Saltamos la subida al faro y las maniobras
// iniciales para probar el HUD y el ciclo real de recogida, pérdida y entrega.
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { onboard } from "./lib/onboarded.mjs";

const url = new URL(process.argv[2] || "http://127.0.0.1:8799/");
url.searchParams.set("editorPlay", "1");
url.searchParams.set("render", "2d");
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM });
const page = await browser.newPage({ isMobile: true, hasTouch: true, viewport: { width: 802, height: 360 },
  serviceWorkers: "block", locale: "es-CR" });
const errors = [];
page.on("pageerror", e => errors.push(e.message));
page.setDefaultTimeout(60000);
const shot = async name => {
  if (process.env.PORT_SHOTS) await page.screenshot({ path: process.env.PORT_SHOTS + "/" + name + ".png" });
};
const wait = sel => page.locator(sel).first().waitFor({ state: "visible" });
try {
  await onboard(page);
  await page.route("**/*", r => new URL(r.request().url()).origin === url.origin ? r.continue() : r.abort());
  await page.goto(url.href);
  await wait(".hud-top");
  await page.evaluate(() => Game.startStage(0, undefined, { story: true, lesson: true }));
  await wait(".tut-guide .avatar-head");
  assert.match(await page.locator(".tut-panel").innerText(), /Piri/i);
  await shot("steer");
  const tap = selector => page.locator(selector).first().tap();
  const help = process.env.PORT_HELP || "delivery";
  const selectControl = async (index, control, offer = false) => {
    await tap('.hud-btn[aria-label="PAUSA"]');
    await page.waitForFunction(() => Game.state.paused);
    const snapshot = () => page.evaluate(() => {
      const { p, carrying, tutorial, paused, mode } = Game.state;
      return { x: p.x, y: p.y, step: tutorial.step, paused, mode, melt: carrying?.melt, client: carrying?.customer };
    });
    const before = await snapshot();
    await tap(".pause-page .profile-menu .btn:nth-child(2)");
    await tap("#settings-tab-graphics");
    assert.equal(await page.locator('#settings-panel input[min="60"]').count(), 0);
    await tap("#settings-tab-game");
    const zoom = page.locator('#settings-panel input[min="60"]');
    if (control === "touch") {
      await zoom.focus();
      await page.keyboard.press("End");
      await shot("settings");
    }
    assert.equal(await zoom.inputValue(), "140");
    assert.ok(await page.locator("#settings-panel .set-row").evaluateAll(rows =>
      rows.every((row, i) => getComputedStyle(row).backgroundColor === "rgba(0, 0, 0, 0)"
        && getComputedStyle(row).borderTopWidth === "0px"
        && (!i || row.getBoundingClientRect().top - rows[i-1].getBoundingClientRect().bottom >= 9))));
    await tap('[aria-labelledby="touch-drive-label"] button:nth-child(' + index + ')');
    await tap(".settings-page .page-head > button");
    assert.equal(await page.locator(".finger-help").count(), 0);
    await tap(".pause-actions .btn.gold");
    if (offer) {
      await wait('.finger-help[data-part="offer"]');
      assert.match(await page.locator(".finger-help").innerText(), /Piri.*dedo/is);
      assert.equal((await page.locator(".finger-help").innerText()).includes("pedido"), before.melt != null);
      await shot("offer");
      assert.deepEqual(await snapshot(), before);
      if (help === "skip") await tap(".finger-help .btn.secondary");
      else {
        await tap(".finger-help .btn.gold");
        await wait(".finger-help .tut-finger");
        await page.waitForTimeout(1100);
        await shot("demo");
        assert.deepEqual(await snapshot(), before);
        await tap(".finger-help .btn.gold");
        if (before.melt != null) {
          await wait('.finger-help[data-part="delivery"]');
          assert.match(await page.locator(".finger-help").innerText(), /Felicidades.*pedido/is);
          await shot("delivery");
          assert.deepEqual(await snapshot(), before);
          await tap(".finger-help .btn.gold");
        }
      }
      await page.waitForFunction(() => !Game.state.paused);
      assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem("churchill_tuning_v1")).fingerHelp), "seen");
    }
    if (before.melt != null) {
      await wait(".melt-bar");
      await page.waitForFunction(melt => Game.state.carrying.melt > melt, before.melt);
      assert.equal((await snapshot()).step, 5);
      assert.deepEqual((await snapshot()).client, before.client);
      return;
    }
    await wait('.tut-overlay[data-control="' + control + '"]');
    assert.equal(await page.locator(".drive-stick").count(), Number(control === "stick"));
    assert.equal(await page.evaluate(() => Game.state.tutorial.step), 0);
    assert.match(await page.locator(".tut-text").innerText(), control === "stick" ? /joystick/i : /dedo/i);
    for (const step of [0, 1, 2, 3]) {
      await page.evaluate(n => { Game.state.tutorial.step = n; }, step);
      await page.waitForFunction(n => document.querySelector(".tut-step")?.textContent.includes((n + 1) + "/7"), step);
      assert.equal(await page.evaluate(() => Game.tutorialStepKey().split(".").at(-1)), control);
      assert.equal(await page.locator(".tut-finger").count(), Number(control === "touch" && step < 3));
      if (step === 2) await shot("turbo-" + control);
      if (step === 3) await wait(".tut-spot.round");
    }
    await page.evaluate(() => { Game.state.tutorial.step = 0; });
  };
  if (help !== "delivery") {
    await selectControl(2, "touch", true);
    await selectControl(1, "stick");
    await selectControl(2, "touch");
    await selectControl(1, "stick");
    console.log("OK · zoom, joystick, seguimiento del dedo, freno y oferta única", help);
  }
  await page.evaluate(() => {
    const { x, y } = WORLD2D.landmarkById("kios_faro");
    Object.assign(Game.state.p, { x, y, vx: 0, vy: 0, speed: 0 });
  });
  await page.waitForTimeout(320);
  assert.equal(await page.evaluate(() => !!Game.state.carrying), false);
  await page.evaluate(() => {
    const s = Game.state;
    s.tutorial.step = 4;
    const [x, y] = WORLD2D.landmarkById("kios_paseo1").spawn;
    Object.assign(s.p, { x: x + 110, y, vx: 0, vy: 0, speed: 0 });
  });
  const aligned = async selector => {
    const distances = await page.evaluate(selector => {
      const box = sel => document.querySelector(sel).getBoundingClientRect();
      const card = box(selector), stick = box(".drive-stick"), brake = box(".pedal.brake");
      const mid = r => r.y + r.height / 2;
      return [mid(stick) - mid(card), mid(brake) - mid(card), card.left - stick.right - (brake.left - card.right)];
    }, selector);
    assert.ok(distances.every(d => Math.abs(d) < 1), selector + " fuera de centro " + distances);
  };
  for (const [width, height] of [[802, 360], [640, 320], [960, 470]]) {
    await page.setViewportSize({ width, height });
    await wait(".tut-spot.dial");
    await page.waitForFunction(() => {
      const spot = document.querySelector(".tut-spot.dial")?.getBoundingClientRect(), c = Game.state.compassAt;
      return c && spot && Math.abs(spot.x + spot.width / 2 - c.x) < 1 && Math.abs(spot.y + spot.height / 2 - c.y) < 1;
    });
    const fits = await page.evaluate(() => {
      const box = sel => document.querySelector(sel).getBoundingClientRect();
      const card = box(".tut-panel"), stick = box(".drive-stick"), brake = box(".pedal.brake");
      return card.left > stick.right && card.right < brake.left && card.bottom <= innerHeight && card.top > innerHeight / 2;
    });
    assert.ok(fits, "El diálogo debe quedar entre los controles");
    await aligned(".tut-panel");
    await shot("anchor-" + width);
  }
  const away = await page.evaluate(() => ({ x: Game.state.p.x, y: Game.state.p.y }));
  const pickup = async () => {
    await page.evaluate(() => {
      const { x, y } = WORLD2D.landmarkById("kios_faro");
      Object.assign(Game.state.p, { x, y, vx: 0, vy: 0, speed: 0 });
    });
    await wait(".melt-bar .fill");
    assert.equal(await page.locator(".tut-panel, .tut-spot, .story-tip").count(), 0);
    assert.equal(await page.evaluate(() => Game.state.tutorial.step), 5);
  };
  await pickup();
  await aligned(".melt-bar");
  await shot("ice");
  if (help === "delivery") {
    await selectControl(2, "touch", true);
    assert.ok(await page.evaluate(() => {
      const bar = document.querySelector(".melt-bar").getBoundingClientRect();
      return document.elementFromPoint(bar.x + bar.width / 2, bar.y + bar.height / 2)?.id === "game-canvas";
    }), "La barra de hielo debe dejar pasar los gestos al mapa");
    console.log("OK · la ayuda conserva el paso, la posición, el cliente y el hielo");
  }
  await page.evaluate(away => {
    const s = Game.state;
    Object.assign(s.p, away);
    s.carrying.melt = s.carrying.total;
  }, away);
  await wait(".tut-panel");
  assert.equal(await page.locator(".melt-bar").count(), 0);
  await pickup();
  await page.evaluate(async () => {
    const { x, y } = Game.state.carrying.customer;
    await WORLD2D.ready(x, y, 1000, 800);
    Object.assign(Game.state.p, { x, y, vx: 0, vy: 0, speed: 0 });
  });
  await wait(".tut-panel.done");
  assert.equal(await page.locator(".melt-bar").count(), 0);
  assert.ok(await page.evaluate(() => Game.state.timeLeft === null && Game.state.stageDeliveries === 1), "la primera entrega cuenta y el reloj espera");
  await page.waitForFunction(() => !Game.state.tutorial && Game.state.timeLeft > 100);
  for (let i = 1; i < 3; i++) for (const leg of ["carrying", "delivered"]) {
    await page.evaluate(async leg => {
      const s = Game.state, q = leg === "carrying" ? WORLD2D.landmarkById("kios_faro") : s.carrying.customer;
      await WORLD2D.ready(q.x, q.y, 1000, 800);
      Object.assign(s.p, { x: q.x, y: q.y, vx: 0, vy: 0, speed: 0 });
    }, leg);
    await page.waitForFunction(({ leg, i }) => leg === "carrying" ? Game.state.carrying : Game.state.stageDeliveries > i, { leg, i });
  }
  await wait(".continue-driving");
  await wait(".return-plaza");
  await shot("complete");
  await page.locator(".continue-driving").tap();
  await wait(".hud-top");
  assert.ok(await page.evaluate(() => !Game.state.tutorial && Game.state.mode === "explore"));
  assert.deepEqual(errors, []);
  console.log("OK · Piri, ancla, recogida, deshielo, segundo intento, primera entrega, reloj, misión 1 completa y de vuelta a Historia");
} catch (error) {
  console.error(errors, await page.evaluate(() => [document.body.innerText.slice(-260), Game.state.tutorial]));
  await shot("error");
  throw error;
} finally { await browser.close(); }
