// LAS FUNCIONES, CUADRO POR CUADRO — el nacimiento, o con ANO=1 el Año Nuevo en el Faro: entra como cualquiera, espera la función y fotografía los segundos pedidos.
//
//   node tools/shot-nativity.mjs <carpeta> [url] [segundos] [ancho] [alto]
//
// Contra un build de ensayo (`GITHUB_REF=refs/heads/development pnpm build` y `pnpm preview --port 8799`): `?nacimiento`
// adelanta la hora. Cada segundo se pinta quieto, detrás del telón (`nativityShow.js → probe`), así que la máquina
// puede ser lenta. PLAYWRIGHT_CHROMIUM elige el navegador; TITULO=1 deja el texto final puesto.
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";
import { onboard } from "./lib/onboarded.mjs";

const [out, url = "http://localhost:8799/", list = process.env.ANO ? "1.2,4,8,12.5,16.5,20,24.8,28,32,33.6,36" : "0,4,7.5,10.5,13.2,16.8,21.4,25,28,32", w = 1280, h = 720] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM, args: ["--enable-unsafe-swiftshader"] });
const page = await browser.newPage({ viewport: { width: +w, height: +h }, deviceScaleFactor: +(process.env.DPR || 1) });
const errors = [];
page.on("pageerror", (e) => errors.push(e.stack || e.message));
page.on("console", (m) => { if (m.type() === "error" && !/Failed to load|ERR_/.test(m.text())) errors.push(m.text()); });
try {
  await onboard(page, { nativity: true });
  await page.goto(url + (process.env.ANO ? "?ano" : "?nacimiento"));
  if (process.env.ANO) {
    const invite = page.locator(".nativity-notice .btn.gold");
    await invite.waitFor({ timeout: 60000 });
    await page.screenshot({ path: `${out}/invitacion.png` });
    await invite.click();
  } else {
    await page.locator('[data-mode="explore"]').click({ timeout: 60000 });
    await page.locator('[data-realm="villa"]').click({ timeout: 60000 });
  }
  await page.waitForFunction(() => window.Game?.state.nativityShow?.phase === "load", null, { timeout: 400000 });
  await page.evaluate(() => {
    // se congela en la carga: el cuadro lo decide `probe`
    const S = Game.state.nativityShow;
    Object.defineProperty(S, "ready", { get: () => false, set() {} });
    Object.defineProperty(S, "failed", { get: () => false, set() {} });
    let at = 0;
    Object.defineProperty(S, "probe", { get: () => at, set() {} });
    window.stillAt = (t) => { at = t; };
  });
  // en la primera visita la función se carga detrás de la pantalla de la villa: se espera a que se quite
  await page.waitForFunction(() => document.body.dataset.gameScreen === "playing" && !document.querySelector(".arrival:not(.nativity-show *)"), null, { timeout: 400000 });
  if (!process.env.TITULO) await page.addStyleTag({ content: ".nativity-show{display:none}" });
  else await page.addStyleTag({ content: ".nativity-curtain,.nativity-line,.nativity-skip{display:none}" });
  for (const t of list.split(",").map(Number)) {
    await page.evaluate((t) => window.stillAt(t), t);
    await page.waitForTimeout(+(process.env.ESPERA || 5000));
    if (process.env.TITULO) await page.evaluate((text) => {
      document.querySelector(".nativity-title")?.remove();
      const el = Object.assign(document.createElement("h2"), { className: "nativity-title", textContent: text });
      document.querySelector(".nativity-show").append(el); el.style.animation = "none";
    }, process.env.ANO ? "Feliz Año Nuevo, Puntarenas" : "Feliz Navidad, Puntarenas");
    await page.screenshot({ path: `${out}/t${String(t).padStart(4, "0")}.png` });
  }
} finally {
  if (errors.length) { console.error("ERRORES:\n" + [...new Set(errors)].slice(0, 6).join("\n")); process.exitCode = 1; }
  await browser.close();
}
