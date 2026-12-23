// LAS GAVIOTAS, PINTADAS: la guanaguare —blanca, manto gris, puntas negras, pico y patas rojos—, armada con el aparejo como los
// perros y los gatos (`pets.js`), así que es la misma en el lienzo y en 3D. Las alas son dos tramos con bisagra: el de adentro
// bate y el de afuera lo sigue tarde, que es lo que hace que parezca un ave y no una hélice; posada, van recogidas.
// Medidas y tintas: `actors.json → actors.gull.view3d`. El vuelo: `game/gulls.js`.
import ACTORS from "../../assets/actors.json" with { type: "json" };
import { diveMark } from "../../game/gulls.js";
import { state } from "../../game/state.js";
import { frame, inside } from "../../game/feriaMotion.js";
import { PX_PER_M } from "../../domain/units.js";
import { ctx } from "./gfx.js";
import { sunShadow } from "./shadows.js";
import { fillRigShadow, makeRig } from "./rig3d.js";
import { piece } from "./rigPiece.js";
import { claimed3d, sink3d } from "../sink3d.js";

const V = ACTORS.actors.gull.view3d, V3D = ACTORS.vehicle3d, I = V.inks, { cos, sin } = Math;
const RAD = Math.PI / 180;
let K = V.scaleK[0];   // desde arriba, agrandada para que se lea; a pie, entre la gente, casi de su tamaño

function body(R, stand) {
  const box = (u, v, z0, z1, len, w, ink) => R.box(u * K, v * K, z0 * K, z1 * K, len * K, w * K, ink), B = V.body;
  // de la cola al pecho, en tajadas: gorda adelante y afinándose hacia atrás
  for (const [u, len, w, z0, z1, back] of B.slices) box(u, 0, z0, z1, len, w, { top: back ? I.mantle : I.white, side: I.white });
  const [tu, tl, tw, tz] = B.tail; R.poly([[tu, -tw * 0.3, tz], [tu - tl, -tw / 2, tz], [tu - tl, tw / 2, tz], [tu, tw * 0.3, tz]].map((p) => p.map((n) => n * K)), I.white);
  const [hu, hs, hz0, hz1] = B.head; box(hu, 0, hz0, hz1, hs, hs * 0.92, I.white); box(hu - hs * 0.3, 0, hz0 + hs * 0.35, hz1 + 0.002, hs * 0.42, hs * 0.94, I.cap);
  for (const e of [-1, 1]) box(hu + hs * 0.18, e * hs * 0.47, hz0 + hs * 0.5, hz0 + hs * 0.74, hs * 0.2, 0.012, I.eye);
  const [bl, bw] = B.bill, bz = (hz0 + hz1) / 2 - 0.006; box(hu + hs / 2 + bl * 0.32, 0, bz - bw / 2, bz + bw / 2, bl * 0.64, bw, I.bill); box(hu + hs / 2 + bl * 0.8, 0, bz - bw * 0.75, bz + bw * 0.2, bl * 0.36, bw * 0.8, I.billTip);
  if (!stand) { for (const e of [-1, 1]) box(-0.13, e * 0.02, -0.055, -0.035, 0.1, 0.016, I.leg); return; }
  for (const e of [-1, 1]) {
    // el ala recogida: el manto al costado y las puntas negras cruzadas sobre la cola
    box(-0.04, e * 0.066, -0.02, 0.052, 0.24, 0.026, { top: I.mantle, side: I.mantle }); box(-0.21, e * 0.03, 0.02, 0.045, 0.17, 0.024, I.tip);
    box(0, e * 0.03, -V.legM, -0.05, 0.014, 0.014, I.leg); box(0.02, e * 0.03, -V.legM, -V.legM + 0.01, 0.06, 0.04, I.leg);
  }
}
// un tramo del ala, tendido hacia `e`: canto de ataque adelante, más grueso; y la punta negra en el de afuera
function wing(R, e, L, [c0, c1], [x0, x1], tipK) {
  const T = V.wing.thickM, at = (q, k, z) => [((x0 + (x1 - x0) * q) + (0.5 - k) * (c0 + (c1 - c0) * q)) * K, e * L * q * K, z * K];
  const strip = (a, b, top, low) => {
    for (const [z, ink] of [[T / 2, top], [-T / 2, low]]) R.poly([at(a, 0, z), at(b, 0, z), at(b, 1, z * 0.3), at(a, 1, z * 0.3)], ink);
    R.poly([at(a, 0, T / 2), at(b, 0, T / 2), at(b, 0, -T / 2), at(a, 0, -T / 2)], top);
  };
  strip(0, tipK, I.mantle, I.white); if (tipK < 1) strip(tipK, 1, I.tip, I.tip);
}
/** La bisagra de un tramo: levantado `a`, barrido hacia atrás `s`. */
function hingeAt(p, e, a, s) {
  const up = [0, -e * sin(a), cos(a)], w = [0, e * cos(a), sin(a)];
  return frame(p.map((n) => n * K), [cos(s) , w[1] * sin(s), w[2] * sin(s)], up);
}
function build(R, b) {
  const stand = b.fold > 0.75 && b.z < 0.4, p = b.pitch - (b.peck ? 0.7 : 0), c = cos(p), s = sin(p), r = b.bank || 0;
  const f = [c, 0, s], F = frame([0, 0, b.z + (stand ? V.legM : 0.09) * K], f, [-s * cos(r), -sin(r), c * cos(r)]);
  piece(R, `gaviota:${K}:${stand ? "parada" : "cuerpo"}`, F, (R) => R.at(0, () => body(R, stand)), { pixel: "fauna" });
  if (stand) return;
  const W = V.wing, fold = b.fold, beat = sin(b.ph), late = sin(b.ph - W.lagRad), k = b.flap;
  for (const e of [-1, 1]) {
    const a = (W.restDeg[0] + (W.beatDeg[0] * beat) * k) * RAD * (1 - fold * 0.6), a2 = (W.restDeg[1] + (W.beatDeg[1] * late) * k) * RAD * (1 - fold * 0.5);
    const IN = inside(F, hingeAt([0.035, e * 0.045, 0.03], e, a, fold * W.sweepDeg[0] * RAD)), OUT = inside(IN, hingeAt([0, e * W.innerM, 0], e, a2, (W.sweepDeg[2] + fold * W.sweepDeg[1]) * RAD));
    piece(R, `gaviota:${K}:ala:${e}`, IN, (R) => R.at(0.1, () => wing(R, e, W.innerM, W.chordM, [0, 0], 1)), { pixel: "fauna" });
    piece(R, `gaviota:${K}:punta:${e}`, OUT, (R) => R.at(0.1, () => wing(R, e, W.outerM, [W.chordM[1], W.chordM[2]], [0, -0.03], W.tipK)), { pixel: "fauna" });
  }
}
/** Una gaviota donde va (`game/gulls.js`). */
export function drawGull(b) {
  K = V.scaleK[state.parkWalk || state.shootout ? 1 : 0];
  claimed3d("birds", () => {
    if (sink3d()?.ground) return;   // el suelo de cerca se pinta una vez: horneada ahí, quedaría pegada al piso
    const topM = b.z + 1, sh = sunShadow(1).alpha * V3D.shadowAlpha * Math.max(0.25, 1 - b.z / V.shadowGoneM);
    fillRigShadow(ctx, sh, V3D.shade.shadow, (mode) => { const R = makeRig(ctx, b.x, b.y, b.ang, PX_PER_M, state.cam, mode, V3D.shade, topM); build(R, b); R.flush(); return R; });
    const R = makeRig(ctx, b.x, b.y, b.ang, PX_PER_M, state.cam, "cam", V3D.shade, topM); build(R, b); R.flush();
  });
}
/** Dónde va a caer la que se tira: un blanco que se cierra. */
export function drawDiveMark(b) {
  const m = diveMark(b); if (!m) return;
  const M = V.mark, r = (M.rM[0] + (M.rM[1] - M.rM[0]) * m.k) * PX_PER_M;
  ctx.save(); ctx.globalAlpha = Math.min(1, (1 - m.k) * 3) * M.alpha;
  ctx.fillStyle = M.fill; ctx.beginPath(); ctx.arc(m.x, m.y, M.rM[0] * PX_PER_M, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = M.ink; ctx.lineWidth = M.lineM * PX_PER_M; ctx.beginPath(); ctx.arc(m.x, m.y, r, 0, Math.PI * 2); ctx.stroke();
  ctx.restore();
}
