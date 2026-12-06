// LAS ESCULTURAS — lo que una pila de cajas no puede ser: un busto, el paño que cuelga de una columna, una corona.
//
// Un cuerpo del centro (`content/world/centro.json`) puede traer un bloque con `sculpt`: su huella (`box` o
// `disc`) dice cuánto ocupa y de qué alto es, y `bodyGeometry.buildBody` le deja su centro y hacia dónde MIRA en
// el mundo. Aquí se arma la forma en metros, en el marco de la pieza (x a su derecha, y al frente, z arriba), y la
// sombrea la luz de la escena: en bronce todo es del mismo color, así que el parecido ES la forma — el pelo que
// Mora lleva peinado hacia atrás y la barba que le corre por la quijada, la frente despejada de Cañas.
//
// El lienzo no pasa por aquí: en 2D una escultura se ve desde arriba (`c2d/bodies.js → paintSculpt`).
import { surfacePoint } from "./geometry.js";

const TAU = Math.PI * 2;

// un elipsoide: centro y radios en metros del marco de la pieza. `keep(d)` decide, por la dirección unitaria
// de cada vértice, qué parte se arma (el pelo es la cáscara de atrás de la cabeza, la barba la de abajo)
function ellipsoid(mesh, L, c, r, ink, keep = null, nu = 16, nv = 10) {
  const P = (i, j) => {
    const th = i / nu * TAU, ph = -Math.PI / 2 + j / nv * Math.PI;
    const d = [Math.cos(ph) * Math.cos(th), Math.cos(ph) * Math.sin(th), Math.sin(ph)];
    return { d, p: L(c[0] + r[0] * d[0], c[1] + r[1] * d[1], c[2] + r[2] * d[2]) };
  };
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const a = P(i, j), b = P(i + 1, j), e = P(i + 1, j + 1), f = P(i, j + 1);
    if (keep && ![a, b, e, f].every((q) => keep(q.d))) continue;
    mesh.quad(a.p, b.p, e.p, f.p, ink);
  }
}

// un torno de elipses: [[z, radio x, radio y, corrimiento al frente]…], de abajo arriba
function lathe(mesh, L, rings, ink, n = 18) {
  const pt = (rg, k) => { const t = k / n * TAU; return L(rg[1] * Math.cos(t), (rg[3] || 0) + rg[2] * Math.sin(t), rg[0]); };
  for (let r = 0; r + 1 < rings.length; r++) for (let k = 0; k < n; k++) {
    mesh.quad(pt(rings[r], k), pt(rings[r], k + 1), pt(rings[r + 1], k + 1), pt(rings[r + 1], k), ink);
  }
}

// una placa delgada (una solapa): el triángulo al frente y sus cantos hacia atrás
function plate(mesh, L, pts, depth, ink) {
  const front = pts.map(([x, y, z]) => L(x, y + depth, z)), back = pts.map(([x, y, z]) => L(x, y, z));
  mesh.polygon(front, ink, true);
  for (let k = 0; k < pts.length; k++) { const j = (k + 1) % pts.length; mesh.quad(back[k], back[j], front[j], front[k], ink); }
}

const BUILDERS = {
  // EL BUSTO: pecho y hombros en torno, el cuello, la cabeza, y lo que distingue a cada uno (`hair`, `beard`,
  // `tie`). Las proporciones salen del alto del bloque; el ancho de la huella es el de los hombros.
  // EL BRONCE NO ES PAREJO: lo que sale —la cara, la frente, la nariz— lo pule el roce y queda claro (`inkLite`), y
  // el pelo, la barba y el saco quedan oscuros (`ink`). Así se lee de lejos lo que distingue a uno del otro.
  bust({ mesh, L, H, S, ink, inkLite }) {
    const W2 = S.w / 2, D2 = S.d / 2, hc = 0.4 * H;
    lathe(mesh, L, [
      [0, W2 * 0.9, D2 * 0.84, 0], [hc * 0.3, W2, D2 * 0.95, 0.01], [hc * 0.62, W2 * 0.98, D2 * 0.92, 0.01],
      [hc * 0.84, W2 * 0.84, D2 * 0.8, 0], [hc * 0.96, W2 * 0.58, D2 * 0.62, 0], [hc, W2 * 0.3, D2 * 0.48, 0.01],
    ], ink, 22);
    const neck = 0.105 * H;
    lathe(mesh, L, [[hc - 0.02, neck * 1.18, neck * 1.22, 0.01], [hc + 0.13 * H, neck, neck * 1.08, 0.015]], inkLite, 14);
    const rx = 0.19 * H, ry = 0.235 * H, rz = 0.27 * H, hz = hc + 0.1 * H + rz * 0.86, hy = 0.03 * H;
    ellipsoid(mesh, L, [0, hy, hz], [rx, ry, rz], inkLite, null, 18, 12);
    // la nariz, las orejas y el ceño: lo que vuelve una cabeza en una cara cuando le da el sol
    const T = L(0, hy + ry + 0.055 * H, hz - 0.06 * H);
    const b1 = L(-0.045 * H, hy + ry * 0.93, hz - 0.13 * H), b2 = L(0.045 * H, hy + ry * 0.93, hz - 0.13 * H), b3 = L(0, hy + ry * 0.97, hz);
    mesh.triangle(b1, b2, T, inkLite); mesh.triangle(b2, b3, T, inkLite); mesh.triangle(b3, b1, T, inkLite);
    for (const sx of [-1, 1]) ellipsoid(mesh, L, [sx * rx * 0.97, hy - 0.02 * H, hz - 0.03 * H], [0.03 * H, 0.065 * H, 0.095 * H], inkLite, null, 8, 5);
    ellipsoid(mesh, L, [0, hy + ry * 0.8, hz + 0.1 * H], [rx * 0.72, 0.05 * H, 0.03 * H], inkLite, (d) => d[1] > -0.1, 10, 4);
    // el pelo: `full` peinado hacia atrás, con volumen arriba (Mora); `receding` la frente despejada y el pelo
    // sólo atrás y a los lados (Cañas)
    if (S.hair === "full") {
      ellipsoid(mesh, L, [0, hy - 0.03 * H, hz + 0.03 * H], [rx * 1.09, ry * 1.07, rz * 1.02], ink, (d) => d[1] < 0.32 && d[2] > -0.2, 18, 10);
      ellipsoid(mesh, L, [0, hy - 0.08 * H, hz + 0.1 * H], [rx * 0.96, ry * 0.92, rz * 0.82], ink, (d) => d[1] < 0 && d[2] > -0.3, 14, 8);
    } else if (S.hair === "receding") {
      ellipsoid(mesh, L, [0, hy - 0.01 * H, hz], [rx * 1.08, ry * 1.06, rz * 1.0], ink, (d) => d[1] < 0.22 && d[2] < 0.42 && d[2] > -0.45, 18, 10);
    }
    // la barba que corre de oreja a oreja por la quijada y cuelga bajo el mentón, sin bigote (Mora)
    if (S.beard === "chin") {
      ellipsoid(mesh, L, [0, hy + 0.01 * H, hz - 0.02 * H], [rx * 1.08, ry * 1.05, rz * 1.03], ink, (d) => d[2] < -0.16 && d[1] > -0.4, 18, 10);
      ellipsoid(mesh, L, [0, hy + ry * 0.45, hz - rz * 0.82], [rx * 0.62, ry * 0.42, rz * 0.32], ink, (d) => d[2] < 0.25, 12, 6);
    }
    // el saco: dos solapas sobre el pecho, y el corbatín o el nudo en el cuello de la camisa
    for (const sx of [-1, 1]) {
      plate(mesh, L, [[sx * 0.07 * H, D2 * 0.52, hc + 0.01], [sx * W2 * 0.5, D2 * 0.84, hc * 0.8], [sx * 0.02 * H, D2 * 0.95, hc * 0.18]], 0.025, ink);
    }
    if (S.tie === "bow") for (const sx of [-1, 1]) ellipsoid(mesh, L, [sx * 0.06 * H, D2 * 0.6, hc + 0.015], [0.055 * H, 0.03 * H, 0.035 * H], ink, null, 8, 5);
    ellipsoid(mesh, L, [0, D2 * 0.62, hc + 0.015], [0.035 * H, 0.035 * H, 0.04 * H], ink, null, 8, 5);
  },
  // EL PAÑO que cuelga de la columna del monumento: pliegues alrededor y un ruedo festoneado
  drape({ mesh, L, H, S, ink }) {
    const R = S.w / 2, folds = S.folds || 7, hem = Math.min(H * 0.6, S.hemM ?? 0.3), depth = S.depth ?? 0.12, n = 42, rows = 6;
    const hemZ = (t) => hem * (0.5 + 0.5 * Math.cos(3 * t + 0.7));
    const P = (t, r) => {
      const k = 1 - (r / rows) * 0.75, rad = R * (1 + depth * Math.sin(folds * t) * k) * (1 - 0.14 * (r / rows) ** 2);
      return L(Math.cos(t) * rad, Math.sin(t) * rad, hemZ(t) + (H - hemZ(t)) * r / rows);
    };
    for (let r = 0; r < rows; r++) for (let i = 0; i < n; i++) {
      const t0 = i / n * TAU, t1 = (i + 1) / n * TAU;
      mesh.quad(P(t0, r), P(t1, r), P(t1, r + 1), P(t0, r + 1), ink);
    }
  },
  // UNA CORONA (o el bocel de una base): un toro, con `lumps` bultos si es de hojas
  torus({ mesh, L, H, S, ink }) {
    const R = S.w / 2, r = H / 2, n = 24, m = 8, lumps = S.lumps || 0;
    const P = (i, j) => {
      const a = i / n * TAU, b = j / m * TAU, rr = r * (lumps ? 1 + 0.2 * Math.sin(lumps * a) : 1), rad = R - r + Math.cos(b) * rr;
      return L(Math.cos(a) * rad, Math.sin(a) * rad, r + Math.sin(b) * rr);
    };
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) mesh.quad(P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1), ink);
  },
};

export const SCULPT_KINDS = Object.keys(BUILDERS);

/** Arma la escultura de un bloque (`tier.sculpt`, con su centro `x, y` en px de mundo y su frente `ang`). */
export function sculptMesh(mesh, tier, base, inkOf) {
  const S = tier.sculpt, B = BUILDERS[S.kind];
  if (!B) return;
  const ppm = S.ppm, ca = Math.cos(S.ang), sa = Math.sin(S.ang), z0 = base + tier.z0, H = tier.z1 - tier.z0;
  // x a la derecha de quien mira al frente, y al frente: en el mundo (y hacia el sur) la derecha es (−sen, cos)
  const L = (x, y, z) => surfacePoint(S.x + (-sa * x + ca * y) * ppm, S.y + (ca * x + sa * y) * ppm, z0 + z);
  B({ mesh, L, H, S, ink: inkOf(S.ink || tier.wall), inkLite: inkOf(S.inkLite || tier.cap || S.ink || tier.wall) });
}
