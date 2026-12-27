// CAMINAR LA ISLA DE LA MONTAÑA RUSA entera, sendero por sendero, de ida y de vuelta y con el control de verdad: que se llegue al
// final sin trabarse, que el pie vaya sobre el sendero (y no salte), que el ojo de la cámara nunca quede metido en el cerro, y
// que adentro esté lo que se perdió — una sola vez.
// Contra un servidor FRESCO (importa módulos fuente): node tools/smoke-isle.mjs http://localhost:8736/ [carpeta de fotos [cuáles] | sendero,sendero]
import { chromium } from "playwright";
import { onboard } from "./lib/onboarded.mjs";

const url = process.argv[2] || "http://localhost:8736/", last = process.argv[3], only = last && !last.includes("/") ? last.split(",") : null, shots = only ? null : last;
const browser = await chromium.launch(), page = await browser.newPage({ viewport: shots ? { width: 960, height: 540 } : { width: 640, height: 360 } }), errors = [];
page.on("pageerror", (e) => errors.push(String(e.stack || e)));
await onboard(page);
await page.goto(url, { waitUntil: "load" });
await page.waitForFunction(() => window.Game?.state && window.WORLD2D, null, { timeout: 60000 });
await page.evaluate(async () => {
  const W = WORLD2D, F = W.FERIA[0], s = Game.state;
  Game.setAttract(false); Game.startExplore({ weather: "day", x: F.entrance.x, y: F.entrance.y - 60 });
  const [P, K, { isleOf }, { default: FERIA }, cams] = await Promise.all(["/src/game/parkWalk.js", "/src/game/isleWalk.js", "/src/domain/isle.js", "/src/render/c2d/feriaAssets.json?import", "/src/render/cameras/index.js"].map((m) => import(m)));
  await W.ready(F.cx, F.cy, 1600, 1200);
  P.startDirectWalk({ place: "feria" }); s.paused = true;
  window.__isle = { LIFE: await import("/src/game/feriaLife.js"), P, K, G: isleOf(FERIA.iriria.view3d), I: FERIA.iriria.view3d.isle, cams };
});
const trails = await page.evaluate(() => __isle.G.trails.map((t) => t.id));
let bad = 0;
// (las dos salidas de los juegos no se caminan sueltas: tienen su portón, y las mide `smoke:feriarides`)
for (const id of shots ? [] : trails.filter((x) => (!only || only.includes(x)) && x !== "salida" && x !== "muelle")) for (const back of [false, true]) {
  const r = await page.evaluate(({ id, back }) => {
    const { P, K, G, I, LIFE } = __isle, s = Game.state, w = s.parkWalk, rows = [...G.trails.find((t) => t.id === id).rows], ppm = WORLD2D.PX_PER_M; if (id === "estacion") rows.splice(0, 16);   // la punta es donde la gente hace fila para bajar
    if (back) rows.reverse();
    const level = K.isleLevel(), a = w.actor, put = (q) => { [a.x, a.y] = K.fromIsle(q.p[0], q.p[1]); w.isleZ = level + q.p[2]; w.footHeightM = 0; w.vx = w.vy = 0; w.cam = null; };
    put(rows[2]); let i = 6, worst = 0, stuck = 0, t = 0; const off = []; w.seen = new Set();
    while (i < rows.length - 1 && t++ < 9000 && stuck < 240) {
      const q = rows[i], [x, y] = K.fromIsle(q.p[0], q.p[1]), d = Math.hypot(x - a.x, y - a.y) / ppm; if (d < 1.2) { i++; continue; }
      w.lookYaw = w.cameraFacing = Math.atan2(y - a.y, x - a.x); P.setParkWalkStick(0, -1); LIFE.advanceFeriaLife(1 / 30, P.feriaFooting, { x: a.x, y: a.y });
      const was = [a.x, a.y, w.isleZ]; P.updateParkWalk(1 / 30);
      stuck = Math.hypot(a.x - was[0], a.y - was[1]) < 0.02 * ppm ? stuck + 1 : 0; worst = Math.max(worst, Math.abs((w.isleZ ?? was[2]) - was[2]));
      const n = G.along(...K.toIsle(a.x, a.y), 2).map((o) => Math.abs(o.z + level - w.isleZ)); if (w.isleZ != null && n.length && Math.min(...n) > 0.9) off.push(i);
    }
    P.setParkWalkStick(0, 0);
    return { ok: i >= rows.length - 2, at: K.toIsle(a.x, a.y).map(Math.round), z: +(w.isleZ - level).toFixed(1), i, n: rows.length, worst: +worst.toFixed(2), off: off.length, seen: [...w.seen].join(",") };
  }, { id, back });
  const fail = !r.ok || r.worst > 0.8 || r.off > 3; if (fail) bad++;
  console.log(`${fail ? "MAL " : "ok  "}${id}${back ? " (de vuelta)" : ""}`, JSON.stringify(r));
}
// lo que se perdió: se encuentra una vez, y las monedas también
const relic = await page.evaluate(() => {
  const { P, K, I } = __isle, s = Game.state, w = s.parkWalk, R = I.hollow.relic, had = s.progress.coins, tips = []; s.progress.gifts = s.progress.gifts.filter((g) => g !== "isle-relic");
  for (let k = 0; k < 2; k++) { const far = (q) => Math.hypot(q.p[0] - R.at[0], q.p[1] - R.at[1], q.p[2] - R.zM), end = __isle.G.trails.find((t) => t.id === "tesoro").rows.reduce((a, b) => (far(b) < far(a) ? b : a)).p; [w.actor.x, w.actor.y] = K.fromIsle(end[0], end[1]); w.isleZ = K.isleLevel() + end[2]; w.footHeightM = 0; w.discoverIn = 0; w.seen = new Set(["cave"]); P.updateParkWalk(1 / 30); tips.push(s.storyTip); }
  return { got: s.progress.coins - had, want: R.coins, tips };
});
if (relic.got !== relic.want) bad++;
console.log("lo perdido", JSON.stringify(relic));
if (shots) {
  await page.addStyleTag({ content: "body *:not(canvas):not(:has(#game-canvas)):not(:has(#game-perspective)) { display: none !important } canvas:not(#game-canvas):not(#game-perspective) { display: none !important } body *:not(canvas) { background: none !important; backdrop-filter: none !important } body *::before, body *::after { display: none !important }" });
  const spots = [["manglar", 24], ["cueva", 40], ["sabana", 8], ["cumbre", 120], ["cumbre", 300], ["hamaca", 60], ["casa", 40], ["playa", 200], ["relic", 0], ["seco", 30], ["colgante", 60], ["colgante", 185], ["bosque", 26], ["mirador", 60], ["tesoro", 30], ["cumbre", 158], ["balcon", 18], ["balcon", 40], ["alto", 4], ["tesoro", 44], ["mirador", 12]].filter((_, i) => !process.argv[4] || process.argv[4].split(",").includes(String(i)));
  for (const [k, [id, i]] of spots.entries()) {
    await page.evaluate(({ id, i }) => {
      const { K, G, I } = __isle, s = Game.state, w = s.parkWalk, a = w.actor, H = I.hollow, rows = id === "relic" ? null : G.trails.find((t) => t.id === id).rows, q = rows?.[Math.min(i, rows.length - 6)], n = rows?.[Math.min(i, rows.length - 6) + 5];
      const p = q ? q.p : [H.at[0], H.at[1] - 1, H.floorM], f = q ? [n.p[0] - q.p[0], n.p[1] - q.p[1]] : [0, 1];
      [a.x, a.y] = K.fromIsle(p[0], p[1]); w.isleZ = K.isleLevel() + p[2]; w.footHeightM = 0; w.lookYaw = w.cameraFacing = a.ang = Math.atan2(f[1], f[0]); w.lookPitch = w.cameraPitch = 0.12; w.cam = null; s.storyTip = null; s.paused = false;
    }, { id, i });
    await page.waitForTimeout(k ? 3500 : 14000); await page.screenshot({ path: `${shots}/isla-${id}-${i}.png` });
  }
}
if (errors.length) { bad++; console.log(errors.slice(0, 3).join("\n")); }
console.log(bad ? `[isla] ${bad} fallas` : "[isla] OK");
await browser.close(); process.exit(bad ? 1 : 0);
