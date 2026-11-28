// UN PORTÓN QUE SE ABRE SOLO — el de la boca de un lote de `content/world/historic.json` (`gates`).
//
// El mundo dice DÓNDE: la parcela `hist_<id>` trae, por portón, la línea de su boca (`pts`, de bisagra a
// bisagra, en px de mundo) y hacia dónde queda adentro (`in`, unitario). QUÉ ES un portón —cuándo abre,
// cuánto gira, sus hojas— es del registro (`world-props.json → gates.<kind>`), del lado del cliente: afinar
// un portón no cuesta emitir el mundo.
//
// La regla es UNA, y vale de los dos lados: abre mientras el jugador está a menos de `openM` de la boca y
// cierra cuando pasa de `closeM`. Afuera, llegar lo abre; al entrar y alejarse hacia adentro se cierra
// detrás; desde adentro, acercarse lo vuelve a abrir. La distancia entre los dos radios es la histéresis
// que evita que tiemble en el borde.
//
// Nada de esto se estampa: el ráster y la red manejable no saben que hay un portón, igual que no saben
// que hay una atracción de la feria (`physics.js`). Una hoja es un segmento que gira sobre su bisagra, y
// eso es todo lo que el choque y el pintor necesitan.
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
      cached.push({
        id: `${P.id}:${g.id}`, K, x0, y0, x1, y1, span, inx: g.in[0], iny: g.in[1],
        mx: (x0 + x1) / 2, my: (y0 + y1) / 2, dx: (x1 - x0) / span, dy: (y1 - y0) / span,
      });
    }
  }
  return cached;
}

/** Cuánto está abierto un portón: 0 cerrado, 1 abierto del todo. */
export function gateOpen(id) {
  return state.get(id)?.open ?? 0;
}

/**
 * Las dos hojas en su ángulo de hoy: por cada una la bisagra (hx, hy), la punta (ex, ey) y el ángulo φ que
 * gira desde cerrada. Cerrada, cada hoja va de su bisagra a la mitad de la boca; abierta, gira hacia
 * adentro (`in`) `swingDeg`.
 */
export function gateLeaves(G, open = gateOpen(G.id)) {
  const th = open * (G.K.swingDeg ?? 90) * Math.PI / 180, c = Math.cos(th), s = Math.sin(th), L = G.span / 2;
  const out = [];
  for (const [hx, hy, ux, uy] of [[G.x0, G.y0, G.dx, G.dy], [G.x1, G.y1, -G.dx, -G.dy]]) {
    const ex = hx + (ux * c + G.inx * s) * L, ey = hy + (uy * c + G.iny * s) * L;
    out.push({ hx, hy, ex, ey, th });
  }
  return out;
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
    else if (st.want < st.open && !inSweep(G, p)) st.open = Math.max(0, st.open - step);
    state.set(G.id, st);
  }
}

// UNA HOJA QUE SE CIERRA NO ATRAPA A NADIE: si el carro está dentro del arco que va a barrer, espera.
function inSweep(G, p) {
  const pad = CAR_PAD_PX + (G.K.leafTM ?? 0.1) * PX_PER_M;
  for (const L of gateLeaves(G)) {
    const r = Math.hypot(p.x - L.hx, p.y - L.hy);
    if (r > G.span / 2 + pad) continue;
    // ¿del lado de adentro de la boca, o sobre ella?
    if ((p.x - G.mx) * G.inx + (p.y - G.my) * G.iny > -pad) return true;
  }
  return false;
}

const CAR_PAD_PX = 9;     // = physics.js: lo que el centro del jugador se queda afuera de un borde

/**
 * El choque: cada hoja es una pared delgada. Empuja al jugador fuera y se come la componente normal de
 * la velocidad, como un edificio (no rebota como un juego de feria). Devuelve true si tocó.
 */
export function collideGates(p) {
  let hit = false;
  for (const G of worldGates()) {
    if (Math.abs(p.x - G.mx) > G.span + 40 || Math.abs(p.y - G.my) > G.span + 40) continue;
    const pad = CAR_PAD_PX + (G.K.leafTM ?? 0.1) * PX_PER_M / 2;
    for (const L of gateLeaves(G)) {
      const sx = L.ex - L.hx, sy = L.ey - L.hy, l2 = sx * sx + sy * sy || 1;
      const t = Math.max(0, Math.min(1, ((p.x - L.hx) * sx + (p.y - L.hy) * sy) / l2));
      const qx = L.hx + sx * t, qy = L.hy + sy * t;
      const d = Math.hypot(p.x - qx, p.y - qy);
      if (d >= pad) continue;
      let nx, ny;
      if (d > 1e-4) { nx = (p.x - qx) / d; ny = (p.y - qy) / d; }
      else { const l = Math.sqrt(l2); nx = -sy / l; ny = sx / l; }
      p.x = qx + nx * pad; p.y = qy + ny * pad;
      const vn = p.vx * nx + p.vy * ny;
      if (vn < 0) { p.vx -= vn * 0.95 * nx; p.vy -= vn * 0.95 * ny; }
      hit = true;
    }
  }
  return hit;
}

/** Para las pruebas: vuelve todos los portones a cerrados. */
export function resetGates() {
  state.clear();
}
