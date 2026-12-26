import { Group } from "three";
import { applyLook } from "./look.js";
import { tunnelPoints } from "../../game/municipalTunnel.js";
import { inTile } from "./bodies.js";
import { Faces } from "./geometry.js";
import { pools } from "../../domain/pools.js";
import { buildTerrain } from "./terrain.js";
import { addTunnel } from "./tunnel.js";

// UN MOSAICO DE 800 m: el suelo con su cota y su textura, el túnel de la Municipalidad (las piscinas son de `sea.js`). Lo que se levanta —edificios, árboles, mobiliario, gente, vehículos— no va aquí: lo trae la
// pasada de recolección (`collect.js`) desde los mismos pintores del lienzo.
export function buildTile(tile, materials) {
  const group = new Group();
  const terrain = buildTerrain(tile, materials.ground, pools());
  applyLook(materials.applyLamps(terrain.material), "ground");
  group.add(terrain);
  const figures = new Faces();
  if (tunnelPoints.length && inTile(tile, ...tunnelPoints[0])) addTunnel(figures);
  if (figures.positions.length) group.add(figures.mesh(materials.structures));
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
