// GRABA EL REEL DE LA FERIA, cuadro por cuadro.
//
//   node tools/feria-reel/record.mjs <carpeta> <ancho> [toma,toma…|all] [cada cuántos cuadros] [alto/ancho]
//
// Cada toma se simula sola (con su semilla), así que varias corren a la vez en procesos distintos y dan lo mismo.
// `SKIP=1` retoma una grabación cortada; `FROM`/`TO` graban sólo esos cuadros de la toma (para partir una larga entre procesos). Los cuadros salen numerados en el reel: `0000.jpg`…
import { createServer } from "vite";
import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";
import { SHOTS } from "./plan.js";

const [dest, width = "1080", which = "all", every = "1", ratio = String(16 / 9)] = process.argv.slice(2);
const list = which === "all" ? SHOTS.map((s) => s.id) : which.split(",");
const server = await createServer({ server: { host: "127.0.0.1", port: 0, watch: null, hmr: false } });
await server.listen();
const browser = await chromium.launch({ args: process.platform === "darwin" ? ["--use-angle=metal", "--enable-gpu"] : ["--enable-unsafe-swiftshader", "--disable-dev-shm-usage"] });
fs.mkdirSync(dest, { recursive: true });
let failed = false;
try {
  for (const id of list) {
    const page = await browser.newPage({ viewport: { width: +width, height: Math.round(+width * +ratio) } });
    page.on("pageerror", (e) => { failed = true; console.error(id, e); });
    page.on("console", (m) => { if (m.type() === "error" && !/Failed to load|ERR_/.test(m.text())) console.log(id, m.text().slice(0, 800)); });
    await page.route((u) => u.pathname === "/captura.html", (r) => r.fulfill({ contentType: "text/html", body: '<body style="margin:0"><canvas style="width:100vw;height:100vh"></canvas></body>' }));
    await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/captura.html?tarima=dj`);
    const index = SHOTS.findIndex((s) => s.id === id), began = Date.now();
    const { first, count } = await page.evaluate(async (index) => {
      let seed = 15378 + index; Math.random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
      const m = await import("/tools/feria-reel/shots.js"); window.capture = await m.setup(index);
      return { first: m.startOf[index], count: (m.startOf[index + 1] ?? m.frames) - m.startOf[index] };
    }, index);
    // la última toma sigue un segundo y medio más: el cierre se funde sobre ella
    const n = count + (index === SHOTS.length - 1 ? 45 : 0);
    console.log(id, "lista", ((Date.now() - began) / 1000).toFixed(1), "s;", n, "cuadros desde", first);
    for (let i = +(process.env.FROM || 0); i < Math.min(n, +(process.env.TO || n)); i += +every) {
      const file = path.join(dest, `${String(first + i).padStart(4, "0")}.jpg`);
      if (process.env.SKIP && fs.existsSync(file)) continue;
      const at = Date.now(); fs.writeFileSync(file, Buffer.from(await page.evaluate((i) => window.capture(i), i), "base64"));
      if (i % (+every * 20) === 0) console.log(id, i, ((Date.now() - at) / 1000).toFixed(2), "s");
    }
    await page.close();
  }
} finally { await browser.close(); await server.close(); }
process.exit(failed ? 1 : 0);
