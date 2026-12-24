// EL AFICHE DE LA FERIA, con su código QR.
//
//   node tools/feria-reel/afiche.mjs <fondo.jpg> <salida.jpg> [enlace]
//
// El fondo es un cuadro del juego (`record.mjs`); el código lo saca `segno` y se comprueba leyéndolo de la imagen TERMINADA
// (`zxing-cpp`), también achicada como la muestra una red social. pip install segno zxing-cpp pillow
import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";
import { BRAND_CSS, FONTS, djLogo, gameLogo, grad } from "./marca.mjs";
import { py, qrSvg } from "./qr.mjs";

const [back, out, link = "https://churchill.jcampos.dev/?qr=urtech"] = process.argv.slice(2), root = path.resolve(import.meta.dirname, "../..");
const bg = fs.readFileSync(back).toString("base64");
const code = qrSvg(link);
const html = `<style>${FONTS}${BRAND_CSS}
*{margin:0;box-sizing:border-box}body{width:1080px;height:1350px;overflow:hidden;position:relative;color:var(--white);font:700 34px G;text-align:center;background:var(--page) url(data:image/jpeg;base64,${bg}) 50% ${process.env.BACK_Y || "40%"}/cover}
.veil{position:absolute;inset:0;background:linear-gradient(#0a0414f0,#0a041499 24%,#0a041400 42%,#0a0414b8 60%,#0a0414f7 78%)}
.top{position:absolute;left:0;right:0;top:40px}.kicker{margin:26px 0 12px;font-size:36px;text-shadow:0 2px 12px var(--page)}
.row{position:absolute;left:54px;right:54px;bottom:54px;display:flex;gap:50px;align-items:center}
.qr{flex:none;width:452px;height:452px;padding:36px;border-radius:44px;background:var(--white);box-shadow:0 0 0 8px var(--gold),0 0 0 16px var(--magenta),0 0 90px #ff3d8088}
.say{flex:1;display:flex;flex-direction:column;align-items:center}.say h2{font:400 56px/1.02 B;text-shadow:0 6px 0 var(--page)}.say p{margin:12px 0 18px;font-size:31px}.say .pill{padding:13px 24px;font-size:30px}.dj{margin-top:34px;filter:drop-shadow(0 0 22px #ff3d80aa)}</style>
<div class="veil"></div><div class="top">${gameLogo(150)}<div class="kicker">DJ Urtech te invita a</div>${grad("LA FERIA", 124)}<br>${grad("DEL PASEO", 124)}</div>
<div class="row"><div class="qr">${code}</div>
<div class="say"><h2>Escaneá<br>y montate</h2><p>Un pase gratis para cada juego</p><div class="pill">churchill.jcampos.dev</div><div class="dj">${djLogo(170)}</div></div></div>`;
const browser = await chromium.launch(), page = await browser.newPage({ viewport: { width: 1080, height: 1350 } });
await page.setContent(html); await page.evaluate(() => document.fonts.ready);
fs.mkdirSync(path.dirname(out), { recursive: true });
await page.screenshot({ path: out, type: "jpeg", quality: 93 }); await browser.close();
const read = py("import sys,json,zxingcpp\nfrom PIL import Image\nim=Image.open(sys.argv[1])\nprint(json.dumps([[b.text for b in zxingcpp.read_barcodes(im.resize((int(im.width*k),int(im.height*k))))] for k in (1,.5,.3)]))", out);
const ok = JSON.parse(read).every((r) => r.length === 1 && r[0] === link);
console.log(ok ? "ok" : "FALLA", out, read.trim()); process.exit(ok ? 0 : 1);
