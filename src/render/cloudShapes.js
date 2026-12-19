// LAS NUBES SON DE VÓXELES — una forma, dos presentaciones.
//
// Una nube es una rejilla de cubos: unos cuantos montones redondos que se juntan sobre una base plana, más altos
// al medio, como un cúmulo. De la MISMA rejilla salen la malla que se ve desde el suelo (`three/sky3d.js`) y las
// capas que cruzan sobre el mapa en la vista de arriba (`c2d/clouds.js`: una lámina por piso de la rejilla, cada
// una a su altura), así que una nube tiene volumen y tamaño propios en las dos y no es una postal.
//
// Puro: sin DOM y sin three. La variedad sale de un hash de la semilla, nunca de `Math.random`: la nube número
// tres es siempre la misma.
// EL HASH DE LA CASA (`primitives.js`, que no importa nada): compartido, nunca copiado — la siembra de nubes tiene
// que caer donde cae la de `paintBlobs`
import { hash01 as frac } from "./c2d/primitives.js";

const hash = frac;

/** Las medidas de la rejilla: `NX` x `NY` de planta y `NZ` pisos. */
export const CLOUD_GRID = Object.freeze({ nx: 16, ny: 12, nz: 5 });

const cache = new Map();

/**
 * La rejilla de una nube: `cells[x + nx·(y + ny·z)]` es 1 donde hay cubo. `kind`: "cumulus" (montones con torre)
 * o "deck" (el techo chato y lleno de una tormenta). `top[x + nx·y]` es cuántos pisos tiene esa columna (0 = cielo).
 */
export function cloudVoxels(variant, kind = "cumulus") {
  const key = `${kind}:${variant}`;
  if (cache.has(key)) return cache.get(key);
  const { nx, ny, nz } = CLOUD_GRID, cells = new Uint8Array(nx * ny * nz), top = new Uint8Array(nx * ny);
  const s = variant * 17.31 + (kind === "deck" ? 500 : 0);
  const lumps = [];
  const n = kind === "deck" ? 7 : 3 + Math.floor(hash(s) * 3);
  for (let i = 0; i < n; i++) {
    const t = n > 1 ? i / (n - 1) : 0.5;
    const cx = nx * (0.2 + 0.6 * t) + (hash(s + i * 3.1) - 0.5) * 2.2;
    const cy = ny * (0.5 + (hash(s + i * 5.7) - 0.5) * (kind === "deck" ? 0.55 : 0.42));
    // más alto al medio: un cúmulo tiene torre, un techo de tormenta no
    const mid = 1 - Math.abs(t - 0.5) * 2;
    const rx = kind === "deck" ? 3.4 + hash(s + i * 7.9) * 1.6 : 2.2 + hash(s + i * 7.9) * 1.7 + mid * 0.8;
    const ry = rx * (0.78 + hash(s + i * 9.3) * 0.3);
    const rz = kind === "deck" ? 1.5 + hash(s + i * 2.9) * 1.1 : 1.3 + mid * 2.3 + hash(s + i * 4.3) * 1.2;
    lumps.push([cx, cy, rx, ry, rz]);
  }
  for (let z = 0; z < nz; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
    let inside = false;
    for (const [cx, cy, rx, ry, rz] of lumps) {
      // la base es plana: el centro de cada montón queda medio cubo bajo el primer piso
      const dx = (x + 0.5 - cx) / rx, dy = (y + 0.5 - cy) / ry, dz = (z + 0.9) / rz;
      if (dx * dx + dy * dy + dz * dz <= 1) { inside = true; break; }
    }
    if (inside) { cells[x + nx * (y + ny * z)] = 1; top[x + nx * y] = z + 1; }
  }
  const shape = { nx, ny, nz, cells, top, key };
  cache.set(key, shape);
  return shape;
}

/** ¿Hay cubo en (x, y, z)? Fuera de la rejilla, no. */
export function voxelAt(shape, x, y, z) {
  const { nx, ny, nz } = shape;
  if (x < 0 || y < 0 || z < 0 || x >= nx || y >= ny || z >= nz) return 0;
  return shape.cells[x + nx * (y + ny * z)];
}

/**
 * LA RETÍCULA DE NUBES: recorre las celdas de `tile` que tocan el rectángulo (en el marco corrido por el viento)
 * y llama `visit` por cada nube que existe con esa cobertura. `grow` (0..1) es cuánto ha crecido: una nube entra
 * creciendo cuando la cobertura pasa por su umbral, no de golpe.
 *
 * Es la misma siembra que `c2d/materials.js → paintBlobs` (mismas constantes de hash) cuando se le pasan el
 * `tile`, el `seed` y el corrimiento de `skyCover`: por eso una nube de la vista de arriba cae sobre su sombra.
 */
export function eachCloud(x0, y0, x1, y1, { tile, seed, dx = 0, dy = 0, cover, variants, pad = 0 }, visit) {
  const gx0 = Math.floor((x0 - dx - pad) / tile), gx1 = Math.ceil((x1 - dx + pad) / tile);
  const gy0 = Math.floor((y0 - dy - pad) / tile), gy1 = Math.ceil((y1 - dy + pad) / tile);
  for (let gx = gx0; gx <= gx1; gx++) for (let gy = gy0; gy <= gy1; gy++) {
    const h = frac(gx * 1.87 + gy * 4.53 + seed);
    const grow = Math.max(0, Math.min(1, (cover - h) / 0.1));
    if (grow <= 0) continue;
    visit({
      x: (gx + 0.5 + (frac(gx * 9.31 + gy * 2.77 + seed) - 0.5) * 0.9) * tile + dx,
      y: (gy + 0.5 + (frac(gx * 3.19 + gy * 12.7 + seed) - 0.5) * 0.9) * tile + dy,
      size: frac(gx * 5.51 + gy * 7.93 + seed),          // 0..1 dentro del rango de tamaños de quien pinta
      variant: Math.floor(frac(gx * 2.11 + gy * 6.37 + seed) * variants) % variants,
      turn: Math.floor(frac(gx * 7.7 + gy * 1.3 + seed) * 4),   // cuartos de vuelta
      high: frac(gx * 4.1 + gy * 8.9 + seed),
      grow, gx, gy,
    });
  }
}
