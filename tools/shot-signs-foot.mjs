// LAS SEÑALES Y LOS SEMÁFOROS A PIE, de cerca: node tools/shot-signs-foot.mjs <salida.png> http://localhost:8736/ [tipo,tipo…] (servidor FRESCO)
import { chromium } from "playwright";
import { onboard } from "./lib/onboarded.mjs";
const [, , out, url, kinds = "alto,velocidad,semaforo,una_via"] = process.argv, CW = 560, CH = 380;
const b = await chromium.launch(), page = await b.newPage({ viewport: { width: CW, height: CH } }); page.on("pageerror", (e) => console.log("ERR", String(e.stack || e).slice(0, 300)));
await onboard(page); await page.addInitScript(() => { localStorage.setItem("churchill_nativity_v1", "navidad-mora-2026"); window.AudioContext = window.webkitAudioContext = undefined; });
await page.goto(url); await page.waitForFunction(() => window.Game?.state && window.WORLD2D, null, { timeout: 60000 });
await page.evaluate(async () => {
  const f = WORLD2D.landmarkById("catedral") || WORLD2D.landmarkById("faro"); Game.setAttract(false); Game.startExplore({ x: f.x + 60, y: f.y + 60 }); await WORLD2D.ready(f.x, f.y, 1600, 1200);
  const [P, D] = await Promise.all(["parkWalk", "daynight"].map((m) => import(`/src/game/${m}.js`))); D.setDayCycle(true, 0.3, 0.5); P.startDirectWalk({ place: "faro" }); window.__f = f;
});
await page.addStyleTag({ content: "#game-perspective { position: fixed !important; inset: 0; z-index: 99999 !important; }" });
await page.evaluate(() => document.body.append(document.getElementById("game-perspective")));
const shots = [];
for (const kind of kinds.split(",")) {
  const ok = await page.evaluate(async (kind) => {
    const W = WORLD2D, f = __f, s = W.SIGNS.filter((q) => (q.kind || q.type) === kind || (kind === "semaforo" && /^semaforo/.test(q.kind || q.type))).sort((a, b) => Math.hypot(a.x - f.x, a.y - f.y) - Math.hypot(b.x - f.x, b.y - f.y))[0]; if (!s) return false;
    Game.state.cam.x = s.x; Game.state.cam.y = s.y; await W.ready(s.x, s.y, 900, 900);
    const w = Game.state.parkWalk, a = kind === "una_via" ? (s.ang || 0) + Math.PI / 2 : s.ang || 0, d = (kind === "semaforo" ? 24 : 7) * W.PX_PER_M; w.actor.x = s.x - Math.cos(a) * d; w.actor.y = s.y - Math.sin(a) * d; w.lookYaw = w.cameraFacing = a + 0.12; w.cameraPitch = 0.05; w.lookPitch = 0.05; return true;
  }, kind);
  if (!ok) { console.log("no hay", kind); continue; }
  await page.waitForTimeout(4500); shots.push((await page.screenshot()).toString("base64"));
}
const sheet = await b.newPage({ viewport: { width: CW * 2, height: CH * Math.ceil(shots.length / 2) } });
await sheet.setContent(`<body style="margin:0;display:grid;grid-template-columns:1fr 1fr">${shots.map((s) => `<img src="data:image/png;base64,${s}">`).join("")}</body>`); await sheet.screenshot({ path: out }); await b.close();
