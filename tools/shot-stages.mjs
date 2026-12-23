// LAS FOTOS DE LOS NIVELES (`src/content/stage-shots.json` → `public/stages/<id>.jpg`): una vista 3D de costado de
// cada nivel con la cámara libre (`?capture3d`), sin interfaz. Va contra el servidor de desarrollo.
//   node tools/shot-stages.mjs [url=http://localhost:8734/] [id …]
import { chromium } from "playwright";
import { readFileSync, mkdirSync } from "node:fs";
import { onboard } from "./lib/onboarded.mjs";
const REG = JSON.parse(readFileSync(new URL("../src/content/stage-shots.json", import.meta.url), "utf8"));
const [url = "http://localhost:8734/", ...only] = process.argv.slice(2);
const ids = only.length ? only : Object.keys({ ...REG.shots, ...REG.places });
mkdirSync(new URL("../public/stages/", import.meta.url), { recursive: true });
const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const [w, h] = REG.size;
const errors = [];
for (const id of ids) {
  const S = REG.shots[id] || REG.places[id];
  const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
  page.on("pageerror", (e) => errors.push(`${id}: ${e}`));
  await onboard(page);
  await page.goto(`${url}?capture3d`, { waitUntil: "load" });
  await page.waitForFunction(() => window.Game?.state && window.WORLD2D, null, { timeout: 60000 });
  await page.waitForTimeout(1200);
  const ok = await page.evaluate(async (S) => {
    const G = window.Game, W = window.WORLD2D, ppm = W.PX_PER_M;
    const lm = S.lm ? W.LANDMARKS.find((l) => l.id === S.lm) : null;
    const poi = S.poi ? W.POIS.find((p) => p.name === S.poi) : null;
    // o un punto de la ruta de una lancha (`ferry`, a `along` 0..1 de su largo): el estero de la Travesía
    const F = S.ferry ? (W.FERRIES || []).find((f) => f.id === S.ferry) : null;
    const fp = F ? (() => { const n = F.route.length / 2, i = Math.min(n - 1, Math.round((S.along ?? 0.2) * (n - 1))); return { x: F.route[i * 2], y: F.route[i * 2 + 1] }; })() : null;
    const pier = S.pier ? W.PIERS.find((p) => p.id === S.pier) : null, mid = pier && { x: (pier.pts[0] + pier.pts.at(-2)) / 2, y: (pier.pts[1] + pier.pts.at(-1)) / 2 };
    const fair = S.feria ? { x: W.FERIA.x ?? W.ATTRACTIONS.reduce((s, a) => s + a.x, 0) / W.ATTRACTIONS.length, y: W.FERIA.y ?? W.ATTRACTIONS.reduce((s, a) => s + a.y, 0) / W.ATTRACTIONS.length } : null;
    const site = S.place ? W.CENTRO.places.find((p) => p.id === S.place) : null, block = site && { x: site.ox, y: site.oy };
    const at = block || lm || poi || fp || mid || fair || (S.ll ? W.geoToWorld(S.ll[0], S.ll[1]) : null);
    if (!at) return false;
    G.setAttract(false);
    G.startExplore({ weather: "sunny", x: at.x, y: at.y });
    G.state.storyTip = null;
    G.setDayClock(S.hour);
    // el rumbo DESDE donde mira: 0 norte (-y del mundo), 90 este (+x)
    const a = S.fromDeg * Math.PI / 180, dx = Math.sin(a), dy = -Math.cos(a);
    const z = W.groundZAt(at.x, at.y);
    await W.ensureView(at.x - 1500, at.y - 1500, at.x + 1500, at.y + 1500, 1);
    // o el ojo en OTRO hito (`fromLm`: desde la Capitanía hacia las letras), a `heightM` sobre su suelo
    const from = S.fromLm ? W.LANDMARKS.find((l) => l.id === S.fromLm) : null;
    // `fromOffsetM`: corrido hacia lo que se mira, para que el ojo no quede dentro del hito
    const ox = from ? at.x - from.x : 0, oy = from ? at.y - from.y : 0, ol = Math.hypot(ox, oy) || 1, k = ((S.fromOffsetM || 0) * ppm) / ol;
    const eye = from ? [from.x + ox * k, from.y + oy * k, W.groundZAt(from.x, from.y) + S.heightM]
      : (() => { const ex = at.x + dx * S.distM * ppm, ey = at.y + dy * S.distM * ppm;
        // a `heightM` sobre el suelo MÁS ALTO de los dos: en los cerros el ojo quedaba adentro del terreno
        return [ex, ey, Math.max(z, W.groundZAt(ex, ey)) + S.heightM]; })();
    G.setCaptureView({ eye, aim: [at.x, at.y, z + S.aimM], blend: 1 });
    return true;
  }, S);
  if (!ok) { errors.push(`${id}: no encuentro ${S.place || S.lm || S.poi || S.ferry || S.ll || S.pier || "la feria"}`); await page.close(); continue; }
  await page.waitForTimeout(10000);
  await page.addStyleTag({ content: "body *:not(canvas):not(:has(#game-canvas)):not(:has(#game-perspective)) { display: none !important } canvas:not(#game-canvas):not(#game-perspective) { display: none !important } body *:not(canvas) { background: none !important; backdrop-filter: none !important } body *::before, body *::after { display: none !important }" });
  await page.waitForTimeout(300);
  const out = new URL(`../public/stages/${id}.jpg`, import.meta.url).pathname;
  await page.screenshot({ path: out, type: "jpeg", quality: 82 });
  console.log(`[stages] ${id} → public/stages/${id}.jpg`);
  await page.close();
}
await browser.close();
if (errors.length) { console.error(`[stages] errores: ${errors.slice(0, 6).join(" | ")}`); process.exit(1); }
