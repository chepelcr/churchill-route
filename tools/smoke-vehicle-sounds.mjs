// CÓMO SUENA CADA VEHÍCULO, contra un servidor FRESCO (importa módulos fuente). Sin oídos se puede medir esto:
//   · cada receta `veh_*` suena (no es silencio), no satura y dura lo que dice;
//   · andando, cada vehículo toca SU sonido; parado, ninguno; las bicis no prenden el motor y los demás sí;
//   · el Turbo cambia de marcha; el carrito toca su cajita vacío y cargado, y calla al cambiar de vehículo.
import { chromium } from "playwright";
import { onboard } from "./lib/onboarded.mjs";
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM, args: ["--autoplay-policy=no-user-gesture-required"] });
const page = await browser.newPage({ viewport: { width: 400, height: 240 } });
await onboard(page);
// La prueba da el acelerador directamente. El bucle de la portada no debe
// escribir en las mismas voces entre dos mediciones.
await page.addInitScript(() => {
  performance.setResourceTimingBufferSize(3000);
  const raf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (fn) => fn.name === "loop" ? 1 : raf(fn);
});
await page.goto((process.argv[2] || "http://localhost:8734/") + "?render=2d", { waitUntil: "load" });
await page.waitForFunction(() => window.Game?.state, null, { timeout: 60000 });
await page.mouse.click(5, 5);
await page.keyboard.press("Shift");
await page.waitForFunction(() => Game.sfx.ready);
const { bad, info } = await page.evaluate(async () => {
  // Vite puede haber añadido una versión a la URL. Medir la misma instancia
  // que desbloqueó el gesto del jugador, incluso tras una recarga en caliente.
  const sfx = Game.sfx;
  const load = (path) => import(performance.getEntriesByType("resource").find((r) => new URL(r.name).pathname === path)?.name ?? path);
  const [{ renderOffline }, { ENGINE_VOICES, VEHICLES }] = await Promise.all([load("/src/game/audio.js"), load("/src/game/vehicles.js")]);
  const AUDIO = await (await fetch("/src/assets/audio.json")).json(), bad = [], info = [];
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  Game.state.paused = true;
  for (const id of Object.keys(AUDIO.recipes).filter((k) => k.startsWith("veh_"))) {
    const pcm = await renderOffline(id); let peak = 0, last = 0;
    pcm.forEach((v, i) => { const a = Math.abs(v); peak = Math.max(peak, a); if (a > 0.004) last = i; });
    info.push(`${id} pico ${peak.toFixed(2)} dura ${(last / 44100).toFixed(2)} s`);
    if (peak < 0.015 || peak > 0.6) bad.push(`${id}: pico ${peak}`);
  }
  // los tiempos, apurados: se prueba quién toca qué, no cuánto se espera
  const played = [], real = sfx.playAt; sfx.playAt = function (n, k) { played.push(n); return real.call(this, n, k); };
  const drive = async (key, r) => { played.length = 0; for (let i = 0; i < 14; i++) { sfx.engine(typeof r === "function" ? r(i / 13) : r, false, key); await wait(25); } return [...played]; };
  for (const key of Object.keys(VEHICLES)) {
    const v = ENGINE_VOICES[key];
    if (!v) { bad.push(`${key} no tiene voz`); continue; }
    if (key !== "cart" && !v.call) { bad.push(`${key} no tiene sonido propio`); continue; }
    if (v.call) v.call.everyS = [0.1, 0.1];
    const still = await drive(key, 0), on = await drive(key, 0.6);
    if (still.length) bad.push(`${key} suena parado: ${still}`);
    if (v.call && !on.includes(v.call.sound)) bad.push(`${key} no toca lo suyo`);
    if (v.roll && !on.includes(v.roll.sound)) bad.push(`${key} no suena al rodar`);
    const { engine, samples } = sfx.mix;
    const motors = samples.filter((k) => k === "moto" || k === "carro").length + Number(engine >= 0.004);
    if (motors !== (v.motor === false ? 0 : 1)) bad.push(`${key}: ${motors} motores activos`);
  }
  if (!(await drive("turbo", (k) => k)).includes("veh_shift")) bad.push("el turbo no cambia de marcha");
  const jingle = async (c) => { sfx.iceCream(c); await wait(500); return sfx.mix.iceCream; };
  const [empty, full, off] = [await jingle(null), await jingle({}), await jingle(false)];
  info.push(`carrito vacío ${empty.toFixed(2)}, cargado ${full.toFixed(2)}, otro vehículo ${off.toFixed(2)}`);
  if (!(empty > 0.2 && full > empty && off < 0.02)) bad.push("la cajita del carrito");
  return { bad, info };
});
await browser.close();
console.log(info.join("\n")); for (const b of bad) console.log("✗", b);
console.log(bad.length ? "[vehicle-sounds] FALLA" : "[vehicle-sounds] ok");
process.exit(bad.length ? 1 : 0);
