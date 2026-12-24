// LOS VILLANCICOS DE LA VILLA, COMO ARCHIVOS.
//
//   node tools/render-carol.mjs <outDir> [devUrl]
//
// Cada partitura de `audio.json → villa.songs` tocada por la banda del juego (`src/audio/carol.js → renderSong`)
// en un OfflineAudioContext, escrita como WAV, con tres números: pico y rms (callada o saturada es un fallo) y el
// TEMPO medido de los ataques contra el que declara. Es la única forma de oírla fuera de la villa.
//
// Como toda herramienta que importa módulos fuente, contra un servidor FRESCO (`pnpm dev --port 8736 --strictPort`).
import { chromium } from "playwright";
import { writeFileSync, mkdirSync } from "node:fs";
import path from "node:path";

const out = process.argv[2] || "carol-out";
const url = process.argv[3] || "http://localhost:8736/";

function wav(samples, rate) {
  const n = samples.length, buf = Buffer.alloc(44 + n * 2);
  buf.write("RIFF", 0); buf.writeUInt32LE(36 + n * 2, 4); buf.write("WAVE", 8);
  buf.write("fmt ", 12); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22); buf.writeUInt32LE(rate, 24);
  buf.writeUInt32LE(rate * 2, 28); buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34);
  buf.write("data", 36); buf.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, samples[i])) * 32767), 44 + i * 2);
  return buf;
}

/** El tempo de la envolvente de ataques: autocorrelación entre 60 y 180 negras por minuto. */
function measureBpm(pcm, rate) {
  const hop = Math.round(rate * 0.01), env = [];
  for (let i = 0; i + hop <= pcm.length; i += hop) {
    let s = 0;
    for (let j = i; j < i + hop; j++) s += pcm[j] * pcm[j];
    env.push(Math.sqrt(s / hop));
  }
  const flux = env.map((v, i) => Math.max(0, v - (env[i - 1] || 0)));
  let best = 0, bestBpm = 0;
  for (let bpm = 60; bpm <= 180; bpm += 0.5) {
    const lag = 6000 / bpm;
    let s = 0;
    for (let i = 0; i + lag < flux.length; i++) {
      const k = i + lag, k0 = Math.floor(k), f = k - k0;
      s += flux[i] * ((flux[k0] || 0) * (1 - f) + (flux[k0 + 1] || 0) * f);
    }
    if (s > best) { best = s; bestBpm = bpm; }
  }
  return bestBpm;
}

const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM });
const page = await browser.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
await page.goto(url, { waitUntil: "domcontentloaded" });
const rendered = await page.evaluate(async () => {
  const carol = await import("/src/audio/carol.js");
  const recipe = await import("/src/audio/recipe.js");
  const AUDIO = await (await fetch("/src/assets/audio.json")).json();
  const res = [];
  for (const [id, song] of Object.entries(AUDIO.villa.songs)) {
    if (!song.bars) continue;
    const buf = await carol.renderSong(window.OfflineAudioContext, song, (c) => recipe.seededNoise(c));
    const L = buf.getChannelData(0), R = buf.getChannelData(1), mono = new Float32Array(L.length);
    for (let i = 0; i < L.length; i++) mono[i] = (L[i] + R[i]) / 2;
    res.push({ id, bpm: song.bpm, rate: buf.sampleRate, samples: Array.from(mono) });
  }
  return res;
});
await browser.close();
if (errors.length) { console.error(`[carol] page errors: ${errors.join(" | ")}`); process.exit(1); }

mkdirSync(out, { recursive: true });
let fail = false;
for (const r of rendered) {
  const pcm = Float32Array.from(r.samples);
  let peak = 0, sum = 0;
  for (const v of pcm) { const a = Math.abs(v); if (a > peak) peak = a; sum += v * v; }
  const bpm = measureBpm(pcm, r.rate), ratio = bpm / r.bpm;
  const inTime = [0.5, 1, 2].some((k) => Math.abs(ratio - k) < 0.04);
  const bad = peak < 1e-4 || peak > 1 || !inTime;
  if (bad) fail = true;
  writeFileSync(path.join(out, `${r.id}.wav`), wav(pcm, r.rate));
  console.log(`  ${(bad ? "FAIL " : "ok   ") + r.id.padEnd(8)} ${(pcm.length / r.rate).toFixed(1)} s  peak ${peak.toFixed(3)}  `
    + `rms ${Math.sqrt(sum / pcm.length).toFixed(4)}  tempo ${bpm} medido / ${r.bpm} declarado`);
}
process.exit(fail ? 1 : 0);
