import { surfAt } from "../../domain/surf.js";
// EL MAR EN LA ESCENA — una lámina de agua por mosaico a la cota del mar (`domain/coast.js`), que sube y baja con la marea, y las
// piscinas con su fondo de losa. Todas con el mismo material (`water.js`). Sirve a las dos vistas: con la cámara abajo es parte de
// la escena; en el mapa se dibuja sola, a plomo, y el lienzo la pone sobre su suelo (`paintOnMap`).
import { BufferAttribute, BufferGeometry, CanvasTexture, DataTexture, DataUtils, HalfFloatType, LinearFilter, Mesh, MeshLambertMaterial, OrthographicCamera, Group, PlaneGeometry, RedFormat, RepeatWrapping, Scene, SRGBColorSpace, Vector2, Vector4 } from "three";
import WATER from "../../assets/water.json" with { type: "json" };
import MATERIALS from "../../assets/materials.json" with { type: "json" };
import { WORLD2D as W } from "../../world2d/index.js";
import { nightLevel, stormLevel } from "../../game/daynight.js";
import { insideRing } from "../../domain/feriaDeck.js";
import { POOL, poolDepths, pools } from "../../domain/pools.js";
import { deriveWaterPalette } from "../c2d/systemShapes.js";
import { weatherColors } from "../c2d/gfx.js";
import { sunDirection3, sunlight } from "../sun.js";
import { tideLift } from "../../domain/coast.js";
import { waterFrame } from "../isleGrid.js";
import { isleBed, isleFrame, isleWarm, toIsle } from "../../game/isleWalk.js";
import { bedCell, coastTile, GRID, tideNow, waterLevel } from "../coast.js";
import { waterMaterial, waterUniforms as U } from "./water.js";

const ppm = W.PX_PER_M, T = W.TILE_PX, TM = T / ppm, SEGS = 40, PER_FRAME = 1;
const sunWarm = MATERIALS.captureLighting.sun;

function bedTexture(F) {
  const { SIDE, PAD, N } = GRID, n = N + 2, data = new Uint16Array(n * n);
  for (let y = 0, i = 0; y < n; y++) for (let x = 0; x < n; x++, i++) { const z = bedCell(F, (y + PAD - 1) * SIDE + x + PAD - 1), I = isleBed(F.tc * T + (x - 0.5) * W.CELL, F.tr * T + (y - 0.5) * W.CELL); data[i] = DataUtils.toHalfFloat(I === null ? z : Math.max(z, I)); }
  const t = new DataTexture(data, n, n, RedFormat, HalfFloatType); t.magFilter = t.minFilter = LinearFilter; t.needsUpdate = true;
  return t;
}
// el mosaico que toca la isla se rehace una vez, cuando ya se sabe su terreno
const nearIsle = (F) => { const p = toIsle((F.tc + 0.5) * T, (F.tr + 0.5) * T); return !!p && Math.hypot(...p) < TM + 200; };
function seaTile(F, applyLamps) {
  const geo = new PlaneGeometry(TM, TM, SEGS, SEGS); geo.rotateX(-Math.PI / 2);
  const x0 = F.tc * T, y0 = F.tr * T, pos = geo.attributes.position, m = GRID.N + 2, cell = GRID.cellM;
  for (let i = 0; i < pos.count; i++) pos.setY(i, waterLevel(W.groundZAt(Math.min(W.W - 1, x0 + (pos.getX(i) + TM / 2) * ppm), Math.min(W.H - 1, y0 + (pos.getZ(i) + TM / 2) * ppm))));
  const bed = bedTexture(F), mesh = new Mesh(geo, waterMaterial("sea", applyLamps, { uBed: { value: bed }, uBedAt: { value: new Vector4(x0 / ppm - cell, y0 / ppm - cell, 1 / (m * cell), 1 / (m * cell)) }, uBedZ: { value: new Vector2(0, 1) } }));
  mesh.position.set(x0 / ppm + TM / 2, 0, y0 / ppm + TM / 2); mesh.renderOrder = 1; mesh.receiveShadow = true; mesh.name = "mar"; mesh.matrixAutoUpdate = false; mesh.updateMatrix();
  // en qué cuadros de 40 m hay algo que el agua alcance: el mapa ni la dibuja donde no hay (`wetIn`)
  const wet = new Uint8Array(400), { SIDE, PAD } = GRID;
  for (let y = 0; y < GRID.N; y++) for (let x = 0; x < GRID.N; x++) { const k = (y + PAD) * SIDE + x + PAD; if (!F.solid[k] && !wet[(y / 25 | 0) * 20 + (x / 25 | 0)] && F.low[k] < waterLevel(F.ground(x + PAD, y + PAD)) + tideLift(1)) wet[(y / 25 | 0) * 20 + (x / 25 | 0)] = 1; }
  const wetIn = (v) => { const q = (a) => Math.max(0, Math.min(19, Math.floor(a / (25 * W.CELL)))); if (v.x1 < x0 || v.x0 > x0 + T || v.y1 < y0 || v.y0 > y0 + T) return false; for (let j = q(v.y0 - y0); j <= q(v.y1 - y0); j++) for (let i = q(v.x0 - x0); i <= q(v.x1 - x0); i++) if (wet[j * 20 + i]) return true; return false; };
  return { F, warm: isleWarm() === 1 || !nearIsle(F), mesh, wetIn, free() { geo.dispose(); bed.dispose(); mesh.material.dispose(); } };
}

let tiles = null;
function tileTexture() {
  if (tiles) return tiles;
  const c = document.createElement("canvas"); c.width = c.height = 128; const g = c.getContext("2d"), P = MATERIALS.captureObjects;
  g.fillStyle = POOL.tile; g.fillRect(0, 0, 128, 128);
  for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) { g.globalAlpha = 0.1 + ((i * 7 + j * 5) % 4) * 0.09; g.fillStyle = P.poolWater; g.fillRect(i * 32 + 1.5, j * 32 + 1.5, 29, 29); }
  tiles = new CanvasTexture(c); tiles.wrapS = tiles.wrapT = RepeatWrapping; tiles.colorSpace = SRGBColorSpace; tiles.anisotropy = 4;
  return tiles;
}
const STEP = 0.8 * ppm;
/** Una piscina: el fondo y las paredes de losa, y el agua `downM` bajo el borde. */
function buildPool(p, applyLamps) {
  const G = poolDepths(p, STEP), base = W.groundZAt((p.x0 + p.x1) / 2, (p.y0 + p.y1) / 2), g = new Group(), near = (x, y) => [0, 1, 2, 3, 4].some((k) => insideRing(x + [0, STEP, -STEP, 0, 0][k], y + [0, 0, 0, STEP, -STEP][k], p.pts));
  const make = (z, extra) => {
    const pos = [], uv = [], deep = [], idx = [];
    for (let j = 0; j < G.ny; j++) for (let i = 0; i < G.nx; i++) { const d = G.d[j * G.nx + i], x = (G.x0 + i * G.step) / ppm, y = (G.y0 + j * G.step) / ppm; pos.push(x, z(d), y); uv.push(x / 1.2, y / 1.2); deep.push(d); }
    for (let j = 0; j + 1 < G.ny; j++) for (let i = 0; i + 1 < G.nx; i++) { if (!near(G.x0 + (i + 0.5) * G.step, G.y0 + (j + 0.5) * G.step)) continue; const a = j * G.nx + i; idx.push(a, a + G.nx, a + 1, a + 1, a + G.nx, a + G.nx + 1); }
    const q = new BufferGeometry(); q.setIndex(idx); q.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3)); q.setAttribute("uv", new BufferAttribute(new Float32Array(uv), 2)); if (extra) q.setAttribute("deep", new BufferAttribute(new Float32Array(deep), 1)); q.computeVertexNormals(); return q;
  };
  const stone = new MeshLambertMaterial({ map: tileTexture() }); applyLamps?.(stone);
  const floor = new Mesh(make((d) => base - POOL.downM - d), stone); floor.receiveShadow = true;
  const wall = [], wuv = [], windex = [], bottom = base - POOL.downM - POOL.depthM[1] - 0.1;
  for (const ring of [p.pts, p.isle?.pts]) { if (!ring) continue; let run = 0; const n = ring.length / 2;
    for (let i = 0; i < n; i++) { const j = (i + 1) % n, ax = ring[i * 2] / ppm, ay = ring[i * 2 + 1] / ppm, bx = ring[j * 2] / ppm, by = ring[j * 2 + 1] / ppm, L = Math.hypot(bx - ax, by - ay), k = wall.length / 3, top = base + 0.03;
      wall.push(ax, bottom, ay, bx, bottom, by, bx, top, by, ax, top, ay); wuv.push(run / 1.2, bottom / 1.2, (run + L) / 1.2, bottom / 1.2, (run + L) / 1.2, top / 1.2, run / 1.2, top / 1.2); windex.push(k, k + 1, k + 2, k, k + 2, k + 3); run += L; } }
  const wg = new BufferGeometry(); wg.setIndex(windex); wg.setAttribute("position", new BufferAttribute(new Float32Array(wall), 3)); wg.setAttribute("uv", new BufferAttribute(new Float32Array(wuv), 2)); wg.computeVertexNormals();
  const sides = stone.clone(); sides.side = 2; applyLamps?.(sides); sides.color.set(POOL.wall);
  g.add(floor, new Mesh(wg, sides)); g.children[1].receiveShadow = true;
  const water = new Mesh(make(() => base - POOL.downM, true), waterMaterial("pool", applyLamps)); water.renderOrder = 1; water.receiveShadow = true;
  return { p, group: g, water, free() { for (const o of [...g.children, water]) { o.geometry.dispose(); o.material.dispose(); } } };
}

export function createSea(scene, renderer, applyLamps) {
  const sheets = new Map(), baths = new Map(), solo = new Scene(), top = new OrthographicCamera(-1, 1, 1, -1, 1, 4000), was = new Vector2();
  let sig = "", moved = false;
  /** Los colores del agua de este momento: los del clima, el sol y el cielo. */
  function tint(t, horizon) {
    const C = weatherColors(), key = C.waterTop + C.waterBot, ray = sunDirection3(), low = Math.min(1, Math.max(0, stormLevel()));
    U.uWaterGrid.value.fromArray(waterFrame(isleFrame(), ppm));
    const surf = surfAt(t);
    U.uWash.value = surf.wash; U.uMarch.value = surf.march;
    U.uT.value = t % 7200; U.uTide.value = tideNow(); U.uStorm.value = low; U.uNight.value = nightLevel() * POOL.night.glow;
    if (key !== sig) { sig = key; U.uSand.value.set(C.sand); U.uTop.value.set(C.waterTop); U.uBot.value.set(C.waterBot); const cap = deriveWaterPalette(WATER, C).cap; U.uFoam.value.setRGB(cap[0] / 255, cap[1] / 255, cap[2] / 255, SRGBColorSpace); }
    U.uSun.value.set(ray.x, ray.z, ray.y).normalize(); U.uSunInk.value.set(sunWarm); U.uSunK.value = Math.max(0, Math.min(1, sunlight())) * (1 - 0.8 * low) + 0.22 * nightLevel() * (1 - low);
    if (horizon) U.uSky.value.copy(horizon); else U.uSky.value.set(C.waterTop);
  }
  function resident(x0, y0, x1, y1, budget = PER_FRAME) {
    const want = new Set();
    for (let tr = Math.max(0, Math.floor(y0 / T)); tr <= Math.min(W.TROWS - 1, Math.floor(y1 / T)); tr++) for (let tc = Math.max(0, Math.floor(x0 / T)); tc <= Math.min(W.TCOLS - 1, Math.floor(x1 / T)); tc++) {
      const key = tc + ":" + tr; want.add(key); const s = sheets.get(key); if (budget <= 0 && s) continue;
      const F = coastTile(tc, tr); if (!F || F.dry || (s?.F === F && (s.warm || isleWarm() < 1)) || budget <= 0) continue;
      budget--; if (s) { s.mesh.removeFromParent(); s.free(); } const made = seaTile(F, applyLamps); sheets.set(key, made); scene.add(made.mesh);
    }
    for (const [key, s] of sheets) if (!want.has(key)) { const [a, b] = key.split(":"); if (!W.tileResident((+a + 0.5) * T, (+b + 0.5) * T)) { s.mesh.removeFromParent(); s.free(); sheets.delete(key); } }
    const far = 260 * ppm;
    for (const p of pools()) { const on = p.x1 > x0 - far && p.x0 < x1 + far && p.y1 > y0 - far && p.y0 < y1 + far && W.tileResident(p.x0, p.y0), b = baths.get(p); if (on && !b) { const made = buildPool(p, applyLamps); baths.set(p, made); scene.add(made.group, made.water); } else if (!on && b) { b.group.removeFromParent(); b.water.removeFromParent(); b.free(); baths.delete(p); } }
  }
  const all = () => [...[...sheets.values()].map((s) => s.mesh), ...[...baths.values()].map((b) => b.water)];
  function show(on) {
    for (const o of all()) o.visible = on;
    for (const b of baths.values()) b.group.visible = on;
  }
  return {
    /** ¿Hay mar a menos de `m` metros de este punto? */
    near(x, y, m) { const r = m * ppm, v = { x0: x - r, y0: y - r, x1: x + r, y1: y + r }; for (const s of sheets.values()) if (s.wetIn(v)) return true; return false; },
    /** La cota del agua frente a este punto, en metros. */
    levelAt: (x, y) => waterLevel(W.groundZAt(x, y)) + tideNow(),
    /** Con la cámara abajo: las láminas de lo que alcanza a verse. */
    update(x, y, rangeM, t, horizon) { tint(t, horizon); U.uFlat.value = 0; resident(x - rangeM * ppm, y - rangeM * ppm, x + rangeM * ppm, y + rangeM * ppm); },
    show,
    /** En el mapa: dibuja el agua sola, a plomo sobre lo que encuadra `frame`, y devuelve su lienzo (vale hasta el próximo dibujo). */
    paintOnMap(frame, t, k = 1) {
      tint(t, null); const v = frame.view; resident(v.x0, v.y0, v.x1, v.y1, 2);
      const hit = (p) => p.x1 > v.x0 && p.x0 < v.x1 && p.y1 > v.y0 && p.y0 < v.y1, list = [...[...sheets.values()].filter((s) => s.wetIn(v)).map((s) => s.mesh), ...[...baths.values()].filter((b) => hit(b.p)).map((b) => b.water)];
      // resident() también puede haber creado fondos y paredes en este cuadro.
      show(false);
      if (!list.length) return null;
      const w = frame.worldWidth / ppm, h = frame.worldHeight / ppm;
      Object.assign(top, { left: -w / 2, right: w / 2, top: h / 2, bottom: -h / 2 }); top.updateProjectionMatrix();
      top.position.set(frame.x / ppm, 2000, frame.y / ppm); top.up.set(Math.sin(frame.rotation || 0), 0, -Math.cos(frame.rotation || 0)); top.lookAt(frame.x / ppm, 0, frame.y / ppm);
      renderer.getSize(was); const W2 = Math.max(1, Math.round(was.x * k)), H2 = Math.max(1, Math.round(was.y * k));
      U.uFlat.value = 1; const shadows = renderer.shadowMap.autoUpdate, auto = renderer.autoClear; renderer.shadowMap.autoUpdate = false; renderer.autoClear = true;
      for (const o of list) { o.visible = true; solo.add(o); }
      renderer.setClearColor(0x000000, 0); renderer.setViewport(0, 0, W2, H2); renderer.render(solo, top); renderer.setViewport(0, 0, was.x, was.y);
      for (const o of list) { scene.add(o); o.visible = false; }
      renderer.shadowMap.autoUpdate = shadows; renderer.autoClear = auto; U.uFlat.value = 0;
      const c = renderer.domElement, d = renderer.getPixelRatio();
      return { canvas: c, sx: 0, sy: c.height - H2 * d, sw: W2 * d, sh: H2 * d };
    },
  };
}
