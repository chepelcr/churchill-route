// MONTA EL REEL DEL CÓDIGO: el código QR se desvanece en un navegador, el navegador se abre a pantalla completa, y adentro ya
// está el juego: la invitación, la carga y la bajada a la feria (`entrada-qr.mjs`).
//
//   node tools/feria-reel/montar-qr.mjs <carpeta de entrada-qr> <fondo.jpg> <musica.wav> <salida.mp4> [t,t…]
//
// La música es un tramo de `render-dj.mjs` con `QR_MIX` (`plan.js`). Con una lista de segundos sólo saca esos cuadros, para mirarlos.
import { chromium } from "playwright";
import { execFileSync, spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { FPS, QR_MIX } from "./plan.js";
import { BRAND_CSS, FONTS, djLogo, gameLogo, grad, studioLogo } from "./marca.mjs";
import { qrSvg } from "./qr.mjs";

const [src, back, music, out, only] = process.argv.slice(2), root = path.resolve(import.meta.dirname, "../..");
const dj = JSON.parse(fs.readFileSync(path.join(root, "src/assets/audio.json"))).voices.dj, bar = 240 / dj.bpm, total = QR_MIX.reduce((n, m) => n + m.bars, 0) * bar;
const LINK = "https://churchill.jcampos.dev/?qr=urtech", b64 = (f) => fs.readFileSync(path.join(root, f)).toString("base64");
const files = (d) => fs.readdirSync(path.join(src, d)).filter((f) => f.endsWith(".jpg")).sort().map((f) => path.join(src, d, f));
const invite = files("invitacion").slice(4), fair = files("feria");
// segundos: el navegador aparece, se abre entero, la cámara empieza a bajar (con el golpe de la canción) y sale el cierre
const T = { web: 2.5, full: 4.5, fair: 4 * bar, end: total - 3.6 };
const html = `<style>${FONTS}${BRAND_CSS}
*{margin:0;box-sizing:border-box}body{width:1080px;height:1920px;overflow:hidden;position:relative;background:var(--page);color:var(--white);font:700 40px G;text-align:center}
.fill{position:absolute;inset:0}.b{font-family:B;font-weight:400;line-height:1;text-shadow:0 7px 0 #0a0414,0 0 46px #0a0414}.gold{color:#facb39}
#bg{background:url(data:image/jpeg;base64,${fs.readFileSync(back).toString("base64")}) center/cover;filter:blur(14px) brightness(.55);transform:scale(1.08)}
.qr{width:640px;height:640px;margin:0 auto;padding:50px;border-radius:60px;background:#fff8ec;box-shadow:0 0 0 10px #facb39,0 0 0 20px #d0268c,0 0 120px #ff4fb488}
#code .kick{position:absolute;left:0;right:0;top:290px;font-size:46px}.logo{position:absolute;left:0;right:0;top:90px}.djs{position:absolute;left:0;right:0;display:flex;justify-content:center;align-items:center;gap:80px}#code h1{position:absolute;left:0;right:0;top:360px}#code .qr{position:absolute;left:220px;top:690px}#code .say{position:absolute;left:0;right:0;top:1420px;font-size:76px}
#finder{position:absolute;left:160px;top:630px;width:760px;height:760px}#finder i{position:absolute;width:110px;height:110px;border:12px solid #fff;border-radius:34px}
#finder i:nth-child(1){left:0;top:0;border-right:0;border-bottom:0;border-radius:34px 0 0 0}#finder i:nth-child(2){right:0;top:0;border-left:0;border-bottom:0;border-radius:0 34px 0 0}#finder i:nth-child(3){left:0;bottom:0;border-right:0;border-top:0;border-radius:0 0 0 34px}#finder i:nth-child(4){right:0;bottom:0;border-left:0;border-top:0;border-radius:0 0 34px 0}
#web{position:absolute;overflow:hidden;background:#e9eef0;box-shadow:0 40px 120px #000a}
#bar{position:absolute;left:0;right:0;top:0;height:130px;display:flex;align-items:center;gap:20px;padding:0 34px;background:#eef1f4}#bar b{flex:none;width:26px;height:26px;border-radius:50%}
#url{flex:1;height:74px;border-radius:37px;background:#fff;color:#28303c;font-size:34px;line-height:74px;text-align:left;padding:0 34px;white-space:nowrap;overflow:hidden}
#game{position:absolute;left:0;object-fit:cover;object-position:50% 50%;background:#dfe9ea}
#end{background:linear-gradient(#0a0414e6,#0a0414a6 45%,#0a0414f0)}#end h1{position:absolute;left:0;right:0;top:330px}#end .qr{position:absolute;left:220px;top:640px}#end p{position:absolute;left:80px;right:80px;top:1390px;font-size:50px}
.url{position:absolute;left:50%;top:1510px;transform:translateX(-50%);padding:20px 40px;border-radius:26px;background:#facb39;color:#14103a;font-size:52px;white-space:nowrap}</style>
<div id="bg" class="fill"></div>
<div id="code" class="fill"><div class="logo">${gameLogo(170)}</div><div class="kick">DJ Urtech te invita a</div><h1>${grad("LA FERIA", 138)}<br>${grad("DEL PASEO", 138)}</h1><div class="qr">${qrSvg(LINK)}</div><div id="finder"><i></i><i></i><i></i><i></i></div><div class="say b">Escaneá el código</div><div class="djs" style="top:1600px">${djLogo(190)}</div></div>
<div id="web"><img id="game"><div id="bar"><b style="background:#ff5f57"></b><b style="background:#febc2e"></b><b style="background:#28c840"></b><div id="url"></div></div></div>
<div id="end" class="fill"><div class="logo">${gameLogo(190)}</div><h1>${grad("ESCANEÁ", 112)}<br>${grad("Y MONTATE", 112)}</h1><div class="qr">${qrSvg(LINK)}</div><p>Un pase gratis para cada juego</p><div class="url">churchill.jcampos.dev</div><div class="djs" style="top:1660px">${djLogo(170)}${studioLogo(120)}</div></div>`;
const browser = await chromium.launch(), page = await browser.newPage({ viewport: { width: 1080, height: 1920 } });
await page.route("http://reel.local/**", (r) => { const u = new URL(r.request().url()); return u.pathname === "/" ? r.fulfill({ contentType: "text/html; charset=utf-8", body: html }) : r.fulfill({ contentType: "image/jpeg", body: fs.readFileSync(u.searchParams.get("f")) }); });
await page.goto("http://reel.local/"); await page.evaluate(() => document.fonts.ready);
const draw = (t) => page.evaluate(async ({ t, T, total, img }) => {
  const $ = (id) => document.getElementById(id), clamp = (x) => Math.max(0, Math.min(1, x)), ease = (x) => { x = clamp(x); return x * x * (3 - 2 * x); };
  // el código respira y el visor del teléfono se cierra sobre él; después todo se va
  const gone = ease((t - T.web) / 0.55), lock = ease((t - 0.5) / 0.9);
  $("code").style.opacity = 1 - gone; $("code").style.transform = `scale(${1 + 0.12 * gone + 0.012 * Math.sin(t * 6.5)})`;
  $("finder").style.transform = `scale(${1.32 - 0.32 * lock})`; $("finder").style.opacity = clamp(t / 0.3);
  for (const i of $("finder").children) i.style.borderColor = t > 1.45 ? "#facb39" : "#fff";
  // la ventana entra chiquita, se escribe el enlace y se abre hasta que no queda navegador
  const inn = ease((t - T.web - 0.1) / 0.5), full = ease((t - T.full) / 0.75), mix = (a, b) => a + (b - a) * full, H = mix(130, 0);
  const x = mix(70, 0), y = mix(280, 0), w = 1080 - 2 * x, h = mix(1360, 1920);
  Object.assign($("web").style, { left: `${x}px`, top: `${y}px`, width: `${w}px`, height: `${h}px`, borderRadius: `${mix(44, 0)}px`, opacity: inn, transform: `translateY(${(1 - inn) * 90}px) scale(${0.86 + 0.14 * inn})` });
  $("bar").style.top = `${H - 130}px`;
  const url = "churchill.jcampos.dev/?qr=urtech"; $("url").textContent = url.slice(0, Math.round(url.length * clamp((t - T.web - 0.35) / 0.8)));
  Object.assign($("game").style, { top: `${H}px`, width: `${w}px`, height: `${h - H}px`, opacity: ease((t - T.web - 1.1) / 0.3) });
  $("end").style.opacity = ease((t - T.end) / 0.5);
  if (img && $("game").dataset.f !== img) { $("game").dataset.f = img; $("game").src = "/f?f=" + encodeURIComponent(img); await $("game").decode(); }
}, { t, T, total, img: t < T.web + 1 ? invite[0] : t < T.fair ? invite[Math.min(invite.length - 1, Math.floor((t - T.web - 1) * FPS))] : fair[Math.min(fair.length - 1, Math.floor((t - T.fair) * FPS))] });
if (only) {
  fs.mkdirSync(out, { recursive: true });
  for (const t of only.split(",")) { await draw(+t); await page.screenshot({ path: path.join(out, `${t}.jpg`), type: "jpeg", quality: 85 }); }
  await browser.close(); process.exit(0);
}
const ff = spawn("ffmpeg", ["-v", "error", "-y", "-f", "image2pipe", "-c:v", "mjpeg", "-framerate", String(FPS), "-i", "-", "-i", music, "-filter_complex", `[0:v]fade=in:d=0.25,fade=out:st=${(total - 0.5).toFixed(3)}:d=0.5,format=yuv420p[v];[1:a]apad,atrim=0:${total},afade=in:d=0.05,afade=out:st=${(total - 1.4).toFixed(3)}:d=1.4[a]`, "-map", "[v]", "-map", "[a]", "-c:v", "libx264", "-preset", "medium", "-crf", "17", "-c:a", "aac", "-b:a", "256k", "-t", String(total), "-movflags", "+faststart", out], { stdio: ["pipe", "inherit", "inherit"] });
const done = new Promise((r) => ff.on("close", r));
for (let i = 0; i < Math.round(total * FPS); i++) { await draw(i / FPS); if (!ff.stdin.write(await page.screenshot({ type: "jpeg", quality: 95 }))) await new Promise((r) => ff.stdin.once("drain", r)); }
ff.stdin.end(); if (await done) process.exit(1);
await browser.close();
execFileSync("ffmpeg", ["-v", "error", "-y", "-i", out, "-c:v", "libx264", "-preset", "medium", "-b:v", "3800k", "-maxrate", "6000k", "-bufsize", "9000k", "-c:a", "aac", "-b:a", "160k", "-movflags", "+faststart", out.replace(/\.mp4$/, "-redes.mp4")], { stdio: "inherit" });
console.log(out, total.toFixed(2), "s");
