// BAJO LAS GUIRNALDAS DE LA VILLA SE PASA MANEJANDO: el carro cruza cada tira de luces por debajo, por el medio y por los dos
// carriles, y ningún poste lo ataja; a pie, los postes sí estorban. Contra un servidor FRESCO: node tools/smoke-villa-drive.mjs http://localhost:8736/
import { chromium } from "playwright";
import { onboard } from "./lib/onboarded.mjs";

const browser = await chromium.launch(), page = await browser.newPage({ viewport: { width: 640, height: 360 } });
await onboard(page);
await page.route("**/v1/seasons/active*", (r) => r.fulfill({ path: "tests/fixtures/villa-mora-v4.json", contentType: "application/json" }));
await page.goto(process.argv[2] || "http://localhost:8736/", { waitUntil: "load" });
await page.waitForFunction(() => window.Game?.state && window.WORLD2D, null, { timeout: 60000 });
const rows = await page.evaluate(async () => {
  const [S, P] = await Promise.all(["/src/content/seasons.js", "/src/game/physics.js"].map((p) => import(p))), W = WORLD2D;
  if (!S.villa()) S.startSeasonUpdates();
  for (let i = 0; i < 80 && !S.villa(); i++) await new Promise((r) => setTimeout(r, 250));   // el catálogo llega solo
  const v = S.villa(); if (!v) return null;
  const posts = v.fixtures.filter((q) => q.kind === "villa-strand"), s = Game.state;
  Game.setAttract(false); Game.startExplore({ weather: "day", x: posts[0].x, y: posts[0].y }); await W.ready(posts[0].x, posts[0].y, 900, 900); s.paused = false; const p = s.p;
  // las cuatro tiras van de un poste de un lado (j) al de enfrente (j + 4): las de las puntas dan contra el árbol y la campana, que sí son sólidos; las otras dos se cruzan por el medio y por los dos carriles, ida y vuelta
  const out = posts.map((q) => ({ id: q.id, walls: S.seasonSolids(q.x, q.y, 0).length, car: S.seasonSolids(q.x, q.y, 0, true).length, ran: 99 }));
  for (const j of [1, 2]) for (const k of [0.3, 0.5, 0.7]) for (const way of [1, -1]) {
    const A = posts[j], B = posts[j + 4], ux = (B.x - A.x), uy = (B.y - A.y), L = Math.hypot(ux, uy), c = (-uy / L) * way, t = (ux / L) * way, d = 20, x = A.x + ux * k, y = A.y + uy * k;
    p.x = x - c * d; p.y = y - t * d; p.a = Math.atan2(t, c); p.vx = c * 150; p.vy = t * 150; for (let n = 0; n < 20; n++) P.update(1 / 60);
    out.push({ id: `tira ${j} carril ${k} ${way}`, ran: (p.x - x) * c + (p.y - y) * t + d, walls: 1, car: 0 });
  }
  return out;
});
await browser.close();
const bad = !rows ? ["la villa no abrió"] : rows.filter((r) => r.ran < 24 || !r.walls || r.car).map((r) => JSON.stringify(r));
console.log(bad.length ? `[villa] FALLA\n${bad.join("\n")}` : `[villa] OK: ${rows.length - 8} cruces bajo las tiras`); process.exit(bad.length ? 1 : 0);
