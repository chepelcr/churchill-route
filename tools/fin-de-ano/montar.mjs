// MONTA EL REEL DE AÑO NUEVO (17 s): cuatro tomas de la función —el Faro desde el mar, el bailongo, tu personaje, el cierre con el 2027— con la
// canción recortada en el mismo sitio, y un mensaje de Año Nuevo al final.
//
//   TRAMOS=0-6.56,26.06-36.6 FPS=60 ANO=1 LIMPIO=1 node tools/nacimiento/grabar.mjs <carpeta de cuadros> 0 0 1080 <url>
//   node tools/fin-de-ano/montar.mjs <carpeta de cuadros> <musica.wav> <salida.mp4> [cuadros por segundo]
//
// EL CORTE (`CUTS`, en segundos de la función) cae en un compás: la primera mitad de la fanfarria y la segunda de su repetición, que es la misma
// frase con toda la banda, y el golpe final. Los cuadros van sin texto (LIMPIO=1): las letras las pone esta herramienta, en `TEXT`, en segundos del
// reel, y lejos de donde Instagram y Facebook ponen sus botones.
import { chromium } from "playwright";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { BRAND_CSS, FONTS, gameLogo, grad } from "../feria-reel/marca.mjs";

const CUTS = [[0, 6.56], [26.06, 36.5]], SEAM = 0.05, BEFORE = 0.015;      // el empalme de la música, un pelo antes del golpe
const TEXT = [
  { id: "apertura", from: 0.25, to: 3.3, body: `<div class="mid" style="top:215px">${gameLogo(170)}</div>` },
  { id: "bailongo", from: 3.7, to: 6.45, body: `<div class="mid" style="top:225px">${grad("Bailongo de Año Nuevo", 66)}<br><div style="height:12px"></div>${grad("en el Faro", 66)}</div>` },
  { id: "saludo", from: 10.6, body: `<div class="mid" style="top:215px">${grad("Feliz Año Nuevo,", 92)}<br><div style="height:14px"></div>${grad("Puntarenas", 128)}</div>` },
  { id: "mensaje", from: 13, body: `<div class="veil"></div><div class="mid" style="top:1305px"><p>Que el 2027 te traiga salud,<br>alegría y a tu gente cerquita</p>${gameLogo(132)}</div>` },
];
const [src, music, out, fps = "60"] = process.argv.slice(2), FPS = +fps, tmp = path.join(src, "orden");
fs.rmSync(tmp, { recursive: true, force: true }); fs.mkdirSync(tmp);
let n = 0;
for (const [a, b] of CUTS) for (let i = Math.ceil(a * FPS - 1e-6); i < Math.round(b * FPS); i++) {
  const f = path.resolve(src, `${String(i).padStart(4, "0")}.jpg`);
  if (!fs.existsSync(f)) throw Error(`falta el cuadro ${i}`);
  fs.symlinkSync(f, path.join(tmp, `${String(n++).padStart(4, "0")}.jpg`));
}
const total = n / FPS;
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM }), page = await browser.newPage({ viewport: { width: 1080, height: 1920 } });
for (const L of TEXT) {
  await page.setContent(`<style>${FONTS}${BRAND_CSS}*{margin:0;box-sizing:border-box}body{width:1080px;height:1920px;position:relative;background:transparent;color:var(--white);text-align:center}
.mid{position:absolute;left:0;right:0}.veil{position:absolute;inset:auto 0 0;height:900px;background:linear-gradient(#05081a00,#05081a8c 40%,#05081aa6)}p{font:700 54px/1.28 G;margin-bottom:34px;text-shadow:0 3px 16px #050a1a,0 0 5px #050a1a}</style>${L.body}`);
  await page.evaluate(() => document.fonts.ready); await page.screenshot({ path: path.join(src, L.id + ".png"), omitBackground: true });
}
await browser.close();
// la música: los mismos pedazos, cosidos justo antes del golpe del compás
const [[, A], [B, C]] = CUTS, sound = `[${TEXT.length + 1}:a]asplit[m0][m1];[m0]atrim=0:${A - BEFORE},asetpts=PTS-STARTPTS[p];[m1]atrim=${B - BEFORE - SEAM}:${C + 1},asetpts=PTS-STARTPTS[q];`
  + `[p][q]acrossfade=d=${SEAM}:c1=qsin:c2=qsin,apad,atrim=0:${total},afade=out:st=${total - 1.1}:d=1.1[s]`;
const layers = TEXT.map((L, i) => `[${i + 1}:v]format=rgba,fade=in:st=${L.from}:d=0.35:alpha=1${L.to ? `,fade=out:st=${L.to - 0.3}:d=0.3:alpha=1` : ""}[t${i}];[v${i}][t${i}]overlay=format=gbrp:shortest=1[v${i + 1}];`).join("");
execFileSync("ffmpeg", ["-v", "error", "-y", "-framerate", fps, "-i", path.join(tmp, "%04d.jpg"), ...TEXT.flatMap((L) => ["-loop", "1", "-t", String(total + 1), "-framerate", fps, "-i", path.join(src, L.id + ".png")]), "-i", music,
  "-filter_complex", `[0:v]scale=1080:1920:in_range=full:in_color_matrix=bt601,format=gbrp[v0];${layers}[v${TEXT.length}]fade=out:st=${total - 0.45}:d=0.45,scale=out_color_matrix=bt709:out_range=tv,format=yuv420p[v];${sound}`,
  "-map", "[v]", "-map", "[s]", "-c:v", "libx264", "-preset", "medium", "-crf", "17", "-maxrate", "22000k", "-bufsize", "30000k", "-profile:v", "high", "-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709",
  "-c:a", "aac", "-b:a", "256k", "-t", String(total), "-movflags", "+faststart", out], { stdio: "inherit" });
fs.rmSync(tmp, { recursive: true, force: true });
console.log(out, total.toFixed(2), "s", (fs.statSync(out).size / 1e6).toFixed(1), "MB");
