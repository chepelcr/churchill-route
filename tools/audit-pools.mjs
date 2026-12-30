// Ejecutar contra Vite dev. El experimento sólo modifica la receta en memoria
// dentro de una página de prueba y la restaura al terminar cada comparación.
import assert from "node:assert/strict";
import { chromium } from "playwright";

const base = new URL(process.argv.slice(2).find(arg => arg !== "--strict") || "http://127.0.0.1:8734/");
assert.ok(["localhost", "127.0.0.1", "[::1]"].includes(base.hostname));
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM });
try {
  const page = await browser.newPage({ serviceWorkers: "block" });
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  await page.route("**/*", route => new URL(route.request().url()).origin === base.origin
    ? route.continue() : route.abort());
  await page.goto(new URL("?render=2d", base).href);
  await page.waitForFunction(() => window.Game && window.WORLD2D);
  const result = await page.evaluate(async () => {
    const gfx = await import("/src/render/c2d/gfx.js");
    const { drawLandmark, drawPool } = await import("/src/render/c2d/landmarks.js");
    const { paintPool } = await import("/src/render/c2d/pools.js");
    const { withSink3d } = await import("/src/render/sink3d.js");
    const { pools } = await import("/src/domain/pools.js");
    const { default: props } = await import("/src/assets/world-props.json?import");
    const park = WORLD2D.LANDMARKS.find(l => l.marine);
    if (!park) throw Error("Falta el Parque Marino");
    const tanks = pools().filter(p => p.tank);
    const faro = pools().filter(p => !p.tank);
    const { createSea } = await import("/src/render/three/sea.js");
    await WORLD2D.ready(park.x, park.y, 1000, 800);
    // Espía del renderizador. Ejecuta el ciclo real de alta y visibilidad de
    // las mallas, sin compilar shaders ni atribuir un efecto visual a la GPU.
    const groups = new Set();
    const sea = createSea({
      add(...items) {
        for (const item of items) {
          item.removeFromParent();
          if (item.isGroup) groups.add(item);
        }
      },
    }, {
      domElement: { height: 640 }, shadowMap: {}, getSize: v => v.set(960, 640),
      getPixelRatio: () => 1, render() {}, setClearColor() {}, setViewport() {},
    });
    const { x, y } = park;
    const frame = { x, y, worldWidth: 960, worldHeight: 640,
      view: { x0: x - 480, y0: y - 320, x1: x + 480, y1: y + 320 } };
    function visibleGroups() { return [...groups].filter(g => g.visible).length; }
    const mixed = [0, 1].map(t => {
      sea.show(false);
      if (!sea.paintOnMap(frame, t)) throw Error("Falta el agua de los tanques");
      return visibleGroups();
    });
    sea.show(true);
    const visibility = { created: groups.size, mixed, perspective: visibleGroups() };

    // El recolector 3D descarta la pintura plana de este lienzo.
    const pixel = document.createElement("canvas");
    pixel.width = pixel.height = 1;
    const one = pixel.getContext("2d"), calls = { ellipse: 0, clip: 0, drawImage: 0 };
    for (const key of Object.keys(calls)) {
      const original = one[key].bind(one);
      one[key] = (...args) => { calls[key]++; return original(...args); };
    }
    const sink = new Proxy({}, { get(_, key) { throw Error("El pintor requiere el sumidero 3D " + String(key)); } });
    const count = draw => {
      for (const key of Object.keys(calls)) calls[key] = 0;
      gfx.withCanvasContext(one, () => withSink3d(sink, draw));
      return { ...calls };
    };
    const discarded = {
      park: count(() => drawLandmark(park)),
      faroWater: count(() => faro.forEach(p => paintPool(p, p, 0))),
    };

    const recipe = props.scenes.pool;
    const original = recipe.parts;
    const water = original.find(part => part.verb === "pool-water");
    if (!water || !tanks.length) throw Error("Falta la receta o los tanques");
    const canvas = document.createElement("canvas");
    canvas.width = 960;
    canvas.height = 640;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    const variants = {
      withoutWater: original.filter(part => part !== water),
      withoutShimmer: original.map(part => part === water ? { ...part, shimmerLines: 0 } : part),
    };
    function render(parts, texture, view) {
      recipe.parts = parts;
      const labels = gfx.setLabelsOff(texture);
      ctx.save();
      try {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.translate(canvas.width / 2 - park.x, canvas.height / 2 - park.y);
        const draw = () => gfx.withCanvasContext(ctx, () => drawLandmark(park, view));
        if (texture) gfx.withTextureScale(1, draw);
        else draw();
        return ctx.getImageData(0, 0, canvas.width, canvas.height).data;
      } finally {
        ctx.restore();
        gfx.setLabelsOff(labels);
        recipe.parts = original;
      }
    }
    const rimDistance = index => {
      const px = (index % canvas.width) + 0.5 + park.x - canvas.width / 2;
      const py = Math.floor(index / canvas.width) + 0.5 + park.y - canvas.height / 2;
      let best = Infinity;
      for (const { pts } of tanks) for (let i = 0; i < pts.length; i += 2) {
        const j = (i + 2) % pts.length;
        const dx = pts[j] - pts[i], dy = pts[j + 1] - pts[i + 1];
        const a = px - pts[i], b = py - pts[i + 1];
        const t = Math.max(0, Math.min(1, (a * dx + b * dy) / (dx * dx + dy * dy || 1)));
        best = Math.min(best, Math.hypot(a - dx * t, b - dy * t));
      }
      return best;
    };
    const delta = (before, after) => {
      let pixels = 0, maxChannel = 0, alpha = 0, maxEdgePx = 0;
      for (let i = 0; i < before.length; i += 4) {
        let difference = 0;
        for (let c = 0; c < 4; c++) difference = Math.max(difference, Math.abs(before[i + c] - after[i + c]));
        if (difference) { pixels++; maxEdgePx = Math.max(maxEdgePx, rimDistance(i / 4)); }
        if (before[i + 3] !== after[i + 3]) alpha++;
        maxChannel = Math.max(maxChannel, difference);
      }
      return { pixels, maxChannel, alpha, maxEdgePx: +maxEdgePx.toFixed(3) };
    };
    const hash = async data => Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", data)),
      b => b.toString(16).padStart(2, "0")).join("");
    const rows = [], clock = gfx.lastT;
    try {
      for (const texture of [false, true]) for (const ms of [0, 12000, 23333]) {
        gfx.setLastT(ms);
        const before = render(original, texture, frame.view);
        const centers = park.pools.map(([x, y]) => {
          const i = ((y - park.y + canvas.height / 2) * canvas.width + x - park.x + canvas.width / 2) * 4;
          return before[i + 3];
        });
        const row = { texture, ms, centers, control: delta(before, render(original, texture)),
          withoutWater: delta(before, render(variants.withoutWater, texture)),
          withoutShimmer: delta(before, render(variants.withoutShimmer, texture)) };
        rows.push({ ...row, rgba: await hash(before) });
      }
    } finally { gfx.setLastT(clock); }
    // Hacer la prueba de descarte con los rótulos apagados para medir solo la plataforma.
    const culled = render(original, true, { x0: 0, y0: 0, x1: 5, y1: 5 }).every(v => !v);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    gfx.withCanvasContext(ctx, () => drawPool(100, 100, 0, 1, false));
    const artwork = ctx.getImageData(100, 100, 1, 1).data[3];
    return { culled, artwork, visibility, discarded, inlet: !!WORLD2D.BALNEARIO, basins: faro.length,
      zones: WORLD2D.PUNTA.pools.filter(p => p.zone).length, tanks: tanks.length, anchors: park.pools.length, rows };
  });
  console.log(JSON.stringify(result, null, 2));
  assert.deepEqual(errors, []);
  assert.equal(result.tanks, result.anchors);
  assert.equal(result.visibility.created, result.tanks);
  assert.equal(result.visibility.perspective, result.tanks);
  assert.equal(result.visibility.mixed[1], 0);
  if (process.argv.includes("--strict")) {
    assert.equal(result.visibility.mixed[0], 0);
    assert.equal(result.culled, true);
    assert.equal(result.artwork, 255);
    for (const row of result.rows) assert.equal(row.withoutWater.pixels, 0, "El mapa usa una sola lámina de agua");
    for (const counts of Object.values(result.discarded)) assert.ok(Object.values(counts).every(n => !n));
  }
  for (const row of result.rows) {
    assert.equal(row.control.pixels, 0, "La referencia debe ser reproducible");
    assert.ok(row.centers.every(a => a === (row.texture ? 0 : 255)), "Agua opaca en 2D y hueco en la textura");
  }
} finally { await browser.close(); }
