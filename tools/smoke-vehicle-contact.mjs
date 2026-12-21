// Contra Vite dev. Usa la cuadrícula y los polígonos reales de Mora y Cañas.
import { chromium } from "playwright";
import assert from "node:assert/strict";

const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM });
try {
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  await page.route("**/contact.html", route => route.fulfill({ contentType: "text/html", body: "<body></body>" }));
  await page.goto(new URL("contact.html", process.argv[2]).href);
  const stats = await page.evaluate(async () => {
    const { WORLD2D: W } = await import("/src/world2d/index.js");
    const { diskContact, gridContact, roadEdges, vehicleFootprint } = await import("/src/game/vehicleContact.js");
    const { VEHICLES } = await import("/src/game/vehicles.js");
    const { SURFACE } = await import("/src/game/surfaces.js");
    const park = W.CENTRO.places.find(p => p.id === "mora");
    await W.ready(park.ox, park.oy, 1000, 1000);
    const cell = W.META.cell, edges = roadEdges(W, park);
    function wall(x, y) {
      const t = W.surfaceAt(x, y);
      return edges(x, y, t) ?? (t === SURFACE.ACERA || t === SURFACE.LAND);
    }
    let approaches = 0;
    const vehicles = [];
    for (const [key, veh] of Object.entries(VEHICLES)) {
      if (!veh.body3d) continue;
      vehicles.push(key);
      // Desde el centro del carril o sendero hasta el borde visible. Probar
      // ambos extremos del auto, con las ruedas paralelas y girado en diagonal.
      function sweep(name, x, y, u, v, from, to, center, border, angles) {
        const a = Math.atan2(v-y, u-x), c = Math.cos(a), s = Math.sin(a);
        for (const yaw of angles) {
          const shape = vehicleFootprint(key, veh, a + yaw, W.PX_PER_M);
          let reach = -Infinity;
          for (let j = 0; j < shape.points.length; j += 2) {
            reach = Math.max(reach, c * shape.points[j+1] - s * shape.points[j]);
          }
          for (let i = from; i <= to; i += 1.5) {
            const hit = d => gridContact(shape, x + c*i - s*d, y + s*i + c*d, cell, wall);
            if (hit(center)) throw Error(key + " bloqueado en el centro de " + name + " a " + i);
            const contact = hit(border - reach + 0.01);
            if (!contact || contact.nx*s - contact.ny*c < 0.1) throw Error(key + " invade " + name + " a " + i);
            approaches++;
          }
        }
      }
      const angles = [0, Math.PI, -0.19, 0.14, Math.PI/4, Math.PI/2];
      sweep("Calle 9", 28924,18385,28936,18711,148,184,0,20.5,angles);
      sweep("sendero del carrusel", 28696.7,18495.7,28774.7,18491.4,24,54,10.95,21.9,[0,Math.PI]);
      sweep("pasillo principal", 28861.2,18697.9,28826.8,18527.7,30,80,-22,0,angles);
      const shape = vehicleFootprint(key, veh, 0, W.PX_PER_M);
      const index = shape.points.findIndex((n, i) => i%2 === 0 && n === shape.x1);
      const y = shape.points[index+1];
      if (!diskContact(shape, shape.x1+0.4, y, 0.5) || diskContact(shape, shape.x1+2, y, 0.5))
        throw Error(key + " distancia incorrecta al poste");
    }
    return { vehicles, approaches };
  });
  assert.deepEqual(errors, []);
  assert.equal(stats.vehicles.length, 7);
  console.log(stats);
} finally {
  await browser.close();
}
