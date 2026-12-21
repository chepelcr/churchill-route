// Vite dev, porque la prueba importa los pintores fuente. El segundo argumento guarda capturas.
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { onboard } from "./lib/onboarded.mjs";

const url = process.argv[2] || "http://localhost:8734/";
const shots = process.argv[3];
if (shots) mkdirSync(shots, { recursive: true });
const browser = await chromium.launch({ args: ["--enable-unsafe-swiftshader"] });
const page = await browser.newPage({ viewport: { width: 1050, height: 720 }, serviceWorkers: "block" });
const errors = [];
page.on("pageerror", (error) => errors.push(error.message));
await onboard(page); // la intro y la bienvenida, hechas (tools/lib/onboarded.mjs)
await page.addInitScript(() => localStorage.setItem("churchill_intro_seen_v1", "1"));
const start = (query) => page.goto(new URL(`?editorPlay=1&x=28795&y=18284&${query}`, url).href);
const active3d = () => page.waitForFunction(() => window.__three && document.querySelector("#game-perspective")?.style.visibility === "visible");
const capture = (name) => shots && page.screenshot({ path: join(shots, `${name}.png`) });

try {
  await start("canvas");
  await page.waitForFunction(() => window.Game?.state?.mode === "explore" && window.WORLD2D?.CENTRO?.places);
  const towerViews = await page.evaluate(async () => {
    const { paintBodyNow } = await import("/src/render/c2d/bodies.js");
    const { withCanvasContext } = await import("/src/render/c2d/gfx.js");
    const tower = WORLD2D.CENTRO.places.find((place) => place.id === "mora").structures.find((body) => body.id === "tanque");
    const solid = { ...tower, tiers: tower.tiers.map((tier) => tier.hollow
      ? { ...tier, hollow: null, openings: tier.openings.map((opening) => ({ ...opening, through: false })) }
      : tier) };
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 1200;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    const old = { ...Game.state.cam };
    const render = (body) => {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = "#12d867";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.setTransform(12, 0, 0, 12, canvas.width / 2 - 12 * tower.x, canvas.height / 2 - 12 * tower.y);
      withCanvasContext(ctx, () => paintBodyNow({ ...body, label: null }));
      return ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    };
    const views = [];
    for (const [dx, dy] of [[350, 0], [0, 350]]) {
      Object.assign(Game.state.cam, { x: tower.x + dx, y: tower.y + dy });
      const plugged = render(solid), open = render(tower);
      const view = { behind: 0, iron: 0, floor: 0 };
      for (let i = 0; i < open.length; i += 4) {
        const [r, g, b] = [open[i], open[i + 1], open[i + 2]];
        if (r === plugged[i] && g === plugged[i + 1] && b === plugged[i + 2]) continue;
        if (r === 18 && g === 216 && b === 103) view.behind++;
        if (r === 38 && g === 41 && b === 43) view.iron++;
        if (r === 180 && g === 175 && b === 163) view.floor++;
      }
      views.push(view);
    }
    Object.assign(Game.state.cam, old);
    return { views, x: tower.x, y: tower.y };
  });
  console.log("Canvas · dos lados del tanque", towerViews.views);
  for (const view of towerViews.views) {
    assert.ok(view.behind > 0, "Por el vano debe verse la escena de atrás");
    assert.ok(view.iron > 0, "La reja conserva sus barrotes");
    assert.ok(view.floor > 0, "El piso interior se ve por el portón");
  }
  await page.evaluate(({ x, y }) => {
    Game.startExplore({ x, y: y - 160, weather: "sunny" });
  }, towerViews);
  await capture("tanque-canvas");

  await start("capture3d");
  await active3d();
  await page.evaluate(({ x, y }) => Game.startExplore({ x, y: y - 160, weather: "night" }), towerViews);
  await capture("tanque-three");

  // La segunda escena usa los mismos pintores y materiales de recogida que la escena en pantalla.
  const crossings = await page.evaluate(async () => {
    const { ferries, advanceFerries, carry, deckAt } = await import("/src/game/ferries.js");
    const { createCollector } = await import("/src/render/three/collector.js");
    const { collectAround } = await import("/src/render/three/collect.js");
    const { ferryCanopyBounds, ferryVeilAlpha, ferryVeilTarget } = await import("/src/render/ferryVeil.js");
    const { default: materials } = await import("/src/assets/materials.json");
    const { state } = Game, ppm = WORLD2D.PX_PER_M, model = materials.structure.ferry.model;
    const boatList = ferries().filter((f) => !f.oneWay);
    const rows = [];
    // El velo avanza como máximo 100 ms por cuadro. Con WebGL por software
    // puede pasar casi un segundo real sin que se complete la transición.
    const settle = async (ms) => {
      let previous = performance.now();
      while (ms > 0) {
        const now = await new Promise(resolve => requestAnimationFrame(resolve));
        ms -= Math.max(0, Math.min(100, now - previous));
        previous = now;
      }
    };
    const captureAt = (f) => {
      const m = { structures: {}, veiled: { clone: () => ({}) }, veiledDepth: {}, fx: {} };
      const collector = createCollector(m);
      const { x, y } = f;
      const frame = { x, y, viewportWidth: 1000, viewportHeight: 700, zoom: 1, worldWidth: 500, worldHeight: 500,
        rotation: 0, shakeX: 0, shakeY: 0, view: { x0: x - 250, x1: x + 250, y0: y - 250, y1: y + 250 } };
      collectAround(collector, performance.now() / 1000, frame, x, y, 125);
      const veil = collector.group.getObjectByName(`velo:${f.id}`);
      const depth = veil && collector.group.children.find((mesh) => mesh !== veil && mesh.geometry === veil.geometry);
      const active = collector.group.children.filter((mesh) => mesh.visible && mesh.name.startsWith("velo:")).map((mesh) => mesh.name);
      const result = veil && depth ? { opacity: veil.material.opacity, depth: depth.material === m.veiledDepth,
        order: depth.renderOrder < veil.renderOrder, triangles: veil.geometry.getAttribute("position").count / 3, active } : { active };
      // Hay grupos de avatares y luces sin geometría. El velo y su máscara
      // de profundidad comparten la misma malla.
      const geometries = new Set();
      collector.group.traverse(o => { if (o.geometry) geometries.add(o.geometry); });
      for (const geometry of geometries) geometry.dispose();
      return result;
    };
    for (const [i, f] of boatList.entries()) {
      Game.startExplore({ x: f.x, y: f.y, weather: "sunny" });
      Object.assign(state, { running: false, veh: Game.VEHICLES.scooter, vehicleKey: "scooter" });
      await WORLD2D.ready(f.x, f.y, 950, 700);
      const bounds = ferryCanopyBounds(f.dl / (2 * ppm), f.dw / (2 * ppm), model);
      const direction = i === 0 ? 1 : -1;
      const at = (u, v = 0) => {
        const c = Math.cos(f.a), s = Math.sin(f.a);
        Object.assign(state.p, { x: f.x + (u * c - v * s) * ppm, y: f.y + (u * s + v * c) * ppm,
          a: f.a + (direction === 1 ? 0 : Math.PI) });
        Object.assign(state.cam, { x: state.p.x, y: state.p.y });
        state.aboard = deckAt(state.p.x, state.p.y)?.id ?? null;
      };
      at(-direction * (bounds.halfLength + state.veh.w / ppm));
      await settle(180);
      const outside = { target: ferryVeilTarget(f), alpha: ferryVeilAlpha(f.id), aboard: state.aboard };
      at(-direction * bounds.halfLength);
      await settle(160);
      const entering = ferryVeilAlpha(f.id);
      at(0);
      await settle(950);
      const under = ferryVeilAlpha(f.id), mesh = captureAt(f);
      const oldX = f.x, oldY = f.y;
      f.phase = "out";
      advanceFerries(0.35, f);
      carry(f, state.p);
      await settle(150);
      const moved = Math.hypot(f.x - oldX, f.y - oldY), sailing = ferryVeilAlpha(f.id);
      at(direction * (bounds.halfLength + state.veh.w / ppm));
      await settle(150);
      const leaving = ferryVeilAlpha(f.id);
      await settle(950);
      rows.push({ id: f.id, outside, entering, under, mesh, moved, sailing, leaving,
        after: ferryVeilAlpha(f.id), finalMesh: captureAt(f), opposite: ferryVeilAlpha(boatList[1 - i].id) });
    }
    return rows;
  });
  assert.equal(crossings.length, 2);
  for (const row of crossings) {
    assert.equal(row.outside.target, 0, row.id);
    assert.equal(row.outside.alpha, 1, row.id);
    assert.ok(row.entering < 1 && row.entering > row.under, row.id);
    assert.ok(row.under < 0.5 && row.under > 0, row.id);
    assert.ok(row.moved > 1, row.id);
    assert.equal(row.sailing, row.under, row.id);
    assert.equal(row.mesh.opacity, row.under, row.id);
    assert.ok(row.mesh.depth && row.mesh.order && row.mesh.triangles > 12, row.id);
    assert.deepEqual(row.mesh.active, [`velo:${row.id}`]);
    assert.ok(row.leaving > row.under && row.leaving < 1, row.id);
    assert.equal(row.after, 1, row.id);
    assert.deepEqual(row.finalMesh.active, []);
    assert.equal(row.opposite, 1, row.id);
    console.log(`Three · ${row.id}: ${[row.outside.alpha, row.entering, row.under, row.sailing, row.leaving, row.after].map((x) => x.toFixed(2)).join(" → ")}`);
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
