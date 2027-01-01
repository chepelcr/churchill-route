// El mismo mecanismo se adapta al ancho de cada escalera.
import { turned } from "../../game/feriaMotion.js";
import MATERIALS from "../../assets/materials.json" with { type: "json" };
import { piece } from "./rigPiece.js";

const { metal: METAL, brass: BRASS, amber: AMBER, jade: JADE, trunk, housing, planks } = MATERIALS.stairLifts;

export function rail(R, L) {
  const { guide } = L.deck;
  const n = Math.ceil(L.turn / 0.1), light = L.secret ? AMBER : JADE;
  const points = Array.from({ length: n + 1 }, (_, i) => L.point(i / n, guide));
  for (const h of [0.23, 0.68]) {
    const path = points.map(([x, y, z]) => [x, y, z + h]);
    R.line(path, 0.09, h > 0.5 ? BRASS : METAL);
  }
  // Abrazaderas ancladas al tronco. En el pasaje la guía se revela
  // con la veta de oro al activar la losa.
  if (L.secret) R.line([L.at.concat(L.bottom[2]), L.at.concat(L.top[2])], 0.62, trunk);
  for (let i = 0; i <= n; i += 5) {
    const [x, y, z] = points[i];
    R.line([[...L.at, z + 0.23], [x, y, z + 0.23], [x, y, z + 0.7]], 0.1, METAL);
    if (i % 15 === 0) R.glow([x, y, z + 0.75], 0.07, light);
  }
  if (L.secret) return;
  for (const k of [0, 1]) {
    const [x, y, z] = L.point(k, guide), a = L.from + L.turn * k;
    const at = (u, v, h) => [x + u * Math.cos(a) - v * Math.sin(a), y + u * Math.sin(a) + v * Math.cos(a), z + h];
    R.line([at(0, 0, 0), at(0, 0, 1.28)], 0.13, METAL);
    R.box(x, y, z + 0.97, z + 1.42, 0.16, 0.41, housing, a);
    R.glowLine([at(0.09, -0.13, 1.12 + k * 0.15), at(0.09, 0, 1.27 - k * 0.15), at(0.09, 0.13, 1.12 + k * 0.15)], 0.05, JADE);
  }
}

// Marco radial. El lado interior lleva el motor y sus dos rodillos.
function platform(R, L, closed) {
  const { radius, halfWidth: w, halfLength: l, guide } = L.deck;
  const light = L.secret ? AMBER : JADE;
  R.box(0, 0, -0.1, 0, w * 2, l * 2, METAL);
  for (let i = 0; i < 8; i++) R.box(0, (i - 3.5) * l / 4, 0, 0.012, w * 2 - 0.08, l / 4 - 0.01, i % 2 ? planks[0] : planks[1]);
  R.box(-w, 0, -0.06, 0.92, 0.13, 0.62, METAL);
  for (const z of [0.23, 0.68]) {
    R.line([[-w, 0, z], [guide - radius, 0, z]], 0.12, METAL);
    R.ball([guide - radius, 0, z], 0.105, BRASS, 8);
  }
  if (!closed) return;
  for (const side of [-1, 1]) {
    const x = w * side;
    R.line([[x, -l, 0], [x, -l, 0.12], [x, l, 0.12], [x, l, 0]], 0.06, BRASS);
    R.line([[x, -0.66, 0], [x, -0.66, 0.93], [x, 0.66, 0.93], [x, 0.66, 0]], 0.065, METAL);
    R.glowLine([[x, -0.65, 0.94], [x, 0.65, 0.94]], 0.035, light);
  }
}

export function liftDeck(R, L, k, focus) {
  // Abrir los laterales antes de girar para salir. El motor queda siempre
  // del lado del eje, donde no estorba el acceso desde el descanso.
  const closed = focus > 0.96;
  piece(R, `salvaescaleras:${L.hall}:${closed}`, turned(L.from + L.turn * k, L.point(k)), (Q) => platform(Q, L, closed));
}
