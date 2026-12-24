import MATERIALS from "../../assets/materials.json" with { type: "json" };
import { Group } from "three";
import { tunnelPoints } from "../../game/municipalTunnel.js";
import { WORLD2D as W } from "../../world2d/index.js";
import { inTile } from "./bodies.js";
import { Faces } from "./geometry.js";
import { polygonPoints } from "./points.js";
import { buildTerrain } from "./terrain.js";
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

// UN MOSAICO DE 800 m: el suelo con su cota y su textura, el túnel de la Municipalidad y las piscinas del
// Parque Marino. Lo que se levanta —edificios, árboles, mobiliario, gente, vehículos— no va aquí: lo trae la
// pasada de recolección (`collect.js`) desde los mismos pintores del lienzo.
export function buildTile(tile, materials) {
  const group = new Group();
  const terrain = buildTerrain(tile, materials.ground, surveyedPools);
  materials.applyLamps(terrain.material);
  group.add(terrain);
  const figures = new Faces(), wet = new Faces();
  if (tunnelPoints.length && inTile(tile, ...tunnelPoints[0])) addTunnel(figures);
  for (const p of surveyedPools) if (inTile(tile, p.pts[0], p.pts[1])) addPool(figures, wet, p);
  if (figures.positions.length) group.add(figures.mesh(materials.structures));
  if (wet.positions.length) group.add(wet.mesh(materials.water));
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
