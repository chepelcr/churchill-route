import MATERIALS from "../../assets/materials.json" with { type: "json" };
import { Group, Mesh } from "three";
import { nearOpenRamp, tunnelPoints } from "../../game/municipalTunnel.js";
import { WORLD2D as W } from "../../world2d/index.js";
import { addBody, addMapBuilding, addParcelBodies, inTile } from "./bodies.js";
import { Faces, polygonPoints, surfacePoint } from "./geometry.js";
import { buildTerrain, overlaps } from "./terrain.js";
import { addTunnel } from "./tunnel.js";

const PALETTE = MATERIALS.captureObjects;

const poolDepth = 1.5;

export const surveyedPools = (W.PUNTA?.pools || []).filter(pool => !pool.zone);

function addPool(faces, water, pool) {
  const [x, y] = pool.pts;
  const z = W.groundZAt(x, y);
  const rim = polygonPoints(pool.pts, z + 0.05), floor = polygonPoints(pool.pts, z - poolDepth);
  for (let i = 0; i < rim.length; i++) {
    const j = (i + 1) % rim.length;
    faces.quad(floor[i], floor[j], rim[j], rim[i], PALETTE.poolWall);
  }
  faces.polygon(floor, PALETTE.poolFloor);
  water.polygon(polygonPoints(pool.pts, z - 0.35), PALETTE.poolWater);
}

function plant(faces, x, y, s, palm) {
  const [xm, z, ym] = surfacePoint(x, y, W.groundZAt(x, y));
  const h = (palm ? 8 : 4.4) * s;
  const trunk = (palm ? 0.12 : 0.19) * s;
  const r = (palm ? 2.25 : 2.55) * s;
  const foliage = palm ? PALETTE.palm : PALETTE.tree;
  for (let i = 0; i < 7; i++) {
    const a = i * Math.PI * 2 / 7, b = (i + 1) * Math.PI * 2 / 7;
    const ring = (angle, radius, height) => [xm + Math.cos(angle) * radius, z + height, ym + Math.sin(angle) * radius];
    faces.quad(ring(a, trunk, 0), ring(b, trunk, 0), ring(b, trunk, h), ring(a, trunk, h), PALETTE.bark);
    if (palm) {
      faces.triangle([xm, z + h + 0.35, ym], ring(a, r, h - 0.9), ring(a + 0.23, r * 0.6, h - 0.12), foliage);
      faces.triangle([xm, z + h + 0.35, ym], ring(a, r, h - 0.9), ring(a - 0.23, r * 0.6, h - 0.12), PALETTE.frond);
    } else {
      const a1 = ring(a, r, h), b1 = ring(b, r, h);
      faces.triangle([xm, z + h + r * 0.82, ym], a1, b1, i % 2 ? foliage : PALETTE.leaves);
      faces.triangle([xm, z + h - r * 0.59, ym], b1, a1, PALETTE.treeShade);
    }
  }
}

export function buildTile(tile, materials) {
  const group = new Group();
  group.add(buildTerrain(tile, materials.ground, surveyedPools));
  const figures = new Faces(), wet = new Faces(), veiled = new Faces(), plants = [...tile.trees, ...tile.mangroves];
  for (const b of tile.buildings) {
    const x = (b.aabb.x0 + b.aabb.x1) / 2, y = (b.aabb.y0 + b.aabb.y1) / 2;
    if (inTile(tile, x, y)) addMapBuilding(figures, b, x, y);
  }
  for (const place of W.CENTRO?.places || []) {
    if (!overlaps(tile, place)) continue;
    for (const s of place.structures) if (inTile(tile, s.x, s.y)) addBody(figures, s);
    for (const s of place.shrubs || []) if (inTile(tile, s.x, s.y)) plant(figures, s.x, s.y, Math.max(0.1, s.r / 19), false);
  }
  addParcelBodies(figures, tile, plants, veiled);
  for (const p of plants) if (!nearOpenRamp(p.x, p.y, 2.3)) plant(figures, p.x, p.y, p.s || 0.95, false);
  for (const p of tile.palms) if (!nearOpenRamp(p.x, p.y, 1.6)) plant(figures, p.x, p.y, p.s || 1, true);
  if (tunnelPoints.length && inTile(tile, ...tunnelPoints[0])) addTunnel(figures);
  for (const p of surveyedPools) if (inTile(tile, p.pts[0], p.pts[1])) addPool(figures, wet, p);
  if (figures.positions.length) group.add(figures.mesh(materials.structures));
  if (wet.positions.length) group.add(wet.mesh(materials.water));
  if (veiled.positions.length) {
    // EL VELO EN 3D: primero sólo la profundidad, después el color traslúcido que pasa sólo donde está la cara más
    // cercana — sin la primera pasada, cada pared se veía a través del techo, rayos X y no un edificio traslúcido
    const depth = veiled.mesh(materials.veiledDepth), color = new Mesh(depth.geometry, materials.veiled);
    depth.renderOrder = 1; color.renderOrder = 2;
    group.add(depth, color);
  }
  return group;
}

export function disposeTile(group) {
  for (const mesh of group.children) {
    mesh.geometry.dispose();
    if (mesh.material.map) {
      mesh.material.map.dispose();
      mesh.material.dispose();
    }
  }
}
