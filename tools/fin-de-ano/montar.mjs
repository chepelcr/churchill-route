// MONTA EL REEL DE AÑO NUEVO: los cuadros de `tools/nacimiento/grabar.mjs` (ANO=1), la música de `musica.mjs` (ANO=1) y la
// invitación al bailongo del juego al final.
//
//   node tools/fin-de-ano/montar.mjs <carpeta de cuadros> <musica.wav> <salida.mp4> [ancho]
//
// El saludo «Feliz Año Nuevo, Puntarenas» ya viene en los cuadros: lo escribe el juego sobre el 2027 de pólvora.
import { chromium } from "playwright";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { BRAND_CSS, FONTS, gameLogo } from "../feria-reel/marca.mjs";

const [src, music, out, width = "1080"] = process.argv.slice(2), FPS = 30;
const frames = fs.readdirSync(src).filter((f) => /^\d{4}\.jpg$/.test(f)).sort();
frames.forEach((f, i) => { if (+f.slice(0, 4) !== i) throw Error(`falta el cuadro ${i}`); });
const total = frames.length / FPS, file = (n) => path.join(src, n);
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM }), page = await browser.newPage({ viewport: { width: 1080, height: 1920 } });
const layer = async (name, body) => {
  await page.setContent(`<style>${FONTS}${BRAND_CSS}*{margin:0;box-sizing:border-box}body{width:1080px;height:1920px;position:relative;background:transparent;color:var(--white);font:700 44px G;text-align:center}
.mid{position:absolute;left:0;right:0}.pill{padding:18px 36px;font-size:42px}p{text-shadow:0 3px 16px #050a1a,0 0 4px #050a1a}</style>${body}`);
  await page.evaluate(() => document.fonts.ready); await page.screenshot({ path: file(name), omitBackground: true });
};
await layer("apertura.png", `<div class="mid" style="top:210px">${gameLogo(170)}</div>`);
await layer("cierre.png", `<div class="mid" style="bottom:170px"><p style="margin-bottom:30px;font-size:46px;line-height:1.3">El bailongo de fin de año<br>es en el juego: te esperamos<br>en el Faro y en la feria</p>${gameLogo(150)}<br><div class="pill" style="margin-top:26px">churchill.jcampos.dev</div></div>`);
await browser.close();
const at = total - 4.2;
const still = (name, t) => ["-loop", "1", "-t", String(t), "-framerate", String(FPS), "-i", file(name)];
execFileSync("ffmpeg", ["-v", "error", "-y", "-framerate", String(FPS), "-i", file("%04d.jpg"), ...still("apertura.png", 4), ...still("cierre.png", total), "-i", music,
  "-filter_complex", `[0:v]scale=1080:1920:flags=lanczos[a];[1:v]format=rgba,fade=in:st=0.3:d=0.4:alpha=1,fade=out:st=2.6:d=0.5:alpha=1[o];[a][o]overlay=eof_action=pass[b];`
  + `[2:v]format=rgba,fade=in:st=${at}:d=0.6:alpha=1[c];[b][c]overlay=shortest=1,fade=out:st=${total - 0.5}:d=0.5,scale=${width}:-2,format=yuv420p[v];`
  + `[3:a]apad,atrim=0:${total},afade=out:st=${total - 1.2}:d=1.2[s]`,
  "-map", "[v]", "-map", "[s]", "-c:v", "libx264", "-preset", "medium", "-crf", "18", "-maxrate", "14000k", "-bufsize", "20000k", "-c:a", "aac", "-b:a", "256k", "-t", String(total), "-movflags", "+faststart", out], { stdio: "inherit" });
console.log(out, total.toFixed(1), "s", (fs.statSync(out).size / 1e6).toFixed(1), "MB");
