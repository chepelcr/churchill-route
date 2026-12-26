// Contorno en píxeles del mapa. El taller, el tráfico y el jugador comparten
// las recetas de carrocería. Los accesorios de temporada no ensanchan el auto.
import { convexHull, nearestEdgePoint, pointInPoly } from "../domain/geometry.js";
import { SURFACE } from "../domain/vocabulary.generated.js";
import { displayBody, rigBoxes } from "../render/vehicleModels.js";

const outlines = new WeakMap();
const CLEARANCE = Math.SQRT1_2; // media diagonal de un píxel del borde

function outline(key, veh, ppm) {
  const points = [];
  const box = (x, y, z0, z1, w, h) => {
    for (const dx of [-w / 2, w / 2]) for (const dy of [-h / 2, h / 2]) points.push([x + dx, y + dy]);
  };
  // Las dimensiones de juego ya llevan sizeK. La altura y el grosor de los
  // tubos siguen en metros. Se recorre el modelo una sola vez, sin cámara.
  const rig = {
    at: (_, draw) => draw(), faces: () => true, box, wheel: box,
    line(pts, width) { for (const [x, y] of pts) box(x, y, 0, 0, width, width); },
    ball([x, y], r) { box(x, y, 0, 0, 2 * r, 2 * r); },
    poly(pts) { for (const [x, y] of pts) points.push([x, y]); },
  };
  if (veh.body3d) rigBoxes(rig, displayBody(key, veh), veh.w / 2, veh.h / 2, ink => ink, ppm * (veh.bodyK || 1));
  if (!points.length) box(0, 0, 0, 0, veh.w, veh.h);

  return convexHull(points);
}

// Teorema de ejes separadores. Al girar se preparan los planos del contorno
// y los cuatro de la celda. La traslación reutiliza esos planos en cada subpaso.
// `core`: el mismo carro sin lo que sobresale a lo largo (tan largo como ancho). Es lo que choca mientras se da la
// vuelta en una calle donde el carro entero no cabe atravesado (`physics.js → p.tight`).
export function vehicleFootprint(key, veh, angle, ppm, core = false) {
  let model = outlines.get(veh);
  if (!model || model.key !== key || model.ppm !== ppm || model.w !== veh.w || model.h !== veh.h) {
    model = { key, ppm, w: veh.w, h: veh.h, hull: outline(key, veh, ppm) };
    outlines.set(veh, model);
  }
  const slot = core ? "corePose" : "pose";
  if (model[slot]?.angle === angle) return model[slot];
  if (core && !model.core) {
    const half = Math.max(...model.hull.map(([, v]) => Math.abs(v)));
    model.core = convexHull(model.hull.map(([u, v]) => [Math.max(-half, Math.min(half, u)), v]));
  }
  const c = Math.cos(angle), s = Math.sin(angle);
  const vertices = (core ? model.core : model.hull).map(([u,v]) => [u*c - v*s, u*s + v*c]);
  model[slot] = { angle, ...footprint(vertices) };
  return model[slot];
}

function footprint(vertices) {
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, radius = 0;
  const planes = vertices.map(([x,y], i) => {
    x0 = Math.min(x0, x); x1 = Math.max(x1, x);
    y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    radius = Math.max(radius, Math.hypot(x,y));
    const [u,v] = vertices[(i + 1) % vertices.length];
    const length = Math.hypot(u-x, v-y), nx = (v-y)/length, ny = (x-u)/length;
    return { nx, ny, reach: nx*x + ny*y };
  });
  planes.push({nx:1,ny:0,reach:x1}, {nx:-1,ny:0,reach:-x0}, {nx:0,ny:1,reach:y1}, {nx:0,ny:-1,reach:-y0});
  return { points: vertices.flat(), planes, x0, y0, x1, y1, radius: radius + CLEARANCE };
}

// La plaza sigue adoquinada bajo el tanque. La envolvente de sus muros y
// pilares a ras de suelo cierra también la reja, sin usar el techo como pared.
export function tankCollider(park) {
  const tank = park?.structures.find(b => b.id === "tanque");
  const points = [];
  for (const t of tank?.tiers ?? []) {
    if (!t.pts || t.facet || t.z0 >= 0.3 || t.z1 <= 0.26) continue;
    for (let i = 0; i < t.pts.length; i += 2) points.push([t.pts[i] - tank.x, t.pts[i+1] - tank.y]);
  }
  if (!points.length) return () => null;
  const base = footprint(convexHull(points));
  return (car, x, y) => {
    const dx = x - tank.x, dy = y - tank.y;
    if (dx*dx + dy*dy > (base.radius + car.radius) ** 2) return null;
    // Probar los ejes de ambos polígonos, también al girar contra una esquina.
    let best = null;
    function overlaps(a, b, sign) {
      for (const { nx, ny, reach } of a.planes) {
        let min = Infinity;
        for (let i = 0; i < b.points.length; i += 2) {
          min = Math.min(min, nx * b.points[i] + ny * b.points[i+1]);
        }
        const depth = reach + CLEARANCE - min - sign * (nx * dx + ny * dy);
        if (depth <= 0) return false;
        if (!best || depth < best.depth) best = { depth, nx: sign * nx, ny: sign * ny };
      }
      return true;
    }
    return overlaps(base, car, 1) && overlaps(car, base, -1) ? best : null;
  };
}

export function gridContact(shape, x, y, cell, wallAt) {
  const c0 = Math.floor((x + shape.x0 - CLEARANCE) / cell), c1 = Math.floor((x + shape.x1 + CLEARANCE) / cell);
  const r0 = Math.floor((y + shape.y0 - CLEARANCE) / cell), r1 = Math.floor((y + shape.y1 + CLEARANCE) / cell);
  let best = null;
  function contact(cx, cy, w, h) {
    let depth = Infinity, face;
    for (const p of shape.planes) {
      const half = (w * Math.abs(p.nx) + h * Math.abs(p.ny)) / 2;
      const overlap = p.reach + half + CLEARANCE - p.nx * (cx-x) - p.ny * (cy-y);
      if (overlap <= 0) return;
      if (overlap < depth) { depth = overlap; face = p; }
    }
    if (!best || depth > best.depth) best = { depth, nx: -face.nx, ny: -face.ny };
  }
  for (let row = r0; row <= r1; row++) for (let col = c0; col <= c1; col++) {
    const cx = (col + 0.5) * cell, cy = (row + 0.5) * cell;
    const wall = wallAt(cx, cy);
    if (wall === true) contact(cx, cy, cell, cell);
    else if (wall) for (const part of wall) contact(part.x, part.y, part.w, part.h);
  }
  return best;
}

// Un poste o un árbol puede rozar una esquina aunque su centro quede lejos
// del vehículo. Usar el punto más próximo también deja libre la parte
// estrecha de la bici y del tuk-tuk.
export function diskContact(shape, dx, dy, radius) {
  const q = nearestEdgePoint(dx, dy, shape.points);
  const inside = pointInPoly(dx, dy, shape.points);
  const depth = radius + CLEARANCE + (inside ? q.d : -q.d);
  if (depth <= 0) return null;
  const k = inside ? -1 : 1;
  if (q.d < 1e-6) {
    const d = Math.hypot(dx, dy) || 1;
    return { depth, nx: -dx / d, ny: -dy / d };
  }
  return { depth, nx: k * (q.x - dx) / q.d, ny: k * (q.y - dy) / q.d };
}

// Las celdas (5 px) redondean tanto el asfalto sobre el caño como la grama
// sobre un sendero. Sólo en la frontera usamos los trazos de los pintores.
// null conserva la clase original, [] deja paso y cada tramo sólido es un
// rectángulo de un píxel de alto. La caché es local a la zona recorrida.
export function roadEdges(world, park) {
  const cache = new Map(), cell = world.META.cell, half = cell / 2;
  const surface = world.surfaceAt;
  function boundary(x, y, type, inPark) {
    const nextTo = t => surface(x-cell, y) === t || surface(x+cell, y) === t
      || surface(x, y-cell) === t || surface(x, y+cell) === t;
    const street = (type === SURFACE.ROAD && nextTo(SURFACE.ACERA))
      || (type === SURFACE.ACERA && nextTo(SURFACE.ROAD));
    // En las bocas del parque un sendero también linda con la acera.
    const path = inPark && (type === SURFACE.BOULEVARD
      ? nextTo(SURFACE.LAND) || nextTo(SURFACE.ACERA)
      : (type === SURFACE.LAND || type === SURFACE.ACERA) && nextTo(SURFACE.BOULEVARD));
    if (!street && !path) return null;
    const roads = [];
    if (street) {
      for (const tile of world.visibleTiles(x, y, x, y)) for (const r of tile.roads) {
        const a = r.aabb, pad = r.w / 2 + cell;
        if (x < a.x0-pad || x > a.x1+pad || y < a.y0-pad || y > a.y1+pad) continue;
        if (nearestEdgePoint(x, y, r.pts, false).d <= pad) roads.push(r);
      }
      // Hay accesos y parqueos dibujados aparte de la red de calles.
      if (!roads.length && !path) return null;
    }
    const paved = (u, v) => roads.some(r => nearestEdgePoint(u, v, r.pts, false).d <= r.w / 2)
      || world.CENTRO?.places.some(p => p.bays?.some(b => pointInPoly(u, v, b.ring)))
      || (inPark && (park.paved.some(p => pointInPoly(u, v, p.paintPts || p.pts))
        || park.mouths?.some(p => pointInPoly(u, v, p.pts))));
    const parts = [];
    for (let j = 0; j < cell; j++) {
      const cy = y - half + j + 0.5;
      let start = -1;
      for (let i = 0; i <= cell; i++) {
        if (i < cell && !paved(x - half + i + 0.5, cy)) {
          if (start < 0) start = i;
        } else if (start >= 0) {
          parts.push({ x: x - half + (start+i)/2, y: cy, w: i-start, h: 1 });
          start = -1;
        }
      }
    }
    return parts;
  }
  return (x, y, type) => {
    const inPark = park && x >= park.x0 && x <= park.x1 && y >= park.y0 && y <= park.y1;
    if (type !== SURFACE.ROAD && type !== SURFACE.ACERA &&
        !(inPark && (type === SURFACE.BOULEVARD || type === SURFACE.LAND))) return null;
    const key = y * world.META.W + x;
    if (!cache.has(key)) {
      if (cache.size >= 2048) cache.clear();
      cache.set(key, boundary(x, y, type, inPark));
    }
    return cache.get(key);
  };
}
