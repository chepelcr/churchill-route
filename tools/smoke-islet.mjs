// LOS PASOS ENTRE EL TABLADO, EL ISLOTE Y LA ISLA: empuja a quien camina por cada uno, corrido y de sesgo, y mira que pase y que el
// pie nunca caiga al mar. Contra un servidor FRESCO: node tools/smoke-islet.mjs http://localhost:8736/
import { chromium } from "playwright"; import { onboard } from "./lib/onboarded.mjs";
const b = await chromium.launch(), page = await b.newPage({ viewport: { width: 640, height: 360 } }); page.on("pageerror", (e) => console.log("ERR", e.stack));
await onboard(page); await page.goto(process.argv[2], { waitUntil: "load" }); await page.waitForFunction(() => window.Game?.state && window.WORLD2D);
const r = await page.evaluate(async () => {
  const W = WORLD2D, F = W.FERIA[0], s = Game.state; Game.setAttract(false); Game.startExplore({ weather: "day", x: F.entrance.x, y: F.entrance.y - 60 });
  const [P, K, { isleOf }, { default: A }, { standsAt }] = await Promise.all(["/src/game/parkWalk.js", "/src/game/isleWalk.js", "/src/domain/isle.js", "/src/render/c2d/feriaAssets.json?import", "/src/domain/isleFooting.js"].map((m) => import(m)));
  await W.ready(F.cx, F.cy, 1600, 1200); P.startDirectWalk({ place: "feria" }); s.paused = true;
  const V = A.iriria.view3d, G = isleOf(V), w = s.parkWalk, a = w.actor, ppm = W.PX_PER_M, level = K.isleLevel(), out = [];
  const T = (id) => G.trails.find((t) => t.id === id).rows.map((q) => q.p), D = level + V.isle.islet.topM;
  const paths = { teleferico: [[-166, 6, 0], [-166, 16, 0]], tuca: [[-150, 6, 0], [-150, 16, 0]], "teleferico<": [[-166, 16.5, 0], [-166, 7, 0]], "tuca<": [[-150, 16.5, 0], [-150, 7, 0]] };
  for (const id of ["paso", "islote", "muelle", "salida", "manglar"]) { const t = T(id); paths[id] = t; paths[id + "<"] = [...t].reverse(); }
  // por los portones de salida de los juegos no se entra; de allá para acá se sale solo, y eso lo mide `smoke:feriarides`
  delete paths.muelle; delete paths.salida; const shut = ["muelle<", "salida<"];
  for (const [id, path] of Object.entries(paths)) {
    let fell = [], through = 0, n = 0, stop = "";
    for (const off of [-1.4, -0.9, -0.4, 0, 0.4, 0.9, 1.4]) for (const skew of [-0.5, 0, 0.5]) {
      // del portón de la Tuca se sale ya del otro lado: por él no se vuelve a entrar
      const deck = path.length < 3, i0 = id === "muelle" ? 5 : 2, p = path[deck ? 0 : i0], q = path[Math.min(i0 + 6, path.length - 1)], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, d = [(q[0] - p[0]) / l, (q[1] - p[1]) / l];
      const st = deck ? path[0] : p;   // sobre el sendero: un metro atrás en línea recta, en una curva, ya era la baranda
      [a.x, a.y] = K.fromIsle(st[0] - d[1] * off, st[1] + d[0] * off); w.isleZ = !deck ? level + p[2] : null; w.footHeightM = 0; w.vx = w.vy = 0; w.cam = null;
      if (!P.parkWalkFloor) break; if (!deck && !standsAt(...K.toIsle(a.x, a.y), p[2], 0.35, 0.45)) continue; n++;   // del otro lado de la baranda no arranca nadie
      let z0 = null, far = 0;
      for (let t = 0; t < 200; t++) {
        const at = Math.atan2(d[1], d[0]) + (t < 60 ? skew : 0); w.lookYaw = w.cameraFacing = at; P.setParkWalkStick(0, -1); P.updateParkWalk(1 / 30);
        const u = K.toIsle(a.x, a.y), z = P.parkWalkFloor(a.x, a.y); if (z0 != null && z - z0 < -0.75) { fell.push([off, skew, ...u.map((x) => +x.toFixed(1)), +(z0 - level).toFixed(1), +(z - level).toFixed(1)]); break; }
        if (z - level < -5) { fell.push(["MAR", ...u]); break; } z0 = z; far = Math.max(far, (u[0] - st[0]) * d[0] + (u[1] - st[1]) * d[1]);
      } if (far > (id.startsWith("paso") ? 3 : 6)) through++; else if (!off && !skew) stop = K.toIsle(a.x, a.y).map((x) => +x.toFixed(1));
    }
    if (shut.includes(id)) stop = through ? "SE ENTRA POR LA SALIDA" : "";
    out.push(`${id}: ${through}/${n} pasan, caídas ${fell.length} ${JSON.stringify(fell.slice(0, 4))} ${stop}`);
  } P.setParkWalkStick(0, 0); return out; });
console.log(r.join("\n")); await b.close();
// cada paso se cruza derecho por el medio, y nadie cae
if (r.some((l) => !/caídas 0 \[\] $/.test(l))) { console.error("un paso no deja pasar, o alguien se cae"); process.exit(1); }
