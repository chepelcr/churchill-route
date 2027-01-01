// LAS DOS IMÁGENES DE LA PUBLICACIÓN DE AÑO NUEVO (1080 × 1350): el saludo y la invitación con su código QR.
//
//   node tools/fin-de-ano/imagenes.mjs <foto del 2027.jpg> <foto de tu personaje.jpg> <carpeta de salida>
//
// Las fotos son cuadros del juego sin texto: `ANO=1 LIMPIO=1 CADA=438 node tools/nacimiento/grabar.mjs <carpeta> 19.4 34.1 1620`.
// El código se comprueba leyéndolo de la imagen terminada, también achicada. pip install segno zxing-cpp pillow
import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";
import { BRAND_CSS, FONTS, gameLogo, grad } from "../feria-reel/marca.mjs";
import { py, qrSvg } from "../feria-reel/qr.mjs";

const [year, hero, dest, link = "https://churchill.jcampos.dev/?qr=ano-nuevo"] = process.argv.slice(2);
const photo = (f, y) => `var(--page) url(data:image/jpeg;base64,${fs.readFileSync(f).toString("base64")}) 50% ${y}/cover`;
const sheet = (bg, css, body) => `<style>${FONTS}${BRAND_CSS}*{margin:0;box-sizing:border-box}body{width:1080px;height:1350px;overflow:hidden;position:relative;color:var(--white);font:700 38px/1.3 G;text-align:center;background:${bg}}
.veil{position:absolute;inset:0}.mid{position:absolute;left:0;right:0}p{text-shadow:0 2px 14px #050a1a,0 0 5px #050a1a}${css}</style><div class="veil"></div>${body}`;

const saludo = sheet(photo(year, process.env.ANO_Y || "62%"), `.veil{background:linear-gradient(#0a0414e0,#0a041480 24%,#0a041400 36%,#0a041400 68%,#0a0414a8 82%,#0a0414f0)}`,
  `<div class="mid" style="top:54px">${grad("Feliz Año Nuevo,", 94)}<br><div style="height:14px"></div>${grad("Puntarenas", 128)}</div>
   <div class="mid" style="bottom:50px"><p style="margin:0 90px 30px">Que el 2027 te traiga paseos al Faro, tardes de churchill y a la gente que querés bien cerquita.</p>${gameLogo(118)}</div>`);
const invita = sheet(photo(hero, process.env.HERO_Y || "100%"), `.veil{background:linear-gradient(#0a0414f0,#0a0414a0 20%,#0a041400 30%,#0a041400 58%,#0a0414d8 70%,#0a0414fa 80%)}
.row{position:absolute;left:54px;right:54px;bottom:54px;display:flex;gap:44px;align-items:center}
.qr{flex:none;width:410px;height:410px;padding:32px;border-radius:42px;background:var(--white);box-shadow:0 0 0 8px var(--gold),0 0 0 16px var(--magenta),0 0 90px #ff3d8088}
.say{flex:1}.say h2{font:400 50px/1.04 B;text-shadow:0 6px 0 var(--page)}.say p{margin:12px 0 18px;font-size:31px}.say .pill{padding:13px 22px;font-size:29px;margin-bottom:24px}`,
  `<div class="mid" style="top:48px">${grad("El bailongo es", 92)}<br><div style="height:10px"></div>${grad("en el juego", 104)}</div>
   <div class="row"><div class="qr">${qrSvg(link)}</div><div class="say"><h2>Escaneá<br>y entrá</h2><p>Te regalamos un pase para cada juego de la feria</p><div class="pill">churchill.jcampos.dev</div>${gameLogo(98)}</div></div>`);

const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM }), page = await browser.newPage({ viewport: { width: 1080, height: 1350 } });
fs.mkdirSync(dest, { recursive: true });
const out = {};
for (const [id, html] of Object.entries({ "ano-nuevo-saludo": saludo, "ano-nuevo-qr": invita })) {
  await page.setContent(html); await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: out[id] = path.join(dest, id + ".jpg"), type: "jpeg", quality: 93 });
}
await browser.close();
const read = py("import sys,json,zxingcpp\nfrom PIL import Image\nim=Image.open(sys.argv[1])\nprint(json.dumps([[b.text for b in zxingcpp.read_barcodes(im.resize((int(im.width*k),int(im.height*k))))] for k in (1,.5,.3)]))", out["ano-nuevo-qr"]);
const ok = JSON.parse(read).every((r) => r.length === 1 && r[0] === link);
console.log(ok ? "el código se lee bien" : "FALLA el código", read.trim()); process.exit(ok ? 0 : 1);
