// UN PORTÓN QUE SE ABRE SOLO — el de la boca de un lote de `content/world/historic.json` (`gates`).
//
// El mundo dice DÓNDE: la parcela `hist_<id>` trae, por portón, la línea de su boca (`pts`, de poste a
// poste, en px de mundo) y hacia dónde queda adentro (`in`, unitario). El riel y el sentido de apertura
// salen del registro (`world-props.json → gates.<kind>`), del lado del cliente: afinar
// un portón no cuesta emitir el mundo.
//
// La regla es UNA, y vale de los dos lados: abre mientras el jugador está a menos de `openM` de la boca y
// cierra cuando pasa de `closeM`. Afuera, llegar lo abre; al entrar y alejarse hacia adentro se cierra
// detrás; desde adentro, acercarse lo vuelve a abrir. La distancia entre los dos radios es la histéresis
// que evita que tiemble en el borde.
//
// Nada de esto se estampa: el ráster y la red manejable no saben que hay un portón, igual que no saben
// que hay una atracción de la feria (`physics.js`). El panel se traslada paralelo al muro, y
// tanto el pintor como el choque usan la misma posición sobre el riel.
import { WORLD2D as W } from "../world2d/index.js";
import { PX_PER_M } from "../domain/units.js";
import PROPS from "../assets/world-props.json" with { type: "json" };

const KINDS = PROPS.gates || {};
const state = new Map();        // id → { open, want }
let cachedFrom = null, cachedLen = -1, cached = [];

/** Los portones del mundo: los de cada parcela que los trae, con su tipo resuelto. */
export function worldGates() {
  const parcels = W.PARCELS;
  // la lista se reemplaza al emitir y se edita en su lugar en las vistas previas: se mira también el largo
  if (parcels === cachedFrom && (parcels?.length ?? 0) === cachedLen) return cached;
  cachedFrom = parcels;
  cachedLen = parcels?.length ?? 0;
  cached = [];
  for (const P of parcels || []) {
    for (const g of P.gates || []) {
      const K = KINDS[g.kind];
      if (!K) continue;                       // un tipo que el registro no tiene no se dibuja ni choca
      const [x0, y0, x1, y1] = g.pts, span = Math.hypot(x1 - x0, y1 - y0) || 1;
      const dx = (x1 - x0) / span, dy = (y1 - y0) / span;
      const [inx, iny] = g.in;
      const inset = Math.sign(dx * iny - dy * inx) * K.trackInsetM * PX_PER_M;
      cached.push({
        id: `${P.id}:${g.id}`, K, x0, y0, x1, y1, span, inx, iny,
        mx: (x0 + x1) / 2, my: (y0 + y1) / 2, dx, dy,
        trackX: -dy * inset, trackY: dx * inset,
        travel: K.slideDir * (span + K.postM * PX_PER_M),
      });
    }
  }
  return cached;
}

/** Cuánto está abierto un portón: 0 cerrado, 1 abierto del todo. */
export function gateOpen(id) {
  return state.get(id)?.open ?? 0;
}

function gatePanel(G, open) {
  const x = G.trackX + G.dx * G.travel * open;
  const y = G.trackY + G.dy * G.travel * open;
  return { hx: G.x0 + x, hy: G.y0 + y, ex: G.x1 + x, ey: G.y1 + y };
}

/** Extremos del panel corredizo, usados por el pintor y por las pruebas. */
export function gateLeaves(G, open = gateOpen(G.id)) {
  return [gatePanel(G, open)];
}

/**
 * Corre el reloj de cada portón. `p` es el jugador; `canOpen` es falso en lancha (un casco no llega a la
 * boca de una clínica, y un portón que se abre para nadie se lee como un error).
 */
export function updateGates(dt, p, canOpen = true) {
  for (const G of worldGates()) {
    const st = state.get(G.id) || { open: 0, want: 0 };
    const d = Math.hypot(p.x - G.mx, p.y - G.my) / PX_PER_M;
    if (canOpen && d < G.K.openM) st.want = 1;
    else if (!canOpen || d > G.K.closeM) st.want = 0;
    const step = dt / Math.max(0.05, G.K.secs ?? 1);
    if (st.want > st.open) st.open = Math.min(1, st.open + step);
    else if (st.want < st.open && !inSweep(G, p, st.open)) st.open = Math.max(0, st.open - step);
    state.set(G.id, st);
  }
}

function panelDelta(G, p, hx, hy, length) {
  const x = p.x - hx, y = p.y - hy;
  const along = Math.max(0, Math.min(length, x * G.dx + y * G.dy));
  return [x - along * G.dx, y - along * G.dy];
}

// El cierre espera si el carro ocupa alguna parte del tramo que falta barrer.
function inSweep(G, p, open) {
  const swept = G.travel * open;
  const start = gatePanel(G, swept < 0 ? open : 0);
  const pad = CAR_PAD_PX + G.K.leafTM * PX_PER_M / 2;
  const [dx, dy] = panelDelta(G, p, start.hx, start.hy, G.span + Math.abs(swept));
  return dx * dx + dy * dy < pad * pad;
}

const CAR_PAD_PX = 9;     // = physics.js: lo que el centro del jugador se queda afuera de un borde

/**
 * El panel es una pared delgada. Empuja al jugador fuera y se come la componente normal de
 * la velocidad, como un edificio (no rebota como un juego de feria). Devuelve true si tocó.
 */
export function collideGates(p) {
  let hit = false;
  for (const G of worldGates()) {
    const pad = CAR_PAD_PX + G.K.leafTM * PX_PER_M / 2;
    const L = gatePanel(G, gateOpen(G.id));
    const [dx, dy] = panelDelta(G, p, L.hx, L.hy, G.span);
    const d = Math.hypot(dx, dy);
    if (d >= pad) continue;
    const nx = d > 1e-4 ? dx / d : -G.dy;
    const ny = d > 1e-4 ? dy / d : G.dx;
    p.x += nx * (pad - d); p.y += ny * (pad - d);
    const vn = p.vx * nx + p.vy * ny;
    if (vn < 0) { p.vx -= vn * 0.95 * nx; p.vy -= vn * 0.95 * ny; }
    hit = true;
  }
  return hit;
}

/** Para las pruebas: vuelve todos los portones a cerrados. */
export function resetGates() {
  state.clear();
}
