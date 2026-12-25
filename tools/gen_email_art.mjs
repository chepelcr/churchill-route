// tools/gen_email_art.mjs — LAS IMÁGENES DE LOS CORREOS DE LA CUENTA: el encabezado (claro y oscuro) con el emblema y el
// título en Bungee junto al logo de Tsuru, y el pie con las olas del arranque. Un correo no carga la letra del juego, así que la marca va en imagen.
//   node tools/gen_email_art.mjs          escribe public/email/*.png
// Los correos viven en otro repositorio y las piden a https://churchill.jcampos.dev/email/. El logo de Tsuru
// (`brand/partners/`) es el del sitio de Tsuru, sin su lema.
import { readFileSync } from "node:fs";
import { chromium } from "playwright";

const at = (p) => new URL(`../${p}`, import.meta.url);
const uri = (p, type) => `data:${type};base64,${readFileSync(at(p), "base64")}`;
const bungee = uri("node_modules/@fontsource/bungee/files/bungee-latin-400-normal.woff2", "font/woff2");
const emblem = uri("src/assets/branding/churchill-boot.webp", "image/webp");
const logo = { light: uri("brand/partners/tsuru-light.png", "image/png"), dark: uri("brand/partners/tsuru-dark.png", "image/png") };
const css = readFileSync(at("brand/brand.css"), "utf8");
const W = 1200;

/** Una franja de olas de borde a borde; `y` la altura media de la cresta, hasta el fondo `h`. */
const wave = (n, y, amp, shift, fill, h, foam = 0.5) => {
  const w = W / n;
  let line = `M${-w * shift} ${y}`;
  for (let i = 0; i <= n; i++) line += ` q${w / 4} ${-amp} ${w / 2} 0 t${w / 2} 0`;
  return `<path d="${line} V${h} H${-w} Z" fill="${fill}"/><path d="${line}" fill="none" stroke="#FFF8EC" stroke-width="4" opacity="${foam}"/>`;
};
const sea = (h, y, last) => `<svg width="${W}" height="${h}" style="position:absolute;inset:0">
  ${wave(3, y, 34, 0.2, "var(--lrc-lagoon-border)", h)}${wave(2, y + 26, 40, 0.55, "var(--lrc-sky)", h)}
  ${wave(3, y + 58, 32, 0.7, "var(--lrc-lagoon-strong)", h)}${wave(2, y + 96, 40, 0.1, last, h, 0.35)}</svg>`;

const page = (h, body) => `<style>${css}@font-face{font-family:Bungee;src:url(${bungee})}body{margin:0;width:${W}px;height:${h}px;position:relative;overflow:hidden}</style>${body}`;
const header = (dark) => page(620, `
  <div style="position:absolute;inset:0;background:${dark
    ? "radial-gradient(ellipse at 50% 30%,var(--lrc-harbor-light),var(--lrc-harbor) 75%)" : "radial-gradient(ellipse at 50% 30%,var(--lrc-lagoon-wash),var(--lrc-lagoon) 66%,var(--lrc-sky) 130%)"}"></div>
  <div style="position:absolute;inset:44px 0 auto;display:flex;gap:44px;align-items:center;justify-content:center">
    <img src="${emblem}" width="224" height="224">
    <div style="font:400 104px/1.04 Bungee;color:${dark ? "var(--lrc-cream)" : "var(--lrc-lagoon-ink)"}">LA RUTA DEL<br>CHURCHILL</div>
  </div>
  <div style="position:absolute;inset:296px 0 auto;display:flex;gap:34px;align-items:center;justify-content:center">
    <svg width="34" height="34" viewBox="0 0 34 34" style="margin-top:30px"><path d="M4 4 30 30M30 4 4 30" stroke="${dark ? "#BFF0D6" : "#3D605D"}" stroke-width="7" stroke-linecap="round"/></svg>
    <img src="${logo[dark ? "dark" : "light"]}" height="138">
  </div>
  ${sea(620, 482, dark ? "#123049" : "#FFFFFF")}`);
const footer = page(300, `${sea(300, 40, "var(--lrc-ocean)")}
  <img src="${logo.dark}" height="104" style="position:absolute;left:50%;top:172px;transform:translateX(-50%)">`);

const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM });
try {
  for (const [name, html, h] of [["header", header(false), 620], ["header-dark", header(true), 620], ["footer", footer, 300]]) {
    const p = await browser.newPage({ viewport: { width: W, height: h } });
    await p.setContent(html);
    await p.evaluate(() => document.fonts.ready);
    await p.screenshot({ path: at(`public/email/${name}.png`).pathname, omitBackground: true });
  }
} finally { await browser.close(); }
