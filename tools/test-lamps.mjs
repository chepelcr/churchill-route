// LOS POSTES DE LA CALLE MIRAN A SU CALLE (`render/streetLamp.js → dressLamp`), en el mundo publicado entero: el brazo apunta a una calzada
// que tiene a la orilla, y ninguno está parado sobre el caño. Lo que queda lejos de toda calle (los de los parques) no entra.
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { createServer } from "vite";

let vite, dressLamp, W;
const NEAR = 5 * 3.125;   // los 5 m de `streetLamp.js → NEAR`, en px del mundo
before(async () => {
  vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: "custom", logLevel: "error", optimizeDeps: { noDiscovery: true, include: [] } });
  ({ dressLamp } = await vite.ssrLoadModule("/src/render/streetLamp.js"));
  W = (await vite.ssrLoadModule("/src/world2d/index.js")).WORLD2D;
});
after(() => vite.close());

test("cada poste mira a la calle que tiene a la orilla", async () => {
  const dir = new URL("../src/world2d/tiles/", import.meta.url), wrong = [];
  let n = 0;
  for (const f of readdirSync(dir)) {
    const lamps = (JSON.parse(readFileSync(new URL(f, dir), "utf8")).lamps || []).filter((l) => l.type === "warm");
    if (!lamps.length) continue;
    const xs = lamps.map((l) => l.x), ys = lamps.map((l) => l.y);
    await W.ensureView(Math.min(...xs) - 90, Math.min(...ys) - 90, Math.max(...xs) + 90, Math.max(...ys) + 90, 0);
    for (const l of lamps) {
      const s = dressLamp(l), nx = -Math.sin(s.ang) * s.side, ny = Math.cos(s.ang) * s.side;
      let gap = Infinity, faces = false;
      for (const t of W.visibleTiles(l.x - 80, l.y - 80, l.x + 80, l.y + 80)) for (const r of t.roads) for (let i = 0; i + 3 < r.pts.length; i += 2) {
        const [ax, ay, bx, by] = r.pts.slice(i, i + 4), dx = bx - ax, dy = by - ay, k = Math.max(0, Math.min(1, ((l.x - ax) * dx + (l.y - ay) * dy) / (dx * dx + dy * dy || 1)));
        const qx = ax + dx * k - l.x, qy = ay + dy * k - l.y, h = Math.hypot(qx, qy), e = h - r.w / 2;
        gap = Math.min(gap, e);
        if (e <= NEAR && (nx * qx + ny * qy) / h > 0.8) faces = true;
      }
      n++;
      if (!faces || gap < 4) wrong.push(`${l.x},${l.y} ${faces ? "a " + gap.toFixed(1) + " px del asfalto" : "mira a otro lado"}`);
    }
  }
  assert.ok(n > 16000, `sólo ${n} postes`);
  assert.deepEqual(wrong, []);
});
