// tools/bench-arrival.mjs — CUÁNTO SE ESPERA ENTRE EL CLIC Y PODER CAMINAR en la feria y en la villa.
//
//   node tools/bench-arrival.mjs [url] [--wait=0,15] [--place=feria,villa] [--quality=alta] [--walk] [--json=salida.json]
//
// Contra `vite preview`. Entra como una persona: portada → Recorrer → el lugar, `wait` segundos después de ver la
// portada. Por entrada imprime, en segundos desde el clic:
//   lugar   el mundo ya está puesto (mosaicos, y el jugador adentro)
//   listo   se quita la pantalla de carga: lo pesado está armado y los cuadros salen parejos
//   isla    llegó la última pieza grande del hilo aparte (negativo: antes del clic, que es lo que busca la precarga)
//   camina  sólo con `--walk`: termina la bajada de la cámara (dura lo mismo siempre, y aquí se dibuja lento)
// …y el cuadro más lento del arranque (`arranque`), para que la precarga no trabe las olas.
//
// Aquí Three rasteriza por software: valen las comparaciones, no los segundos de un teléfono. Las entradas van de a una.
import { writeFileSync } from "node:fs";
import { chromium } from "playwright";
import { onboard } from "./lib/onboarded.mjs";

const flags = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith("--")).map((a) => a.slice(2).split("=")));
const url = process.argv.slice(2).find((a) => !a.startsWith("--")) || "http://localhost:8799/";
const waits = (flags.wait || "0,15").split(",").map(Number), places = (flags.place || "feria,villa").split(",");
const quality = flags.quality || "alta", rows = [];
const round = (ms) => Math.round(ms / 100) / 10;

const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM, args: ["--enable-unsafe-swiftshader"] });
try {
  for (const place of places) for (const wait of waits) {
    const page = await browser.newPage({ viewport: { width: 844, height: 390 } });
    page.setDefaultTimeout(150000);
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await onboard(page);
    await page.addInitScript((q) => {
      localStorage.setItem("churchill_lang_v1", "es");
      localStorage.setItem("churchill_tuning_v1", JSON.stringify({ resolution: q }));
      window.AudioContext = window.webkitAudioContext = undefined;
      const B = (window.__bench = { boot: 0, marks: {}, click: 0 });
      const Native = window.Worker;
      window.Worker = class extends Native {
        constructor(at, o) { super(at, o); if (/still/.test(String(at))) this.addEventListener("message", () => { B.marks.isle = performance.now(); }); }
      };
      let last = 0;
      requestAnimationFrame(function tick(now) {
        const title = document.querySelector(".modes .mode"), W = window.Game?.state.parkWalk;
        if (last && !title && !B.click && document.querySelector(".boot-screen")) B.boot = Math.max(B.boot, now - last);
        last = now;
        if (title) B.marks.title ??= performance.now();
        if (B.click && W) B.marks.placed ??= performance.now();
        if (B.click && W && !window.Game.state.arriving) B.marks.ready ??= performance.now();
        if (B.marks.ready && !W?.intro) B.marks.free ??= performance.now();
        requestAnimationFrame(tick);
      });
    }, quality);
    await page.clock.setFixedTime(new Date("2026-12-15T02:30:00Z")).catch(() => {});
    await page.route("**/v1/seasons/active*", (route) => route.fulfill({ status: 503 }));
    await page.goto(url);
    await page.locator('[data-mode="explore"]').waitFor();
    // en temporada, la invitación a la villa se pone encima de la portada
    await page.addLocatorHandler(page.locator(".nativity-notice"), () => page.locator(".nativity-notice .btn").last().click());
    await page.waitForTimeout(wait * 1000);
    await page.locator('[data-mode="explore"]').click();
    const button = page.locator(`[data-realm="${place}"]`);
    await button.waitFor();
    await page.evaluate((sel) => document.querySelector(sel).addEventListener("click", () => { window.__bench.click = performance.now(); }, true), `[data-realm="${place}"]`);
    await button.click();
    await page.waitForFunction((k) => window.__bench.marks[k], "walk" in flags ? "free" : "ready", { polling: 250 });
    const { boot, marks, click } = await page.evaluate(() => window.__bench);
    const row = { place, wait, quality, portada: round(marks.title), arranque: Math.round(boot), lugar: round(marks.placed - click), listo: round(marks.ready - click), isla: marks.isle ? round(marks.isle - click) : null, camina: marks.free ? round(marks.free - click) : null, errors };
    rows.push(row);
    console.log(`${place.padEnd(6)} clic +${String(wait).padStart(2)} s · portada ${row.portada} s · lugar ${row.lugar} · isla ${row.isla ?? "—"} · listo ${row.listo}${row.camina ? ` · camina ${row.camina}` : ""} · cuadro más lento del arranque ${row.arranque} ms${errors.length ? ` · ERRORES: ${errors.join(" | ")}` : ""}`);
    await page.close();
  }
} finally { await browser.close(); }
if (flags.json) writeFileSync(flags.json, JSON.stringify(rows, null, 2) + "\n");
process.exitCode = rows.some((r) => r.errors.length) ? 1 : 0;
