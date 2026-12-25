// MONTA EL REEL DEL NACIMIENTO: los cuadros de `grabar.mjs`, la música de `musica.mjs` y el enlace al final (sin código QR).
//
//   node tools/nacimiento/montar.mjs <carpeta de cuadros> <musica.wav> <salida.mp4>
//
// Al final, abajo, el logo y la dirección, con la pólvora corriendo y el saludo del juego arriba.
import { chromium } from "playwright";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { BRAND_CSS, FONTS, gameLogo } from "../feria-reel/marca.mjs";

const [src, music, out] = process.argv.slice(2), FPS = 30, HOLD = 0;
const frames = fs.readdirSync(src).filter((f) => /^\d{4}\.jpg$/.test(f)).sort();
frames.forEach((f, i) => { if (+f.slice(0, 4) !== i) throw Error(`falta el cuadro ${i}`); });
const total = frames.length / FPS + HOLD, card = path.join(src, "cierre.png"), open = path.join(src, "apertura.png");
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM }), page = await browser.newPage({ viewport: { width: 1080, height: 1920 } });
const layer = async (file, body) => {
  await page.setContent(`<style>${FONTS}${BRAND_CSS}*{margin:0;box-sizing:border-box}body{width:1080px;height:1920px;position:relative;background:transparent;color:var(--white);font:700 44px G;text-align:center}
.mid{position:absolute;left:0;right:0}.pill{padding:18px 36px;font-size:42px}p{text-shadow:0 3px 16px #050a1a,0 0 4px #050a1a}</style>${body}`);
  await page.evaluate(() => document.fonts.ready); await page.screenshot({ path: file, omitBackground: true });
};
await layer(open, `<div class="mid" style="top:210px">${gameLogo(170)}<p style="margin-top:34px;font-size:50px">La Villa Navideña<br>del Parque Mora y Cañas</p></div>`);
await layer(card, `<div class="mid" style="bottom:150px"><p style="margin-bottom:30px;font-size:44px;line-height:1.3">Con cariño, les deseamos<br>una muy feliz Navidad</p>${gameLogo(150)}<br><div class="pill" style="margin-top:26px">churchill.jcampos.dev</div></div>`);
await browser.close();
const cardAt = frames.length / FPS - 4.4;
const ff = (args) => execFileSync("ffmpeg", ["-v", "error", "-y", ...args], { stdio: "inherit" });
ff(["-framerate", String(FPS), "-i", path.join(src, "%04d.jpg"), "-loop", "1", "-t", "4", "-framerate", String(FPS), "-i", open, "-loop", "1", "-t", String(total), "-framerate", String(FPS), "-i", card, "-i", music,
  "-filter_complex", `[0:v]tpad=stop_mode=clone:stop_duration=${HOLD}[a];[1:v]format=rgba,fade=in:st=0.5:d=0.5:alpha=1,fade=out:st=3.3:d=0.5:alpha=1[o];[a][o]overlay=eof_action=pass[b];`
  + `[2:v]format=rgba,fade=in:st=${cardAt}:d=0.6:alpha=1[c];[b][c]overlay=shortest=1,fade=out:st=${total - 0.5}:d=0.5,format=yuv420p[v];`
  + `[3:a]apad,atrim=0:${total},afade=out:st=${total - 1.2}:d=1.2[s]`,
  "-map", "[v]", "-map", "[s]", "-c:v", "libx264", "-preset", "medium", "-crf", "18", "-maxrate", "14000k", "-bufsize", "20000k", "-c:a", "aac", "-b:a", "192k", "-t", String(total), "-movflags", "+faststart", out]);
console.log(out, total.toFixed(1), "s", (fs.statSync(out).size / 1e6).toFixed(1), "MB");
