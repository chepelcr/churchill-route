// LOS TRES REFLECTORES QUE BAÑAN EL FARO DESDE EL PIE (`materials.json → punta.faro.base.wash`): la luz sube pegada a la pared, abre con la
// altura y se va apagando hacia el balcón, al que le alumbra la panza. Se le suma a los materiales de siempre (`lampField.js`).
import { Vector3, Vector4 } from "three";
import { DOOR_ANG, FARO, innerR, towerR } from "../../domain/faro.js";
import { WORLD2D as W } from "../../world2d/index.js";
import { nightLevel } from "../../game/daynight.js";

const B = FARO.base, U = B.wash, n = (v) => Number(v).toFixed(4);
const at = { value: new Vector4() }, ink = { value: new Vector3(...U.rgb.map((c) => (c / 255) ** 2.2)) };
export const faroWash = {
  uniforms: { faroAt: at, faroInk: ink },
  update() { const f = W.landmarkById("faro"); at.value.w = f ? nightLevel() * U.k : 0; if (f) at.value.set(f.x / W.PX_PER_M, W.groundZAt(f.x, f.y), f.y / W.PX_PER_M, at.value.w); },
  head: "uniform vec4 faroAt; uniform vec3 faroInk;\n",
  body: `
        if (faroAt.w > 0.0) {
          vec3 q = vLampWorld - faroAt.xyz; float qr = length(q.xz);
          // sólo por fuera de la pared, que se angosta con la altura
          float wallR = mix(${n((innerR(0) + towerR(0)) / 2)}, ${n((innerR(16) + towerR(16)) / 2)}, clamp(q.y / 16.0, 0.0, 1.0));
          if (qr < ${n(B.rM + 1)} && qr > wallR && q.y > 0.2 && q.y < ${n(U.topM)}) {
            float up = q.y / ${n(U.fadeM)}, spread = 0.3 + min(1.0, q.y / 7.0) * 0.9, sum = 0.0;
            vec2 dir = q.xz / qr;
            ${B.spotsDeg.map((d) => `sum += exp(-(1.0 - dot(dir, vec2(${n(Math.cos(DOOR_ANG + d * Math.PI / 180))}, ${n(Math.sin(DOOR_ANG + d * Math.PI / 180))}))) / (spread * spread));`).join("\n            ")}
            reflectedLight.indirectDiffuse += response * faroInk * faroAt.w * sum / (1.0 + up * up) * smoothstep(0.2, 1.1, q.y);
          }
        }`,
};
