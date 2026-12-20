// LOS GATOS Y LOS PERROS, EN VÓXELES — cajas del aparejo, como el tráfico.
//
// Eran una calcomanía plana (`actors.json → animal`, formas `animalCat`/`animalDog`) que en el mundo 3D se quedaba
// pegada al suelo. Ahora son cuerpos: lomo, cabeza, hocico, orejas, cuatro patas que se mueven al paso y una cola que
// se mece, en METROS de verdad agrandados (`animal.view3d.scaleK`: en planta al tamaño de la calcomanía de antes, en altura como la gente), con el pelaje de su
// semilla. Por el aparejo (`rig3d.makeRig`) salen iguales en el lienzo y en la escena 3D; en el mundo mixto van en 3D
// (`claimed3d("animals")`) y su sombra la pinta el lienzo, como la de los carros.
import ACTORS from "../../assets/actors.json" with { type: "json" };
import { state } from "../../game/state.js";
import { PX_PER_M } from "../../domain/units.js";
import { ctx } from "./gfx.js";
import { sunShadow } from "./shadows.js";
import { fillRigShadow, makeRig } from "./rig3d.js";
import { claimed3d } from "../sink3d.js";

const P = ACTORS.actors.animal.view3d, V3D = ACTORS.vehicle3d;

/** El pelaje de un animal: el mismo toda su vida, por su semilla. */
function coatOf(an, kind) {
  if (an._coat) return an._coat;
  const coats = P[kind].coats, seed = an.seed ?? (an.seed = Math.floor(Math.abs(Math.sin(an.x * 0.137 + an.y * 0.071)) * 1e6));
  return (an._coat = coats[seed % coats.length]);
}

/** Arma el animal en el aparejo `R`, en metros (`[kh, kv]` = su escala en planta y en altura). `step` es la fase de la marcha, 0 si está quieto. */
function build(R, kind, coat, [kh, kv], step, sway) {
  const S = P[kind], box = (u, v, z0, z1, len, w, ink) => R.box(u * kh, v * kh, z0 * kv, z1 * kv, len * kh, w * kh, ink);
  const L = S.legs;
  // las patas, en diagonal como al trotar: delantera izquierda con trasera derecha
  for (const [su, sv] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    const swing = step * (su * sv > 0 ? 1 : -1) * P.strideM;
    box(su * L.uM + swing, sv * L.vM, L.z[0], L.z[1], L.sizeM, L.sizeM, coat.dark);
  }
  const B = S.body;
  box(B.u, 0, B.z[0], B.z[1], B.lenM, B.wM, { top: coat.base, side: coat.base });
  // la panza más clara asoma abajo, y la mancha sobre el lomo
  box(B.u, 0, B.z[0] - 0.01, B.z[0] + 0.03, B.lenM * 0.8, B.wM * 0.9, coat.light);
  if (coat.patch) box(B.u - B.lenM * 0.15, B.wM * 0.12, B.z[1] - 0.005, B.z[1] + 0.01, B.lenM * 0.35, B.wM * 0.6, coat.patch);
  for (const [i, T] of S.tail.entries()) box(T.u, (i + 1) * sway, T.z[0], T.z[1], T.lenM, T.wM, coat.dark);
  const H = S.head;
  box(H.u, 0, H.z[0], H.z[1], H.lenM, H.wM, { top: coat.base, side: coat.base });
  const N = S.snout;
  box(N.u, 0, N.z[0], N.z[1], N.lenM, N.wM, coat.light);
  box(N.u + N.lenM / 2, 0, N.z[1] - 0.025, N.z[1], 0.012, N.wM * 0.45, P.nose);
  const E = S.ears;
  for (const s of [-1, 1]) box(E.u, s * E.vM, E.z[0], E.z[1], E.sizeM, E.sizeM, coat.dark);
  const Y = S.eyesAt;
  for (const s of [-1, 1]) box(Y.u, s * Y.vM, Y.z[0], Y.z[1], 0.012, 0.025, P.eyes);
}

/** Un gato o un perro de la calle, de pie o caminando hacia `an.ang`. */
export function drawPet(an, t) {
  claimed3d("animals", () => {
    const kind = an.cat ? "cat" : "dog", coat = coatOf(an, kind), k = P.scaleK[kind];
    // la marcha sigue la distancia (`spawns.js → updateAnimals`: `ph` cuenta pasos) y se apaga al frenar
    const walking = (an.v || 0) > 0.05;
    const step = walking ? Math.sin((an.ph ?? 0) * Math.PI) * Math.min(1, (an.v || 0) / (0.5 * PX_PER_M)) : 0;
    const sway = Math.sin((t || 0) * 3 + (an.ph ?? 0)) * P.tailSwayM;
    const topM = P[kind].ears.z[1] * k[1];
    fillRigShadow(ctx, sunShadow(1).alpha * V3D.shadowAlpha, V3D.shade.shadow, (mode) => {
      const R = makeRig(ctx, an.x, an.y, an.ang || 0, PX_PER_M, state.cam, mode, V3D.shade, topM);
      build(R, kind, coat, k, step, sway); R.flush(); return R;
    });
    const R = makeRig(ctx, an.x, an.y, an.ang || 0, PX_PER_M, state.cam, "cam", V3D.shade, topM);
    build(R, kind, coat, k, step, sway);
    R.flush();
  });
}
