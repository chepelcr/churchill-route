// LA FLECHA DEL PENAL — pintada en el césped detrás de quien tira, no en la pantalla: la tapa quien esté parado encima y
// se acuesta con la cancha. Es PIXEL ART, como la gente del juego: cuadritos con su contorno oscuro, su brillo de un lado y
// su sombra del otro. Sin tocar nada baja del jugador y se desvanece, una y otra vez: ésa es la instrucción. Jalando, es
// el jalón: sale de los pies hasta el dedo, y pasada la raya cambia de color y tiembla. Medidas y tintas,
// `content/football.json → penalties.pull.arrow`.
import { BufferAttribute, BufferGeometry, Color, DoubleSide, Mesh, MeshBasicMaterial } from "three";
import FOOTBALL from "../../content/football.json" with { type: "json" };
import { arrowCells } from "../../game/pullArrowCells.js";

const P = FOOTBALL.penalties, A = P.pull.arrow, C = A.cellM, MAX = Math.ceil(P.pull.radiusM * 1.3 / C + 4) * (A.headCells + 2) * 6;
const ink = (v) => new Color(v), INK = { edge: ink(A.inks.edge) };
for (const k of ["idle", "pull", "wild"]) INK[k] = A.inks[k].map(ink);
const ease = (k) => 1 - (1 - k) ** 2, clamp = (v) => Math.max(0, Math.min(1, v));

export function createPullArrow(group) {
  const geo = new BufferGeometry(), pos = new BufferAttribute(new Float32Array(MAX * 3), 3), col = new BufferAttribute(new Float32Array(MAX * 4), 4);
  geo.setAttribute("position", pos); geo.setAttribute("color", col);
  const mesh = new Mesh(geo, new MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: DoubleSide, toneMapped: false,
    polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
  mesh.name = "flecha del penal"; mesh.frustumCulled = false; mesh.visible = false; mesh.renderOrder = 1;
  group.add(mesh);
  return {
    hide() { mesh.visible = false; },
    /** `x, z`: los pies (metros), `h` el piso; `back`: hacia dónde es «para atrás»; `side`: su derecha; `power` 0…1 y `angle`
     *  hacia dónde se jala (`rest`, derecho para abajo); `t` segundos. */
    draw({ x, z, h, back, side, power, angle, rest = 0, t }) {
      const R = P.pull.radiusM, pulling = power > 0, wild = power > P.overPower, headM = Math.ceil(A.headCells / 2) * C, least = A.fromM + headM + C;
      let tip, alpha, a = angle;
      if (pulling) {
        tip = Math.max(power * R, least); alpha = power < P.pull.minPower ? 0.5 : 1;
        if (wild) a += Math.sin(t * 46) * A.shakeDeg * Math.PI / 180;
      } else {
        const k = (t / A.cycleS) % 1;
        // se desvanece a pasos, como un sprite
        tip = least + (R - least) * ease(clamp(k / 0.8)); alpha = Math.round(clamp(k / 0.15) * clamp((1 - k) / 0.4) * 5) / 5; a = rest;
      }
      const inks = wild ? INK.wild : pulling ? INK.pull : INK.idle, c = Math.cos(a), s = Math.sin(a), rows = Math.round((tip - A.fromM) / C);
      let n = 0;
      const put = (u, v, color, o) => {
        const b = u * c - v * s, w = u * s + v * c;
        pos.setXYZ(n, x + back[0] * b + side[0] * w, h, z + back[1] * b + side[1] * w); col.setXYZW(n++, color.r, color.g, color.b, o);
      };
      for (const [row, i, tone, k] of arrowCells(A, rows, Math.floor(t * 9))) {
        if (n + 6 > MAX) break;
        const u0 = A.fromM + row * C, v0 = (i - 0.5) * C, u1 = u0 + C, v1 = v0 + C, color = tone < 0 ? INK.edge : inks[tone], o = alpha * k;
        put(u0, v0, color, o); put(u1, v0, color, o); put(u1, v1, color, o); put(u0, v0, color, o); put(u1, v1, color, o); put(u0, v1, color, o);
      }
      geo.setDrawRange(0, n); pos.needsUpdate = col.needsUpdate = true; mesh.visible = alpha > 0 && n > 0;
    },
  };
}
