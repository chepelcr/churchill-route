import { CanvasTexture, Mesh, PlaneGeometry, SRGBColorSpace } from "three";
import MATERIALS from "../../assets/materials.json" with { type: "json" };
import PROPS from "../../assets/world-props.json" with { type: "json" };
import { WORLD2D as W } from "../../world2d/index.js";
import { tunnelBounds, tunnelSections, tunnelHalfWidth, tunnelTerrainOpen } from "../../game/municipalTunnel.js";

import { ensureTileCuts, ROAD_ORDER } from "../c2d/cache.js";
import { drawCentro, drawCentroStreetside } from "../c2d/centro.js";
import { withCanvasContext } from "../c2d/gfx.js";
import { drawLandBase, drawSurfaceStyleAceras } from "../c2d/ground.js";
import { drawMalecon } from "../c2d/malecon.js";
import { paintRoads, paintTileMedians } from "../c2d/streets.js";

const PALETTE = MATERIALS.captureTerrain;

const size = W.TILE_PX / W.PX_PER_M;
const T = MATERIALS.terrain;
const M = MATERIALS.centro;
const colors = [PALETTE.water, PALETTE.land, PALETTE.beach, MATERIALS.street.asphalt, PALETTE.promenade,
  PALETTE.deck, MATERIALS.street.acera, M.floors.adoquin.fill, T.barro || PALETTE.dirt, T.gravel || PALETTE.gravel, PALETTE.sand]
  .map(hex => Number.parseInt(hex.slice(1), 16));
const centrePlaces = W.CENTRO?.places ?? [];

export function trace(ctx, pts) {
  ctx.beginPath();
  ctx.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
}

function fill(ctx, pts, color) {
  trace(ctx, pts);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
}

function paintGround(tile, ctx, pools, detailed) {
  const raster = ctx.createImageData(tile.cols, tile.rows);
  const { data } = raster;
  for (let i = 0; i < tile.grid.length; i++) {
    const color = colors[tile.grid[i]] || colors[1];
    const variation = ((i * 23) ^ (i >> 2)) % 7 - 3;
    data[4 * i] = (color >> 16) + variation;
    data[4 * i + 1] = ((color >> 8) & 255) + variation;
    data[4 * i + 2] = (color & 255) + variation;
    data[4 * i + 3] = 255;
  }
  if (detailed) {
    const base = document.createElement("canvas");
    base.width = tile.cols;
    base.height = tile.rows;
    base.getContext("2d").putImageData(raster, 0, 0);
    ctx.drawImage(base, 0, 0, ctx.canvas.width, ctx.canvas.height);
  } else ctx.putImageData(raster, 0, 0);
  const scale = ctx.canvas.width / W.TILE_PX;
  ctx.setTransform(scale, 0, 0, scale, -tile.x * scale, -tile.y * scale);
  if (detailed) paintDetailedGround(tile, ctx);
  else paintOverview(tile, ctx);
  ctx.globalCompositeOperation = "destination-out";
  for (const pool of pools) fill(ctx, pool.pts, PALETTE.mask);
  if (detailed) {
    for (let i = 1; i < tunnelSections.length; i++) {
      const a = tunnelSections[i - 1], b = tunnelSections[i];
      if (!tunnelTerrainOpen(a, b)) continue;
      const side = (p, dir) => [p.x + p.nx * dir * tunnelHalfWidth, p.y + p.ny * dir * tunnelHalfWidth];
      fill(ctx, [...side(a, -1), ...side(b, -1), ...side(b, 1), ...side(a, 1)], PALETTE.mask);
    }
  }
  ctx.globalCompositeOperation = "source-over";
}

function paintDetailedGround(tile, ctx) {
  const view = { x0: tile.x, y0: tile.y, x1: tile.x + W.TILE_PX, y1: tile.y + W.TILE_PX };
  ensureTileCuts(tile);
  const roads = [...tile.roads].sort((a, b) => (ROAD_ORDER[a.cls] || 0) - (ROAD_ORDER[b.cls] || 0));
  withCanvasContext(ctx, () => {
    drawLandBase(view, 0);
    drawMalecon(view);
    drawCentro(view);
    paintRoads(roads, view, true);
    drawCentroStreetside(view);
    drawSurfaceStyleAceras(view);
    paintTileMedians(tile, view);
  });
}

function paintOverview(tile, ctx) {
  for (const place of centrePlaces) {
    if (!overlaps(tile, place)) continue;
    fill(ctx, place.own, M.lawn[place.lawn] || M.lawn.lawn);
    for (const f of place.footpaths || []) {
      trace(ctx, f.pts);
      ctx.lineWidth = f.w;
      ctx.strokeStyle = M.footpath;
      ctx.stroke();
    }
    for (const r of place.rivers || []) {
      trace(ctx, r.pts);
      ctx.lineWidth = r.w;
      ctx.strokeStyle = M.river.water;
      ctx.stroke();
    }
    for (const paved of place.paved) fill(ctx, paved.pts, M.floors[paved.floor].fill);
    for (const bridge of place.bridges || []) fill(ctx, bridge.pts, M.bridge.deck || PALETTE.bridge);
  }
  for (const p of W.PARCELS) {
    if (!overlaps(tile, p)) continue;
    const spec = PROPS.bodies[PROPS.parcels.byId[p.id]?.body], g = spec?.ground;
    if (!g) continue;
    const ang = p.ang + (spec.turnDeg || 0) * Math.PI / 180, c = Math.cos(ang) * W.PX_PER_M, s = Math.sin(ang) * W.PX_PER_M;
    const [du, dv] = spec.placeM || [0, 0], ppm = W.PX_PER_M;
    const x = p.cx + (du * Math.cos(p.ang) - dv * Math.sin(p.ang)) * ppm, y = p.cy + (du * Math.sin(p.ang) + dv * Math.cos(p.ang)) * ppm;
    const at = (pts) => pts.flatMap(([u, v]) => [x + u * c - v * s, y + u * s + v * c]);
    if (g.polyM) fill(ctx, at(g.polyM), M.inks[g.ink] || M.lawn.lawn);
    for (const e of g.extra || []) if (e.polyM) fill(ctx, at(e.polyM), M.inks[e.ink] || M.lawn.lawn);
  }
  ctx.lineWidth = 1.1;
  ctx.setLineDash([11, 16]);
  ctx.strokeStyle = PALETTE.stripe;
  for (const road of tile.roads) {
    if (road.w < 40 || road.barro || road.cls === "path" || road.cls === "footway") continue;
    trace(ctx, road.pts);
    ctx.stroke();
  }
  ctx.setLineDash([]);

}

// EL MOSAICO VA UN POCO MÁS ABAJO que el suelo de cerca: ése hunde la calzada un cordón (`ground.js`,
// `street.depth.kerbM`), y con el mosaico a la cota del terreno la calle hundida quedaba debajo de él y no se veía.
// De lejos, donde no hay suelo de cerca, medio metro no se nota
const SINK_M = (MATERIALS.street.depth?.kerbM || 0) + 0.2;

export function overlaps(tile, box) {
  return box.x1 >= tile.x && box.y1 >= tile.y && box.x0 <= tile.x + W.TILE_PX && box.y0 <= tile.y + W.TILE_PX;
}

export function buildTerrain(tile, material, pools) {
  const canvas = document.createElement("canvas");
  const detailed = overlaps(tile, tunnelBounds);
  canvas.width = detailed ? 2048 : tile.cols;
  canvas.height = detailed ? 2048 : tile.rows;
  paintGround(tile, canvas.getContext("2d"), pools, detailed);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  const mat = material.clone();
  mat.map = texture;
  const segments = tile.zCols || 24;
  const geometry = new PlaneGeometry(size, size, segments, segments);
  geometry.rotateX(-Math.PI / 2);
  const pos = geometry.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = tile.x + (pos.getX(i) + size / 2) * W.PX_PER_M;
    const y = tile.y + (pos.getZ(i) + size / 2) * W.PX_PER_M;
    pos.setY(i, W.groundZAt(x, y) - SINK_M);
  }
  geometry.computeVertexNormals();
  const mesh = new Mesh(geometry, mat);
  mesh.receiveShadow = true;
  mesh.position.set(tile.x / W.PX_PER_M + size / 2, 0, tile.y / W.PX_PER_M + size / 2);
  return mesh;
}
