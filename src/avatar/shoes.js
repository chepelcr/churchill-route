// src/avatar/shoes.js — LOS ZAPATOS EN 3D, vueltos a tallar al doble de resolución con forma de zapato.
//
// A la resolución del pixel art los zapatos de Tsuru son dos filas: de frente una celda más anchos que la pierna por
// fuera, de costado con dos celdas de puntera. Cruzados tal cual eran una losa de tapa plana alrededor del pantalón,
// y la pierna parecía hundida en una bandeja. Aquí cada pie se rehace con forma (`avatars.json → voxel.shoes`): el
// talón asoma detrás de la pierna, la puntera baja hacia la punta y se redondea en planta, el borde de afuera se
// escalona y un zapato cerrado lleva un cuello alrededor del tobillo, así la pierna ENTRA al zapato. El color de
// cada celda fina es el de su celda gruesa (el cuello, el de la fila de arriba del zapato): el pixel art no cambia.
// Lo usa `voxel.js → carve`, como `heads.js` para la cabeza. Puro: sin DOM.
import AVATARS from "../assets/avatars.json" with { type: "json" };
import { greedy } from "./mesh.js";

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/**
 * Saca de la rejilla gruesa las celdas de cada pie (`feet`: [{ foot, shin }], los índices de sus huesos) y devuelve
 * su malla fina, o null. `style` es el `shoes.id` del perfil: sólo un zapato cerrado (`voxel.shoes.closed`) lleva
 * cuello; una sandalia deja el pie a la vista.
 */
export function carveShoes({ owner, bone, at, faceColor, P, W, H, floor, feet, style }) {
  const K = AVATARS.voxel.shoes, S2 = K.scale, closed = K.closed.includes(style);
  const meshes = [];
  for (const { foot, shin } of feet) {
    // ——— las celdas gruesas del pie, y la fila de abajo de la pierna que entra en él ———
    let x0 = W, x1 = -1, y0 = W, y1 = -1, r0 = H, r1 = -1, g = -1;
    for (let r = 0; r < H; r++) for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
      const i = at(x, y, r);
      if (bone[i] !== foot) continue;
      g = owner[i];
      if (x < x0) x0 = x; if (x > x1) x1 = x;
      if (y < y0) y0 = y; if (y > y1) y1 = y;
      if (r < r0) r0 = r; if (r > r1) r1 = r;
    }
    if (x1 < 0 || r1 !== floor - 1) continue;
    const bw = x1 - x0 + 1, bd = y1 - y0 + 1, rows = r1 - r0 + 1;
    const cell = new Uint8Array(bw * bd * rows);
    for (let r = r0; r <= r1; r++) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const i = at(x, y, r);
      if (bone[i] !== foot) continue;
      cell[((r - r0) * bd + (y - y0)) * bw + (x - x0)] = 1;
      bone[i] = -1; // la rejilla gruesa ya no lo dibuja
    }
    const isShoe = (x, y, r) => x >= x0 && x <= x1 && y >= y0 && y <= y1 && r >= r0 && r <= r1
      && cell[((r - r0) * bd + (y - y0)) * bw + (x - x0)] === 1;
    let lx0 = W, lx1 = -1, ly0 = W, ly1 = -1;
    if (r0 > 0) for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
      if (bone[at(x, y, r0 - 1)] !== shin) continue;
      if (x < lx0) lx0 = x; if (x > lx1) lx1 = x;
      if (y < ly0) ly0 = y; if (y > ly1) ly1 = y;
    }
    // sin pierna a la vista (un vestido largo), el pie conserva su forma y no lleva cuello
    const leg = lx1 >= 0;
    if (!leg) { lx0 = x0; lx1 = x1; ly0 = y0; ly1 = Math.min(y1, y0 + 2); }
    const legFront = ly1 + 1, toeLen = Math.max(0.5, y1 + 1 - legFront);

    // ——— la rejilla fina: el pie con una celda de margen atrás y a los lados, y una fila arriba para el cuello ———
    const gx0 = x0 - 1, gy0 = y0 - 1, gr0 = r0 - 1;
    const FW = (bw + 2) * S2, FD = (bd + 2) * S2, FH = (rows + 1) * S2;
    const fat = (X, Y, R) => (R * FD + Y) * FW + X;
    const fowner = new Int16Array(FW * FD * FH).fill(-1), fbone = new Int8Array(FW * FD * FH).fill(-1);
    const sx = new Int16Array(FW * FD * FH), sy = new Int16Array(FW * FD * FH), sr = new Int16Array(FW * FD * FH);
    // el cuello va de UN color, el del empeine visto desde atrás (adelante Tsuru pinta el cordón, más oscuro)
    const collar = new Uint8Array(FW * FD * FH), upper = faceColor(g, Math.round((x0 + x1) / 2), y0, r0, 3);
    for (let R = 0; R < FH; R++) for (let Y = 0; Y < FD; Y++) for (let X = 0; X < FW; X++) {
      const cx = gx0 + (X + 0.5) / S2, cy = gy0 + (Y + 0.5) / S2, cr = gr0 + (R + 0.5) / S2;
      const ix = Math.floor(cx), iy = Math.floor(cy), ir = Math.floor(cr), hz = floor - cr;
      let src = null;
      if (isShoe(ix, iy, ir)) {
        src = [ix, iy, ir];
        if (cy > legFront) {
          // LA PUNTERA baja hacia la punta, y en la punta se redondea en planta
          const t = Math.min(1, (cy - legFront) / toeLen);
          if (hz > rows - K.toeDropCells * t) src = null;
          else if (K.toeRound && cy > y1 + 1 - 0.5 && (cx < x0 + 0.5 || cx > x1 + 1 - 0.5)) src = null;
        }
        // el borde que sobresale de la pierna (afuera) se escalona: la tapa no queda como un reborde plano
        if (src && (cx < lx0 || cx > lx1 + 1) && hz > rows - K.bevelCells) src = null;
      } else if (iy === y0 - 1 && cy >= y0 - K.heelCells && hz < K.heelTopCells && isShoe(ix, y0, ir)) {
        src = [ix, y0, ir]; // EL TALÓN, un poco detrás de la pierna
      } else if (closed && leg && hz >= rows && hz < rows + K.collarCells) {
        // EL CUELLO, alrededor del tobillo: un anillo justo afuera de la pierna, del color de arriba del zapato
        const c = K.collarCells;
        const ring = cx >= lx0 - c && cx <= lx1 + 1 + c && cy >= ly0 - c && cy <= ly1 + 1 + c;
        const inside = cx >= lx0 && cx <= lx1 + 1 && cy >= ly0 && cy <= ly1 + 1;
        if (ring && !inside) src = [clamp(ix, x0, x1), clamp(iy, y0, y1), r0, 1];
      }
      if (!src) continue;
      const i = fat(X, Y, R);
      fowner[i] = g; fbone[i] = foot;
      sx[i] = src[0]; sy[i] = src[1]; sr[i] = src[2]; collar[i] = src[3] || 0;
    }
    const color = (gg, X, Y, R, dir) => {
      const i = fat(X, Y, R);
      if (collar[i]) return dir === 5 ? upper.map((v) => v * AVATARS.voxel.underK) : upper;
      return faceColor(gg, sx[i], sy[i], sr[i], dir);
    };
    meshes.push(greedy(fowner, fbone, [FW, FD, FH], 0, fat, color, (X, Y, R) => P(gx0 + X / S2, gy0 + Y / S2, gr0 + R / S2)));
  }
  return meshes;
}
