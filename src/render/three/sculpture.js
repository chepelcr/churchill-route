// LAS ESCULTURAS — lo que una pila de cajas no puede ser: un busto, el paño que cuelga de una columna, una corona.
//
// Un cuerpo del centro (`content/world/centro.json`) puede traer un bloque con `sculpt`: su huella (`box` o
// `disc`) dice cuánto ocupa y de qué alto es, y `bodyGeometry.buildBody` le deja su centro y hacia dónde MIRA en
// el mundo. Aquí se arma la forma en metros, en el marco de la pieza (x a su derecha, y al frente, z arriba), y la
// sombrea la luz de la escena. Los bustos toman la cabeza del mismo módulo de volúmenes que los NPC.
//
// El lienzo no pasa por aquí: en 2D una escultura se ve desde arriba (`c2d/bodies.js → paintSculpt`).
import AVATARS from "../../assets/avatars.json" with { type: "json" };
import { portraitHead } from "../../avatar/index.js";
import { surfacePoint } from "./geometry.js";

const TAU = Math.PI * 2;

// un torno de elipses: [[z, radio x, radio y, corrimiento al frente]…], de abajo arriba
function lathe(mesh, L, rings, ink, n = 18) {
  const pt = (rg, k) => { const t = k / n * TAU; return L(rg[1] * Math.cos(t), (rg[3] || 0) + rg[2] * Math.sin(t), rg[0]); };
  for (let r = 0; r + 1 < rings.length; r++) for (let k = 0; k < n; k++) {
    mesh.quad(pt(rings[r], k), pt(rings[r], k + 1), pt(rings[r + 1], k + 1), pt(rings[r + 1], k), ink);
  }
}

function jacket(mesh, L, halfWidth, halfDepth, height, ink, paints) {
  const { rings: profile, slope, bevel: [u, v], panels } = AVATARS.bust;
  const front = z => halfDepth * (1 - slope * z / height);
  const outline = (z, w) => {
    const d = front(z);
    return [[-w * u, -d], [w * u, -d], [w, -d * v], [w, d * v],
      [w * u, d], [-w * u, d], [-w, d * v], [-w, -d * v]].map(([x, y]) => L(x, y, z));
  };
  const rings = profile.map(([z, w]) => outline(z * height, w * halfWidth));
  for (let r = 0; r + 1 < rings.length; r++) {
    for (let i = 0; i < rings[r].length; i++) {
      const j = (i + 1) % rings[r].length;
      mesh.quad(rings[r][i], rings[r][j], rings[r + 1][j], rings[r + 1][i], ink);
    }
  }
  mesh.polygon(rings.at(-1), ink);
  for (const { points, depthM, ink, pair } of panels) {
    for (const side of pair ? [-1, 1] : [1]) {
      const layer = depth => points.map(([x, z]) => L(side * x * halfWidth, front(z * height) + depth, z * height));
      const panel = layer(depthM), back = layer(0);
      mesh.polygon(panel, paints[ink], true);
      for (let i = 0; i < panel.length; i++) {
        const j = (i + 1) % panel.length;
        mesh.quad(back[i], back[j], panel[j], panel[i], paints[ink]);
      }
    }
  }
}

const BUILDERS = {
  bust({ mesh, L, N, H, S, ink, inkLite }) {
    const id = S.portrait ?? AVATARS.heads.legacyHair[S.hair];
    const { fit, lo, hi, positions, normals, indices, triangleInks, paints } = portraitHead(id, { ink, inkLite });
    const shoulder = H * fit.shoulder;
    jacket(mesh, L, S.w / 2, S.d / 2, shoulder, ink, paints);
    const neck = AVATARS.bust.neck, radius = H * neck.radius, base = radius * neck.baseScale;
    lathe(mesh, L, [[shoulder, base, base, 0], [H * neck.top, radius, radius * neck.depthScale, H * neck.forward]], inkLite, 14);
    // Una escala uniforme conserva la profundidad del cráneo y el relieve de los rasgos.
    const chin = H * fit.chin, k = (H - chin) / (hi[1] - lo[1]);
    const point = i => L(positions[i + 2] * k, positions[i] * k + fit.forward * H, chin + (positions[i + 1] - lo[1]) * k);
    const normal = i => N(normals[i + 2], normals[i], normals[i + 1]);
    for (let j = 0; j < indices.length; j += 3) {
      const a = indices[j] * 3, b = indices[j + 1] * 3, c = indices[j + 2] * 3;
      mesh.triangle(point(a), point(b), point(c), triangleInks[j / 3], [normal(a), normal(b), normal(c)]);
    }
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
  const N = (x, y, z) => {
    const length = Math.hypot(x, y, z) || 1;
    return [(-sa * x + ca * y) / length, z / length, (ca * x + sa * y) / length];
  };
  B({ mesh, L, N, H, S, ink: inkOf(S.ink || tier.wall), inkLite: inkOf(S.inkLite || tier.cap || S.ink || tier.wall) });
}
