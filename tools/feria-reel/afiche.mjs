// EL AFICHE DE LA FERIA, con su código QR.
//
//   node tools/feria-reel/afiche.mjs <fondo.jpg> <salida.jpg> [enlace]
//
// El fondo es un cuadro del juego (`record.mjs`); el código lo saca `segno` y se comprueba leyéndolo de la imagen TERMINADA
// (`zxing-cpp`), también achicada como la muestra una red social. pip install segno zxing-cpp pillow
import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";
import { py, qrSvg } from "./qr.mjs";

const [back, out, link = "https://churchill.jcampos.dev/?qr=urtech"] = process.argv.slice(2), root = path.resolve(import.meta.dirname, "../..");
const b64 = (f) => fs.readFileSync(path.join(root, f)).toString("base64"), bg = fs.readFileSync(back).toString("base64");
const code = qrSvg(link);
const html = `<style>@font-face{font-family:B;src:url(data:font/woff2;base64,${b64("node_modules/@fontsource/bungee/files/bungee-latin-400-normal.woff2")})}@font-face{font-family:G;font-weight:700;src:url(data:font/woff2;base64,${b64("node_modules/@fontsource/space-grotesk/files/space-grotesk-latin-700-normal.woff2")})}
*{margin:0;box-sizing:border-box}body{width:1080px;height:1350px;overflow:hidden;position:relative;color:#fff;font:700 34px G;text-align:center;background:#0b1226 url(data:image/jpeg;base64,${bg}) 50% ${process.env.BACK_Y || "40%"}/cover}
.veil{position:absolute;inset:0;background:linear-gradient(#0b1226e8,#0b122633 27%,#0b122600 44%,#0b1226b0 62%,#0b1226f2)}
.b{font-family:B;font-weight:400;line-height:.98;text-shadow:0 7px 0 #0b1226,0 0 46px #0b1226}
.top{position:absolute;left:40px;right:40px;top:52px}.kicker{font-size:36px;letter-spacing:.02em;text-shadow:0 2px 12px #0b1226}.kicker b{color:#ffd166}
h1{font-size:132px;margin-top:14px}.gold{color:#ffd166}
.row{position:absolute;left:54px;right:54px;bottom:58px;display:flex;gap:44px;align-items:center;text-align:left}
.qr{flex:none;width:452px;height:452px;padding:36px;border-radius:44px;background:#fff8ea;box-shadow:0 0 0 8px #ffd166,0 0 0 16px #c2187c,0 0 90px #ff4fb488}
.say .b{font-size:62px}.say p{margin-top:20px;font-size:36px;line-height:1.25;text-shadow:0 2px 12px #0b1226}.url{display:inline-block;margin-top:24px;padding:12px 20px;border-radius:16px;background:#ffd166;color:#14103a;font-size:31px}</style>
<div class="veil"></div><div class="top"><div class="kicker"><b>♪</b> DJ Urtech te invita a</div><h1 class="b">La feria<br><span class="gold">del Paseo</span></h1></div>
<div class="row"><div class="qr">${code}</div>
<div class="say"><div class="b">Escaneá<br>y montate</div><p>Un pase gratis para cada juego.</p><div class="url">churchill.jcampos.dev</div></div></div>`;
const browser = await chromium.launch(), page = await browser.newPage({ viewport: { width: 1080, height: 1350 } });
await page.setContent(html); await page.evaluate(() => document.fonts.ready);
fs.mkdirSync(path.dirname(out), { recursive: true });
await page.screenshot({ path: out, type: "jpeg", quality: 93 }); await browser.close();
const read = py("import sys,json,zxingcpp\nfrom PIL import Image\nim=Image.open(sys.argv[1])\nprint(json.dumps([[b.text for b in zxingcpp.read_barcodes(im.resize((int(im.width*k),int(im.height*k))))] for k in (1,.5,.3)]))", out);
const ok = JSON.parse(read).every((r) => r.length === 1 && r[0] === link);
console.log(ok ? "ok" : "FALLA", out, read.trim()); process.exit(ok ? 0 : 1);
