// EL TECHO DE PALMA de las estaciones de la feria (la montaña rusa, la Tuca Loca): dos aguas en hileras de paja, cada hilera un
// poco disparada sobre la de abajo, y la cumbrera. `u`/`v`: lo que tapa; `z` el alto de los horcones y `riseM` lo que sube.
import { rnd } from "../../domain/isle.js";
import { isMesh, mix } from "./isleFlora.js";

export function thatchRoof(R, { u: [u0, u1], v: [v0, back], z, riseM, rows: L, inks }) {
  const ridge = (v0 + back) / 2;
  for (const e of [-1, 1]) for (let l = 0; l < L; l++) {
    const eave = e < 0 ? v0 - 0.8 : back + 0.8, a = [mix(eave, ridge, l / L), z - 0.5 + riseM * l / L], b = [mix(eave, ridge, (l + 1.12) / L), z - 0.5 + riseM * (l + 0.98) / L], o = 0.12, m = isMesh(R) ? 12 : 4;
    for (let i = 0; i < m; i++) { const p = mix(u0 - 0.9, u1 + 0.9, i / m), q = mix(u0 - 0.9, u1 + 0.9, (i + 1) / m), j = (rnd(i, l) - 0.5) * 0.12; R.poly([[p, a[0], a[1] + o + j], [q, a[0], a[1] + o + j], [q, b[0], b[1] + o], [p, b[0], b[1] + o]], inks[(i + l) % 3]); }
  }
  R.line([[u0 - 1, ridge, z - 0.4 + riseM], [u1 + 1, ridge, z - 0.4 + riseM]], 0.34, inks[3]);
}
