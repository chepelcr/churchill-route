// EL DIBUJITO DEL FAROL Y DE SU SELLO: el farol de frente, armado con las mismas piezas que el 3D y el del paseo
// —los pisos del regalo de su rey (`villaLights.js → GIFT_LEVELS`), el sello al centro de su cara (`SEAL_Y`) con su
// herraje, su esmalte y su luz, la argolla arriba—, en las tintas del rey. Lo usan las opciones del taller y los
// cuadritos del garaje: el 3D grande queda a la izquierda, como en la tienda.
import React, { useEffect, useRef } from "react";
import { lanternDesign, sealPoints, GIFT_LEVELS, SEAL_Y, SEAL_R } from "../domain/villaLights.js";

const shade = (hex, k) => {
  const n = parseInt(hex.slice(1, 7), 16);
  const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.max(0, Math.min(255, Math.round(v * k))));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
};
const HALF_W = 3;            // medio ancho del regalo de frente (`TUNING.costumes.gift.sizeCells` del paquete[2] / 2)
const TOP = 2.85, BOTTOM = -2.2, RING = 1.7;

/** Una estrella de `points` puntas (4 = rombo) de radio `r` en (x, y), en el lienzo `g`. */
function star(g, x, y, r, points, fill) {
  const n = points === 4 ? 4 : points * 2;
  g.beginPath();
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2, rr = n > 4 && i % 2 ? r * 0.42 : r;
    const px = x + rr * Math.sin(a), py = y - rr * Math.cos(a);
    if (i) g.lineTo(px, py); else g.moveTo(px, py);
  }
  g.closePath();
  g.fillStyle = fill;
  g.fill();
}

/** EL SELLO: herraje de `points` puntas, esmalte en rombo y la luz al centro, con su resplandor. */
function paintSeal(g, d, x, y, r) {
  const halo = g.createRadialGradient(x, y, 0, x, y, r * 1.6);
  halo.addColorStop(0, d.glow);
  halo.addColorStop(1, "rgba(255,255,255,0)");
  g.globalAlpha = 0.55 * d.power;
  g.fillStyle = halo;
  g.fillRect(x - r * 1.6, y - r * 1.6, r * 3.2, r * 3.2);
  g.globalAlpha = 1;
  const points = sealPoints(d.motif);
  star(g, x, y, r, points, d.trim);
  star(g, x, y, r * 0.65, 4, d.enamel);
  star(g, x, y, r * 0.36, points === 6 ? 4 : 6, d.glow);
}

/** EL FAROL de frente en `g`, dentro de un cuadro de `w`×`h` px. */
export function paintLanternSprite(g, kit, w, h) {
  const d = lanternDesign(kit), levels = GIFT_LEVELS[d.shape];
  const ink = { body: d.color, metal: d.trim, dark: d.accent };
  const k = Math.min((w * 0.86) / (HALF_W * 2), (h * 0.9) / (TOP + RING - BOTTOM));
  const cx = w / 2, base = h / 2 + ((TOP + RING + BOTTOM) / 2) * k;   // la fila del centro del regalo
  const X = (u) => cx + u * k, Y = (v) => base - v * k;
  // la argolla y su poste
  const top = d.shape === "chest" ? levels.at(-1)[0] : levels.at(-1)[0];
  g.strokeStyle = d.trim; g.lineCap = "round";
  g.lineWidth = Math.max(1.5, 0.32 * k);
  g.beginPath(); g.moveTo(X(0), Y(top)); g.lineTo(X(0), Y(top + 0.55)); g.stroke();
  g.lineWidth = Math.max(1.5, 0.26 * k);
  g.beginPath(); g.arc(X(0), Y(top + 1.1), 0.5 * k, 0, Math.PI * 2); g.stroke();
  // los pisos: cada tramo un trapecio, partido en tres caras (luz a la izquierda, sombra a la derecha) como de frente
  // se ve un regalo facetado; el cofre, en dos (el frente y el costado)
  const facets = d.shape === "chest" ? [[-1, 0.62, 1.04], [0.62, 1, 0.78]] : [[-1, -0.45, 1.1], [-0.45, 0.45, 0.97], [0.45, 1, 0.76]];
  for (let i = 0; i + 1 < levels.length; i++) {
    const [y0, k0, tint] = levels[i], [y1, k1] = levels[i + 1];
    for (const [a, b, light] of facets) {
      g.beginPath();
      g.moveTo(X(a * k0 * HALF_W), Y(y0)); g.lineTo(X(b * k0 * HALF_W), Y(y0));
      g.lineTo(X(b * k1 * HALF_W), Y(y1)); g.lineTo(X(a * k1 * HALF_W), Y(y1));
      g.closePath();
      g.fillStyle = shade(ink[tint], light);
      g.fill();
    }
  }
  // el canto de arriba, un poco más claro
  const [yt, kt, tt] = levels.at(-1);
  g.fillStyle = shade(ink[tt], 1.18);
  g.fillRect(X(-kt * HALF_W), Y(yt) - Math.max(1, 0.12 * k), kt * HALF_W * 2 * k, Math.max(1, 0.12 * k));
  paintSeal(g, d, X(0), Y(SEAL_Y[d.shape]), SEAL_R[d.shape] * k);
}

/** UN LIENZO CON EL DIBUJITO: el farol entero (`kind` "lantern") o sólo su sello ("seal"). */
export default function LanternSprite({ kit, size = 64, kind = "lantern" }) {
  const ref = useRef(null);
  const key = JSON.stringify(lanternDesign(kit));
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    c.width = size * dpr; c.height = size * dpr;
    const g = c.getContext("2d");
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, size, size);
    if (kind === "seal") {
      const d = lanternDesign(kit);
      g.fillStyle = d.color;
      g.beginPath(); g.roundRect(size * 0.08, size * 0.08, size * 0.84, size * 0.84, size * 0.16); g.fill();
      paintSeal(g, d, size / 2, size / 2, size * 0.36);
    } else paintLanternSprite(g, kit, size, size);
  }, [key, size, kind]); // eslint-disable-line react-hooks/exhaustive-deps
  return <canvas ref={ref} className="lantern-sprite" style={{ width: size, height: size }} aria-hidden="true" />;
}
