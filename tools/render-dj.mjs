// EL SET DE DJ URTECH, COMO ARCHIVOS.
//
//   node tools/render-dj.mjs <carpeta> [devUrl]                       cada canción entera (y las cumbias de fin de año), en WAV estéreo, con sus medidas; ONLY=id,id escoge
//   node tools/render-dj.mjs <archivo.wav> [devUrl] '<plan JSON>'     un tramo mezclado: [{ song, from, bars }] (la música del reel)
//
// Es la misma banda del juego (`src/audio/djSet.js → renderDj`) en un OfflineAudioContext, contra un servidor FRESCO.
import { chromium } from "playwright";
import { writeFileSync, mkdirSync } from "node:fs";
import path from "node:path";

const [out = "dj-out", url = "http://localhost:8736/", planArg] = process.argv.slice(2), rate = 44100;
function wav(chs) {
  const n = chs[0].length, buf = Buffer.alloc(44 + n * 4);
  buf.write("RIFF", 0); buf.writeUInt32LE(36 + n * 4, 4); buf.write("WAVEfmt ", 8); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(2, 22);
  buf.writeUInt32LE(rate, 24); buf.writeUInt32LE(rate * 4, 28); buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34); buf.write("data", 36); buf.writeUInt32LE(n * 4, 40);
  for (let i = 0; i < n; i++) for (const c of [0, 1]) buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, chs[c][i])) * 32767), 44 + i * 4 + c * 2);
  return buf;
}
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM }), page = await browser.newPage();
await page.goto(url, { waitUntil: "domcontentloaded" });
const songs = await page.evaluate(async () => { const dj = (await (await fetch("/src/assets/audio.json")).json()).voices.dj; return [...dj.songs, ...dj.party.songs].map((s) => ({ id: s.id, bars: s.arrangement.reduce((n, p) => n + p.bars, 0) })); });
const ONLY = process.env.ONLY?.split(","), wanted = songs.filter((s) => !ONLY || ONLY.includes(s.id));
const jobs = planArg ? [{ file: out, plan: JSON.parse(planArg), gain: 0.9 }] : wanted.map((s) => ({ file: path.join(out, `${s.id}.wav`), plan: [{ song: s.id, from: 0, bars: s.bars }] }));
if (!planArg) mkdirSync(out, { recursive: true });
let fail = false;
// cada canción en su propio hilo de audio, todas a la vez
await Promise.all(jobs.map(async (job) => {
  const b64 = await page.evaluate(async ({ plan, gain }) => {
    const { renderDj } = await import("/src/audio/djSet.js"), { seededNoise } = await import("/src/audio/recipe.js"), dj = (await (await fetch("/src/assets/audio.json")).json()).voices.dj; dj.songs.push(...dj.party.songs);
    const chs = await renderDj(window.OfflineAudioContext, dj, (c) => seededNoise(c), plan, { tailS: 1, gain: gain ?? dj.level });
    return Promise.all(chs.map((c) => new Promise((r) => { const f = new FileReader(); f.onload = () => r(f.result.split(",")[1]); f.readAsDataURL(new Blob([c])); })));
  }, job);
  const chs = b64.map((b) => { const u = Buffer.from(b, "base64"); return new Float32Array(u.buffer.slice(u.byteOffset, u.byteOffset + u.length)); });
  let peak = 0, sum = 0; for (const v of chs[0]) { peak = Math.max(peak, Math.abs(v)); sum += v * v; }
  const bad = !(peak > 0.05 && peak <= 1); fail ||= bad;
  writeFileSync(job.file, wav(chs));
  console.log(`  ${bad ? "FAIL" : "ok  "} ${job.file}  ${(chs[0].length / rate).toFixed(1)} s  pico ${peak.toFixed(2)}  rms ${Math.sqrt(sum / chs[0].length).toFixed(3)}`);
}));
await browser.close();
process.exit(fail ? 1 : 0);
