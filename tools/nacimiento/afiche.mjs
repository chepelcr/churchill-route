// EL AFICHE DE NOCHEBUENA, con su código QR a la villa.
//
//   node tools/nacimiento/afiche.mjs <fondo.png> <salida.jpg> [enlace]
//   … <salida.jpg> sin-qr        sólo el saludo, con el logo abajo
//
// El fondo es el final de la función en el Faro (`tools/shot-nativity.mjs … 32 540 675` con DPR=2). El código se comprueba
// leyéndolo de la imagen terminada, también achicada. pip install segno zxing-cpp pillow
import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";
import { BRAND_CSS, FONTS, gameLogo, grad } from "../feria-reel/marca.mjs";
import { py, qrSvg } from "../feria-reel/qr.mjs";

const [back, out, link = "https://churchill.jcampos.dev/?qr=feliz-navidad"] = process.argv.slice(2);
const plain = link === "sin-qr";
const bg = fs.readFileSync(back).toString("base64");
const foot = plain
  ? `<div class="end">${gameLogo(124)}<div class="pill">churchill.jcampos.dev</div></div>`
  : `<div class="row"><div class="qr">${qrSvg(link)}</div><div class="say">${gameLogo(104)}<p>Escaneá el código y entrá a la Villa Navideña, con una vuelta gratis en el carrusel.</p><div class="pill">churchill.jcampos.dev</div></div></div>`;
const html = `<style>${FONTS}${BRAND_CSS}
*{margin:0;box-sizing:border-box}body{width:1080px;height:1350px;overflow:hidden;position:relative;color:var(--white);font:700 34px G;text-align:center;background:var(--page) url(data:image/png;base64,${bg}) 50% ${process.env.BACK_Y || "0px"}/${process.env.BACK_W || "1080px"} no-repeat}
.veil{position:absolute;inset:0;background:linear-gradient(#050a1ae6 0,#050a1a80 16%,#050a1a00 20%,#050a1a00 72%,#050a1af2 82%)}
.top{position:absolute;left:44px;top:40px}.row{position:absolute;left:54px;right:54px;bottom:44px;display:flex;gap:40px;align-items:center}
.wish{position:absolute;left:40px;right:40px;top:44px}.wish p{margin:16px 0 12px;font-size:31px;line-height:1.32}.wish i{font-size:30px;font-style:normal;color:var(--gold)}
.qr{flex:none;width:290px;height:290px;padding:22px;border-radius:30px;background:var(--white);box-shadow:0 0 0 7px var(--gold),0 0 70px #facb3966}
.say{flex:1;text-align:left}.say p{margin:14px 0 16px;font-size:28px;line-height:1.28}.say .pill,.end .pill{padding:10px 24px;font-size:29px}
.end{position:absolute;left:0;right:0;bottom:48px;display:flex;flex-direction:column;align-items:center;gap:22px}</style>
<div class="veil"></div>
<div class="wish">${grad("¡FELIZ NAVIDAD, PUNTARENAS!", 55)}<p>Gracias por recorrer el Puerto con nosotros este año.<br>Que esta noche no falten la familia, los abrazos y la paz.</p><i>Con cariño, La Ruta del Churchill</i></div>
${foot}`;
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM }), page = await browser.newPage({ viewport: { width: 1080, height: 1350 } });
await page.setContent(html); await page.evaluate(() => document.fonts.ready);
fs.mkdirSync(path.dirname(out), { recursive: true });
await page.screenshot({ path: out, type: "jpeg", quality: 93 }); await browser.close();
if (plain) { console.log("afiche listo, sin código"); process.exit(0); }
const read = JSON.parse(py("import sys,json,zxingcpp\nfrom PIL import Image\nim=Image.open(sys.argv[1])\nprint(json.dumps([[b.text for b in zxingcpp.read_barcodes(im.resize((int(im.width*k),int(im.height*k))))] for k in (1,.5,.35)]))", out));
if (read.some((r) => r[0] !== link)) { console.error("el código no se lee", read); process.exit(1); }
console.log("afiche listo, el código se lee:", link);
