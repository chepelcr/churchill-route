// src/game/strollers.js — LA GENTE QUE PASEA POR EL PARQUE Y POR LA CUADRA DE LA CATEDRAL.
//
// En los lugares hechos a mano (`W.CENTRO.places`: el Parque Mora y Cañas, la manzana de la Catedral) la gente
// no vaga al azar: PASEA. Cada quien elige un punto lejano de lo pavimentado, va hasta allá por los senderos
// (A* sobre una retícula de un metro de lo caminable, que se aparta del borde), se detiene un rato y elige otro.
// Unos van solos y otros en pareja, lado a lado. Caminan a paso de paseo, así que en 3D caminan y no corren.
//
// Lo caminable es lo pavimentado (`paved`) y los senderos (`footpaths`), sin las estructuras del lugar, sin el
// pesebre ni el árbol de la temporada. Antes la multitud de superficie (`paseante`, al azar sobre cualquier
// bulevar) corría por el adoquín del parque, chocaba con las islas y atravesaba el árbol de Navidad.
// Cuántos, en qué lugares y a qué paso: `simulation.json → strollers`.
import { parkObstacle } from "./parkObstacles.js";
import { WORLD2D as W } from "../world2d/index.js";
import SIM from "../content/simulation.json" with { type: "json" };
import { activeNativity, seasonSolids } from "../content/seasons.js";
import { nativityBlocked, nativityHeight } from "../domain/nativity.js";
// un número de 0 a 1 por semilla: el mismo paseo cada vez, nunca `Math.random`
const hash01 = (n) => { const x = Math.sin(n * 12.9898 + 78.233) * 43758.5453; return x - Math.floor(x); };

const S = SIM.strollers;
const ppm = () => W.PX_PER_M;
const grids = new Map(); // id del lugar → { x0, y0, cols, rows, cell, ok (Uint8Array), clear (Uint8Array) }

function inPoly(x, y, pts) {
  let c = false;
  for (let i = 0, j = pts.length - 2; i < pts.length; j = i, i += 2) {
    const xi = pts[i], yi = pts[i + 1], xj = pts[j], yj = pts[j + 1];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}
function nearPolyline(x, y, pts, r) {
  for (let i = 0; i + 3 < pts.length; i += 2) {
    const ax = pts[i], ay = pts[i + 1], bx = pts[i + 2], by = pts[i + 3], dx = bx - ax, dy = by - ay;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
    if ((x - ax - t * dx) ** 2 + (y - ay - t * dy) ** 2 <= r * r) return true;
  }
  return false;
}

/** Los lugares con paseantes, del mundo emitido y del registro. */
export function strollPlaces() {
  return (W.CENTRO?.places || []).filter((p) => S.places[p.id]);
}

/** ¿(x, y) está dentro de un lugar con paseantes? (la multitud al azar no entra ahí). */
export function inStrollPlace(x, y) {
  return strollPlaces().some((p) => x >= p.x0 && x <= p.x1 && y >= p.y0 && y <= p.y1 && inPoly(x, y, p.own));
}

// Lo que la temporada pone en el lugar (el pesebre, el árbol): llega DESPUÉS, del catálogo de temporadas, así
// que la retícula guarda con qué temporada se armó y se vuelve a armar cuando cambia.
function seasonSig(place) {
  const n = activeNativity(), cx = (place.x0 + place.x1) / 2, cy = (place.y0 + place.y1) / 2;
  const reach = Math.hypot(place.x1 - place.x0, place.y1 - place.y0) / 2;
  return (n ? `${n.x},${n.y},${n.angle}` : "-") + "|" + seasonSolids(cx, cy, reach).map((o) => `${o.x},${o.y},${o.r}`).join(";");
}

/** La retícula caminable de un lugar, armada una vez por temporada: un metro por celda, con su distancia al borde. */
function gridOf(place) {
  let G = grids.get(place.id);
  if (G) return G;
  const cell = ppm(), x0 = place.x0, y0 = place.y0;
  const cols = Math.ceil((place.x1 - x0) / cell), rows = Math.ceil((place.y1 - y0) / cell);
  const ok = new Uint8Array(cols * rows);
  const blocks = (place.structures || []).flatMap((s) => (s.tiers || []).filter((t) => t.pts && !t.facet).map((t) => t.pts));
  const scene = activeNativity();
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const x = x0 + (c + 0.5) * cell, y = y0 + (r + 0.5) * cell;
    if (!inPoly(x, y, place.own)) continue;
    const paved = onPromenade(place, x, y);
    if (!paved || blocks.some((pts) => inPoly(x, y, pts)) || seasonSolids(x, y, cell).length) continue;
    // Medio metro para el cuerpo más la semidiagonal de la celda. Un
    // atajo entre centros tampoco puede cortar un pilar de la torre.
    if (place.id === "mora" && parkObstacle(place,x,y,cell*1.29)) continue;
    if (scene && Math.hypot(x - scene.x, y - scene.y) < cell * 20) {
      const dx = (x - scene.x) / cell, dy = (y - scene.y) / cell, cs = Math.cos(scene.angle), sn = Math.sin(scene.angle);
      const u = dx * cs + dy * sn, v = dy * cs - dx * sn;
      if (nativityHeight(u, v, 0) !== null || nativityBlocked(u, v, 0.6)) continue; // alrededor del pesebre, no encima
    }
    ok[r * cols + c] = 1;
  }
  // la distancia al borde de lo caminable, en celdas (hasta 6): para ir por el medio del sendero
  const clear = new Uint8Array(cols * rows);
  for (let i = 0; i < ok.length; i++) clear[i] = ok[i] ? 6 : 0;
  for (let pass = 0; pass < 2; pass++) {
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const i = r * cols + c;
      if (!clear[i]) continue;
      const n = (rr, cc) => (rr < 0 || cc < 0 || rr >= rows || cc >= cols ? 0 : clear[rr * cols + cc]);
      clear[i] = Math.min(clear[i], n(r - 1, c) + 1, n(r, c - 1) + 1, n(r + 1, c) + 1, n(r, c + 1) + 1);
    }
    for (let r = rows - 1; r >= 0; r--) for (let c = cols - 1; c >= 0; c--) {
      const i = r * cols + c;
      if (!clear[i]) continue;
      const n = (rr, cc) => (rr < 0 || cc < 0 || rr >= rows || cc >= cols ? 0 : clear[rr * cols + cc]);
      clear[i] = Math.min(clear[i], n(r - 1, c) + 1, n(r, c - 1) + 1, n(r + 1, c) + 1, n(r, c + 1) + 1);
    }
  }
  G = { x0, y0, cols, rows, cell, ok, clear, open: [], sig: seasonSig(place) };
  for (let i = 0; i < clear.length; i++) if (clear[i] >= S.clearCells) G.open.push(i);
  grids.set(place.id, G);
  return G;
}

const centre = (G, i) => [G.x0 + ((i % G.cols) + 0.5) * G.cell, G.y0 + (Math.floor(i / G.cols) + 0.5) * G.cell];
const cellAt = (G, x, y) => {
  const c = Math.floor((x - G.x0) / G.cell), r = Math.floor((y - G.y0) / G.cell);
  return c < 0 || r < 0 || c >= G.cols || r >= G.rows ? -1 : r * G.cols + c;
};

/** A* sobre la retícula, de celda a celda, prefiriendo el medio de los senderos. */
function route(G, from, to) {
  const n = G.cols * G.rows, g = new Float32Array(n).fill(Infinity), came = new Int32Array(n).fill(-1);
  const open = [from], tx = to % G.cols, ty = Math.floor(to / G.cols);
  const h = (i) => Math.hypot((i % G.cols) - tx, Math.floor(i / G.cols) - ty);
  const f = new Float32Array(n).fill(Infinity);
  g[from] = 0; f[from] = h(from);
  let guard = 0;
  while (open.length && guard++ < 40000) {
    let bi = 0;
    for (let k = 1; k < open.length; k++) if (f[open[k]] < f[open[bi]]) bi = k;
    const cur = open[bi];
    open[bi] = open[open.length - 1]; open.pop();
    if (cur === to) break;
    const cx = cur % G.cols, cy = Math.floor(cur / G.cols);
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const nx = cx + dx, ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= G.cols || ny >= G.rows) continue;
      const ni = ny * G.cols + nx;
      if (!G.clear[ni]) continue;
      if (dx && dy && (!G.clear[cy * G.cols + nx] || !G.clear[ny * G.cols + cx])) continue; // sin cortar esquinas
      // por el medio: cerca del borde cuesta más
      const step = (dx && dy ? 1.414 : 1) * (1 + S.edgeCost / G.clear[ni]);
      if (g[cur] + step < g[ni]) {
        if (g[ni] === Infinity) open.push(ni);
        g[ni] = g[cur] + step; f[ni] = g[ni] + h(ni); came[ni] = cur;
      }
    }
  }
  if (came[to] < 0 && to !== from) return null;
  const cells = [];
  for (let i = to; i >= 0; i = came[i]) { cells.push(i); if (i === from) break; }
  cells.reverse();
  // se poda: de cada punto, al más lejano que se ve en línea recta sin salir del sendero
  const pts = [centre(G, cells[0])];
  let a = 0;
  while (a < cells.length - 1) {
    let b = cells.length - 1;
    while (b > a + 1 && !sees(G, cells[a], cells[b])) b--;
    pts.push(centre(G, cells[b]));
    a = b;
  }
  return pts;
}
function sees(G, i, j) {
  const [ax, ay] = centre(G, i), [bx, by] = centre(G, j), n = Math.ceil(Math.hypot(bx - ax, by - ay) / (G.cell * 0.5));
  for (let k = 1; k < n; k++) {
    const c = cellAt(G, ax + ((bx - ax) * k) / n, ay + ((by - ay) * k) / n);
    if (c < 0 || G.clear[c] < S.clearCells) return false;
  }
  return true;
}

function pick(G, seed, from = null) {
  for (let k = 0; k < 12; k++) {
    const i = G.open[Math.floor(hash01(seed * 7.13 + k * 1.31) * G.open.length)];
    if (from === null) return i;
    const [ax, ay] = centre(G, from), [bx, by] = centre(G, i);
    if (Math.hypot(bx - ax, by - ay) > S.minTripM * G.cell) return i;
  }
  return G.open[Math.floor(hash01(seed * 3.7) * G.open.length)];
}
const between = ([a, b], t) => a + (b - a) * t;

/** Que haya paseantes en los lugares cerca de la cámara (y en ninguno lejos). */
export function maintainStrollers(pedestrians, cam, near) {
  for (const place of strollPlaces()) {
    const C = S.places[place.id];
    const close = cam.x > place.x0 - near && cam.x < place.x1 + near && cam.y > place.y0 - near && cam.y < place.y1 + near;
    const mine = pedestrians.filter((pe) => pe.stroll?.place === place.id);
    if (!close) { for (const pe of mine) pe.dead = true; continue; }
    if (grids.has(place.id) && grids.get(place.id).sig !== seasonSig(place)) {
      // cambió la temporada: se rearma, cada quien vuelve a trazar su camino y quien quedó adentro de algo se va
      grids.delete(place.id);
      const fresh = gridOf(place);
      for (const pe of mine) {
        if (pe.stroll.leader) continue;
        const c = cellAt(fresh, pe.x, pe.y);
        if (c < 0 || !fresh.clear[c]) pe.dead = true;
        else pe.stroll.path = null;
      }
    }
    const G = gridOf(place);
    if (G.open.length < 20) continue;
    let have = mine.length, seed = (place.x0 + have * 13.7 + (Date.now() % 997)) * 0.001;
    while (have < C.count) {
      const at = pick(G, seed += 1.7), [x, y] = centre(G, at);
      const pair = have + 1 < C.count && hash01(seed * 5.3) < C.pairs;
      const lead = {
        x, y, ang: hash01(seed) * Math.PI * 2, v: between(S.speedMS, hash01(seed * 2.1)) * ppm(),
        hue: (hash01(seed * 9.7) * 360) | 0, ph: hash01(seed * 4.4) * Math.PI * 2, kind: "paseante",
        seed: Math.round(seed * 1000), stroll: { place: place.id, path: null, i: 0, wait: between(S.pauseS, hash01(seed * 6.6)), at },
      };
      pedestrians.push(lead);
      have++;
      if (pair) {
        pedestrians.push({ ...lead, ph: lead.ph + 1.3, hue: (lead.hue + 140) % 360, seed: lead.seed + 1,
          stroll: { place: place.id, leader: lead, side: hash01(seed * 8.8) < 0.5 ? 1 : -1 } });
        have++;
      }
    }
  }
}

/** ¿Puede pararse ahí quien pasea? Lo mismo que pisa su camino: una celda despejada de su lugar. */
export function strollFree(pe, x, y) {
  const place = strollPlaces().find((p) => p.id === pe.stroll?.place);
  if (!place) return false;
  const G = gridOf(place), c = cellAt(G, x, y);
  return c >= 0 && G.clear[c] > 0;
}

/** Un paso de quien pasea: hacia el siguiente punto de su recorrido, o esperando, o al lado de su pareja. */
export function advanceStroller(pe, dt) {
  const st = pe.stroll, place = strollPlaces().find((p) => p.id === st.place);
  if (!place) { pe.dead = true; return; }
  const G = gridOf(place);
  if (st.leader) {
    // EN PAREJA: a su lado, a `pairGapM`, mirando hacia donde va; si ahí no hay sendero, un paso atrás
    const L = st.leader;
    if (L.dead) { pe.dead = true; return; }
    const gap = S.pairGapM * ppm(), rx = -Math.sin(L.ang) * st.side, ry = Math.cos(L.ang) * st.side;
    let tx = L.x + rx * gap, ty = L.y + ry * gap;
    const clear = (x,y) => G.clear[cellAt(G,x,y)];
    if (!clear(tx,ty)) { tx = L.x - Math.cos(L.ang) * gap; ty = L.y - Math.sin(L.ang) * gap; }
    const k = Math.min(1, dt * 6);
    // Al doblar, seguir la huella del acompañante si el desplazamiento
    // lateral o el paso de atrás invade la esquina.
    if (!clear(tx,ty) || !clear(pe.x+(tx-pe.x)*k, pe.y+(ty-pe.y)*k)) {
      tx = L.x; ty = L.y;
    }
    const x = pe.x+(tx-pe.x)*k, y = pe.y+(ty-pe.y)*k;
    if (clear(x,y)) { pe.x=x; pe.y=y; }
    else { pe.x=L.x; pe.y=L.y; }
    pe.ang = L.ang;
    pe.ph = L.ph + 1.3;
    return;
  }
  if (st.wait > 0) { st.wait -= dt; pe.ph += dt * 1.5; return; }
  if (!st.path) {
    const from = cellAt(G, pe.x, pe.y);
    const to = pick(G, pe.seed + (st.trips = (st.trips || 0) + 1) * 2.9, from >= 0 ? from : null);
    st.path = from >= 0 && G.clear[from] ? route(G, from, to) : [centre(G, to)];
    st.i = 1;
    if (!st.path) { st.path = null; st.wait = 1; return; }
  }
  const tgt = st.path[Math.min(st.i, st.path.length - 1)], dx = tgt[0] - pe.x, dy = tgt[1] - pe.y, d = Math.hypot(dx, dy);
  const step = pe.v * dt;
  if (d <= step) {
    pe.x = tgt[0]; pe.y = tgt[1]; st.i++;
    if (st.i >= st.path.length) { st.path = null; st.wait = between(S.pauseS, hash01(pe.seed * 0.37 + st.i)); }
  } else {
    pe.x += (dx / d) * step; pe.y += (dy / d) * step;
    // gira hacia donde va sin dar latigazos
    const want = Math.atan2(dy, dx), turn = Math.atan2(Math.sin(want - pe.ang), Math.cos(want - pe.ang));
    pe.ang += turn * Math.min(1, dt * 6);
  }
  pe.ph += (step / ppm()) * 4.4;
}

/** La misma superficie del paseo, también para quien lleva la cámara a pie. */
export function onPromenade(place, x, y) {
  return (place.paved || []).some(p => inPoly(x, y, p.pts))
    || (place.footpaths || []).some(f => nearPolyline(x, y, f.pts, (f.w || ppm() * 2) / 2));
}

// Proyectar las paradas sobre la retícula. Se cierra el circuito sin cortar islas entre dos paradas.
export function paradePath(stops) {
  const place = strollPlaces().find(p => p.id === "mora");
  if (!place) return [];
  if (grids.get(place.id)?.sig !== seasonSig(place)) grids.delete(place.id);
  const source = gridOf(place);
  // Reservar un metro adicional en los giros para el tambor y las baquetas.
  const clear = source.clear.map(n => Math.max(0, n - 1));
  const grid = { ...source, clear, open: source.open.filter(i => clear[i] >= S.clearCells) };
  if (!grid.open.length) return [];
  const cells = stops.map(([x, y]) => {
    let min = Infinity, nearest;
    for (const id of grid.open) {
      const [u, v] = centre(grid, id), d = (u - x) ** 2 + (v - y) ** 2;
      if (d < min) { nearest = id; min = d; }
    }
    return nearest;
  });
  const points = [];
  for (let i = 0; i < cells.length; i++) {
    const part = route(grid, cells[i], cells[(i + 1) % cells.length]);
    if (!part) return [];
    points.push(...part.slice(0, -1));
  }
  return points;
}

// Entre dos accesos de la villa, siguiendo la misma red que el resto del parque.
export function parkRoute(start, end) {
  const place = strollPlaces().find(p => p.id === "mora");
  if (!place) return null;
  if (grids.get(place.id)?.sig !== seasonSig(place)) grids.delete(place.id);
  const grid = gridOf(place);
  if (!grid.open.length) return null;
  function nearest({ x, y }) {
    let best = Infinity, id;
    for (const i of grid.open) {
      const [u, v] = centre(grid, i), d = (u - x) ** 2 + (v - y) ** 2;
      if (d < best) { best = d; id = i; }
    }
    return id;
  }
  const path = route(grid, nearest(start), nearest(end));
  return path && [...path.map(([x, y]) => ({ x, y })), end];
}
