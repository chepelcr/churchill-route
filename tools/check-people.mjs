// LA GENTE EN EL MUNDO DE VERDAD, corrida ligero y sin pintar: node tools/check-people.mjs http://localhost:8736/ (servidor FRESCO)
// Cuenta quién pisa la calle sin estar cruzando, cuántos cruzan, cuántas veces un carro toca a alguien y cuántos quedan sin acera.
import { chromium } from "playwright";
import { onboard } from "./lib/onboarded.mjs";
const url = process.argv[2] || "http://localhost:8736/", b = await chromium.launch(), page = await b.newPage({ viewport: { width: 320, height: 200 } });
const errors = []; page.on("pageerror", (e) => errors.push(String(e.stack || e).slice(0, 300)));
await onboard(page); await page.goto(url); await page.waitForFunction(() => window.Game?.state && window.WORLD2D, null, { timeout: 60000 });
const rows = await page.evaluate(async () => {
  const W = WORLD2D, S = Game.state, M = (f) => import(`/src/game/${f}.js`), [{ pedestrians, traffic }, phys, spawns, { SURFACE }] = await Promise.all(["state", "physics", "spawns", "surfaces"].map(M)), out = [];
  const semaforo = W.SIGNS.find((s) => s.kind === "semaforo"), cat = W.landmarkById("catedral") || semaforo, faro = W.landmarkById("faro");
  Game.setAttract(false); Game.startExplore({ x: cat.x, y: cat.y }); Game.setPaused?.(true); S.paused = true;
  for (const [name, at] of [["centro", cat], ["semáforo", semaforo], ["faro", faro]]) {
    S.cam.x = at.x; S.cam.y = at.y; S.p.x = at.x + 4000; await W.ready(at.x, at.y, 1400, 1400);
    pedestrians.length = traffic.length = 0; spawns.setSpawnCamera(at.x, at.y);
    const r = { lugar: name, gente: 0, calle: 0, muestras: 0, cruces: 0, golpes: 0, esperan: 0, muertos: 0, frenan: 0, quietos: 0 }, was = new Map(), hit = new Set(), dt = 1 / 20, t0 = performance.now();
    for (let f = 0; f < 20 * 90; f++) {
      if (f % 10 === 0) { S.cam.x = at.x; S.cam.y = at.y; spawns.setSpawnCamera(at.x, at.y); spawns.maintainStreaming(); }
      const before = new Set(pedestrians.filter((p) => p.road)); phys.advanceEntities(dt, false);
      for (const p of before) if (p.dead) r.muertos++;
      if (f < 200) continue;
      for (const p of pedestrians) {
        if (!p.road || p.dead) continue;
        if (p.crossing && !was.get(p)) r.cruces++; was.set(p, p.crossing);
        if (f % 10 === 0) { r.muestras++; if (p.curb) r.esperan++; const c = W.surfaceAt(p.x, p.y); if (!p.crossing && (c === SURFACE.ROAD || c === SURFACE.PASEO)) r.calle++; }
        for (const c of traffic) if (Math.abs(c.x - p.x) < 40 && Math.abs(c.y - p.y) < 40 && (c.go ?? 1) * c.v > 8) { const dx = p.x - c.x, dy = p.y - c.y, u = dx * Math.cos(c.ang) + dy * Math.sin(c.ang), v = dy * Math.cos(c.ang) - dx * Math.sin(c.ang); if (Math.abs(u) < c.w / 2 && Math.abs(v) < c.h / 2) hit.add(p); }
      }
      if (f % 10 === 0) for (const c of traffic) if ((c.go ?? 1) < 0.1) r.frenan++;
    }
    r.gente = pedestrians.filter((p) => p.road).length; r.golpes = hit.size; r.msPorCuadro = +((performance.now() - t0) / 1800).toFixed(2); r.carros = traffic.length; out.push(r);
  }
  return out;
});
console.table(rows); for (const e of errors.slice(0, 3)) console.log("ERR", e);
const bad = rows.filter((r) => r.calle / Math.max(1, r.muestras) > 0.02 || r.golpes > 2 || (r.lugar !== "faro" && !r.cruces)); console.log(bad.length || errors.length ? "MAL" : "bien"); await b.close(); process.exit(bad.length || errors.length ? 1 : 0);
