// EL APAREJO EN MALLA — el mismo contrato que `c2d/rig3d.js → makeRig`, pero en vez de proyectar a la
// pantalla del lienzo arma TRIÁNGULOS en metros de mundo para three.js. Con esto la MISMA receta
// (`form(R)`) de una banca, un semáforo, un carro, una góndola de la feria o el ferri se levanta en 3D sin
// escribirse dos veces: lo que el aparejo del lienzo pinta cara por cara aquí son caras de verdad, con su
// normal, y las sombrea la luz de la escena.
//
// Lo que cambia respecto del lienzo, a propósito:
//   * no hay cámara: se arman TODAS las caras (`faces()` siempre es verdad) y el z-buffer decide;
//   * no hay tope de perspectiva ni pinhole: eso era una cámara a plomo pintada a mano;
//   * la tinta es la del registro, sin el oscurecido de costado: ése lo pone el sol de three.
//
// Coordenadas: un punto del aparejo es (u, v, h) en METROS en el marco de su pieza (parada en x, y de
// mundo y girada `rot`); el de three es [X, Y, Z] = [x/ppm + u·c − v·s, cota + h, y/ppm + u·s + v·c] —
// el mismo que `three/points.js → surfacePoint`.
import { ShapeUtils, Vector2 } from "three";
import { hypot } from "../../domain/hypot.js";

const TAU = Math.PI * 2;
const norm = (a) => { const l = hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** Un aparejo vacío: lo que el lienzo pide en "sun"/"sil" (la sombra la tira la luz de la escena). */
export function nullRig(x, y, rot, ppm) {
  const c = Math.cos(rot), s = Math.sin(rot);
  const R = {
    ppm, C: [0, 0, 1e6], shadow: true, items: [], silhouette: null,
    P: (u, v) => [x + (u * c - v * s) * ppm, y + (u * s + v * c) * ppm],
    ground: (u, v) => [x + (u * c - v * s) * ppm, y + (u * s + v * c) * ppm], rot, roll: 0,
    ink: (k) => k, at() {}, flush() {}, line() {}, glowLine() {}, glowPoly() {}, poly() {}, dot() {}, glow() {}, ball() {}, obox() {}, box() {}, wheel() {}, text() {}, panel() {}, part() {}, puff() {}, water() {},
    circle: (o, e1, e2, r, n = 20, a0 = 0) => circlePts(o, e1, e2, r, n, a0),
    faces: () => true,
  };
  return R;
}

function circlePts(o, e1, e2, r, n = 20, a0 = 0) {
  const out = [];
  for (let k = 0; k < n; k++) {
    const a = a0 + k / n * TAU, ca = Math.cos(a) * r, sa = Math.sin(a) * r;
    out.push([o[0] + e1[0] * ca + e2[0] * sa, o[1] + e1[1] * ca + e2[1] * sa, o[2] + e1[2] * ca + e2[2] * sa]);
  }
  return out;
}

/**
 * Un aparejo que arma su pieza en `faces` (un `Faces` de `three/geometry.js`), parado en (x, y) px de mundo,
 * girado `rot`, con el suelo a `baseZ` metros. `onFlush()` se llama cuando el pintor termina (`R.flush()`).
 */
export function meshRig(faces, x, y, rot, ppm, baseZ, onFlush = null, { roll = 0, emissive = faces, onText = null, onPanel = null, onPart = null, onPuff = null, onWater = null, onDecal = null, round = false } = {}) {
  const c = Math.cos(rot), s = Math.sin(rot), X0 = x / ppm, Z0 = y / ppm;
  // la pieza ACOSTADA (`roll`): la misma vuelta alrededor de su eje largo que `c2d/rig3d.js → makeRig`, aplicada
  // a cada punto antes de llevarlo al mundo; las normales salen de los triángulos ya acostados
  const cr = Math.cos(roll), sr = Math.sin(roll);
  const W = roll
    ? (p) => { const v = p[1] * cr + p[2] * sr, h = -p[1] * sr + p[2] * cr; return [X0 + p[0] * c - v * s, baseZ + h, Z0 + p[0] * s + v * c]; }
    : (p) => [X0 + p[0] * c - p[1] * s, baseZ + p[2], Z0 + p[0] * s + p[1] * c];
  const items = [];
  const tri = (a, b, d, ink, target = faces) => target.triangle(W(a), W(b), W(d), ink);
  // UNA PIEL SUAVE: un triángulo con una tinta y una normal por punta (`N`, en el marco de la pieza). El marco se espeja al pasar al
  // mundo, así que se voltea si la cara quedó mirando al revés que sus normales
  const turnN = (n) => { const l = hypot(n[0], n[1], n[2]) || 1; return [(n[0] * c - n[1] * s) / l, n[2] / l, (n[0] * s + n[1] * c) / l]; };
  function skin([p, q, d], ink, N, target = faces) {
    const A = W(p), B = W(q), D = W(d); if (!N) { target.triangle(A, B, D, ink); return; }
    const n = N.map(turnN), g = cross([B[0] - A[0], B[1] - A[1], B[2] - A[2]], [D[0] - A[0], D[1] - A[1], D[2] - A[2]]), many = Array.isArray(ink);
    if (g[0] * (n[0][0] + n[1][0] + n[2][0]) + g[1] * (n[0][1] + n[1][1] + n[2][1]) + g[2] * (n[0][2] + n[1][2] + n[2][2]) >= 0) target.triangle(A, B, D, ink, n);
    else target.triangle(A, D, B, many ? [ink[0], ink[2], ink[1]] : ink, [n[0], n[2], n[1]]);
  }
  const quad = (a, b, d, e, ink, target) => { tri(a, b, d, ink, target); tri(a, d, e, ink, target); };

  // un polígono 3D cualquiera (plano o casi): se triangula en el plano de su normal (Newell)
  function polygon(pts, ink, target = faces) {
    if (pts.length < 3) return;
    if (pts.length === 3) { tri(pts[0], pts[1], pts[2], ink, target); return; }
    let nx = 0, ny = 0, nz = 0;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i], q = pts[(i + 1) % pts.length];
      nx += (p[1] - q[1]) * (p[2] + q[2]); ny += (p[2] - q[2]) * (p[0] + q[0]); nz += (p[0] - q[0]) * (p[1] + q[1]);
    }
    const ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz);
    const to2 = az >= ax && az >= ay ? (p) => new Vector2(p[0], p[1]) : ax >= ay ? (p) => new Vector2(p[1], p[2]) : (p) => new Vector2(p[0], p[2]);
    let tris;
    try { tris = ShapeUtils.triangulateShape(pts.map(to2), []); } catch { tris = []; }
    if (!tris.length) for (let i = 1; i + 1 < pts.length; i++) tris.push([0, i, i + 1]);
    for (const [a, b, d] of tris) tri(pts[a], pts[b], pts[d], ink, target);
  }

  // una caja orientada: centro `o`, semiejes a, b, d (vectores en metros del marco de la pieza)
  function obox(o, a, b, d, ink, target) {
    const inks = typeof ink === "string" || !ink ? { top: ink, side: ink, bottom: ink } : ink;
    const P = (i, j, k) => [o[0] + a[0] * i + b[0] * j + d[0] * k, o[1] + a[1] * i + b[1] * j + d[1] * k, o[2] + a[2] * i + b[2] * j + d[2] * k];
    const ax = [a, b, d];
    for (let i = 0; i < 3; i++) for (const sg of [-1, 1]) {
      const n = norm(ax[i]).map((v) => v * sg);
      const col = n[2] > 0.7 ? inks.top : n[2] < -0.7 ? (inks.bottom || inks.side) : inks.side;
      const corner = (j, k) => {
        const idx = [0, 0, 0]; idx[i] = sg; idx[(i + 1) % 3] = j; idx[(i + 2) % 3] = k;
        return P(idx[0], idx[1], idx[2]);
      };
      quad(corner(1, 1), corner(1, -1), corner(-1, -1), corner(-1, 1), col, target);
    }
  }

  // UN TRAZO CON GROSOR ES UN TUBO CONTINUO: `sides` caras alrededor de la polilínea, sin costuras. En cada vértice el
  // anillo se apoya en el plano bisector de los dos tramos (un inglete), así una guirnalda, un aro o el canto de un
  // tambor dibujados como polilínea salen redondos y enteros; antes cada tramo era una caja suelta y en cada curva
  // quedaban muescas, como rectángulos cortados. El marco del anillo se transporta de un tramo al siguiente (no se
  // tuerce), una vuelta más cerrada que `SHARP_COS` corta el tubo en dos (su inglete sería una púa) y una polilínea
  // que vuelve a su primer punto se cierra sin tapas. El marco local se espeja al pasar al mundo (`W`), así que los
  // anillos se recorren al revés que en un marco de mano derecha, igual que las caras de `obox`.
  const SHARP_COS = -0.2;
  const sub3 = (p, q) => [p[0] - q[0], p[1] - q[1], p[2] - q[2]];
  const dot3 = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
  function transport(a, b, t0, t1) {
    const k = cross(t0, t1), sn = hypot(k[0], k[1], k[2]);
    if (sn < 1e-9) return [a, b];
    const ax = [k[0] / sn, k[1] / sn, k[2] / sn], cs = dot3(t0, t1);
    const rot = (v) => {
      const kv = cross(ax, v), d = dot3(ax, v) * (1 - cs);
      return [v[0] * cs + kv[0] * sn + ax[0] * d, v[1] * cs + kv[1] * sn + ax[1] * d, v[2] * cs + kv[2] * sn + ax[2] * d];
    };
    return [norm(rot(a)), norm(rot(b))];
  }
  function tubeRun(P, closed, r, ink, target) {
    const n = P.length, sides = round ? (r < 0.06 ? 6 : 8) : r < 0.036 ? 3 : r < 0.075 ? 4 : r < 0.14 ? 6 : 8,   // un alambre no necesita ser redondo: a lo que se ve, tres caras bastan
       turn0 = Math.PI / sides;
    const D = Array.from({ length: closed ? n : n - 1 }, (_, i) => norm(sub3(P[(i + 1) % n], P[i])));
    // el anillo en `p` del tubo que va por `t` (con su marco a, b), cortado por el plano de normal `m`
    const ring = (p, t, a, b, m) => {
      const k = dot3(t, m);
      return Array.from({ length: sides }, (_, j) => {
        const th = turn0 + (j / sides) * TAU, c = Math.cos(th) * r, sn = Math.sin(th) * r;
        const q = [p[0] + a[0] * c + b[0] * sn, p[1] + a[1] * c + b[1] * sn, p[2] + a[2] * c + b[2] * sn];
        const off = dot3(sub3(q, p), m) / k;
        return [q[0] - t[0] * off, q[1] - t[1] * off, q[2] - t[2] * off];
      });
    };
    let t = closed ? D[n - 1] : D[0];
    let a = cross(t, [0, 0, 1]);
    if (hypot(a[0], a[1], a[2]) < 1e-3) a = cross(t, [1, 0, 0]);
    a = norm(a);
    let b = cross(t, a);
    const rings = [];
    const first = closed ? 0 : 1, last = closed ? n : n - 1;
    if (!closed) rings.push(ring(P[0], t, a, b, t));
    for (let i = first; i < last; i++) {
      const t1 = D[i % D.length], m = norm([t[0] + t1[0], t[1] + t1[1], t[2] + t1[2]]);
      rings.push(ring(P[i % n], t, a, b, m));
      [a, b] = transport(a, b, t, t1);
      t = t1;
    }
    if (closed) {
      // la vuelta cierra en el primer punto, con el marco que trajo el recorrido
      const t1 = D[0], m = norm([t[0] + t1[0], t[1] + t1[1], t[2] + t1[2]]);
      rings.push(ring(P[0], t, a, b, m));
    } else rings.push(ring(P[n - 1], t, a, b, t));
    for (let i = 0; i + 1 < rings.length; i++) {
      const A = rings[i], B = rings[i + 1];
      for (let j = 0; j < sides; j++) {
        const k = (j + 1) % sides;
        if (round && target === faces) { const oA = P[i % n], oB = P[(i + 1) % n], na = sub3(A[j], oA), nb = sub3(B[j], oB), nc = sub3(B[k], oB), nd = sub3(A[k], oA); skin([A[j], B[j], B[k]], ink, [na, nb, nc]); skin([A[j], B[k], A[k]], ink, [na, nc, nd]); continue; }
        quad(A[j], B[j], B[k], A[k], ink, target);
      }
    }
    if (!closed && r > 0.035) {
      // las tapas: un abanico desde el primer vértice del anillo (un hilo delgado no las necesita: no se ven)
      const A = rings[0], B = rings[rings.length - 1];
      for (let j = 1; j + 1 < sides; j++) {
        tri(A[0], A[j + 1], A[j], ink, target);
        tri(B[0], B[j], B[j + 1], ink, target);
      }
    }
  }
  /** Quita de `P` los puntos que quedan sobre la recta de los que siguen, a menos de `far`: un cable derecho es un solo tramo. */
  function thin(P, far) {
    let k = 1;
    for (let i = 0; i < P.length - 1;) {
      let j = i + 1;
      while (j + 1 < P.length && j - i < 24) {
        const d = sub3(P[j + 1], P[i]), l = hypot(d[0], d[1], d[2]); let ok = l > 1e-3, was = 0;
        for (let m = i + 1; ok && m <= j; m++) { const v = sub3(P[m], P[i]), t = dot3(v, d) / l, e = [v[0] - d[0] * t / l, v[1] - d[1] * t / l, v[2] - d[2] * t / l]; ok = t >= was && t <= l && hypot(e[0], e[1], e[2]) < far; was = t; }
        if (!ok) break; j++;
      }
      P[k++] = P[j]; i = j;
    }
    P.length = k;
  }
  function line(pts, wM, ink, target = faces) {
    const r = Math.max(0.025, (wM || 0.05) / 2);
    const P = [];
    for (const p of pts) {
      const q = P[P.length - 1];
      if (!q || hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) > 1e-4) P.push(p);
    }
    if (P.length < 2) return;
    let closed = P.length > 3 && hypot(P[0][0] - P.at(-1)[0], P[0][1] - P.at(-1)[1], P[0][2] - P.at(-1)[2]) < 1e-4;
    if (closed) P.pop();
    if (!closed && P.length > 2) thin(P, Math.min(0.02, r * 0.25));
    // una esquina cerrada parte el tubo: cada tramo entre esquinas es un tubo propio
    const sharp = (i) => {
      const n = P.length, d0 = norm(sub3(P[i], P[(i - 1 + n) % n])), d1 = norm(sub3(P[(i + 1) % n], P[i]));
      return dot3(d0, d1) < SHARP_COS;
    };
    if (closed) {
      const k = P.findIndex((_, i) => sharp(i));
      if (k < 0) { tubeRun(P, true, r, ink, target); return; }
      const open = [...P.slice(k), ...P.slice(0, k + 1)];
      P.length = 0;
      P.push(...open);
      closed = false;
    }
    let from = 0;
    for (let i = 1; i < P.length - 1; i++) {
      if (!sharp(i)) continue;
      tubeRun(P.slice(from, i + 1), false, r, ink, target);
      from = i;
    }
    tubeRun(P.slice(from), false, r, ink, target);
  }

  // un punto: un octaedro de radio `rM`
  function dot(p, rM, ink, target = faces) {
    const r = Math.max(0.03, rM || 0.05);
    const v = [[r, 0, 0], [-r, 0, 0], [0, r, 0], [0, -r, 0], [0, 0, r], [0, 0, -r]].map((d) => [p[0] + d[0], p[1] + d[1], p[2] + d[2]]);
    for (const zi of [4, 5]) for (const [a, b] of [[0, 2], [2, 1], [1, 3], [3, 0]]) target.triangle(W(v[a]), W(v[b]), W(v[zi]), ink);
  }

  const R = {
    ppm, C: [0, 0, 1e6], shadow: false, items, silhouette: null,
    P: (u, v) => [x + (u * c - v * s) * ppm, y + (u * s + v * c) * ppm],
    // dónde cae en el mundo un punto de su marco (px), y su giro y su vuelco: con eso se sienta encima un avatar
    ground: (u, v) => [x + (u * c - v * s) * ppm, y + (u * s + v * c) * ppm], rot, roll,
    ink: (k) => k,
    at(h, fn) { items.push([h, items.length, fn]); },
    flush(keep = null) {
      items.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
      for (const it of items) if (!keep || keep(it[0])) it[2]();
      items.length = 0;
      if (onFlush) onFlush();
    },
    line, dot,
    skin(P, inks, N = null, glow = false) { skin(P, inks, N, glow ? emissive : faces); },
    glowLine(pts, width, ink) { line(pts, width, ink, emissive); },
    glow(p, r, ink) { dot(p, r, ink, emissive); },
    poly(pts, ink) { polygon(pts, ink); },
    glowPoly(pts, ink) { polygon(pts, ink, emissive); },
    // UNA BOLA: en el lienzo es el disco que se ve desde arriba; aquí una esfera (la cabeza del chofer, de costado,
    // era un disco de canto: no se veía)
    /** UNA MOTA DE VAPOR (`three/steam.js`): `k` cuánto se ve, 0..1. */
    /** AGUA QUE CORRE, o una cortina de luz (`three/flow.js`): `sheets` de `c2d/isleWater.js`, `look` sus tintas. */
    water(key, sheets, look, t, glow = false, hull = null) { onWater?.(key, W, sheets, look, t, glow, hull); },
    puff(p, r, ink, k) { onPuff?.(W(p), r, ink, k); },
    ball(o, r, ink) {
      const nu = 12, nv = 7, at = (i, j) => {
        const th = i / nu * TAU, ph = -Math.PI / 2 + j / nv * Math.PI;
        return [o[0] + Math.cos(ph) * Math.cos(th) * r, o[1] + Math.cos(ph) * Math.sin(th) * r, o[2] + Math.sin(ph) * r];
      };
      for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) quad(at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1), ink);
    },
    circle: circlePts,
    obox,
    box(u, v, z0, z1, w, d, ink, ang = 0) {
      const ca = Math.cos(ang), sa = Math.sin(ang);
      obox([u, v, (z0 + z1) / 2], [ca * w / 2, sa * w / 2, 0], [-sa * d / 2, ca * d / 2, 0], [0, 0, (z1 - z0) / 2], ink);
    },
    /** Una caja con los cantos matados `cut` metros: con los cuadritos encima (`pixelSkin.js`) queda redondeada en gradas. */
    soft(u, v, z0, z1, w, d, ink, cut) {
      const h = [w / 2, d / 2, (z1 - z0) / 2], k = Math.min(cut, h[0] * 0.6, h[1] * 0.6, h[2] * 0.6), o = [u, v, (z0 + z1) / 2]; if (k < 0.02) { R.box(u, v, z0, z1, w, d, ink); return; }
      const side = typeof ink === "string" ? ink : ink.side, top = typeof ink === "string" ? ink : ink.top;
      // el vértice de la esquina `s` que toca la cara del eje `a`
      const P = (s, a) => s.map((q, i) => o[i] + q * (i === a ? h[i] : h[i] - k)), sg = [-1, 1];
      for (let a = 0; a < 3; a++) { const b = (a + 1) % 3, c = (a + 2) % 3, at = (x, y, z) => { const s = [0, 0, 0]; s[a] = x; s[b] = y; s[c] = z; return s; }, tone = (x) => (a === 2 && x > 0 ? top : side);
        for (const x of sg) quad(P(at(x, 1, 1), a), P(at(x, 1, -1), a), P(at(x, -1, -1), a), P(at(x, -1, 1), a), tone(x));
        for (const x of sg) for (const y of sg) quad(P(at(x, y, 1), a), P(at(x, y, -1), a), P(at(x, y, -1), b), P(at(x, y, 1), b), a === 2 && x > 0 || b === 2 && y > 0 ? top : side); }
      for (const x of sg) for (const y of sg) for (const z of sg) tri(P([x, y, z], 0), P([x, y, z], 1), P([x, y, z], 2), z > 0 ? top : side);
    },
    // UNA RUEDA ES REDONDA: un cilindro del alto de su caja (`z1 - z0` de diámetro, apoyado en `z0`), con su eje a lo
    // ancho (`d`, el `v` de la caja girado `ang`: la rueda de adelante dobla con el manubrio) y su masa clara en cada
    // cara. El largo de la caja (`w`) no cuenta: desde arriba la rueda del lienzo es esa caja, de costado es un círculo
    wheel(u, v, z0, z1, w, d, ink, ang = 0, hub = null, hubK = 0.42) {
      const r = (z1 - z0) / 2, hw = d / 2, ca = Math.cos(ang), sa = Math.sin(ang), n = 16;
      const ax = [-sa, ca, 0], e1 = [ca, sa, 0], e2 = [0, 0, 1], o = [u, v, z0 + r];
      const tone = typeof ink === "string" || !ink ? ink : ink.side || ink.top;
      const rim = (side, rad) => circlePts([o[0] + ax[0] * hw * side, o[1] + ax[1] * hw * side, o[2]], e1, e2, rad, n);
      const A = rim(-1, r), B = rim(1, r);
      for (let k = 0; k < n; k++) { const j = (k + 1) % n; quad(A[k], B[k], B[j], A[j], tone); }
      polygon(A.slice().reverse(), tone); polygon(B, tone);
      if (hub) for (const side of [-1, 1]) {
        // la masa: un disco más chico, un pelo afuera de la cara
        const H = circlePts([o[0] + ax[0] * (hw + 0.012) * side, o[1] + ax[1] * (hw + 0.012) * side, o[2]], e1, e2, r * hubK, 10);
        polygon(side > 0 ? H : H.slice().reverse(), hub);
      }
    },
    // UN RÓTULO PINTADO SOBRE UNA CARA HORIZONTAL (`c2d/rig3d.js → text`): en 3D es una calcomanía que pone quien
    // recolecta (`onText`): el centro en el mundo, el rumbo de las letras, su alto y su ancho máximo, en metros
    text(o, e, str, hM, maxM, ink, font) {
      if (!onText || !str) return;
      const at = W(o);
      onText({ x: at[0] * ppm, y: at[2] * ppm, zM: at[1] - baseZ, ang: rot + Math.atan2(e[1], e[0]), str, hM, maxM, ink, font });
    },
    // UN DIBUJO SOBRE UN PLANO (`c2d/rig3d.js → panel`): sus cuatro esquinas en el mundo (metros) para quien recolecta
    panel(o, ex, ey, box, paint, sig = null, glow = false) {
      if (!onPanel) return;
      const [x0, y0, x1, y1] = box, at = (px, py) => W([o[0] + ex[0] * px + ey[0] * py, o[1] + ex[1] * px + ey[1] * py, o[2] + ex[2] * px + ey[2] * py]);
      onPanel({ corners: [at(x0, y0), at(x1, y0), at(x1, y1), at(x0, y1)], box, paint, sig, glow });
    },
    faces: () => true,
  };
  // un pedazo de lámina sobre una cara plana y convexa: sus puntos y, por cada uno, su lugar en la imagen (fracciones)
  if (onDecal) R.decal = (src, pts, uvs) => onDecal(src, pts.map(W), uvs);
  if (onPart) R.part = onPart;   // una pieza rígida que se repite (`c2d/rigPiece.js`)
  return R;
}
