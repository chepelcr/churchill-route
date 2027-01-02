// LA TARIMA DE LA FERIA, CON EQUIPO DE VERDAD — el tablado con su faldón y sus gradas, el puente de aluminio en celosía, el
// muro de LED, los bajos apilados y los arreglos colgados, las cabezas móviles y los láseres, y la mesa con una
// controladora de dos platos; o, en lugar de la mesa, la ORQUESTA (`bandStage.js`; quién sube, `game/stageAct.js`). Se arma sobre el aparejo (`rig3d.js` / `three/rigMesh.js`), así que es la misma en el lienzo
// y en 3D. Mira a +v (al público); medidas y tintas en `feriaAssets.json → dj.view3d`.
//
// `part`: la vista 3D pide lo quieto (`"still"`, que se guarda armado) aparte de lo que se mueve (`"live"`: los conos, los
// platos, las cabezas, la pantalla); el lienzo pide las dos juntas. Lo de menos de un píxel desde arriba sólo se arma en 3D.
import { piece } from "./rigPiece.js";
import { frame } from "../../game/feriaMotion.js";
import { mixColor } from "./gfx.js";
import { deckOf, djBeams, floorTiles, ledCells, logoScene } from "../djShow.js";
import { paintLogo, paintYear } from "./logo.js";
import { bulbSign, paintBulbs } from "./bulbFont.js";
import { bandStage } from "./bandStage.js";
import { newYearOn } from "../../content/newYear.js";
import SIM from "../../content/simulation.json" with { type: "json" };

const TAU = Math.PI * 2, U = [1, 0, 0], N = [0, 1, 0], Z = [0, 0, 1];
const pick = (list, i) => list[((i % list.length) + list.length) % list.length];
const isMesh = (R) => R.C[2] > 1e5;
const add = (p, v, k = 1) => [p[0] + v[0] * k, p[1] + v[1] * k, p[2] + v[2] * k];

/** La pantalla del DJ: las cuatro esquinas del muro de LED recostado sobre el telón, en metros del
 *  marco del escenario; arriba toca el telón y abajo sale hacia el público — [abajo-izq, abajo-der, arriba-der, arriba-izq]. La usan la forma y el pase
 *  nocturno del lienzo (`attractions.js`), así que las dos caen en el mismo lugar. */
export function djScreenCorners(V, rM) {
  const S = V.screen, [x0, , x1, y1] = V.curtainK.map((k) => k * rM);
  const ins = (x1 - x0) * S.insetK, th = S.tiltDeg * Math.PI / 180, Ls = V.curtainM * S.heightK;
  const v0 = y1 + 0.15 + Ls * Math.sin(th), h0 = V.deckM + 0.3, v1 = v0 - Ls * Math.sin(th), h1 = h0 + Ls * Math.cos(th);
  return [[x0 + ins, v0, h0], [x1 - ins, v0, h0], [x1 - ins, v1, h1], [x0 + ins, v1, h1]];
}

const NEW_YEAR = SIM.newYearShow.year;   // en la fiesta, la pantalla turna el logo con el año
/** Dónde va el logo en la pantalla: `{ o, ex, ey, w, h, layout }` — su centro, los ejes del dibujo en metros por píxel
 *  (`LOGO_PX` px por metro) y su caja, en px. La usan la forma y el pase nocturno del lienzo. */
export const LOGO_PX = 40;
export function screenLogo(V, rM, t, layout = logoScene(V.screen, t)) {
  const SC = V.screen, L = SC.logo;
  if (!L) return null;
  const c = djScreenCorners(V, rM), W = c[1][0] - c[0][0], up = [0, c[3][1] - c[0][1], c[3][2] - c[0][2]], H = Math.hypot(...up), wide = layout === "wide";
  const y = wide ? (1 + L.lowK) / 2 : 0.5, o = [(c[0][0] + c[1][0]) / 2, c[0][1] + up[1] * y + 0.09, c[0][2] + up[2] * y];
  return { o, ex: [1 / LOGO_PX, 0, 0], ey: up.map((v) => -v / H / LOGO_PX), w: W * (wide ? 0.9 : L.clearK) * LOGO_PX, h: H * (wide ? 1 - L.lowK : 1) * L.fillK * LOGO_PX, layout };
}
/**
 * QUÉ SE VE EN LA PANTALLA: { G (dónde va lo escrito, `screenLogo`), cells (cómo van las columnas, `djShow.js → ledCells`), paint(g, tinta) }. Con la orquesta
 * (`band`), sólo las columnas, que en el descanso se acuestan: los músicos taparían lo escrito. Lo leen la forma y el pase nocturno del lienzo.
 */
export function screenShow(V, rM, t, band = null) {
  if (band) return { G: null, cells: { scene: "bars", k: Math.max(0.05, band.beat.sway) } };
  const G = screenLogo(V, rM, t), year = G?.layout === "wide" && newYearOn();
  return { G, paint: (g, ink) => (year ? paintYear(g, NEW_YEAR, G.w, G.h, ink) : paintLogo(g, V.logo, G.layout, G.w, G.h, ink)), key: year ? "ano" : G?.layout };
}
const TURN = 16;      // los golpes que dura cada letrero
/** Lo que dicen los letreros de la orquesta en este golpe: el del piso, la canción (y el año, en la fiesta); el del canto del dosel turna eso con el nombre de la orquesta. */
function saying(V, { song, at, over }) {
  const rest = over > 0 || at < 0 || !song.name, turn = rest ? 1 : Math.floor(at / TURN) % 4, floor = rest ? "" : turn === 2 && newYearOn() ? NEW_YEAR : song.name;
  return { floor, front: turn % 2 ? V.band.name : floor };
}
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** UN LETRERO DE BOMBILLOS en el plano de un dibujo (`o`, `ex`, `ey`, como `R.panel`) y de `w` x `h` metros: en 3D, cada bombillo es su cuadrito. */
function letters(R, { o, ex, ey }, text, w, h, ink) {
  if (!isMesh(R)) { R.panel(o, ex, ey, boxOf(w * LOGO_PX, h * LOGO_PX), (g) => paintBulbs(g, bulbSign(text, w, h, { whole: true }), LOGO_PX, ink)); return; }
  const f = ex.map((v) => v * LOGO_PX), s = ey.map((v) => -v * LOGO_PX);
  piece(R, `letrero:${text}:${w.toFixed(1)}:${ink}`, { p: o, f, s, up: cross(f, s) }, (R) => R.at(0, () => { for (const [x0, y0, x1, y1] of bulbSign(text, w, h)) R.glowPoly([[x0, y0, 0], [x1, y0, 0], [x1, y1, 0], [x0, y1, 0]], ink); }));
}
// un dibujo acostado, derecho para quien lo ve desde arriba en el mapa (el público queda arriba en pantalla)
const FLAT = [[-1 / LOGO_PX, 0, 0], [0, -1 / LOGO_PX, 0]];
const boxOf = (w, h) => [-w / 2, -h / 2, w / 2, h / 2];

// un tramo de puente: cuatro largueros y su celosía; desde arriba, los dos de encima y el zigzag de esa cara
export function truss(R, a, b, T, ink) {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = Math.hypot(...d), n = Math.max(2, Math.round(L / (isMesh(R) ? T.bayM : T.bayM * 2)));
  const s = T.sizeM / 2, up = Math.abs(d[2]) > Math.abs(d[0]) + Math.abs(d[1]), e1 = up ? U : Z, e2 = up ? N : Math.abs(d[0]) > Math.abs(d[1]) ? N : U;
  const at = (k, i, j) => add(add(add(a, d, k), e1, i * s), e2, j * s);
  if (R.shadow) { R.line([a, b], T.sizeM, ink); return; }
  const chords = isMesh(R) || up ? [[-1, -1], [-1, 1], [1, 1], [1, -1]] : [[1, -1], [1, 1]];
  for (const [i, j] of chords) R.line([at(0, i, j), at(1, i, j)], T.chordM, ink);
  for (let c = 0; c < chords.length; c++) {
    const p = chords[c], q = chords[(c + 1) % chords.length];
    if (chords.length === 2 && c) break;
    const zig = [];
    for (let k = 0; k <= n; k++) zig.push(at(k / n, ...(k % 2 ? q : p)));
    R.line(zig, T.chordM * 0.6, ink);
  }
}

// un disco grueso acostado (`z0`…`z1`), con su tapa
function puck(R, u, v, z0, z1, r, side, top, n = 18) {
  const A = R.circle([u, v, z0], U, N, r, n), B = R.circle([u, v, z1], U, N, r, n);
  if (!R.shadow) for (let i = 0; i < n; i++) { const j = (i + 1) % n; R.poly([A[i], A[j], B[j], B[i]], side); }
  R.poly(B, top);
}

/** UN PARLANTE: la caja con su reja metida, y por cada boca el aro, el cono y la tapa del centro. Late sólo el cono. */
export function cabinet(R, u, v, z, [w, d, h], mouths, I, pump, { still, live }) {
  const f = v + d / 2;
  if (still) {
    R.box(u, v, z, z + h, w, d, { top: I.speakerTop, side: I.speaker });
    if (R.shadow) return;
    R.box(u, f + 0.02, z + 0.09, z + h - 0.09, w - 0.18, 0.04, I.grille);
    if (isMesh(R)) for (const e of [-1, 1]) {
      R.box(u + e * (w / 2 - 0.02), f - 0.05, z, z + h, 0.1, 0.16, I.steel);          // las esquineras
      R.box(u + e * (w / 2 + 0.01), v, z + h * 0.52, z + h * 0.66, 0.05, d * 0.34, I.steel);   // las agarraderas
    }
  }
  if (R.shadow || !R.faces([u, f, z + h / 2], N)) return;
  for (const [du, dz, r, horn] of mouths) {
    const o = [u + du * w, f + 0.05, z + dz * h];
    if (horn) { if (still) R.poly([[o[0] - r, o[1], o[2] - r * 0.4], [o[0] + r, o[1], o[2] - r * 0.4], [o[0] + r, o[1], o[2] + r * 0.4], [o[0] - r, o[1], o[2] + r * 0.4]], I.steel); continue; }
    if (still) { R.poly(R.circle(o, U, Z, r, 20), I.rim); R.poly(R.circle(add(o, N, 0.02), U, Z, r * 0.88, 20), I.surround); }
    if (live) {
      // el cono sale y entra: un tronco de cono hasta su tapa
      // (una pieza de un metro de fondo, estirada a lo que va saliendo: así no se arma de nuevo en cada cuadro)
      const F = frame(add(o, N, 0.03), U, N); F.up = F.up.map((x) => x * (0.01 + pump * r * 0.3));
      piece(R, `dj:cono:${r}`, F, (R) => R.at(0, () => {
        const lip = R.circle([0, 0, 0], U, N, r * 0.8, 16), cap = R.circle([0, 0, 1], U, N, r * 0.34, 16);
        for (let i = 0; i < 16; i++) { const j = (i + 1) % 16; R.poly([lip[i], lip[j], cap[j], cap[i]], I.cone); }
        R.poly(cap, I.dustCap);
      }));
    }
  }
}

/** UN ARREGLO COLGADO de `p`: `n` cajas delgadas que se van inclinando hacia la gente. */
export function lineArray(R, p, n, S, I) {
  const [aw, ad, ah] = S.arrayM;
  for (let k = 0; k < n; k++) {
    const a = -(k * S.arrayStepDeg) * Math.PI / 180, dn = [0, Math.sin(a), -Math.cos(a)], fw = [0, Math.cos(a), Math.sin(a)], o = add(p, dn, ah / 2);
    R.at(o[2] + 0.3, () => {
      R.obox(o, [aw / 2, 0, 0], add([0, 0, 0], fw, ad / 2), add([0, 0, 0], dn, ah * 0.47), { top: I.speakerTop, side: I.speaker });
      if (R.shadow || !isMesh(R)) return;
      const at = (u, h) => add(add([o[0] + u, o[1], o[2]], fw, ad / 2 + 0.03), dn, h);
      R.poly([at(-aw * 0.46, -ah * 0.38), at(aw * 0.46, -ah * 0.38), at(aw * 0.46, ah * 0.38), at(-aw * 0.46, ah * 0.38)], I.grille);
      for (const s of [-1, 1]) R.poly(R.circle(add(at(s * aw * 0.3, 0), fw, 0.02), U, dn, ah * 0.32, 14), I.surround);
      R.poly([at(-0.1, -ah * 0.3), at(0.1, -ah * 0.3), at(0.1, ah * 0.3), at(-0.1, ah * 0.3)].map((q) => add(q, fw, 0.02)), I.steel);
    });
    p = add(p, dn, ah);
  }
}

/** LA MESA CON SU CONTROLADORA: dos platos que giran, pads, faders y perillas al centro, vúmetros, la compu y los audífonos. */
function booth(R, V, t, z, I, { still, live }) {
  const B = V.booth, [cu, cv] = B.atM, [w, d, h] = B.sizeM, top = z + h;
  R.at(top, () => {
    if (still) {
      R.box(cu, cv, z, top, w, d, { top: I.table, side: I.tableSide });
      if (R.shadow) return;
      // el frente: su panel con el nombre y dos tiras de luz
      const f = cv + d / 2 + 0.03;
      R.box(cu, f, z + 0.12, top - 0.12, w - 0.3, 0.04, I.tablePanel);
      if (R.faces([cu, f, z + h / 2], N)) {
        const bw = (w - 0.6) * LOGO_PX, bh = (h - 0.36) * LOGO_PX;
        R.panel([cu, f + 0.04, z + h / 2], [1 / LOGO_PX, 0, 0], [0, 0, -1 / LOGO_PX], boxOf(bw, bh), (g) => paintLogo(g, V.logo, "wide", bw, bh, I.logo), "mesa:logo", true);
      }
    }
    if (live && !R.shadow) for (const zz of [z + 0.06, top - 0.05]) R.glowLine([[cu - w / 2, cv + d / 2 + 0.05, zz], [cu + w / 2, cv + d / 2 + 0.05, zz]], 0.06, pick(V.show.wash.inks, Math.floor(t * V.pump.speed / 4)));
  });
  if (R.shadow) return;
  const [bw, bd, bh] = B.deckM, face = top + bh, beat = t * V.pump.speed;
  // el DJ está en −v: todo se cuenta desde su lado (`back` hacia él, `front` hacia el público)
  R.at(face + 0.02, () => {
    if (still) R.box(cu, cv, top, face, bw, bd, { top: I.unit, side: I.unitSide });
    for (const s of [-1, 1]) {
      const ju = cu + s * bw * 0.31, jv = cv + bd * 0.08, r = B.jogM;
      if (still) {
        puck(R, ju, jv, face, face + 0.07, r, I.unitSide, I.jogRing);
        puck(R, ju, jv, face + 0.07, face + 0.1, r * 0.86, I.unitSide, I.jog);
      }
      if (live) {
        const a = beat * TAU * 0.28 * s, c = Math.cos(a), q = Math.sin(a);
        R.glowLine([[ju + c * r * 0.22, jv + q * r * 0.22, face + 0.12], [ju + c * r * 0.78, jv + q * r * 0.78, face + 0.12]], 0.05, I.jogMark);
        R.glowPoly(R.circle([ju, jv, face + 0.115], U, N, r * 0.2, 12), pick(I.pads, s + 1));
        // los pads, dos filas de cuatro del lado del DJ, que se prenden con el compás
        for (let i = 0; i < 8; i++) {
          const pu = ju + (i % 4 - 1.5) * 0.23, pv = cv - bd / 2 + 0.17 + Math.floor(i / 4) * 0.2, on = (Math.floor(beat * 2) * 5 + i * 3 + s) % 8 < 3;
          R.glowPoly([[pu - 0.085, pv - 0.07, face + 0.03], [pu + 0.085, pv - 0.07, face + 0.03], [pu + 0.085, pv + 0.07, face + 0.03], [pu - 0.085, pv + 0.07, face + 0.03]], on ? pick(I.pads, i + (s > 0 ? 2 : 0)) : I.padOff);
        }
      }
      if (still && isMesh(R)) {
        // el fader del tempo, por fuera del plato
        const fu = cu + s * (bw / 2 - 0.12);
        R.box(fu, jv, face, face + 0.012, 0.05, bd * 0.52, I.slot); R.box(fu, jv + s * 0.11, face, face + 0.07, 0.13, 0.08, I.knob);
      }
    }
    // la mezcladora del centro: cuatro canales
    for (let c = 0; c < 4; c++) {
      const mu = cu + (c - 1.5) * 0.2;
      if (still && isMesh(R)) {
        for (let k = 0; k < 4; k++) puck(R, mu, cv + bd / 2 - 0.15 - k * 0.15, face, face + 0.07, 0.05, I.knob, I.knobTop, 8);
        R.box(mu, cv - bd / 2 + 0.36, face, face + 0.012, 0.04, 0.42, I.slot);
      }
      if (live) {
        R.box(mu, cv - bd / 2 + 0.36 + Math.sin(t * 0.7 + c * 1.9) * 0.15, face, face + 0.08, 0.13, 0.08, I.knobTop);
        const lv = 2 + Math.floor(5 * Math.abs(Math.sin(beat * Math.PI + c * 0.6)));
        for (let k = 0; k < lv; k++) { const zz = cv + bd * 0.02 + k * 0.045; R.glowPoly([[mu + 0.07, zz, face + 0.02], [mu + 0.11, zz, face + 0.02], [mu + 0.11, zz + 0.032, face + 0.02], [mu + 0.07, zz + 0.032, face + 0.02]], pick(I.vu, k > 5 ? 2 : k > 3 ? 1 : 0)); }
      }
    }
  });
  // la compu, en su base, con la pantalla hacia el DJ; y los audífonos al otro lado
  const [lu, lv] = [cu + bw / 2 + 0.72, cv + 0.05], sc = [[lu - 0.5, lv + 0.2, face + 0.12], [lu + 0.5, lv + 0.2, face + 0.12], [lu + 0.5, lv + 0.42, face + 0.78], [lu - 0.5, lv + 0.42, face + 0.78]];
  R.at(face + 0.6, () => {
    if (still) {
      R.box(lu, lv, top, face + 0.04, 0.7, 0.4, I.steel); R.box(lu, lv, face + 0.04, face + 0.1, 1, 0.66, { top: I.unit, side: I.steel });
      R.poly(sc.map((p) => add(p, N, 0.03)), I.steel);
    }
    if (live) {
      const wave = (k) => 0.5 + 0.34 * Math.sin(k * 9 + t * 5) * Math.sin(k * 3.1 + t * 2), on = (k, y) => [lu - 0.44 + 0.88 * k, lv + 0.2 + 0.22 * y - 0.02, face + 0.12 + 0.66 * y];
      R.glowPoly(sc.map((p) => add(p, N, -0.01)), I.laptop);
      if (isMesh(R)) for (let k = 0; k < 14; k++) { const q = k / 14, a = wave(q) * 0.36; R.glowPoly([on(q, 0.5 - a), on(q + 0.05, 0.5 - a), on(q + 0.05, 0.5 + a), on(q, 0.5 + a)], pick(I.pads, k)); }
    }
    if (still && isMesh(R)) {
      const hu = cu - bw / 2 - 0.6, arc = Array.from({ length: 9 }, (_, i) => [hu + Math.cos(i / 8 * Math.PI) * 0.22, cv, top + 0.12 + Math.sin(i / 8 * Math.PI) * 0.26]);
      R.line(arc, 0.06, I.steel); for (const e of [-1, 1]) R.box(hu + e * 0.22, cv, top, top + 0.24, 0.12, 0.22, I.jogRing);
    }
  });
}

/** LAS MANOS DEL DJ EN LA CONTROLADORA, desde sus pies [adelante, arriba, a su derecha] en metros: la derecha en las
 *  perillas, la izquierda en el plato; al final de cada vuelta de compases suelta la derecha y levanta el puño (`gait.js → mix`). */
function djReach(V, beat) {
  const D = V.djHands, B = V.booth, top = B.sizeM[2] + B.deckM[2] + 0.1 - V.djRiser.sizeM[2], w = Math.sin(beat) * D.swayM, q = Math.sin(beat * 0.5) * D.swayM;
  const at = ([u, v], du, dv) => [V.djBackM + v + dv, top, -(u + du)];
  return { R: mixLifts(beat, D) ? null : at(D.R, q, w * 0.5), L: at(D.L, w * 0.7, q) };
}
const mixLifts = (beat, D) => (beat / Math.PI / 4 / D.cycle) % 1 > 1 - D.upK;

/** EL ESCENARIO. `band`, si toca la orquesta: { beat (lo que suena, `game/bandParts.js`), n (cuántos músicos), topM (lo que mide la gente en esta vista) }; `V`, ya con lo de ella (`djShow.js → stageView`). */
export function stage(R, { rM, t, V, crew = null, part = null, night = 1, band = null }) {
  const I = V.inks, H = V.deckM, T = V.trussM, still = part !== "live", live = part !== "still", on = { still, live };
  const [x0, y0, x1, y1] = deckOf(V, rM), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, w = x1 - x0, d = y1 - y0, mesh = isMesh(R);
  if (still) {
    R.at(H, () => {
      R.box(cx, cy, 0, H, w, d, { top: I.deck, side: I.deckSide });
      if (R.shadow) return;
      for (let k = 1; k < V.planks; k++) { const v = y0 + d * k / V.planks; R.line([[x0 + 0.3, v, H + 0.01], [x1 - 0.3, v, H + 0.01]], 0.08, I.plank); }
      // el faldón del frente: paneles entre parales
      if (mesh) for (let k = 0; k < V.skirts; k++) { const u = x0 + w * (k + 0.5) / V.skirts; R.box(u, y1 + 0.04, 0.12, H - 0.18, w / V.skirts - 0.22, 0.06, k % 2 ? I.skirt : I.skirt2); }
    });
    // las gradas, una a cada lado
    const [sw, sn, sd] = V.stairsM;
    for (const e of [-1, 1]) for (let k = 0; k < sn; k++) R.at(H * (k + 1) / (sn + 1), () => R.box(e * (x1 + sd * (sn - k - 0.5)), cy, 0, H * (k + 1) / (sn + 1), sd, sw, { top: I.plank, side: I.deckSide }));
    const [bx0, by0, bx1, by1] = V.curtainK.map((k) => k * rM);
    R.at(H + V.curtainM, () => R.box((bx0 + bx1) / 2, (by0 + by1) / 2, H, H + V.curtainM, bx1 - bx0, by1 - by0, { top: I.curtainTop, side: I.curtain }));
    // el puente: seis patas y su marco
    const q = V.trussInM, X = [x0 + q, x1 - q], Y = [y0 + q, y1 - q];
    for (const u of X) for (const v of Y) {
      R.at(T * 0.5, () => truss(R, [u, v, H], [u, v, T], V.truss, I.truss));
      R.at(H + 0.1, () => R.box(u, v, H, H + 0.1, 1.3, 1.3, I.steel));
    }
    R.at(T + 0.2, () => {
      for (const v of Y) truss(R, [X[0], v, T], [X[1], v, T], V.truss, I.truss);
      for (const u of X) truss(R, [u, Y[0], T], [u, Y[1], T], V.truss, I.truss);
    });
    // la barra de los láseres, sacada del puente de atrás con sus brazos
    if (V.show) R.at(T + 0.15, () => {
      const v = Y[0] + V.show.lasers.outM;
      R.line([[X[0], v, T + 0.1], [X[1], v, T + 0.1]], 0.12, I.steel);
      for (let k = 0; k <= 4; k++) { const u = X[0] + (X[1] - X[0]) * k / 4; R.line([[u, Y[0], T + 0.1], [u, v, T + 0.1]], 0.1, I.steel); }
    });
    const [dx0, dy0, dx1, dy1] = V.doselK.map((k) => k * rM), D = V.doselLogo;
    R.at(T + 0.5, () => {
      R.box((dx0 + dx1) / 2, (dy0 + dy1) / 2, T + 0.45, T + V.doselM, dx1 - dx0, dy1 - dy0, { top: I.dosel, side: I.doselSide });
      if (!D || R.shadow) return;
      const w = (dx1 - dx0) * 0.9 * LOGO_PX, h = (dy1 - dy0) * D.heightK * LOGO_PX, o = [(dx0 + dx1) / 2, (dy0 + dy1) / 2, T + V.doselM + 0.03];
      if (band) letters(R, { o, ex: FLAT[0], ey: FLAT[1] }, V.band.name, w / LOGO_PX, h / LOGO_PX, D.ink);
      else R.panel(o, ...FLAT, boxOf(w, h), (g) => paintLogo(g, V.logo, "wide", w, h, D.ink), "dosel:logo", true);
    });
    // la losa del piso de LED
    if (V.floor && !R.shadow) R.at(H + 0.02, () => {
      const F = V.floor, [fu, fv] = F.atM, [fw, fd] = F.sizeM, q = (g, z) => [[fu - fw / 2 - g, fv - fd / 2 - g, z], [fu + fw / 2 + g, fv - fd / 2 - g, z], [fu + fw / 2 + g, fv + fd / 2 + g, z], [fu - fw / 2 - g, fv + fd / 2 + g, z]];
      R.poly(q(0.18, H + 0.02), F.frame); R.poly(q(0, H + 0.03), F.base);
    });
    // los monitores de piso, mirando al DJ; los de la orquesta, bajitos y a los lados, que no tapen a nadie
    if (band) for (const e of [-1, 1]) R.at(H + 0.5, () => {
      const { atM: [mu, mv], turnDeg, sizeM: [w, d, h] } = V.wedges, a = turnDeg * e * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
      R.obox([e * mu, mv, H + h * 0.5], [c * w / 2, s * w / 2, 0], [-s * d / 2, c * d / 2, h * 0.26], [s * d * 0.16, -c * d * 0.16, h * 0.4], I.speaker);
    });
    else for (const e of [-1, 1]) R.at(H + 0.7, () => {
      const [mu, mv] = [V.booth.atM[0] + e * V.monitorM, V.booth.atM[1] - 1.5], c = Math.cos(0.6 * e), s = Math.sin(0.6 * e);
      R.obox([mu, mv, H + 0.4], [c * 0.75, s * 0.75, 0], [-s * 0.4, c * 0.4, 0.22], [s * 0.18, -c * 0.18, 0.34], I.speaker);
    });
  }
  // ── los parlantes: los bajos en el piso y el arreglo colgado del puente
  const pump = 0.5 + 0.5 * Math.sin(t * V.pump.speed * TAU), S = V.speakers;
  for (const e of [-1, 1]) {
    const [bw, bd, bh] = S.subM, bu = e * S.atM[0], bv = S.atM[1];
    for (let r = 0; r < S.rows; r++) for (let c = 0; c < S.cols; c++)
      R.at(H + bh * (r + 1), () => cabinet(R, bu + (c - (S.cols - 1) / 2) * (bw + 0.06), bv, H + bh * r, S.subM, S.subMouths, I, pump, on));
    R.at(H + bh * S.rows + S.midM[2], () => cabinet(R, bu, bv - 0.1, H + bh * S.rows, S.midM, S.midMouths, I, pump, on));
    if (!still) continue;
    // el arreglo lineal: cajas delgadas que se van inclinando hacia el público
    const au = e * S.arrayAtM, av = y1 - V.trussInM;
    R.at(T - 0.2, () => R.line([[au, av, T - 0.3], [au, av + 0.2, T - 0.65]], 0.12, I.steel));
    lineArray(R, [au, av + 0.1, T - 0.65], S.arrayN, S, I);
  }
  if (band) bandStage(R, { V, crew, part, ...band }); else booth(R, V, t, H, I, on);
  if (!live) return;
  // el canto del dosel, que desde la pista se lee por encima de las cabezas
  if (band && !R.shadow) R.at(T + 0.6, () => {
    const [dx0, , dx1, dy1] = V.doselK.map((k) => k * rM), D = V.doselLogo;
    if (R.faces([0, dy1, T + 1], [0, 1, 0])) letters(R, { o: [(dx0 + dx1) / 2, dy1 + 0.04, T + (0.45 + V.doselM) / 2], ex: [1 / LOGO_PX, 0, 0], ey: [0, 0, -1 / LOGO_PX] }, saying(V, band.beat).front, (dx1 - dx0) * 0.9, (V.doselM - 0.45) * D.frontK, D.ink);
  });
  // ── el piso de LED: las baldosas que laten y el logo, encendido
  if (V.floor && !R.shadow) R.at(H + 0.03, () => {
    const F = V.floor, k = F.dayK + (1 - F.dayK) * night, z = H + 0.05, h = F.logoM * LOGO_PX, w = h * 1.24;
    for (const [a, b, c, d, ink] of floorTiles(F, t, V.pump.speed)) R.glowPoly([[a, b, z], [c, b, z], [c, d, z], [a, d, z]], ink ? mixColor(F.tileOff, ink, k * 0.8) : F.tileOff);
    if (h) R.panel([F.atM[0], F.atM[1], z + 0.01], ...FLAT, boxOf(w, h), (g) => paintLogo(g, V.logo, "stack", w, h, F.ink), "piso:logo", true);
    const text = band && F.title && saying(V, band.beat).floor; if (!text) return;
    const [u, v] = F.title.atM, [tw, td] = F.title.sizeM;
    R.poly([[u - tw / 2, v - td / 2, z + 0.01], [u + tw / 2, v - td / 2, z + 0.01], [u + tw / 2, v + td / 2, z + 0.01], [u - tw / 2, v + td / 2, z + 0.01]], F.base);
    letters(R, { o: [u, v, z + 0.03], ex: FLAT[0], ey: FLAT[1] }, text, tw - 1, td - 0.5, mixColor(F.base, F.ink, k));
  });
  // ── la pantalla de LED: celdas (en 3D) o columnas enteras (desde arriba); de día se ve lavada
  if (V.screen && !R.shadow) R.at(H + V.curtainM + 0.05, () => {
    const c = djScreenCorners(V, rM), SC = V.screen, k = SC.dayK + (1 - SC.dayK) * night, at = (x, y, o = 0) => { const p = c[0], a = c[1], b = c[3]; return [p[0] + (a[0] - p[0]) * x + (b[0] - p[0]) * y, p[1] + (a[1] - p[1]) * x + (b[1] - p[1]) * y + o, p[2] + (a[2] - p[2]) * x + (b[2] - p[2]) * y]; };
    if (!R.faces(c[0], [0, Math.cos(SC.tiltDeg * Math.PI / 180), Math.sin(SC.tiltDeg * Math.PI / 180)])) return;
    R.poly([at(-0.01, -0.03), at(1.01, -0.03), at(1.01, 1.03), at(-0.01, 1.03)], SC.frame);
    R.glowPoly([at(0, 0, 0.04), at(1, 0, 0.04), at(1, 1, 0.04), at(0, 1, 0.04)], mixColor(SC.off, SC.bg, k));
    const show = screenShow(V, rM, t, band), { G } = show;
    for (const [a, b, e, f, ink] of ledCells(SC, t, !mesh, show.cells)) R.glowPoly([at(a, b, 0.07), at(e, b, 0.07), at(e, f, 0.07), at(a, f, 0.07)], mixColor(SC.off, ink, k));
    if (!G) return;
    const lit = Math.round((SC.logo.dayK + (1 - SC.logo.dayK) * night) * 8) / 8, ink = mixColor(SC.off, SC.logo.ink, lit);
    R.panel(G.o, G.ex, G.ey, boxOf(G.w, G.h), (g) => show.paint(g, ink), `pantalla:${show.key}:${lit}`, true);
  });
  // ── las cabezas móviles y los láseres, cada uno mirando a donde tira su haz
  for (const b of djBeams(V, rM, t)) R.at(T + 0.1, () => {
    const { at, d: f } = b, l = Math.hypot(f[0], f[1]) || 1, s = [-f[1] / l, f[0] / l, 0], u = [s[1] * f[2], -s[0] * f[2], s[0] * f[1] - s[1] * f[0]];
    const [bl, bw, bh] = (b.of || V.show[b.kind === "laser" ? "lasers" : b.kind]).bodyM, r = Math.min(bw, bh) * 0.86;
    // la lira que lo cuelga, y el aparato girado hacia su haz
    piece(R, `dj:lira:${b.kind}:${(T + 0.1 - at[2]).toFixed(2)}`, frame(at, [s[1], -s[0], 0], Z), (R) => R.at(0, () => {
      R.line([[0, 0, T + 0.1 - at[2]], [0, 0, 0]], 0.1, I.steel);
      for (const e of [-1, 1]) R.line([[0, 0, bh + 0.1], [0, e * (bw + 0.05), bh + 0.1], [0, e * (bw + 0.05), 0]], 0.05, I.steel);
    }));
    piece(R, `dj:foco:${b.kind}`, frame(at, f, u), (R) => R.at(0, () => R.obox([0, 0, 0], [bl, 0, 0], [0, bw, 0], [0, 0, bh], I.fixture)));
    if (!R.shadow && R.faces(b.o, f)) { R.poly(R.circle(b.o, s, u, r, 16), I.steel); R.glowPoly(R.circle(add(b.o, f, 0.01), s, u, r * 0.78, 16), mixColor(I.lensOff, b.ink, night)); }
  });
  // ── los bombillos del borde
  R.at(H + 0.02, () => {
    if (R.shadow) return;
    for (let i = 0; i < V.bulbs; i++) {
      const per = 2 * (w + d) * i / V.bulbs;
      const [u, v] = per < w ? [x0 + per, y0] : per < w + d ? [x1, y0 + per - w] : per < 2 * w + d ? [x1 - (per - w - d), y1] : [x0, y1 - (per - 2 * w - d)];
      if (0.55 + 0.45 * Math.sin(t * 3 + i * 1.7) > 0.35) R.glow([u, v, H], V.bulbM, pick(I.bulbs, i));
    }
  });
  if (band) return;
  // ── EL DJ ES UNA PERSONA DE TSURU (`view3d.person`): detrás de la mesa, mirando al público, al compás
  const [px, py] = [V.booth.atM[0], V.booth.atM[1] - V.djBackM], bob = Math.sin(t * V.pump.speed * TAU) * V.djBobM, [tw, td, th] = V.djM, [rw, rd, rh] = V.djRiser.sizeM, F0 = H + rh;
  if (still) R.at(H + rh * 0.5, () => R.box(px, py, H, F0, rw, rd, { top: I.riser, side: I.riserSide }));
  R.at(F0 + th + V.headM, () => {
    const beat = t * V.pump.speed * Math.PI;
    if (crew?.place(R, "dj", V.person, px, py, F0, Math.PI / 2, { beat, bob: Math.abs(bob), reach: djReach(V, beat) })) return;
    const k = crew?.inks("dj", V.person);
    R.box(px, py, F0, F0 + th + bob, tw, td, { top: k ? k.body : I.shirt, side: k ? k.bodySide : I.shirtSide });
    R.poly(R.circle([px, py, F0 + th + bob + V.headM * 0.5], U, N, V.headM, 14), k ? k.skin : I.skin);
    if (!R.shadow) R.poly(R.circle([px, py - V.headM * 0.25, F0 + th + bob + V.headM * 0.55], U, N, V.headM * 0.62, 12), k ? k.hair : I.hair);
  });
}
