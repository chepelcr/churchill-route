// LOS PARLANTES DE LA FERIA: una torre en cada esquina del tablado y una caja colgada en cada poste que le toca. Son las cajas de
// la tarima (`djStage.js → cabinet`, `feriaAssets.json → dj.view3d.speakers`) y suenan con ella, así que laten a su compás. Dónde va
// cada uno, `materials.json → feria.speakers` → `domain/feriaPosts.js → speakersOf`.
import MATERIALS from "../../assets/materials.json" with { type: "json" };
import ASSETS from "./feriaAssets.json" with { type: "json" };
import { PX_PER_M } from "../../domain/units.js";
import { speakersOf } from "../../domain/feriaPosts.js";
import { stageBeat } from "../../game/stageMusic.js";
import { state } from "../../game/state.js";
import { WORLD2D as W } from "../../world2d/index.js";
import { ctx } from "./gfx.js";
import { queueBodyLike } from "./bodies.js";
import { cabinet, lineArray, truss } from "./djStage.js";
import { hungSpeaker } from "./hungSpeaker.js";
import { makeRig, fillRigShadow } from "./rig3d.js";
import { piece } from "./rigPiece.js";

const DJ = ASSETS.dj.view3d, B = DJ.speakers, I = DJ.inks, { hung: HUNG, corners: CORNER } = MATERIALS.feria.speakers, SHADE = ASSETS.$view3d.shade;
const STILL = { p: [0, 0, 0], f: [1, 0, 0], up: [0, 0, 1], s: [0, 1, 0] }, TILT = HUNG.tiltDeg * Math.PI / 180, MAST = [-CORNER.mastBackM, CORNER.mastM];
const BOX = { ...HUNG, case: I.speaker, trim: I.steel, cone: I.cone, dust: I.dustCap };

// la torre: los bajos en el piso y el medio encima, mirando a +v; a su espalda el mástil, con su arreglo colgado por encima de los techos
function tower(R, pump, part) {
  R.at(B.subM[2], () => cabinet(R, 0, 0, 0, B.subM, B.subMouths, I, pump, part));
  R.at(B.subM[2] + B.midM[2], () => cabinet(R, 0, -0.1, B.subM[2], B.midM, B.midMouths, I, pump, part));
  if (!part.still) return;
  const [v, z] = MAST, out = B.arrayM[1] * 0.4;
  R.at(0.1, () => R.box(0, v, 0, 0.1, 1.3, 1.3, I.steel));
  R.at(z * 0.5, () => truss(R, [0, v, 0], [0, v, z], DJ.truss, I.truss));
  R.at(z, () => R.line([[0, v - 0.3, z], [0, out, z], [0, out, z - 0.35]], 0.14, I.steel));
  lineArray(R, [0, out, z - 0.35], CORNER.arrayN, B, I);
}
const WHOLE = { still: true, live: true }, QUIET = { still: true }, CONES = { live: true };

/** Los que se ven. En 3D cada modelo se arma una vez y se repite; los conos laten aparte. */
export function drawFeriaSpeakers(view) {
  const pump = 0.5 + 0.5 * Math.sin(stageBeat().beats * Math.PI * 2);
  for (const b of speakersOf(W.FERIA?.[0])) {
    if (b.x < view.x0 - 60 || b.x > view.x1 + 60 || b.y < view.y0 - 60 || b.y > view.y1 + 60) continue;
    const top = b.corner ? CORNER.mastM : HUNG.upM + HUNG.sizeM[2] / 2, rig = (mode) => makeRig(ctx, b.x, b.y, b.ang - Math.PI / 2, PX_PER_M, state.cam, mode, SHADE, top);
    if (b.corner) fillRigShadow(ctx, (m) => { const R = rig(m); tower(R, pump, WHOLE); R.flush(); return R; }, { at: [b.x, b.y], still: { key: `parlante:${b.x}:${b.y}`, topM: top } });
    queueBodyLike({ x: b.x, y: b.y, paint: () => {
      const R = rig("cam");
      if (!b.corner) piece(R, "parlante:colgado", STILL, (R) => R.at(HUNG.upM, () => hungSpeaker(R, BOX, [0, HUNG.armM + HUNG.sizeM[1] / 2, HUNG.upM], [0, 1], TILT, [0, 0, HUNG.upM + 0.1])));
      else if (R.part) { piece(R, "parlante:torre", STILL, (R) => tower(R, 0, QUIET)); tower(R, pump, CONES); } else tower(R, pump, WHOLE);
      R.flush();
    } });
  }
}
