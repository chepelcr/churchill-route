// LA MARCA DE LAS PIEZAS DE LA FERIA (`afiche.mjs`, `montar.mjs`, `montar-qr.mjs`): el logo de La Ruta del Churchill con su título,
// como en el tráiler; el logo de DJ Urtech, que sale de su registro (`feriaAssets.json → dj.view3d.logo`), y el del estudio.
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "../.."), b64 = (f) => fs.readFileSync(path.join(root, f)).toString("base64");
const face = (n, w, f) => `@font-face{font-family:${n};font-weight:${w};src:url(data:font/woff2;base64,${b64(`node_modules/@fontsource/${f}-normal.woff2`)})}`;
export const FONTS = face("B", 400, "bungee/files/bungee-latin-400") + face("G", 700, "space-grotesk/files/space-grotesk-latin-700");
// la paleta del tráiler (`churchill-trailer/index.html`)
export const BRAND_CSS = `:root{--page:#0a0414;--ink:#0f101f;--plum:#161731;--lemon:#fff187;--amber:#ffe06b;--gold:#facb39;--tangerine:#ff6661;--rose:#ff3d80;--magenta:#d0268c;--white:#fff8ec}
.grad{position:relative;display:inline-block;font-family:B;font-weight:400;line-height:.94;white-space:nowrap}.grad::before{content:attr(data-t);position:absolute;left:0;top:0;color:var(--page);-webkit-text-stroke:.13em var(--page);text-shadow:.055em .07em 0 var(--magenta),0 0 .4em #d0268cbf}
.grad span{position:relative;color:transparent;-webkit-background-clip:text;background-clip:text;background-image:linear-gradient(180deg,var(--lemon) 4%,var(--tangerine) 56%,var(--magenta))}
.game{display:inline-flex;align-items:center;gap:22px;text-align:left}.game img{border-radius:50%;filter:drop-shadow(0 8px 26px #000a)}.game .grad{display:block}
.pill{display:inline-block;border:3px solid var(--gold);border-radius:999px;background:#0f101fdb;color:var(--white);white-space:nowrap}`;
export const grad = (text, px) => `<div class="grad" data-t="${text}" style="font-size:${px}px"><span>${text}</span></div>`;
/** El logo del juego, de `px` de alto, con su nombre al lado. */
export const gameLogo = (px) => `<div class="game"><img src="data:image/png;base64,${b64("assets/icon.png")}" style="width:${px}px;height:${px}px"><div>${grad("LA RUTA DEL", px * 0.3)}${grad("CHURCHILL", px * 0.41)}</div></div>`;
export const studioLogo = (px) => `<img src="data:image/png;base64,${b64("public/branding/pacific-code-labs.png")}" style="height:${px}px">`;

/** El logo de DJ Urtech como SVG de `px` de alto: `mark` la figura, `name` el nombre, `tag` la raya con «DJ». */
export function djLogo(px, ink = "#fff8ec") {
  const L = JSON.parse(fs.readFileSync(path.join(root, "src/render/c2d/feriaAssets.json"))).dj.view3d.logo, parts = [L.mark, L.name, L.tag];
  const box = [0, 1].map((i) => Math.min(...parts.map((p) => p.box[i]))).concat([2, 3].map((i) => Math.max(...parts.map((p) => p.box[i])))), w = box[2] - box[0], h = box[3] - box[1];
  // cada esquina de un trazo se redondea con su radio, como `arcTo` en `c2d/logo.js`
  const bend = (pts, r) => pts.map((p, i) => {
    if (!i || i === pts.length - 1 || !r) return `${i ? "L" : "M"}${p}`;
    const to = (q) => { const l = Math.hypot(q[0] - p[0], q[1] - p[1]), k = Math.min(r, l) / l; return [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k]; };
    return `L${to(pts[i - 1])}Q${p} ${to(pts[i + 1])}`;
  }).join("");
  const body = parts.map((P) => (P.polys || []).map((q) => `<path d="M${q.join("L")}Z"/>`).join("") + (P.strokes || []).map((s) => `<path d="${bend(s.pts, s.rPx)}" fill="none" stroke="${ink}" stroke-width="${s.w}"/>`).join("")).join("");
  return `<svg viewBox="${box[0] - 8} ${box[1] - 8} ${w + 16} ${h + 16}" height="${px}" fill="${ink}" style="display:block;overflow:visible">${body}</svg>`;
}
