// EL ALUMBRADO DE LA CALLE — un aparejo para todos los postes, y qué poste va en cada sector.
//
// Cada modelo es data (`assets/lights.json → street.models`, en metros): el palo, sus brazos, tirantes y aros, y las
// cabezas que lleva y dónde. Aquí vive sólo cómo se arma cada pieza, sobre el aparejo de la casa: el mismo dibujo sale
// en el lienzo (`c2d/lights.js`) y en malla (`three/collector.js`). El marco del modelo es [v, z]: `v` metros desde el
// palo hacia la CALZADA y `z` metros sobre la punta del palo.
//
// QUÉ MODELO LE TOCA A UN POSTE lo dice `street.sectors`, una lista de reglas (calle por nombre, clase de vía, barrio)
// donde manda la primera que calza. Se resuelve aquí y no en el build: el mundo emitido sólo dice DÓNDE hay un poste,
// así que cambiar el alumbrado de un barrio es una recarga.
import LIGHTS from "../assets/lights.json" with { type: "json" };
import { WORLD2D as W } from "../world2d/index.js";
import { PX_PER_M } from "../domain/units.js";
import { hasSurfaceRole } from "../domain/vocabulary.generated.js";
import { hash01 } from "./c2d/primitives.js";

const STREET = LIGHTS.street;
const TAU = Math.PI * 2;
export const lampModel = (name) => STREET.models[name] || null;

// LA CALLE QUE ALUMBRA UN POSTE y el punto de su eje que le queda enfrente: { road, dx, dy }, del poste al eje. A orillas de una esquina tiene
// dos: manda la que corre con él (`ang`, el rumbo con que se sembró). `NEAR`: hasta a cuánto del asfalto un poste es de esa calle
const NEAR = 5 * PX_PER_M, LOOK = 24 * PX_PER_M;
function streetOf(x, y, ang = null) {
  let best = null, rank = Infinity;
  for (const t of W.visibleTiles(x - LOOK, y - LOOK, x + LOOK, y + LOOK)) for (const r of t.roads) {
    const p = r.pts, half = r.w / 2;
    for (let i = 0; i + 3 < p.length; i += 2) {
      const ax = p[i], ay = p[i + 1], dx = p[i + 2] - ax, dy = p[i + 3] - ay, l2 = dx * dx + dy * dy || 1;
      const k = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l2));
      const qx = ax + dx * k - x, qy = ay + dy * k - y, edge = Math.hypot(qx, qy) - half;
      // corre con él y le queda de LADO: la punta de una que llega de frente no es la suya
      const along = ang === null || (Math.abs(Math.sin(Math.atan2(dy, dx) - ang)) < 0.3 && Math.abs(qx * Math.cos(ang) + qy * Math.sin(ang)) < 0.5 * Math.hypot(qx, qy));
      const d = edge + (edge > NEAR ? 2 * NEAR : along ? 0 : NEAR);   // a la orilla y con él; a la orilla; y la más cercana
      if (d < rank) { rank = d; best = { road: r, dx: qx, dy: qy, edge, along }; }
    }
  }
  return best;
}
const roadOf = (x, y) => streetOf(x, y)?.road ?? null;
/** El nombre del modelo que le toca a un poste en (x, y) px, según `street.sectors`. */
export function sectorModel(x, y, road = roadOf(x, y), district = W.districtAt(x, y)?.id) {
  const rule = STREET.sectors.find((s) => (!s.road || s.road.includes(road?.name)) && (!s.cls || s.cls.includes(road?.cls))
    && (!s.district || s.district.includes(district)));
  const names = rule.model;
  // varios modelos en un mismo sector se alternan por posición, siempre igual
  return Array.isArray(names) ? names[Math.floor(hash01(Math.round(x) * 0.731 + Math.round(y) * 1.37) * names.length) % names.length] : names;
}

// las cabezas de un modelo, con su espejo: [cabeza, v, z, hacia dónde sale]
function headsOf(M) {
  const out = [];
  for (const h of M.heads) {
    const [v, z] = h.at;
    out.push([h, v, z, 1]);
    if (M.mirror && v) out.push([h, -v, z, -1]);
  }
  return out;
}

/**
 * UN POSTE VESTIDO: su modelo, a qué lado tira el brazo (el SUELO lo decide, igual que al sembrarlo), y `pool`, la luz
 * que da —en planta bajo sus cabezas, a la altura de sus lentes, del color de su tipo—. Se guarda en el poste apenas
 * su suelo está cargado; un tipo que no es de calle (`street.types`) devuelve null.
 */
export function dressLamp(lamp) {
  if (lamp._street) return lamp._street;
  if (!STREET.types.includes(lamp.type || STREET.types[0]) || !W.tileResident(lamp.x, lamp.y)) return null;
  const name = lamp.model || sectorModel(lamp.x, lamp.y), M = lampModel(name), street = streetOf(lamp.x, lamp.y, lamp.ang || 0), mine = street?.edge <= NEAR ? street : null;
  // EL BRAZO MIRA A SU CALLE, medido contra la calle misma. Preguntándole al suelo a 3 m, el poste (a 2,5 m del asfalto) a veces no la
  // alcanzaba y quedaba mirando a la casa. Uno puesto a mano, sin rumbo de calle, toma el de la suya
  const ang = mine && !mine.along ? Math.atan2(-mine.dx, mine.dy) : lamp.ang || 0, nx = -Math.sin(ang), ny = Math.cos(ang), probe = LIGHTS.stand.armProbeM * PX_PER_M;
  const on = (k) => hasSurfaceRole("CARRIAGEWAY", W.surfaceAt(lamp.x + nx * probe * k, lamp.y + ny * probe * k));
  const side = lamp.armSide || (mine ? (nx * mine.dx + ny * mine.dy < 0 ? -1 : 1) : on(1) ? 1 : on(-1) ? -1 : 1);
  const heads = headsOf(M), n = heads.length, v = heads.reduce((s, h) => s + h[1], 0) / n * side * PX_PER_M;
  const lensM = M.mast.heightM + Math.min(...heads.map((h) => h[2])) - STREET.lensDropM;
  const at = ([, hv, hz]) => ({ x: lamp.x + nx * hv * side * PX_PER_M, y: lamp.y + ny * hv * side * PX_PER_M, hM: M.mast.heightM + hz });
  lamp._street = { name, M, side, ang, heads: heads.map(at), pool: {
    x: lamp.x + nx * v, y: lamp.y + ny * v, type: M.type, heightM: M.mast.heightM, lensM,
    r: M.poolM ? M.poolM * PX_PER_M : undefined, intensity: M.intensity ?? 1,
  } };
  return lamp._street;
}

// ───────────────────────────────────────────────── las piezas ────────────────────────────────────────────────
// una polilínea [v, z] suavizada (Catmull-Rom): un cuello de ganso con cuatro puntos en el registro
function bend(path, steps) {
  if (path.length < 3) return path;
  const out = [path[0]], q = (i) => path[Math.max(0, Math.min(path.length - 1, i))];
  for (let i = 0; i + 1 < path.length; i++) for (let k = 1; k <= steps; k++) {
    const t = k / steps, a = q(i - 1), b = q(i), c = q(i + 1), d = q(i + 2);
    out.push([0, 1].map((j) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t ** 3)));
  }
  return out;
}
// un cuerpo torneado sobre (u, v): perfil [radio, z, tinta]; `glow` manda los tramos de luz al material que alumbra
function lathe(R, u, v, rows, n, glow = null) {
  const at = (r, z) => Array.from({ length: n }, (_, i) => [u + Math.cos(i / n * TAU) * r, v + Math.sin(i / n * TAU) * r, z]);
  for (let i = 1; i < rows.length; i++) {
    const [r0, z0] = rows[i - 1], [r1, z1, ink] = rows[i], A = at(r0, z0), B = at(r1, z1), put = ink === glow && R.glowPoly ? R.glowPoly : R.poly;
    for (let k = 0; k < n; k++) { const j = (k + 1) % n; put([A[k], A[j], B[j], B[k]], ink); }
  }
  const last = rows.at(-1);
  if (last[0] > 0.02) (last[2] === glow && R.glowPoly ? R.glowPoly : R.poly)(at(last[0], last[1]), last[2]);
}

const HEADS = {
  // la cobra: una gota chata que nace del brazo, con su lente abajo
  cobra(R, { sizeM: [L, w, t], tiltDeg = 0 }, v, z, dir, I) {
    const a = tiltDeg * Math.PI / 180, at = (k, s, h) => [s * w / 2, v + dir * (k * L * Math.cos(a) - h * Math.sin(a)), z + k * L * Math.sin(a) + h * Math.cos(a)];
    const rim = [[0, 0.3], [0.22, 0.78], [0.55, 1], [0.86, 0.82], [1, 0.42]], ring = [...rim.map(([k, s]) => [k, s]), ...rim.slice().reverse().map(([k, s]) => [k, -s])];
    const lo = ring.map(([k, s]) => at(k, s, -t / 2)), hi = ring.map(([k, s]) => at(k, s * 0.7, t / 2));
    lens(R, (h) => [[0.32, 0.62], [0.88, 0.62], [0.88, -0.62], [0.32, -0.62]].map(([k, s]) => at(k, s, -t / 2 - h)), I.core);
    for (let i = 0; i < lo.length; i++) { const j = (i + 1) % lo.length; R.poly([lo[i], lo[j], hi[j], hi[i]], I.housing); }
    R.poly(hi, I.housing);
    if (R.glowPoly) R.poly(lo, I.housing);
  },
  // el panel: una lámina recta, a nivel o echada
  panel(R, { sizeM: [L, w, t], tiltDeg = 0 }, v, z, dir, I) {
    const a = tiltDeg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), at = (k, q, h) => [q * w / 2, v + dir * (k * L * c - h * s), z + k * L * s + h * c];
    lens(R, (h) => [[0.12, 0.8], [0.95, 0.8], [0.95, -0.8], [0.12, -0.8]].map(([k, q]) => at(k, q, -t / 2 - h)), I.core);
    R.obox(at(0.5, 0, 0), [0, dir * L / 2 * c, L / 2 * s], [w / 2, 0, 0], [0, -dir * s * t / 2, c * t / 2], I.housing);
  },
  // la campana: cuelga de la punta, con su bombillo asomado abajo
  dome(R, { rM: r }, v, z, dir, I, n) {
    lathe(R, 0, v, [[r * 0.4, z - r * 1.12], [r * 0.78, z - r * 0.95, I.core]], n, I.core);
    lathe(R, 0, v, [[r, z - r * 0.9], [r, z - r * 0.8, I.housing], [r * 0.86, z - r * 0.42, I.housing], [r * 0.5, z - r * 0.12, I.housing], [r * 0.14, z, I.housing]], n);
    if (R.glowPoly) R.glowPoly(R.circle([0, v, z - r * 0.92], [1, 0, 0], [0, 1, 0], r * 0.92, n), I.core);
  },
  // el globo de vidrio sobre su copa
  globe(R, { rM: r }, v, z, dir, I, n) {
    lathe(R, 0, v, [[r * 0.2, z - r * 0.25], [r * 0.52, z + r * 0.12, I.trim]], n);
    if (R.glowPoly) lathe(R, 0, v, Array.from({ length: 8 }, (_, i) => { const a = -1.35 + i / 7 * 2.92; return [Math.max(0, Math.cos(a)) * r, z + r + Math.sin(a) * r, I.core]; }), n, I.core);
    else R.ball([0, v, z + r], r, I.core, n);
  },
  // el farol: vidrio que se abre hacia arriba, sus parales, el techo en punta y el remate
  lantern(R, { rM: r }, v, z, dir, I) {
    const n = 6, h = r * 2.3, ring = (k, q) => Array.from({ length: n }, (_, i) => [Math.cos((i + 0.5) / n * TAU) * r * k, v + Math.sin((i + 0.5) / n * TAU) * r * k, z + q]);
    lathe(R, 0, v, [[r * 0.24, z - r * 0.45], [r * 0.7, z, I.post]], n);
    const A = ring(0.6, 0.02), B = ring(0.94, h);
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; glow(R, [A[i], A[j], B[j], B[i]], I.core); R.line([A[i], B[i]], r * 0.16, I.post); }
    lathe(R, 0, v, [[r * 1.22, z + h - r * 0.05], [r * 1.22, z + h + r * 0.1, I.post], [r * 0.5, z + h + r * 0.72, I.post], [r * 0.16, z + h + r * 0.95, I.post]], n);
    R.ball([0, v, z + h + r * 1.1], r * 0.2, I.trim, 6);
  },
  // la persiana: aros oscuros con luz entre ellos
  louvre(R, { rM: r, heightM: h, bands = 3 }, v, z, dir, I, n) {
    const step = h / bands;
    for (let i = 0; i < bands; i++) {
      lathe(R, 0, v, [[r * 0.8, z + step * i], [r * 0.8, z + step * (i + 0.62), I.core]], n, I.core);
      lathe(R, 0, v, [[r * 0.8, z + step * (i + 0.6)], [r * 1.12, z + step * (i + 0.66), I.housing], [r * 0.9, z + step * (i + 1), I.housing]], n);
    }
  },
};
// la lente: un vidrio que asoma `LENS_M` bajo la carcasa, así de costado también se ve prendida
const LENS_M = 0.09;
function lens(R, at, ink) {
  const lo = at(LENS_M);
  glow(R, lo, ink);
  if (!R.glowPoly) return;
  const hi = at(0);
  for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; R.glowPoly([hi[i], hi[j], lo[j], lo[i]], ink); }
}
const glow = (R, pts, ink) => (R.glowPoly ? R.glowPoly(pts, ink) : R.poly(pts, ink));

/**
 * EL POSTE en un aparejo parado en su pie, con +u a lo largo de la calle. `side`: hacia qué lado está la calzada.
 * `baseM`: de dónde sale el palo (los que van sobre un muro). `unlit`: apagado, con el vidrio del color de la carcasa.
 * `lite`: el lienzo, donde el detalle mide menos de un píxel.
 */
export function streetLampForm(R, M, { side = 1, baseM = 0, unlit = false, lite = false } = {}) {
  const P = M.mast, H = P.heightM, n = lite ? 8 : 10, spec = LIGHTS.types[M.type];
  const I = { ...STREET.inks, ...(M.inks || {}) };
  I.core = unlit ? I.housing : spec.core;
  const p = ([v, z], q = 1) => [0, v * side * q, H + z];
  const rAt = (z) => (P.baseDM + (P.topDM - P.baseDM) * Math.min(1, z / H)) / 2;
  R.at(H * 0.5, () => {
    if (P.footM) {
      const [d, h] = P.footM, r = d / 2;
      lathe(R, 0, 0, P.classic
        ? [[r, baseM], [r, baseM + h * 0.14, I.post], [r * 0.72, baseM + h * 0.24, I.post], [r * 0.78, baseM + h * 0.62, I.post], [r * 0.5, baseM + h * 0.8, I.post], [r * 0.62, baseM + h * 0.9, I.trim], [rAt(h), baseM + h, I.post]]
        : [[r, baseM], [r, baseM + h * 0.12, I.post], [r * 0.62, baseM + h * 0.2, I.post], [r * 0.62, baseM + h, I.post], [rAt(h), baseM + h * 1.06, I.post]], lite ? 6 : n);
    }
    const cuts = [P.footM ? P.footM[1] : 0, ...(lite ? [] : [H * 0.45]), H];
    for (let i = 0; i + 1 < cuts.length; i++) R.line([[0, 0, baseM + cuts[i]], [0, 0, cuts[i + 1]]], rAt((cuts[i] + cuts[i + 1]) / 2) * 2, I.post);
    if (!lite) for (const z of P.collarsM || []) lathe(R, 0, 0, [[rAt(z) * 1.1, z - 0.09], [rAt(z) * 1.75, z, I.trim], [rAt(z) * 1.1, z + 0.09, I.trim]], n);
  });
  const sides = M.mirror ? [1, -1] : [1];
  R.at(H + 0.3, () => {
    for (const q of sides) for (const a of M.arms || []) R.line((a.smooth ? bend(a.path, lite ? 3 : 5) : a.path).map((k) => p(k, q)), a.wM, I.post);
    for (const q of sides) for (const [v, z, r] of M.rings || []) if (v || q > 0) {
      const C = R.circle(p([v, z], q), [0, 1, 0], [0, 0, 1], r, 14);
      R.line([...C, C[0]], (M.arms?.[0]?.wM || 0.1) * 0.8, I.post);
    }
  });
  for (const [h, v, z, q] of headsOf(M)) R.at(H + z + 0.5, () => HEADS[h.form](R, h, v * side, H + z, side * q, I, n));
}
export const LAMP_HEADS = Object.freeze(Object.keys(HEADS));
export const LAMP_MODELS = Object.freeze(Object.keys(STREET.models));
