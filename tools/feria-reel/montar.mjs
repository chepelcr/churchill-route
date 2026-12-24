// MONTA EL REEL DE LA FERIA: los cuadros de `record.mjs`, sus rótulos, la música de `render-dj.mjs` y el cierre.
//
//   node tools/feria-reel/montar.mjs <cuadros> <musica.wav> <salida.mp4>
//
// Escribe el máster y, al lado, la copia liviana `-redes.mp4`. Los rótulos se dibujan en un navegador con la letra del juego.
import { chromium } from "playwright";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { FPS, SHOTS, BARS } from "./plan.js";

const [frames, music, out] = process.argv.slice(2), root = path.resolve(import.meta.dirname, "../..");
const dj = JSON.parse(fs.readFileSync(path.join(root, "src/assets/audio.json"))).voices.dj, bar = 240 / (dj.bpm || dj.songs[0].bpm);
const total = fs.readdirSync(frames).filter((f) => /^\d+\.jpg$/.test(f)).length / FPS, main = Math.round(BARS * bar * FPS) / FPS;
const NAMES = { iriria: "Viaje a Iriria", loop: "¡De cabeza!", tuca: "La Tuca Loca", teleferico: "El teleférico", martillo: "El Martillo", barco: "El barco", rueda: "La rueda", tazas: "Tazas locas", carrusel: "El carrusel", pulpo: "El pulpo", dj: "DJ Urtech" };
const font = (f) => fs.readFileSync(path.join(root, "node_modules/@fontsource", f)).toString("base64");
const icon = fs.readFileSync(path.join(root, "public/icons/icon-512.png")).toString("base64");
const css = `@font-face{font-family:B;src:url(data:font/woff2;base64,${font("bungee/files/bungee-latin-400-normal.woff2")})}@font-face{font-family:G;font-weight:700;src:url(data:font/woff2;base64,${font("space-grotesk/files/space-grotesk-latin-700-normal.woff2")})}
*{margin:0;box-sizing:border-box}body{width:1080px;height:1920px;font-family:G;font-weight:700;color:#fff;text-align:center;position:relative}
.b{font-family:B;font-weight:400;line-height:1.02;text-shadow:0 6px 0 #0b1226cc,0 0 42px #0b1226}
.name{position:absolute;left:70px;right:70px;top:300px;font-size:92px}.song{position:absolute;left:0;right:0;top:220px;font-size:36px;text-shadow:0 2px 14px #0b1226,0 0 4px #0b1226}
.song b{color:#ffd166}.gold{color:#ffd166}`;
const songTag = (id) => `<div class="song"><b>♪</b> ${dj.songs.find((s) => s.id === id).name} · DJ Urtech</div>`;
// [html, entra, sale]
const cards = []; let at = 0;
for (const s of SHOTS) {
  const len = s.bars * bar;
  if (s.id === "entrada") cards.push([`<div class="b" style="position:absolute;left:60px;right:60px;top:290px;font-size:128px">La feria<br><span class="gold">del Paseo</span></div>${songTag(s.song)}`, 0.3, len - 0.5]);
  else cards.push([`<div class="b name">${NAMES[s.id]}</div>${songTag(s.song)}`, at + 0.2, at + (s.id === "dj" ? len - 5.2 : len - 0.15)]);
  at += len;
}
cards.push([`<div style="position:absolute;inset:0;background:linear-gradient(#0b1226d9,#0b122673 45%,#0b1226e6)"></div><div style="position:absolute;left:60px;right:60px;top:430px"><img src="data:image/png;base64,${icon}" style="width:190px;border-radius:44px"><div class="b" style="font-size:104px;margin-top:38px">La Ruta del<br><span class="gold">Churchill</span></div><div style="font-size:50px;margin-top:62px">Entrá por <span class="gold">Recorrer → La feria</span></div><div class="b" style="font-size:52px;margin-top:58px;background:#c9187e;display:inline-block;padding:24px 34px;border-radius:24px;text-shadow:none">churchill.jcampos.dev</div></div>`, main - 4.4, total]);

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "feria-")), browser = await chromium.launch(), page = await browser.newPage({ viewport: { width: 1080, height: 1920 } });
for (const [i, [html]] of cards.entries()) {
  await page.setContent(`<style>${css}</style>${html}`); await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: path.join(dir, `${i}.png`), omitBackground: true });
}
await browser.close();
const F = 0.25, inputs = cards.flatMap((_, i) => ["-loop", "1", "-framerate", String(FPS), "-t", String(total), "-i", path.join(dir, `${i}.png`)]);
let graph = "", last = "0:v";
cards.forEach(([, a, b], i) => {
  graph += `[${i + 2}:v]format=rgba,fade=in:st=${a.toFixed(3)}:d=${F}:alpha=1${b < total ? `,fade=out:st=${(b - F).toFixed(3)}:d=${F}:alpha=1` : ""}[t${i}];[${last}][t${i}]overlay=enable='between(t,${a.toFixed(3)},${b.toFixed(3)})':shortest=1[v${i}];`;
  last = `v${i}`;
});
graph += `[${last}]fade=out:st=${(total - 0.7).toFixed(3)}:d=0.7,format=yuv420p[v];[1:a]apad,atrim=0:${total},afade=in:d=0.05,afade=out:st=${(total - 1.8).toFixed(3)}:d=1.8[a]`;
const ff = (args) => execFileSync("ffmpeg", ["-v", "error", "-y", ...args], { stdio: "inherit" });
ff(["-framerate", String(FPS), "-i", path.join(frames, "%04d.jpg"), "-i", music, ...inputs, "-filter_complex", graph, "-map", "[v]", "-map", "[a]", "-c:v", "libx264", "-preset", process.env.PRESET || "medium", "-crf", "17", "-c:a", "aac", "-b:a", "256k", "-t", String(total), "-movflags", "+faststart", out]);
ff(["-i", out, "-c:v", "libx264", "-preset", "medium", "-b:v", "3800k", "-maxrate", "6000k", "-bufsize", "9000k", "-c:a", "aac", "-b:a", "160k", "-movflags", "+faststart", out.replace(/\.mp4$/, "-redes.mp4")]);
fs.rmSync(dir, { recursive: true });
console.log(out, total.toFixed(2), "s");
