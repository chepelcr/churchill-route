// DESPUÉS DE LA FUNCIÓN DE AÑO NUEVO: node tools/smoke-newyear-next.mjs [url] [feria|explanada|manejar|reyes|despues]
//
// Contra un build de ensayo (`GITHUB_REF=refs/heads/development`, `?ano`). Salta la función y toca cada camino que se ofrece: la fiesta de la
// feria (con la gente bailando cumbia, suelta y en pareja), quedarse a pie en la explanada, o escoger vehículo y manejar.
// `reyes` y `despues` entran a la feria por su código, sin ensayo y con la fecha puesta: el 5 de enero todavía se baila la fiesta; el 8, la pista vuelve a
// lo de siempre. Ningún aviso sale en la portada: a la función se entra desde Historia en la explanada del Faro. Sirven también contra el build de producción.
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { onboard } from "./lib/onboarded.mjs";

const url = process.argv[2] || "http://localhost:8799/", ways = process.argv[3] ? [process.argv[3]] : ["feria", "explanada", "manejar"];
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM, args: ["--enable-unsafe-swiftshader"] });
const DAY = { reyes: "2027-01-05T20:00:00-06:00", despues: "2027-01-08T20:00:00-06:00" };
const read = () => { const s = window.Game?.state, S = s?.nativityShow, w = s?.parkWalk; return { screen: document.body.dataset.gameScreen, phase: S?.phase, time: S?.time, place: w?.place, walking: w?.phase === "walking" && !w.intro && !!w.actor, greeting: w?.greeting, arriving: !!s?.arriving || !!document.querySelector(".arrival:not(.out)"), invite: !!document.querySelector("dialog.nativity-notice") }; };
async function go(way) {
  const page = await browser.newPage({ viewport: { width: +(process.env.ANCHO || 320), height: +(process.env.ALTO || 180) } }), errors = [], began = Date.now();
  page.on("pageerror", (e) => errors.push(e.stack || e.message));
  await onboard(page, { nativity: true });
  await page.addInitScript(() => { window.AudioContext = window.webkitAudioContext = undefined; });
  await page.clock.install({ time: new Date(DAY[way] || "2026-12-31T21:00:00-06:00") });
  let loading = false;
  const until = async (what, ok, dt = 150, limitS = +(process.env.LIMITE || 280)) => {
    for (const t0 = Date.now(); ;) {
      // cargando sólo importa el tiempo: pasos largos, menos cuadros que pintar
      await page.clock.fastForward(loading ? 3000 : dt);
      const s = await page.evaluate(read); loading = s.phase === "load" || s.arriving;
      if (ok(s)) { if (what) console.log("  ok ", way, "·", what, ((Date.now() - began) / 1000).toFixed(0) + " s"); return s; }
      if (Date.now() - t0 > limitS * 1000) throw Error(`${way}: no llegó: ${what} ${JSON.stringify(s)} ${errors[0] || ""}`);
      await new Promise((r) => setTimeout(r, 10));
    }
  };
  if (DAY[way]) {
    // el juego le cree a la fecha del servidor, no a la del aparato
    await page.route((u) => u.searchParams.has("villa-hora"), (route) => route.fulfill({ status: 200, headers: { date: new Date(DAY[way]).toUTCString() } }));
    await page.goto(url + "?qr=urtech", { waitUntil: "commit" });
    await until("a pie en la feria", (s) => { assert.ok(!s.invite, "ya no invita"); return s.place === "feria" && s.walking && !s.arriving; });
    for (let i = 0; i < 20; i++) await page.clock.fastForward(150);
    const dances = await page.evaluate(() => [...new Set(Game.pools().pedestrians.filter((p) => p.feriaGuest && p.dance).map((p) => p.dance))]);
    console.log("     pista:", way, dances.join(", "));
    assert.ok(dances.length && dances.every((d) => /^(cumbia|swing|calipso|tambito|punta)/.test(d) === (way === "reyes")), `${way}: lo que se baila`);
    assert.deepEqual(errors, []); await page.close(); return;
  }
  await page.goto(url + "?ano", { waitUntil: "commit" });
  await until("la portada, sin avisos", (s) => s.screen === "title", 200);
  for (let i = 0; i < 8; i++) assert.ok(!(await until("", () => true)).invite, "la portada no invita");
  // (la pantalla de la prueba es diminuta, para que pinte rápido: las tarjetas quedan por fuera)
  await page.locator('[data-mode="explore"]').dispatchEvent("click");
  await until("Recorrer", (s) => s.screen === "realmpick");
  assert.equal(await page.locator('[data-realm="faro"]').count(), 0);
  await page.locator(".page-head .btn").first().dispatchEvent("click");
  await until("Inicio", (s) => s.screen === "title");
  await page.locator('[data-mode="city"]').dispatchEvent("click");
  await until("Historia en el Faro", (s) => s.place === "faro" && s.walking && !s.arriving);
  await page.locator('[data-show="ano"]').dispatchEvent("click");
  await until("la función", (s) => s.phase === "show", 200);
  // con el reloj de mentira un botón que entra animado nunca se queda quieto, y `click()` lo espera para siempre: el toque va como evento
  await page.locator(".nativity-skip").dispatchEvent("click");
  await until("lo que sigue", (s) => s.phase === "stay", 200);
  for (let i = 0; i < 6; i++) await until("", () => true, 150).catch(() => {});
  assert.equal(await page.locator(".nativity-stay .btn").count(), 4, "feria, foto, explanada y manejar");
  if (process.env.FOTO) await page.screenshot({ path: `${process.env.FOTO}-${way}-opciones.png` });
  await page.locator(".nativity-stay .btn").nth({ feria: 0, explanada: 2, manejar: 3 }[way]).dispatchEvent("click");
  if (way === "manejar") await until("a escoger el vehículo", (s) => s.screen === "vehpick" && !s.phase);
  if (way === "explanada") await until("a pie, sin que Piri interrumpa", (s) => !s.phase && s.place === "faro" && s.walking && !s.greeting);
  if (way === "feria") {
    await until("a pie en la feria", (s) => !s.phase && s.place === "feria" && s.walking && !s.arriving);
    for (let i = 0; i < 20; i++) await page.clock.fastForward(150);
    const floor = await page.evaluate(() => {
      const people = Game.pools().pedestrians, on = people.filter((p) => p.feriaGuest && p.dance);
      return { n: on.length, dances: [...new Set(on.map((p) => p.dance))], couples: on.filter((p) => p.reach).length / 2, tall: [...new Set(people.filter((p) => p.feriaGuest).map((p) => p._avatar.height))].sort(), wide: [...new Set(people.filter((p) => p.feriaGuest).map((p) => p._avatar.weight))].sort() };
    });
    console.log("     pista:", JSON.stringify(floor));
    assert.ok(floor.n > 5 && floor.dances.every((d) => /^(cumbia|swing|calipso|tambito|punta)/.test(d)), "la pista baila los ritmos de la fiesta");
    assert.ok(floor.couples >= 2, "hay parejas"); assert.equal(floor.tall.length, 5); assert.ok(floor.wide.length >= 4);
    if (process.env.FOTO) await page.screenshot({ path: `${process.env.FOTO}-feria.png` });
    // la pista sigue a la canción: a lo largo del set salen todos los ritmos
    const heard = new Set();
    for (let song = 0; song < 9 && heard.size < 3; song++) {
      await page.clock.fastForward(105_000);
      for (let i = 0; i < 12; i++) await page.clock.fastForward(150);
      const now = await page.evaluate(() => [...new Set(Game.pools().pedestrians.filter((p) => p.feriaGuest && p.dance).map((p) => p.dance.match(/^[a-z]+/)[0]))]);
      const fresh = now.filter((d) => !heard.has(d)); now.forEach((d) => heard.add(d)); console.log("     ritmos:", now.join(", "));
      if (process.env.FOTO && fresh.length) await page.screenshot({ path: `${process.env.FOTO}-${fresh[0]}.png` });
    }
    assert.deepEqual(heard, new Set(["cumbia", "tambito", "punta"]), "se bailan los tres ritmos del Faro");
  }
  assert.deepEqual(errors, []);
  await page.close();
}
const done = await Promise.allSettled(ways.map(go));
await browser.close();
for (const d of done) if (d.status === "rejected") console.log("FAIL", d.reason.message);
process.exit(done.some((d) => d.status === "rejected") ? 1 : 0);
