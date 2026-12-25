import { nearOpenRamp } from "../../game/municipalTunnel.js";
// Painterly render of the streamed 2-D world (WORLD2D).
//
// Instead of a flat per-cell blit, we draw from the per-tile VECTOR features
// (land silhouette, road strokes with lane markings, buildings with
// roofs/windows, palms/trees). Only resident tiles in view contribute; a
// low-res land/water/beach backdrop covers unloaded gaps.
import { WORLD2D as W } from "../../world2d/index.js";
import { ROAD_ORDER, ensureTileCuts } from "./cache.js";
import { beginFloraBatch, endFloraBatch, keepsTree, paintPalm, paintRoadsideTrees, paintTree, paintWoods, tileTrees } from "./flora.js";
import { drawStreetLamps } from "./lights.js";
import { aabbInView, ctx, flatUnseen, textureScale } from "./gfx.js";
import { depthKey } from "./depth.js";
import { state } from "../../game/state.js";
import {
  drawFaroCommas, drawKioskPaths, drawLandBase, drawSurfaceStyleAceras,
drawSeaSheet } from "./ground.js";
import { hasSeaSheet } from "./seaSheet.js";
import { drawMalecon } from "./malecon.js";
import { drawPunta, drawPuntaSea, drawPuntaStreetside } from "./punta.js";
import { drawCentro, drawCentroStreetside } from "./centro.js";
import { drawFeriaDeck } from "./feriaDeck.js";
import "./feriaLights.js";
import { paintRelief } from "./relief.js";
import { drawSeasonShadows } from "./seasons.js";
import { sink3d } from "../sink3d.js";
import { drawStreetLabels2D, medianPairs, paintRoads, paintTileMedians, paintTileRails } from "./streets.js";
import { drawPiers, paintBuilding, paintBuildingsInView } from "./structures.js";

// Orchestrate the painterly world from resident, in-view tiles.
function drawWorld2D(view, t, deferredCrowns) {
  const prof = window.__prof;
  let phaseT = prof ? performance.now() : 0;
  const phase = (key) => {
    if (!prof) return;
    const now = performance.now();
    prof[key] = (prof[key] || 0) + now - phaseT;
    phaseT = now;
  };
  const flat = !flatUnseen();   // en la pasada que sólo junta lo que se levanta, el suelo no se pinta
  if (flat) drawLandBase(view, t);   // includes the park/plaza green ground rects
  // el malecón, over the sand and under the streets: the acera band and the
  // asphalt still paint over anything of its paving that reached the kerb.
  if (flat) drawPuntaSea(view, t);   // el mar que tapa la costa vieja: el mismo del golfo, antes del malecón
  if (flat && hasSeaSheet()) drawSeaSheet(view, t);
  if (flat) drawMalecon(view);
  drawPunta(view, t);       // El Faro y el Balneario: suelo, piscinas y los dos pisos
  drawCentro(view);         // el centro cívico: césped y piso del Parque Mora y Cañas y de la manzana de la Catedral
  phase("worldGround");
  const vts = W.visibleTiles(view.x0, view.y0, view.x1, view.y1);
  // roads: gather in-view segments across tiles, minor → major so arterials paint on top
  const roads = [];
  for (const tile of vts) {
    ensureTileCuts(tile); // one-time crossing detection for the dash gaps
    for (const r of tile.roads) if (aabbInView(r.aabb, view, r.w + 6)) roads.push(r);
  }
  roads.sort((a, b) => (ROAD_ORDER[a.cls] || 0) - (ROAD_ORDER[b.cls] || 0));
  paintRoads(roads, view);
  // el tablado de la feria: junto a la calle y sobre el malecón, nunca sobre el asfalto
  drawFeriaDeck(view);
  drawPuntaStreetside(view);   // la bahía del parqueo del Parque Marino, sobre la acera de la calle
  drawCentroStreetside(view);  // las bocas del parque y de la Catedral: el piso que cruza la acera
  drawSurfaceStyleAceras(view);
  // rails (old Ferrocarril line) + paseo separator ground strips, on top of
  // the asphalt but under buildings/flora
  for (const tile of vts) if (tile.rails.length) paintTileRails(tile.rails, view);
  for (const tile of vts) if (tile.medians.length) paintTileMedians(tile, view);
  drawFaroCommas(view);   // faro plaza red "islands" — under the trees
  // asphalt access lanes from the kiosks to the nearest street (drivable), and
  // the ferry ramps, which are piers drawn at ground level for the same reason
  drawKioskPaths(view);
  drawPiers(view, true);
  // EL RELIEVE, sobre el suelo terminado y bajo lo que se levanta de él. La
  // ladera lleva la calle encima, así que sombrear antes de las calles diría que
  // el asfalto es plano cuando el cerro no lo es; y sombrear DESPUÉS de los
  // edificios les pasaría la ladera por la fachada, que ya tienen su propia
  // sombra solar.
  // con el sumidero 3D puesto el suelo se pinta como TEXTURA de la escena 3D: ni relieve, ni rótulos de calle, ni
  // sombra de nubes horneados en él (la escena tiene su propia luz, y una nube quieta en el piso no es una nube)
  const texture = !!sink3d();
  if (!texture) {
    paintRelief(ctx, view);
    drawSeasonShadows(view);
  }
  phase("worldStreets");
  // LOS EDIFICIOS, DE LEJOS A CERCA. Se pintaban en orden de TILE, que daba
  // igual mientras eran rellenos planos — pero con pared, una que se extiende
  // hacia el viewer tapa mal a su vecina, y no hay z-buffer que lo arregle.
  // Con la cámara a plomo sobre el centro, lo más excéntrico está más lejos en
  // 3-D: se recolecta, se ordena por distancia radial descendente y se pinta.
  //
  // Recolectar no rompe el streaming por tile —sólo separa juntar de pintar— y
  // ordenar unas decenas de referencias por cuadro es ruido: el viewport
  // encuadra 160 m y los edificios enteros costaban 0,21 ms.
  // con un margen: una huella que se pisa con otra se resuelve con las dos presentes (`structures.js`)
  const inView = [], pool = [];
  for (const tile of vts) {
    for (const b of tile.buildings) {
      if (aabbInView(b.aabb, view, 8)) inView.push(b);
      if (aabbInView(b.aabb, view, 300)) pool.push(b);
    }
  }
  const cam = state.cam;
  inView.sort((p, q) => depthKey(cam, (p.aabb.x0 + p.aabb.x1) / 2, (p.aabb.y0 + p.aabb.y1) / 2)
                      - depthKey(cam, (q.aabb.x0 + q.aabb.x1) / 2, (q.aabb.y0 + q.aabb.y1) / 2));
  paintBuildingsInView(inView, pool);
  phase("worldBuildings");
  // flora. The street trees go down FIRST: they line the acera, so a crown that
  // meets the world's own planting on the cuadra behind it should pass under
  // it, not over. `tileTrees` is the tile's own planting with a double-anchor
  // median's two interleaved rows merged onto its centre (see flora.js).
  // EL MONTE first: it is the ground cover of the countryside, so the town's own
  // planting and the street trees stand over it rather than in a gap in it.
  beginFloraBatch();   // todas las sombras de árbol primero, después todas las copas (`flora.js`)
  paintWoods(view);
  paintRoadsideTrees(roads, view);
  for (const tile of vts) {
    for (const tr of tileTrees(tile, medianPairs(tile).pairs)) { if (tr.x > view.x0 - 30 && tr.x < view.x1 + 30 && tr.y > view.y0 - 30 && tr.y < view.y1 + 30 && keepsTree(tr, tile.medians) && !nearOpenRamp(tr.x, tr.y, 2.3)) paintTree(tr); }
    for (const pa of tile.palms) { if (pa.x > view.x0 - 30 && pa.x < view.x1 + 30 && pa.y > view.y0 - 30 && pa.y < view.y1 + 30 && keepsTree(pa, tile.medians) && !nearOpenRamp(pa.x, pa.y, 1.6)) paintPalm(pa, t); }
  }
  // …y los postes del alumbrado, sobre la acera y bajo los rótulos. El pozo de
  // luz lo abre el compositor de noche (`nightlights.js`); esto es la lámpara.
  endFloraBatch(deferredCrowns);
  drawStreetLamps(view);
  if (!texture) drawStreetLabels2D(roads, view);
  // (la sombra de las nubes ya no va aquí: la pinta el pase de encima, `canvas2d.js`, para que cruce también lo 3D)
  phase("worldFlora");
}

export { drawWorld2D };
