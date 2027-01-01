// LA MÚSICA DEL REEL DE UNA FUNCIÓN: su canción, las campanas y la pólvora en su segundo, como suenan en el juego. Con ANO=1, la del
// Año Nuevo en el Faro.
//
//   node tools/nacimiento/musica.mjs <salida.wav> [servidor de desarrollo FRESCO]
import { chromium } from "playwright";
import { writeFileSync } from "node:fs";

const [out, url = "http://localhost:8736/"] = process.argv.slice(2), rate = 48000;
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM }), page = await browser.newPage();
// en blanco, del mismo servidor: el juego se recarga al entrar y se llevaba la cuenta a medias
await page.goto(new URL("/src/assets/audio.json", url).href);
const { peak, data } = await page.evaluate(async ([rate, ano]) => {
  const [fireworks, carol, recipe, AUDIO, SIM] = await Promise.all([import("/src/game/fireworks.js"), import("/src/audio/carol.js"), import("/src/audio/recipe.js"),
    fetch("/src/assets/audio.json").then((r) => r.json()), fetch("/src/content/simulation.json").then((r) => r.json())]);
  const show = ano ? SIM.newYearShow : SIM.nativityShow, seconds = show.endS + 8;
  const rec = AUDIO.villa.songs[show.song].recording || AUDIO.villa.songs[show.song].file, pyro = fireworks.pyro(show.fireworks);
  const song = rec ? await new OfflineAudioContext(2, 1, rate).decodeAudioData(await (await fetch("/" + rec)).arrayBuffer()) : await carol.renderSong(OfflineAudioContext, AUDIO.villa.songs[show.song], (c) => recipe.seededNoise(c), { rate });
  const ctx = new OfflineAudioContext(2, seconds * rate, rate);
  // la compresión del bus maestro del juego: una campana encima de la banda no satura
  const master = ctx.createDynamicsCompressor(); master.threshold.value = -8; master.ratio.value = 5; master.attack.value = 0.004; master.release.value = 0.18;
  master.connect(ctx.destination);
  const src = ctx.createBufferSource(), g = ctx.createGain();
  src.buffer = song; g.gain.value = show.musicLevel; src.connect(g); g.connect(master); src.start(0);
  const shots = [];
  for (let t = 0; t < seconds; t += 0.02) for (const [id, k] of pyro.sounds(t - 0.02, t)) shots.push([t, id, k * (show.boomK ?? 1)]);
  for (const [at, bell, k] of [...(show.strikes || []), ...shots]) {
    // cada toque, tocado aparte y puesto en su segundo
    const one = new OfflineAudioContext(2, 10 * rate, rate);
    recipe.playRecipe(one, one.destination, recipe.seededNoise(one), AUDIO.recipes[bell]);
    const b = ctx.createBufferSource(), v = ctx.createGain();
    b.buffer = await one.startRendering(); v.gain.value = k; b.connect(v); v.connect(master); b.start(at);
  }
  const done = await ctx.startRendering(), L = done.getChannelData(0), R = done.getChannelData(1), pcm = new Int16Array(L.length * 2);
  let peak = 0; for (let i = 0; i < L.length; i++) peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
  const n = 0.92 / peak;
  for (let i = 0; i < L.length; i++) { pcm[2 * i] = L[i] * n * 32767; pcm[2 * i + 1] = R[i] * n * 32767; }
  let bin = ""; const bytes = new Uint8Array(pcm.buffer);
  for (let i = 0; i < bytes.length; i += 32768) bin += String.fromCharCode(...bytes.subarray(i, i + 32768));
  return { peak, data: btoa(bin) };
}, [rate, !!process.env.ANO]);
await browser.close();
const body = Buffer.from(data, "base64"), head = Buffer.alloc(44);
head.write("RIFF", 0); head.writeUInt32LE(36 + body.length, 4); head.write("WAVEfmt ", 8); head.writeUInt32LE(16, 16); head.writeUInt16LE(1, 20);
head.writeUInt16LE(2, 22); head.writeUInt32LE(rate, 24); head.writeUInt32LE(rate * 4, 28); head.writeUInt16LE(4, 32); head.writeUInt16LE(16, 34);
head.write("data", 36); head.writeUInt32LE(body.length, 40);
writeFileSync(out, Buffer.concat([head, body]));
console.log(`${(body.length / rate / 4).toFixed(1)} s, pico antes de normalizar ${peak.toFixed(2)}`);
