// LOS ARCOS DE ENTRADA EN 3D — el de la feria y el del Muelle de Cruceros, la misma pieza.
//
// Antes eran un dibujo en ALZADO (los postes de pie en la pantalla y el rótulo enderezado contra la
// cámara), que en un mundo con perspectiva se lee como un recorte pegado al piso. Acá son cuerpos sobre
// el aparejo (`rig3d.js`): dos postes y un tablero con su grosor, levantados con la misma cámara que los
// edificios y con su sombra al sol. El LETRERO va pintado sobre la cara del tablero que mira a la
// cámara: se le arma una transformación afín con tres esquinas de esa cara, así que el texto se
// inclina y se acorta con ella. Si quedara de cabeza o en espejo en la pantalla se gira, porque un
// rótulo es para leerse; y cuando la cara se ve de canto (justo debajo de la cámara) no se escribe.
//
// No tiene medidas ni tintas propias: llegan del registro de quien lo llama
// (`materials.json → punta.gate`, `feriaAssets.json → deck.sign`).
import { state } from "../../game/state.js";
import { PX_PER_M } from "../../domain/units.js";
import { makeRig, fillRigShadow } from "./rig3d.js";
import { sunShadow } from "./shadows.js";
import { queueOverLike } from "./bodies.js";
import { ctx } from "./gfx.js";

/**
 * Un arco en (x, y) de mundo, con el tablero a lo largo de `ang` y `wPx` entre postes.
 * `S`: { postHeightM, boardM, overhangM, postM, boardDepthM, fontM, font, shade, shadowAlpha }.
 * `inks`: { post, board, trim, ink }. `lit`: prendido con `S.light` (caja de luz, letras y bombillos).
 */
export function drawGate3d(x, y, ang, wPx, text, S, inks, lit = false) {
  const ppm = PX_PER_M, H = S.postHeightM, B = S.boardM, hw = wPx / ppm / 2, ov = S.overhangM;
  const pw = S.postM, bd = S.boardDepthM, half = hw + ov;
  const form = (R, g) => {
    for (const s of [-1, 1]) R.at(H - B, () => R.box(s * hw, 0, R.C[2] > 1e5 ? -(S.footM || 0) : 0, H - B, pw, pw, inks.post));
    R.at(H, () => {
      R.box(0, 0, H - B, H, 2 * half, bd, inks.board);
      if (lit && !R.shadow) { litSign(R, text, half, S); return; }
      const roof = () => { if (S.capM) R.box(0, 0, H, H + CAP_M, 2 * half + 0.4, S.capM, { top: inks.board, side: inks.trim }); };
      if (R.shadow) { roof(); return; }
      // la cara que mira a la cámara: su marco y su letrero
      const vf = R.faces([0, bd / 2, H - B / 2], [0, 1, 0]) ? bd / 2 : -bd / 2;
      const fr = 0.18;
      R.line([[-half, vf, H - fr / 2], [half, vf, H - fr / 2]], fr, inks.trim);
      R.line([[-half, vf, H - B + fr / 2], [half, vf, H - B + fr / 2]], fr, inks.trim);
      // en 3D (`rigMesh.js`, sin cámara: toda cara «mira») el letrero va en las dos caras, como calcomanía
      if (R.C[2] > 1e5) for (const f of [bd / 2, -bd / 2]) letteringPanel(R, text, f, half, H - B, H, S, inks.ink);
      else if (!S.capM) lettering(g, R, text, vf, half, H - B, H, S, inks.ink);
      // el nombre sobre la marquesina: se lee desde arriba
      roof();
      if (S.capM) R.text([0, 0, H + CAP_M + 0.02], [1, 0, 0], text, S.capFontM, 2 * half - 0.6, inks.ink, { weight: "400", family: `'${S.font}', sans-serif` });
    });
  };
  const sun = sunShadow(1), reach = (half + H) * ppm * 1.5;
  // la sombra en UN relleno, sin lienzo aparte (`rig3d.js → fillRigShadow`)
  if (sun.alpha > 0) fillRigShadow(ctx, sun.alpha * (S.shadowAlpha ?? 0.5), S.shade.shadow, (m) => {
    const R = makeRig(ctx, x, y, ang, ppm, state.cam, m, S.shade, H); form(R, ctx); R.flush(); return R;
  });
  // EL CARRO PASA POR DEBAJO: postes y tablero se pintan después del jugador (`flushOverBodies`);
  // la sombra, que es del suelo, se queda arriba con las demás
  queueOverLike({ x, y, paint: () => { const R = makeRig(ctx, x, y, ang, ppm, state.cam, "cam", S.shade, H); form(R, ctx); R.flush(); } });
}

/** Lo prendido del arco, otra vez y SOLO eso, para el pase que va después de la noche (el modo 2D): el mapa de luz multiplica
 *  todo lo pintado antes, y una caja de luz brilla por su cuenta. `ctx` ya viene en coordenadas de mundo. */
export function drawGateLight(x, y, ang, wPx, text, S) {
  const R = makeRig(ctx, x, y, ang, PX_PER_M, state.cam, "cam", S.shade, S.postHeightM);
  litSign(R, text, wPx / PX_PER_M / 2 + S.overhangM, S);
}

const CAP_M = 0.35;   // el grueso de la marquesina
// EL RÓTULO PRENDIDO: cada cara y la tapa son una lámina de luz con su nombre, su filo y sus bombillos alrededor
function litSign(R, text, half, S) {
  const L = S.light, H = S.postHeightM, z0 = H - S.boardM, bd = S.boardDepthM / 2, in3d = R.C[2] > 1e5;
  const frame = (P) => {
    R.glowLine([...P, P[0]], 0.18, L.trim);
    P.forEach((a, i) => {
      const b = P[(i + 1) % 4], n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / L.bulbEveryM));
      for (let k = 0; k < n; k++) R.glow(a.map((c, j) => c + (b[j] - c) * k / n), L.bulbM, L.bulb);
    });
  };
  const cap = S.capM ? S.capM / 2 : 0, w = half + 0.2, zc = H + CAP_M;
  if (cap) R.box(0, 0, H, zc, 2 * w, S.capM, { top: L.board, side: L.trim });
  for (const d of [1, -1]) {
    if (!R.faces([0, d * bd, (z0 + H) / 2], [0, d, 0])) continue;
    const v = d * (bd + 0.03);
    // el orden de las esquinas da la cara: hacia afuera del tablero
    R.glowPoly([[d * half, v, z0], [-d * half, v, z0], [-d * half, v, H], [d * half, v, H]], L.board);
    if (in3d) letteringPanel(R, text, d * (bd + 0.06), half, z0, H, S, L.ink, true);
    else if (!cap) lettering(ctx, R, text, v, half, z0, H, S, L.ink);
    const f = half - 0.25, vb = d * (bd + 0.1);
    frame([[-f, vb, z0 + 0.25], [f, vb, z0 + 0.25], [f, vb, H - 0.25], [-f, vb, H - 0.25]]);
  }
  if (!cap) return;
  R.glowPoly([[-w, -cap, zc + 0.02], [w, -cap, zc + 0.02], [w, cap, zc + 0.02], [-w, cap, zc + 0.02]], L.board);
  frame([[-w, -cap, zc + 0.08], [w, -cap, zc + 0.08], [w, cap, zc + 0.08], [-w, cap, zc + 0.08]]);
  R.text([0, 0, zc + 0.02], [1, 0, 0], text, S.capFontM, 2 * half - 0.6, L.ink, { weight: "400", family: `'${S.font}', sans-serif` });
}

// EL LETRERO EN 3D (`R.panel`): el mismo texto sobre la cara v = vf, derecho para quien lo mira de frente
const LETTER_PX_PER_M = 24;
function letteringPanel(R, text, vf, half, z0, z1, S, ink, glow = false) {
  const k = LETTER_PX_PER_M, Wm = 2 * half, Bm = z1 - z0, d = vf > 0 ? 1 : -1;
  const o = [0, vf * 1.02, (z0 + z1) / 2];
  R.panel(o, [d / k, 0, 0], [0, 0, -1 / k], [-half * k, -Bm / 2 * k, half * k, Bm / 2 * k], (g) => {
    let fm = S.fontM * k;
    g.font = `${fm}px '${S.font}', sans-serif`;
    const room = (Wm - 1.2) * k, tw = g.measureText(text).width;
    if (tw > room) { fm *= room / tw; g.font = `${fm.toFixed(2)}px '${S.font}', sans-serif`; }
    g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = ink;
    g.fillText(text, 0, 0.05 * k);
  }, `gate:${text}:${ink}:${S.fontM}:${half.toFixed(2)}:${Bm.toFixed(2)}`, glow);
}

// el texto sobre la cara v = vf del tablero, de u = -half a +half y de z0 a z1 (metros)
function lettering(g, R, text, vf, half, z0, z1, S, ink) {
  const O = R.P(-half, vf, z0), U = R.P(half, vf, z0), Z = R.P(-half, vf, z1);
  const Wm = 2 * half, Bm = z1 - z0;
  let ex = [(U[0] - O[0]) / Wm, (U[1] - O[1]) / Wm], ey = [(Z[0] - O[0]) / Bm, (Z[1] - O[1]) / Bm];
  const cx = (U[0] + Z[0]) / 2, cy = (U[1] + Z[1]) / 2;
  // de canto no se escribe: la cara mide menos que un renglón en la pantalla
  const m = g.getTransform(), scr = (v) => [m.a * v[0] + m.c * v[1], m.b * v[0] + m.d * v[1]];
  const up = scr(ey), across = scr(ex);
  if (Math.hypot(up[0], up[1]) * Bm < 5) return;
  // de cabeza en la pantalla → se gira media vuelta; en espejo → se lee del otro lado
  if (up[1] > 0) { ex = [-ex[0], -ex[1]]; ey = [-ey[0], -ey[1]]; }
  const a2 = scr(ex), u2 = scr(ey);
  if (a2[0] * -u2[1] - a2[1] * -u2[0] < 0) ex = [-ex[0], -ex[1]];
  void across;
  g.save();
  g.transform(ex[0], ex[1], -ey[0], -ey[1], cx, cy);
  let fm = S.fontM;
  g.font = `${fm}px '${S.font}', sans-serif`;
  const room = Wm - 1.2, tw = g.measureText(text).width;
  if (tw > room) { fm *= room / tw; g.font = `${fm.toFixed(3)}px '${S.font}', sans-serif`; }
  g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = ink;
  g.fillText(text, 0, 0.05);
  g.restore();
  g.textBaseline = "alphabetic";
}
