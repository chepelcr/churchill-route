// EL PORTÓN DE LA ISLA: horcones amarrados con bejuco, un techito de palma, la tabla labrada con su letrero y jícaras que alumbran; y sus
// hojas de caña brava. Lo llevan las dos estaciones del Teleférico, la Tuca Loca, los pasos del tablado al islote y la salida de la montaña rusa.
// Las tintas son las del Teleférico (`feriaAssets.json → teleferico.view3d.inks`); las medidas, las de toda puerta (`$rides.gate`).
import { GATE } from "../../game/feriaGates.js";
import { frame, hinge } from "../../game/feriaMotion.js";
import { rnd } from "../../domain/isle.js";
import FERIA from "./feriaAssets.json" with { type: "json" };
import { lump, mix, pick } from "./isleFlora.js";
import { piece } from "./rigPiece.js";

const I = FERIA.teleferico.view3d.inks, TAU = Math.PI * 2, { cos, sin } = Math;
const PX = 48;
/** El portón `g` ({ p, n, a }) con el letrero `text` (sin él, sólo la viga), parado a `z`; `wM`, su vano. */
export function isleGate(R, g, { text, z: z0 = 0, wM = GATE.wM }) {
  const s = [-g.n[1], g.n[0]], w = wM / 2 + GATE.postM / 2, H = z0 + GATE.heightM, B = GATE.boardM, on = (x, y = 0, z = 0) => [g.p[0] + s[0] * x + g.n[0] * y, g.p[1] + s[1] * x + g.n[1] * y, z];
  R.at(H - B, () => { for (const e of [-1, 1]) {
    const p = on(e * w); R.line([[p[0], p[1], z0 - 0.4], [p[0], p[1], H + 0.12]], 0.3, I.wood[0]); for (const [q, ink] of [[1.35, I.bands[0]], [1.6, I.bands[1]], [H - z0 - B - 0.2, I.rope]]) R.box(p[0], p[1], z0 + q, z0 + q + 0.18, 0.42, 0.42, ink, g.a);
    R.line([on(e * w, 0, H - B - 0.75), on(e * (w - 0.62), 0, H - B - 0.05)], 0.13, I.wood[1]);
    if (!R.shadow) { const q = on(e * (w + 0.02), 0.42, H - B - 0.5); lump(R, q, 0.17, 0.21, I.jicara); for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; R.glow([q[0] + cos(a) * 0.15, q[1] + sin(a) * 0.15, q[2]], 0.05, I.lamp); } }
  } });
  R.at(H, () => {
    const c = on(0); R.box(c[0], c[1], text ? H - B : H - 0.26, H, 0.2, w * 2 + 0.5, { top: I.wood[1], side: I.signBoard }, g.a);
    for (const z of [text ? H - B : H - 0.26, H]) for (const f of [-1, 1]) R.line([on(-w - 0.3, f * 0.12, z), on(w + 0.3, f * 0.12, z)], 0.1, I.rope);
    // el techito: dos faldas de palma
    const m = 9; for (const f of [-1, 1]) for (let i = 0; i < m; i++) for (const [k0, k1] of [[1, 0.42], [0.55, 0]]) { const x0 = mix(-w - 0.55, w + 0.55, i / m), x1 = mix(-w - 0.55, w + 0.55, (i + 1) / m), q = (k) => H + 0.62 - k * 0.55; R.poly([on(x0, f * k0 * 0.8, q(k0)), on(x1, f * k0 * 0.8, q(k0) + (rnd(i, f) - 0.5) * 0.08), on(x1, f * k1 * 0.8, q(k1)), on(x0, f * k1 * 0.8, q(k1))], pick(I.thatch, i + (k1 ? 0 : 2))); }
    R.line([on(-w - 0.6, 0, H + 0.64), on(w + 0.6, 0, H + 0.64)], 0.16, I.thatch[3]);
    if (R.shadow || !text) return;
    for (const f of [1, -1]) {
      const o = on(0, f * 0.13, H - B / 2), hw = (w + 0.2) * PX, hh = B / 2 * PX; if (!R.faces(o, [g.n[0] * f, g.n[1] * f, 0])) continue;
      R.panel(o, [-s[0] * f / PX, -s[1] * f / PX, 0], [0, 0, -1 / PX], [-hw, -hh, hw, hh], (ctx) => {
        // una greca en cada punta, y el nombre en el color de su puerta
        if (wM > 2.5) for (const e of [-1, 1]) I.bands.forEach((ink, i) => { ctx.fillStyle = ink; const x = e * (hw - 8 - i * 9); ctx.beginPath(); ctx.moveTo(x - 5, hh * 0.55); ctx.lineTo(x + 5, hh * 0.55); ctx.lineTo(x, -hh * 0.55); ctx.fill(); });
        ctx.font = `${GATE.fontM * PX * 0.86}px '${GATE.font}', sans-serif`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillStyle = I.carve; ctx.fillText(text, 0, 0.03 * PX, hw * (wM > 2.5 ? 1.35 : 1.8));
      }, `terminal:${text}`, true);
    }
  });
}
/** Las hojas, abiertas `k`; `key` nombra la pieza (la tinta de su tabla va en ella). */
export function gateLeaves(R, g, { z = 0, k = 0, key, ink, wM = GATE.wM }) {
  const F = frame([g.p[0], g.p[1], z], [-g.n[1], g.n[0], 0]), w = wM / 2 - 0.05, L = w - 0.06;
  for (const e of [-1, 1]) piece(R, `isla:hoja:${key}`, hinge(F, [e * w, 0, 0], -e, -1, k), (R) => R.at(GATE.leafM, () => {
    for (let i = 0; i <= 8; i++) R.line([[L * i / 8, 0, 0.12], [L * i / 8, 0, GATE.leafM + (i % 2 ? 0.1 : -0.02)]], 0.1, i % 2 ? I.wood[1] : I.fence);
    for (const h of [0.35, 0.95]) R.line([[0, 0.02, h], [L, 0.02, h]], 0.09, I.rope); R.box(L / 2, 0, 0.55, 0.75, L * 0.7, 0.13, ink);
  }));
}
