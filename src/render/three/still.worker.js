// LO QUIETO DE LA ISLA, ARMADO FUERA DEL CUADRO (`stills.js`): son medio millón de triángulos, segundos de trabajo. Devuelve
// los trozos con sus búferes TRANSFERIDOS; los dibujos de los rótulos, como la lista de trazos que hay que repetir.
import FERIA from "../c2d/feriaAssets.json" with { type: "json" };
import { coaster } from "../c2d/iriria.js";
import { flume } from "../c2d/tuca.js";
import { cableway } from "../c2d/teleferico.js";
import { rideGates } from "../c2d/feriaGates.js";
import { Faces } from "./geometry.js";
import { meshRig } from "./rigMesh.js";

const FORMS = { coaster, flume, cableway };
/** Un lienzo de mentira que apunta lo que le piden. */
function recorder() {
  const log = [];
  return { log, ctx: new Proxy({}, { get: (_, k) => (...a) => { log.push([k, a]); }, set: (_, k, v) => { log.push([k, null, v]); return true; } }) };
}
export function buildStill({ kind, rM, x, y, angle, ppm, z, round }) {
  const V = FERIA[kind].view3d, faces = new Faces(), bulbs = new Faces(), signs = [];
  const onPanel = ({ paint, ...o }) => { const { log, ctx } = recorder(); paint(ctx); signs.push(["panel", { ...o, log }]); };
  const R = meshRig(faces, x, y, angle, ppm, z, null, { emissive: bulbs, onText: (o) => signs.push(["text", o]), onPanel, round });
  FORMS[V.form](R, { rM, t: 0, ph: 0, V, part: "still" }); rideGates(R, V); R.flush();
  return { faces: faces.chunks(), bulbs: bulbs.chunks(), signs };
}
if (typeof self !== "undefined" && typeof window === "undefined") self.onmessage = ({ data }) => {
  try {
    const out = buildStill(data);
    self.postMessage({ key: data.key, out }, [...out.faces, ...out.bulbs].flatMap((c) => [c.positions.buffer, c.normals.buffer, c.colors.buffer]));
  } catch (error) { self.postMessage({ key: data.key, error: String(error?.stack || error) }); }
};
