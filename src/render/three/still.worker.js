// LO QUIETO DE LA ISLA, ARMADO FUERA DEL CUADRO (`stills.js`): son medio millón de triángulos, segundos de trabajo. Devuelve
// los trozos por sector y por nivel (`geometry.js → sectors`) con sus búferes TRANSFERIDOS; los dibujos de los rótulos, como la lista de trazos que hay que repetir.
import FERIA from "../c2d/feriaAssets.json" with { type: "json" };
import { coaster } from "../c2d/iriria.js";
import { flume } from "../c2d/tuca.js";
import { cableway } from "../c2d/teleferico.js";
import { rideGates } from "../c2d/feriaGates.js";
import { Faces, sectors } from "./geometry.js";
import EFFECTS from "../../assets/effects.json" with { type: "json" };
import { meshRig } from "./rigMesh.js";

const LOD = EFFECTS.view3d.stills.lod, FORMS = { coaster, flume, cableway };
/** Un lienzo de mentira que apunta lo que le piden. */
function recorder() {
  const log = [];
  return { log, ctx: new Proxy({}, { get: (_, k) => (...a) => { log.push([k, a]); }, set: (_, k, v) => { log.push([k, null, v]); return true; } }) };
}
export function buildStill({ kind, rM, part = "still", x, y, angle, ppm, z, round }) {
  const V = FERIA[kind].view3d, faces = new Faces(), bulbs = new Faces(), few = new Faces(), lots = new Faces(), signs = [];
  const onPanel = ({ paint, ...o }) => { const { log, ctx } = recorder(); paint(ctx); signs.push(["panel", { ...o, log }]); };
  const R = meshRig(faces, x, y, angle, ppm, z, null, { emissive: bulbs, onText: (o) => signs.push(["text", o]), onPanel, round });
  // de lejos, un bombillo de cada `bulbEvery`, más grande; las tiras y las láminas de luz se aligeran como lo demás
  let i = 0; const { glow, glowLine, glowPoly, skin } = R;
  R.glow = (p, r, ink) => { glow(p, r, ink); if (i++ % LOD.bulbEvery === 0) R.dot(p, r * LOD.bulbK, ink, few); };
  R.glowLine = (pts, w, ink) => { glowLine(pts, w, ink); R.line(pts, w, ink, lots); };
  R.glowPoly = (pts, ink) => { const n = bulbs.n; glowPoly(pts, ink); lots.append(bulbs.from(n)); };
  R.skin = (P, inks, N, lit) => { const n = bulbs.n; skin(P, inks, N, lit); if (lit) lots.append(bulbs.from(n)); };
  FORMS[V.form](R, { rM, t: 0, ph: 0, V, part }); if (part === "still" || part === "rest") rideGates(R, V); R.flush();
  return { sectors: sectors([{ near: faces, lots: faces }, { near: bulbs, lots, few }], LOD), signs };
}
if (typeof self !== "undefined" && typeof window === "undefined") self.onmessage = ({ data }) => {
  try {
    const out = buildStill(data);
    self.postMessage({ key: data.key, out }, out.sectors.flatMap((S) => S.levels.flat(2)).flatMap((c) => [c.positions.buffer, c.normals.buffer, c.colors.buffer]));
  } catch (error) { self.postMessage({ key: data.key, error: String(error?.stack || error) }); }
};
