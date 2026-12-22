// LA FLECHA DEL PENAL — pintada en el césped detrás de quien tira, no en la pantalla: la tapa quien esté parado encima y
// se acuesta con la cancha. Sin tocar nada baja del jugador y se desvanece, una y otra vez: ésa es la instrucción.
// Jalando, es el jalón: sale de los pies hasta el dedo, y pasada la raya cambia de color y tiembla. Medidas y tintas,
// `content/football.json → penalties.pull.arrow`.
import { BufferAttribute, BufferGeometry, Color, DoubleSide, Mesh, MeshBasicMaterial } from "three";
import FOOTBALL from "../../content/football.json";

const P = FOOTBALL.penalties, A = P.pull.arrow, STEPS = 14, MAX = (STEPS * 6 + 6) * 2;
const INK = Object.fromEntries(Object.entries(A.inks).map(([k, v]) => [k, new Color(v)]));
const ease = (k) => 1 - (1 - k) ** 2, clamp = (v) => Math.max(0, Math.min(1, v));

export function createPullArrow(group) {
  const geo = new BufferGeometry(), pos = new BufferAttribute(new Float32Array(MAX * 3), 3), col = new BufferAttribute(new Float32Array(MAX * 4), 4);
  geo.setAttribute("position", pos); geo.setAttribute("color", col);
  const mesh = new Mesh(geo, new MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: DoubleSide, toneMapped: false,
    polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
  mesh.name = "flecha del penal"; mesh.frustumCulled = false; mesh.visible = false; mesh.renderOrder = 1;
  group.add(mesh);
  let n = 0;
  return {
    hide() { mesh.visible = false; },
    /** `x, z`: los pies (metros), `h` el piso; `back`: hacia dónde es «para atrás»; `side`: su derecha; `power` 0…1 y `angle`
     *  hacia dónde se jala (`rest`, derecho para abajo); `t` segundos. */
    draw({ x, z, h, back, side, power, angle, rest = 0, t }) {
      const R = P.pull.radiusM, pulling = power > 0, wild = power > P.overPower, [headL, headW] = A.headM;
      let tip, alpha, a = angle;
      if (pulling) {
        tip = Math.max(power * R, A.fromM + headL); alpha = power < P.pull.minPower ? 0.5 : 1;
        if (wild) a += Math.sin(t * 46) * A.shakeDeg * Math.PI / 180;
      } else {
        const k = (t / A.cycleS) % 1;
        tip = A.fromM + headL + (R - A.fromM - headL) * ease(clamp(k / 0.8)); alpha = clamp(k / 0.15) * clamp((1 - k) / 0.4); a = rest;
      }
      const ink = wild ? INK.wild : pulling ? INK.pull : INK.idle, c = Math.cos(a), s = Math.sin(a);
      n = 0;
      const put = (u, v, color, o) => {
        const b = u * c - v * s, w = u * s + v * c;
        pos.setXYZ(n, x + back[0] * b + side[0] * w, h, z + back[1] * b + side[1] * w); col.setXYZW(n++, color.r, color.g, color.b, o);
      };
      // el cuerpo se angosta y se desvanece hacia los pies; la punta va entera. Primero su borde, después la tinta
      const shape = (grow, color, strength) => {
        const neck = tip - headL * 0.72, w = (k) => A.widthM / 2 * (0.45 + 0.55 * k) + grow, o = (k) => alpha * strength * clamp(k * 1.6);
        for (let i = 0; i < STEPS; i++) {
          const p = i / STEPS, q = (i + 1) / STEPS, u0 = A.fromM + (neck - A.fromM) * p, u1 = A.fromM + (neck - A.fromM) * q;
          put(u0, -w(p), color, o(p)); put(u1, -w(q), color, o(q)); put(u1, w(q), color, o(q));
          put(u0, -w(p), color, o(p)); put(u1, w(q), color, o(q)); put(u0, w(p), color, o(p));
        }
        const g = grow * 1.7, on = alpha * strength;
        for (const e of [-1, 1]) { put(neck, 0, color, on); put(tip - headL - grow, e * (headW / 2 + g), color, on); put(tip + g, 0, color, on); }
      };
      shape(A.edgeM, INK.edge, 0.55); shape(0, ink, 1);
      geo.setDrawRange(0, n); pos.needsUpdate = col.needsUpdate = true; mesh.visible = alpha > 0;
    },
  };
}
