// La misma malla que usan los pies, el mar y las luces de las cuevas.
import FERIA from "../render/c2d/feriaAssets.json" with { type: "json" };
import { isleOf } from "../domain/isle.js";

const G = isleOf(FERIA.iriria.view3d), [u0, v0, u1, v1] = G.box;
for (let v = v0; v <= v1; v++) for (let u = u0; u <= u1; u++) G.height(u, v);
self.postMessage(G.terrain());
