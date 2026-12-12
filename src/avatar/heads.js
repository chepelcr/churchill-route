// Una sola cabeza para el NPC, el pesebre y el busto. Las máscaras de Tsuru
// deciden la silueta y voxel.round da la resolución, el recorte y las normales.
import AVATARS from "../assets/avatars.json" with { type: "json" };
import { greedy } from "./mesh.js";

export function headProfile(cast, look) {
  return {
    skin: look.skin, facial_hair: cast.facial || "none",
    hair: { style: cast.hair || "short", color: look.hair },
  };
}

/** Separa del cuerpo grueso las piezas de la cabeza y las talla a resolución fina. */
export function carveHead({ groups, gbox, keep = null, shared = null, owner, bone, at, faceColor, P, W, H, floor, headBone }) {
  const cx0 = W / 2, cy0 = W / 2;
  const RD = AVATARS.voxel.round, S2 = RD.scale, fine = new Set(RD.fine);
  const isFine = groups.map((G) => fine.has(G.id));
  let fx0 = W, fx1 = -1, fy0 = W, fy1 = -1, fr0 = H, fr1 = -1;
  for (let r = 0; r < H; r++) for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
    const i = at(x, y, r), g = owner[i];
    if (g < 0 || !isFine[g]) continue;
    bone[i] = -1; // la rejilla gruesa ya no la dibuja
    if (x < fx0) fx0 = x; if (x > fx1) fx1 = x;
    if (y < fy0) fy0 = y; if (y > fy1) fy1 = y;
    if (r < fr0) fr0 = r; if (r > fr1) fr1 = r;
  }
  if (fx1 < 0) return null;
  const FW = (fx1 - fx0 + 1) * S2, FD = (fy1 - fy0 + 1) * S2, FH = (fr1 - fr0 + 1) * S2;
  const fat = (x, y, r) => (r * FD + y) * FW + x;
  const fowner = new Int16Array(FW * FD * FH).fill(-1), fbone = new Int8Array(FW * FD * FH).fill(-1);
  // la forma de cada grupo: centro y medio largo de su caja gruesa, en celdas gruesas
  const shapeOf = groups.map((G, g) => {
    const spec = RD.shape[G.id], bx = gbox[g];
    if (!spec || bx[1] < 0) return null;
    return { n: spec.exp, slack: spec.slack, c: [(bx[0] + bx[1] + 1) / 2, (bx[2] + bx[3] + 1) / 2, (bx[4] + bx[5] + 1) / 2],
      h: [(bx[1] - bx[0] + 1) / 2, (bx[3] - bx[2] + 1) / 2, (bx[5] - bx[4] + 1) / 2] };
  });
  const inside = (sh, x, y, r) => {
    const u = Math.abs((x - sh.c[0]) / sh.h[0]), v = Math.abs((y - sh.c[1]) / sh.h[1]), w = Math.abs((r - sh.c[2]) / sh.h[2]);
    return u ** sh.n + v ** sh.n + w ** sh.n <= sh.slack;
  };
  const againstOther = (g, x, y, r) => {
    if (groups[g].id !== "head") return false; // sólo el cráneo: el pelo se redondea como siempre
    for (const [dx, dy, dr] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) {
      const qx = x + dx, qy = y + dy, qr = r + dr;
      if (qx < 0 || qy < 0 || qr < 0 || qx >= W || qy >= W || qr >= H) continue;
      const o = owner[at(qx, qy, qr)];
      // con la misma forma (`shared`: el pelo pegado) la unión no queda afuera: se redondean juntos
      if (o >= 0 && o !== g && !(shared?.has(g) && shared.has(o)) && (isFine[o] || groups[o].id === "neck")) return true;
    }
    return false;
  };
  for (let R = 0; R < FH; R++) for (let Y = 0; Y < FD; Y++) for (let X = 0; X < FW; X++) {
    const px = fx0 + Math.floor(X / S2), py = fy0 + Math.floor(Y / S2), pr = fr0 + Math.floor(R / S2);
    const g = owner[at(px, py, pr)];
    if (g < 0 || !isFine[g]) continue;
    const sh = shapeOf[g];
    // la forma redondea lo que queda a la vista; contra el pelo (la mejilla) o el cuello (la barbilla) no: ahí abría
    // huequitos y la cabeza no se unía al cuello. Contra la espalda sí, y la nuca sigue redonda
    if (sh && !inside(sh, fx0 + (X + 0.5) / S2, fy0 + (Y + 0.5) / S2, fr0 + (R + 0.5) / S2) && !againstOther(g, px, py, pr) && !keep?.has(at(px, py, pr))) continue;
    const i = fat(X, Y, R);
    fowner[i] = g;
    fbone[i] = headBone;
  }
  const toCoarse = (X, Y, R) => [fx0 + X / S2, fy0 + Y / S2, fr0 + R / S2];
  const fineColor = (g, X, Y, R, dir) => faceColor(g, fx0 + Math.floor(X / S2), fy0 + Math.floor(Y / S2), fr0 + Math.floor(R / S2), dir);
  const fineMesh = greedy(fowner, fbone, [FW, FD, FH], 0, fat, fineColor, (X, Y, R) => P(...toCoarse(X, Y, R)), true);
  // LA LUZ DE UNA FORMA REDONDA: la normal de cada vértice se lleva hacia la de la superelipsoide de su grupo
  const smooth = new Set(RD.smooth.groups), k = RD.smooth.k;
  const pos = fineMesh.positions, nrm = fineMesh.normals, grp = fineMesh.groups;
  for (let v = 0; v < grp.length; v++) {
    const sh = shapeOf[grp[v]];
    if (!sh || !smooth.has(groups[grp[v]].id)) continue;
    // del marco del avatar a la rejilla gruesa: x = cx0 - Z, y = X + cy0, r = floor - Y
    const gx = cx0 - pos[v * 3 + 2], gy = pos[v * 3] + cy0, gr = floor - pos[v * 3 + 1];
    const d = (q, c, h) => { const u = (q - c) / h; return sh.n * Math.abs(u) ** (sh.n - 1) * Math.sign(u) / h; };
    const ax = d(gx, sh.c[0], sh.h[0]), ay = d(gy, sh.c[1], sh.h[1]), ar = d(gr, sh.c[2], sh.h[2]);
    // la normal en el marco del avatar: (y, -fila, -x)
    let nx = ay, ny = -ar, nz = -ax;
    const l = Math.hypot(nx, ny, nz);
    if (l < 1e-6) continue;
    nx = nrm[v * 3] * (1 - k) + nx / l * k; ny = nrm[v * 3 + 1] * (1 - k) + ny / l * k; nz = nrm[v * 3 + 2] * (1 - k) + nz / l * k;
    const m = Math.hypot(nx, ny, nz) || 1;
    nrm[v * 3] = nx / m; nrm[v * 3 + 1] = ny / m; nrm[v * 3 + 2] = nz / m;
  }
  return fineMesh;
}
