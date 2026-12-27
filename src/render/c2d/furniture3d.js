// EL MOBILIARIO DE LA CALLE EN 3D — la parada del bus, la banca, y las señales que van en su poste.
//
// Eran dibujos en ALZADO o en planta pegados al piso: la caseta un rectángulo azul, la banca dos
// tiras, el alto un octágono con su palito hacia abajo de la pantalla. Acá cada cosa tiene altura con
// la misma cámara que los edificios:
//   * la PARADA y la BANCA son cajas sobre el aparejo (`rig3d.js`), con su sombra al sol y pintadas
//     con los cuerpos (encima de quien pase detrás);
//   * una señal de POSTE (alto, ceda, semáforo) sube su poste a `stand3d.poleM` y lleva su placa —el
//     mismo dibujo del registro— arriba, en la punta.
// Las medidas y las tintas son del registro (`world-props.json → props.parada.view3d`,
// `signs.<tipo>.view3d` / `stand3d`); acá sólo la forma.
import PROPS from "../../assets/world-props.json" with { type: "json" };
import { sink3d, sinkAt } from "../sink3d.js";
import { state } from "../../game/state.js";
import { PX_PER_M } from "../../domain/units.js";
import { WORLD2D as W } from "../../world2d/index.js";
import { fillRigShadow, makeRig } from "./rig3d.js";
import { parallaxOffset } from "./depth.js";
import { castShadow, poleShadow, sunShadow, sweptShadow } from "./shadows.js";
import { queueBodyLike } from "./bodies.js";
import { ctx, mixColor } from "./gfx.js";
import { paintParts } from "./shapes.js";


// el mobiliario está quieto: su silueta al sol se guarda (`shadows.js → keptShadow`) por receta y por sitio. `still: false`, lo que se mece
const recipeIds = new WeakMap(); let recipes = 0;
const recipeId = (V) => { let k = recipeIds.get(V); if (!k) recipeIds.set(V, (k = ++recipes)); return k; };
function rigged(x, y, ang, topM, V, size, form, still = true) {
  const ppm = PX_PER_M;
  const key = still && `${recipeId(V)}:${x}:${y}:${ang}:${topM}:${size}`;
  fillRigShadow(ctx, (m) => {
    const R = makeRig(ctx, x, y, ang, ppm, state.cam, m, V.shade, topM); form(R); R.flush(); return R;
  }, { at: [x, y], still: still ? { key, topM } : null });
  const draw = () => { const R = makeRig(ctx, x, y, ang, ppm, state.cam, "cam", V.shade, topM); form(R); R.flush(); };
  queueBodyLike({ x, y, paint: () => { const SK = key && sinkAt(x, y); if (SK?.rest) SK.rest(key, draw); else draw(); } });
}

/**
 * LA PARADA: techo de vidrio azul sobre dos postes al frente, la pared del fondo, la banca contra ella
 * y el poste naranja con su letrero a la orilla de la calle. `hwPx`/`hhPx` son los semiejes (el centro
 * cívico trae la suya más grande); +v es el fondo, -v la calle.
 */
export function drawParada3d(x, y, ang, hwPx, hhPx, V) {
  const ppm = PX_PER_M, hw = hwPx / ppm, hh = hhPx / ppm, I = V.inks, z = V.roofM, t = V.roofTM;
  rigged(x, y, ang, z + t, V, (Math.hypot(hwPx, hhPx) + z * ppm) * 1.6, (R) => {
    R.at(z, () => {
      R.box(0, hh - V.wallTM / 2, V.wallFromM, z, 2 * hw, V.wallTM, I.glass);
      for (const s of [-1, 1]) R.box(s * (hw - V.postM), -hh + V.postM, 0, z, V.postM, V.postM, I.post);
      R.box(0, hh - V.benchFromM, V.benchM[0], V.benchM[1], 2 * hw * V.benchK, V.benchDM, I.bench);
    });
    R.at(z + t, () => R.box(0, 0, z, z + t, 2 * hw, 2 * hh, { top: I.roof, side: I.roofSide }));
    const pu = hw - V.signAtM[0], pv = -hh - V.signAtM[1];
    R.at(V.signM, () => {
      R.box(pu, pv, 0, V.signM, V.signPoleM, V.signPoleM, I.sign);
      R.box(pu, pv, V.signM - V.plateM[1], V.signM, V.plateM[0], V.plateM[2], I.sign);
    });
  });
}

/** LA BANCA: asiento, respaldo detrás y dos patas, mirando hacia `ang` (+u). */
export function drawBench3d(x, y, ang, V) {
  const I = V.inks, [s0, s1] = V.seatZ, L = V.lenM;
  rigged(x, y, ang, V.backZ[1], V, L * PX_PER_M * 1.4, (R) => {
    R.at(s0, () => { for (const s of [-1, 1]) R.box(V.seatU[0] + V.seatU[1] / 2, s * (L / 2 - 0.2), 0, s0, 0.25, 0.25, I.leg); });
    R.at(s1, () => R.box(V.seatU[0] + V.seatU[1] / 2, 0, s0, s1, V.seatU[1], L, I.seat));
    R.at(V.backZ[1], () => R.box(V.backU, 0, s1, V.backZ[1], V.backTM, L, I.back));
  });
}

/**
 * UNA SEÑAL DE POSTE: el poste sube a `stand3d.poleM` y la placa del registro —sus partes después de
 * la primera, que era el palito del alzado— se pinta arriba, en la punta, mirando al cielo como la
 * cabeza de una farola. Su sombra: el poste tirado al sol.
 */
export function drawPoleSign3d(rec, x, y, vars, ang = null) {
  const S = rec.stand3d;
  if (S.plate && ang != null) return drawPlateSign3d(S, x, y, ang, vars);
  const ppm = PX_PER_M, top = parallaxOffset(state.cam, x, y, S.poleM, ppm);
  poleShadow(ctx, x, y, S.poleM, S.poleWM * ppm);
  queueBodyLike({ x, y, paint: () => {
    ctx.strokeStyle = S.pole; ctx.lineWidth = S.poleWM * ppm; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + top.dx, y + top.dy); ctx.stroke();
    ctx.save(); ctx.translate(x + top.dx, y + top.dy);
    paintParts(ctx, rec.parts.slice(1), { pxPerM: ppm, X: (v) => v || 0, Y: (v) => v || 0, vars });
    ctx.restore();
  } });
}

/**
 * UN BLOQUE PARA SENTARSE —la banca de concreto de las medialunas y de los abanicos—: una caja de
 * `lenM` x `depM` y `hM` de alto, con su tapa en `top` y sus caras en `side`. `V` da la sombra.
 */
//
// SU SOMBRA NO PIDE UN LIENZO APARTE. Una caja sola al sol tira un prisma, y la sombra de un
// prisma es la ENVOLVENTE CONVEXA de sus ocho esquinas proyectadas: un polígono, rellenado una vez,
// ya no se oscurece donde se cruzan dos caras — que es todo lo que el lienzo aparte compraba. Y el
// lienzo cuesta: el Paseo pinta ~80 de estas bancas, y cada una limpiaba un lienzo, dibujaba y lo
// componía con `drawImage` — 6 ms de cuadro en el Paseo, más de un tercio del render.
/** LA BANCA DE CEMENTO DE DOBLE LADO del Faro, a lo largo de `ang`: se sienta gente de los dos lados. */
export function drawConcreteBench(x, y, ang, B, V) {
  rigged(x, y, ang, B.backHM, V, 0, (R) => {
    const L = B.lenM / 2, h = B.seatHM, d = B.seatDM, t = B.slabM, m = B.midM, ink = { top: B.ink, side: B.side };
    R.at(B.backHM, () => {
      for (const e of [-1, 1]) { const u = e * (L - 0.45); R.box(u, 0, 0, 0.07, B.legM + 0.12, 0.62, B.side); R.box(u, 0, 0.07, h - t, B.legM, 0.26, B.side); R.box(u, 0, h - t - 0.09, h - t, B.legM, 2 * (m + d) * 0.86, B.side); }
      for (const k of [-1, 1]) R.box(0, k * (m + d / 2), h - t, h, B.lenM, d, ink);
      // los dos respaldos: nacen separados sobre el asiento y se juntan arriba
      for (const k of [-1, 1]) R.obox([0, k * (m * 0.5 + B.leanM * 0.35), (h + B.backHM) / 2], [L, 0, 0], [0, k * t * 0.42, t * 0.12], [0, -k * B.leanM / 2, (B.backHM - h) / 2], { top: B.ink, side: B.back });
    });
  });
}

/** UNA BANCA REDONDA de concreto (`materials.json → punta.head`): la de la punta de los malecones, alrededor de su farol. */
export function drawRoundBench(x, y, H, V) {
  rigged(x, y, 0, H.benchHM, V, 0, (R) => {
    const N = 20, r = H.benchRM, ring = (q, z) => Array.from({ length: N }, (_, i) => [Math.cos(i / N * 2 * Math.PI) * q, Math.sin(i / N * 2 * Math.PI) * q, z]), foot = ring(r * 0.82, 0), under = ring(r * 0.82, H.benchHM * 0.6), lip = ring(r, H.benchHM * 0.72), top = ring(r, H.benchHM);
    R.at(H.benchHM, () => {
      for (const [a, b] of [[foot, under], [under, lip], [lip, top]]) for (let i = 0; i < N; i++) { const j = (i + 1) % N; R.poly([a[i], a[j], b[j], b[i]], H.benchSide); }
      R.poly(top, H.bench);
    });
  });
}

export function drawBlock3d(x, y, ang, lenM, depM, hM, inks, V) {
  const ppm = PX_PER_M, sun = sunShadow(1);
  castShadow(ctx, () => boxShadowHull(x, y, ang, lenM * ppm / 2, depM * ppm / 2, sun.dx * hM, sun.dy * hM));
  queueBodyLike({ x, y, paint: () => {
    const R = makeRig(ctx, x, y, ang, ppm, state.cam, "cam", V.shade, hM);
    R.at(hM, () => R.box(0, 0, 0, hM, lenM, depM, { top: inks.top, side: inks.side }));
    R.flush();
  } });
}

// la sombra de una caja (semiejes `hu`×`hv` px, girada `ang`) cuya tapa el sol corre (`sx`, `sy`) px
function boxShadowHull(x, y, ang, hu, hv, sx, sy) {
  const c = Math.cos(ang), s = Math.sin(ang), P = [];
  for (const [u, v] of [[hu, hv], [-hu, hv], [-hu, -hv], [hu, -hv]]) {
    const px = x + u * c - v * s, py = y + u * s + v * c;
    P.push([px, py], [px + sx, py + sy]);
  }
  // la cadena monótona de Andrew: ocho puntos, sin asignaciones de más
  P.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const H = [];
  for (const pass of [P, P.slice().reverse()]) {
    const start = H.length;
    for (const p of pass) {
      while (H.length >= start + 2 && cross(H[H.length - 2], H[H.length - 1], p) <= 0) H.pop();
      H.push(p);
    }
    H.pop();
  }
  ctx.beginPath();
  H.forEach(([hx, hy], k) => (k ? ctx.lineTo(hx, hy) : ctx.moveTo(hx, hy)));
  ctx.fill();
}

/**
 * UN TRAZO CON ALTURA —la banca corrida y la pérgola del Parque Marino, que el mundo trae como una
 * polilínea con ancho—: la banca es el trazo a ras en la tinta del costado y otra vez arriba, a `hM`,
 * en la de la tapa; la pérgola lleva además sus postes cada `everyM` y la viga arriba.
 */
export function drawRaisedStroke3d(pts, wPx, hM, inks, posts = null) {
  const cam = state.cam, ppm = PX_PER_M;
  const up = (x, y, z) => { const o = parallaxOffset(cam, x, y, z, ppm); return [x + o.dx, y + o.dy]; };
  const sh = sunShadow(hM);
  const line = (P, w, ink) => {
    ctx.strokeStyle = ink; ctx.lineWidth = w; ctx.lineCap = "round"; ctx.lineJoin = "round";
    ctx.beginPath(); P.forEach(([x, y], k) => (k ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.stroke();
  };
  const base = []; for (let i = 0; i + 1 < pts.length; i += 2) base.push([pts[i], pts[i + 1]]);
  // la banca llega al piso: barre desde su pie. La pérgola deja pasar la luz por debajo: sólo la viga, y sus postes
  castShadow(ctx, () => {
    if (!posts) ctx.fill(sweptShadow(new Path2D(), base, sh.dx, sh.dy));
    ctx.lineWidth = wPx; ctx.lineJoin = "round"; ctx.beginPath();
    base.forEach(([x, y], k) => (k ? ctx.lineTo(x + sh.dx, y + sh.dy) : ctx.moveTo(x + sh.dx, y + sh.dy))); ctx.stroke();
  });
  queueBodyLike({ x: base[0][0], y: base[0][1], paint: () => {
    if (posts) {
      // los postes, del piso a la viga
      ctx.strokeStyle = inks.side; ctx.lineWidth = posts.wM * ppm; ctx.lineCap = "butt"; ctx.beginPath();
      let run = 0;
      for (let k = 0; k + 1 < base.length; k++) {
        const [ax, ay] = base[k], [bx, by] = base[k + 1], L = Math.hypot(bx - ax, by - ay) || 1;
        for (; run <= L; run += posts.everyM * ppm) {
          const x = ax + (bx - ax) * run / L, y = ay + (by - ay) * run / L, t = up(x, y, hM);
          ctx.moveTo(x, y); ctx.lineTo(t[0], t[1]);
        }
        run -= L;
      }
      ctx.stroke();
    } else {
      // la banca: su cuerpo, del piso a la tapa, en capas
      for (const f of [0, 0.34, 0.67]) line(base.map(([x, y]) => up(x, y, hM * f)), wPx, inks.side);
    }
    line(base.map(([x, y]) => up(x, y, hM)), wPx, inks.top);
  } });
}

/** UNA TUMBONA: el bastidor bajo y el respaldo levantado en la cabecera (+u), con su cojín de color. */
export function drawLounger3d(x, y, ang, lenM, wM, inks, V) {
  rigged(x, y, ang, V.backM, V, lenM * PX_PER_M * 1.3, (R) => {
    R.at(V.seatM, () => R.box(-lenM * 0.15, 0, 0, V.seatM, lenM * 0.7, wM, { top: inks.frame, side: inks.side }));
    R.at(V.backM, () => {
      const u0 = lenM * 0.2, u1 = lenM / 2, h = wM / 2;
      R.poly([[u0, -h, V.seatM], [u1, -h, V.backM], [u1, h, V.backM], [u0, h, V.seatM]], inks.pad);
    });
  });
}

/**
 * EL SEMÁFORO COLGADO: el poste en la acera, el brazo sobre la calzada y las cabezas colgando de él,
 * con sus tres luces en las caras que miran a la calle. `V` es `signs.<tipo>.gantry3d`.
 *
 * Con `s.hw` (los del mundo, que `seat_bus_stops` sentó en la acera) el brazo cruza hacia el eje de la
 * calle: `side` dice de qué lado de la normal (−sin, cos) quedó el poste, así que el eje está en
 * −side · normal, y una cabeza en `k` cuelga a `k` medias calzadas del bordillo. Sin `hw` (uno del
 * editor) `ang` ya es el rumbo del brazo y (x, y) su medio, como en el dibujo plano.
 */
export function drawGantrySignal3d(V, s, lit = -1) {   // `lit`: el lente encendido (`game/signals.js → lensOf`); -1, los tres
  const ppm = PX_PER_M;
  let x = s.x, y = s.y, dir, at;
  if (s.hw) {
    const a = s.ang || 0, side = s.side || 1;
    dir = Math.atan2(-side * Math.cos(a), side * Math.sin(a));
    const kerbM = (V.kerbFromPoleK * W.CUAD) / ppm, hwM = s.hw / ppm;
    at = (hwM > V.wideHwM ? V.wideHeadsK : V.headsK).map((k) => kerbM + k * hwM);
  } else {
    dir = s.ang || 0;
    x -= Math.cos(dir) * V.armLenM * ppm / 2; y -= Math.sin(dir) * V.armLenM * ppm / 2;
    at = V.headsK.map((k) => k * (V.armLenM - V.overhangM));
  }
  const I = V.inks, [hw, hd, hh] = V.headM, z = V.armM, L = Math.max(...at) + V.overhangM;
  rigged(x, y, dir, V.poleM, V, (L + V.poleM) * ppm * 1.4, (R) => {
    R.at(V.poleM, () => R.box(0, 0, 0, V.poleM, V.poleWM, V.poleWM, I.pole));
    for (const u of at) {
      const top = z - V.armWM / 2, bot = top - hh;
      R.at(top - 0.01, () => {
        R.box(u, 0, bot, top, hw, hd, I.head);
        if (R.shadow) return;
        // las tres luces, en las dos caras que miran a lo largo de la calle (±v)
        for (const sg of [-1, 1]) {
          if (!R.faces([u, sg * hd / 2, (top + bot) / 2], [0, sg, 0])) continue;
          V.lensZK.forEach((k, i) => R.dot([u, sg * (hd / 2 + 0.02), bot + k * hh], V.lensRM, lit < 0 || lit === i ? I.lenses[i] : mixColor(I.lenses[i], I.head, V.offK ?? 0.78)));
        }
      });
    }
    R.at(z + V.armWM / 2, () => R.box(L / 2, 0, z - V.armWM / 2, z + V.armWM / 2, L, V.armWM, I.arm));
  });
}

/**
 * LA VALLA: dos tablas a franjas sobre caballetes cruzando la calle que cierra, y un cono en cada
 * bordillo. `c` es el cruce que mide `roadCrossings` —el punto, el rumbo de la calle (`ang`) y su
 * ancho en px—; el aparejo se gira con la calle, así que una avenida en diagonal queda cerrada en
 * diagonal. `inks` trae la cinta y el cono del registro de la valla.
 */
export function drawBarricade3d(c, V, inks) {
  const ppm = PX_PER_M, I = { ...V.inks, ...inks };
  const half = c.w / 2 / ppm + V.kerbPadM, top = Math.max(...V.boards.map((b) => b[1]));
  const [coneB, coneH] = V.coneM;
  rigged(c.x, c.y, c.ang, Math.max(top, coneH), V, (half + V.coneOutM + coneB) * ppm * 1.5, (R) => {
    // los caballetes
    const n = Math.max(2, Math.round((2 * half) / V.legEveryM) + 1);
    for (let i = 0; i < n; i++) {
      const v = -half + (2 * half * i) / (n - 1);
      R.at(top - 0.01, () => R.box(0, v, 0, top, V.legM * 2.4, V.legM, I.leg));
    }
    // las tablas, a franjas
    for (const [z0, z1] of V.boards) {
      const k = Math.max(1, Math.round((2 * half) / V.stripeM)), seg = (2 * half) / k;
      R.at(z1, () => {
        for (let i = 0; i < k; i++) R.box(0, -half + seg * (i + 0.5), z0, z1, V.boardTM, seg, i % 2 ? I.tapeA : I.tapeB);
      });
    }
    // un cono en cada punta: escalones que se angostan, con su banda blanca
    for (const sd of [-1, 1]) {
      const v = sd * (half + V.coneOutM);
      R.at(0.08, () => R.box(0, v, 0, 0.08, coneB, coneB, I.coneBase));
      for (let j = 0; j < V.coneTiers; j++) {
        const z0 = 0.08 + (coneH - 0.08) * j / V.coneTiers, z1 = 0.08 + (coneH - 0.08) * (j + 1) / V.coneTiers;
        const w = coneB * 0.8 * (1 - (j + 0.5) / (V.coneTiers + 0.6));
        const band = Math.abs((z0 + z1) / 2 / coneH - V.bandK) < 0.5 / V.coneTiers;
        R.at(z1, () => R.box(0, v, z0, z1, w, w, band ? I.band : I.cone));
      }
    }
  });
}


/**
 * UNA TORRE DE PUENTE COLGANTE: un pórtico en H a horcajadas del tablero —dos patas por fuera de cada
 * orilla y sus travesaños—, girado con la vía (`ang`, +u a lo largo). `halfM` es el medio ancho del
 * tablero; las medidas y tintas son `structure.bridge.view3d`.
 */
export function drawBridgeTower3d(x, y, ang, halfM, V) {
  const I = V.inks, H = V.towerHM, v = halfM + V.legOutM;
  rigged(x, y, ang, H, V, (v + H) * PX_PER_M * 1.3, (R) => {
    for (const s of [-1, 1]) R.at(H, () => R.box(0, s * v, 0, H, V.legM, V.legM, I.leg));
    for (const k of V.beamsK) {
      const z = H * k;
      R.at(z + 0.01, () => R.box(0, 0, z - V.beamM, z, V.beamM, 2 * v + V.legM, I.beam));
    }
  });
}

/**
 * UN TOLDO: cuatro postes y un techo de cuatro faldones, de `sPx` de lado (el del mundo), con el
 * alero a `eaveHM` y la punta a `peakHM`. El faldón que mira al sol va en `tent` y los otros en
 * `tentSide`; la cumbrera, en `ridge`.
 */
export function drawTent3d(x, y, sPx, V, tentInk) {
  const ppm = PX_PER_M, h = sPx / 2 / ppm, I = V.inks, e = V.eaveHM, top = V.peakHM;
  const sun = sunShadow(1), post = h * (1 - V.postInsetK);
  rigged(x, y, 0, top, V, (h * 2 + top) * ppm * 1.4, (R) => {
    for (const [su, sv] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      R.at(e, () => R.box(su * post, sv * post, 0, e, V.postM, V.postM, I.post));
    }
    R.at(top, () => {
      const c = [[-h, -h, e], [h, -h, e], [h, h, e], [-h, h, e]], apex = [0, 0, top];
      for (let k = 0; k < 4; k++) {
        const a = c[k], b = c[(k + 1) % 4];
        // la normal del faldón, en planta: hacia afuera del lado a→b
        const nx = (a[0] + b[0]) / 2, ny = (a[1] + b[1]) / 2;
        const lit = nx * sun.dx + ny * sun.dy < 0;
        R.poly([a, b, apex], lit ? tentInk : I.tentSide);
      }
      for (const a of c) R.line([a, apex], 0.08, I.ridge);
    });
  });
}

/** El mismo aparejo con sombra para quien arma su propio cuerpo (las boyas del estero). */
export { rigged as riggedBody };

/**
 * LA CARRETA DE GRANIZADOS EN 3D (`actors.json → actors.vendor.view3d`). Era un dibujo en ALZADO —la
 * caja de frente y la sombrilla como medio disco ENCIMA, en la pantalla—, así que desde una cámara a
 * plomo la sombrilla caía sobre lo que estuviera arriba en la pantalla, y como se pintaba con la
 * gente quedaba tapada por cualquier cuerpo que viniera después. Ahora son piezas a su altura sobre
 * el aparejo: la caja con su franja de color y su tapa, las ruedas, el manubrio, el palo y la
 * sombrilla —`panels` gajos alternando el tono de la carreta y el blanco, cada uno sombreado por el
 * sol según hacia dónde mira, y meciéndose—, su sombra con las mismas piezas, y encolada con los
 * cuerpos: lo que pase debajo de la sombrilla queda debajo.
 *   x, y, ang   dónde y hacia dónde apunta el manubrio
 *   V           la receta (`view3d`)
 *   look        { band, parasol }: las tintas del tono de ESTA carreta (hex); `sway` el vaivén en rad
 */
export function drawCart3d(x, y, ang, V, look, sway = 0) {
  const [L, D] = V.boxM, [z0, z1] = V.boxZ, zA = V.umbrellaZ, zR = zA - V.umbrellaDropM, rM = V.umbrellaRM;
  const [pu, pv] = V.poleUV, n = V.panels, sun1 = sunShadow(1), c = Math.cos(ang), s = Math.sin(ang);
  // hacia el sol, en el marco de la carreta: para saber qué gajo mira a la luz
  const lu = -(sun1.dx * c + sun1.dy * s), lv = -(-sun1.dx * s + sun1.dy * c), lL = Math.hypot(lu, lv) || 1;
  const I = V.inks, S = V.shade;
  rigged(x, y, ang, zA, V, 0, (R) => {
    // la caja, la franja y la tapa
    R.at(z1, () => R.box(0, 0, z0, z1, L, D, { top: I.box, side: I.boxSide }));
    R.at(z1 + 0.01, () => R.box(0, 0, z1 - V.bandM, z1, L + 0.05, D + 0.05, { top: I.box, side: look.band }));
    R.at(z1 + 0.02, () => R.box(0, 0, z1, z1 + V.lidM, L * 0.96, D * 0.96, { top: I.lid, side: I.boxSide }));
    // dos ruedas en un eje, y una pata del otro lado
    for (const sg of [-1, 1]) R.at(V.wheelRM, () => R.box(V.axleU * L / 2, sg * (D / 2 + V.wheelWM / 2), 0, V.wheelRM * 2, V.wheelRM * 2, V.wheelWM, I.wheels));
    R.at(z0, () => R.line([[-V.axleU * L / 2, 0, 0], [-V.axleU * L / 2, 0, z0]], V.legWM, I.pole));
    // el manubrio, del lado de -u
    const hu = -L / 2, hz = z1 - 0.1;
    R.at(hz, () => R.line([[hu, -D * 0.32, hz], [hu - V.handleM, -D * 0.32, hz + 0.15], [hu - V.handleM, D * 0.32, hz + 0.15], [hu, D * 0.32, hz]], V.handleWM, I.pole));
    // el palo
    R.at(zA - 0.01, () => R.line([[pu, pv, z1], [pu, pv, zA]], V.poleWM, I.pole));
    // la sombrilla: gajos del ápice al borde. El vaivén la inclina (el borde sube de un lado y baja del otro)
    const rim = [];
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2;
      rim.push([pu + Math.cos(a) * rM, pv + Math.sin(a) * rM, zR + Math.cos(a) * rM * sway]);
    }
    const apex = [pu, pv, zA];
    R.at(zA, () => {
      for (let k = 0; k < n; k++) {
        const p = rim[k], q = rim[(k + 1) % n];
        // la normal del gajo, y cuánto mira al sol en planta (de -1 a 1)
        const e1 = [p[0] - apex[0], p[1] - apex[1], p[2] - apex[2]], e2 = [q[0] - apex[0], q[1] - apex[1], q[2] - apex[2]];
        let nx = e1[1] * e2[2] - e1[2] * e2[1], ny = e1[2] * e2[0] - e1[0] * e2[2], nz = e1[0] * e2[1] - e1[1] * e2[0];
        if (nz < 0) { nx = -nx; ny = -ny; nz = -nz; }
        const nh = Math.hypot(nx, ny) || 1, dot = (nx * lu + ny * lv) / (nh * lL);
        const base = k % 2 ? I.stripe : look.parasol;
        const ink = R.shadow ? base : mixColor(base, S.side, S.litK + (S.darkK - S.litK) * (0.5 - 0.5 * dot));
        R.poly([apex, p, q], ink);
      }
      if (!R.shadow) R.dot(apex, V.finialRM, I.finial);
    });
  }, false);
}

/**
 * UNA SEÑAL DE PLACA EN 3D, EN SU PALO —el ALTO, el CEDA— (`signs.<tipo>.stand3d.plate`), como las de
 * Costa Rica: un tubo que sube de la acera y la placa arriba, mirando al conductor que llega al cruce
 * (`ang` es su rumbo, como el mundo la emite), ECHADA `tiltDeg` hacia atrás DESDE SU PIE, palo y placa
 * como una pieza: lo bastante para que desde la cámara se vea qué señal es en cualquier lado de la
 * pantalla y el palo asome siempre de la esquina hacia la placa. Tiene canto (`thickM`), espalda gris si de verdad se la mira desde
 * atrás, y tira su sombra entera al sol con el palo.
 *
 * La CARA es el dibujo del registro (`plate.face`, en px de mundo y con su palabra), llevada al plano
 * de la placa con una afín: el intérprete pinta y la geometría sólo dice dónde. **LA PALABRA NO SE
 * ENDEREZA HACIA EL JUGADOR**: lee hacia el CONDUCTOR, como en un mapa visto desde arriba —el «arriba»
 * de la placa echada cae hacia donde va el carro—, así que en una esquina de abajo el ALTO se lee de
 * cabeza desde la pantalla y bien desde la calle. Girarla hacia la cámara la torcía contra su octágono
 * y la hacía mentir sobre a quién le habla. La única excepción es la UNA VÍA (`keepX`), de dos caras:
 * vista desde atrás su palabra se des-espeja y la flecha sigue apuntando hacia donde se anda.
 */
function drawPlateSign3d(S, x, y, ang0, vars = null) {
  // CON LA CÁMARA ABAJO la señal está derecha, a su alto y con su placa de tamaño real (`world-props.json → signFoot`); desde arriba, manejando,
  // va echada y grande para que se lea. Entre una y otra se para de a poquitos mientras la cámara baja
  const F = PROPS.signFoot, f = Math.round((sink3d()?.vehicleReal ?? 0) * F.steps) / F.steps, mix = (a, b) => a + (b - a) * f, g = mix(1, F.k);
  const Q = S.plate, Pl = { ...Q, rM: Q.rM && Q.rM * g, rectM: Q.rectM?.map((v) => v * g), thickM: Q.thickM * mix(1, F.thickK) }, poleM = mix(S.poleM, F.bottomM), poleWM = mix(S.poleWM, F.poleWM);
  const t = mix(Pl.tiltDeg ?? 12, 0) * Math.PI / 180, ct = Math.cos(t), st = Math.sin(t);
  // `faceTurnDeg`: una placa que se para A LO LARGO de la calle (la UNA VÍA, que lee quien cruza)
  const ang = ang0 + (Pl.faceTurnDeg || 0) * Math.PI / 180;
  const ppm = PX_PER_M, rot = (Pl.rotDeg ?? 0) * Math.PI / 180;
  // la placa: un polígono regular de radio `rM` (`n` lados) o un rectángulo de `rectM` [ancho, alto]
  const half = Pl.rectM ? Pl.rectM[1] / 2 : Pl.rM, r = Pl.rM || Math.max(...(Pl.rectM || [1]));
  // LA SEÑAL ENTERA SE ECHA DESDE SU PIE, palo y placa juntos, como una pieza. Echar sólo la placa
  // sobre el palo la ponía ENCIMA de él: una placa de 3 m echada 50° tapa desde arriba un palo de 2 m
  // parado bajo su centro, y la señal se veía flotando. Echada desde el pie, el palo sale de la esquina
  // hacia la placa y se ve siempre, a cualquier lado de la cámara.
  // En el marco de la señal: u hacia donde va el conductor, v a su derecha, h arriba. `tilt3` lleva un
  // punto de la señal PARADA (u0 detrás de la cara, h0 desde el suelo) a la señal echada.
  // Y EL PUNTO QUE EMITE EL MUNDO ES DONDE SE VE LA PLACA, no el pie: el builder sienta la señal en el
  // centro del cuadro de acera de la esquina, y echada desde ahí la placa colgaba sobre la calle que se
  // cruza. Todo se corre hacia atrás lo que la placa se echa (`lean`), así que la placa queda sobre la
  // esquina y el palo sale de la acera propia, por detrás, hacia ella.
  const hc0 = poleM + half;                       // `poleM` es la altura del borde de abajo de la placa
  const lean = hc0 * st;
  const tilt3 = (u0, v, h0) => [u0 * ct + h0 * st - lean, v, h0 * ct - u0 * st];
  // (cx, cy) en la placa, cy arriba; `off` detrás de la cara
  const onPlate = (cx, cy, off = 0) => tilt3(off, cx, hc0 + cy);
  const outline = Pl.rectM
    ? [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => [i * Pl.rectM[0] / 2, j * Pl.rectM[1] / 2])
    : Array.from({ length: Pl.n }, (_, i) => { const a = rot + (i / Pl.n) * Math.PI * 2; return [Math.cos(a) * Pl.rM, Math.sin(a) * Pl.rM]; });
  const ring = (off = 0) => outline.map(([cx, cy]) => onPlate(cx, cy, off));
  const normal = [-ct, 0, st];                      // la cara: hacia el conductor
  const shapes = Pl.face.filter((p) => p.shape !== "text"), words = Pl.face.filter((p) => p.shape === "text");
  const k = Pl.faceR ? (r * ppm) / Pl.faceR : g;    // el dibujo del registro, al tamaño de la placa
  const frame = { pxPerM: ppm, X: (v) => v || 0, Y: (v) => v || 0, vars: vars || {} };
  const top = (hc0 + half) * ct + Pl.thickM * st;   // lo más alto de la señal echada
  // el palo sube por DETRÁS de la placa hasta poco más arriba de su centro, como va atornillado
  const poleTop = tilt3(Pl.thickM * 1.5, 0, hc0 + half * 0.6);
  rigged(x, y, ang, top, S, 0, (R) => {
    R.at(poleM * ct, () => R.line([tilt3(Pl.thickM * 1.5, 0, 0), poleTop], poleWM, S.pole));
    R.at(top, () => {
      if (R.shadow) { R.poly(ring(), S.pole); return; }
      // DE QUÉ LADO SE LA MIRA: con la normal de la placa ECHADA, que es la de verdad. A 12° eso dejaba
      // ver la cara desde atrás por el pinhole y la palabra salía del lado equivocado, y por eso se
      // preguntaba a ras de calle; echada lo que hace falta para leerla desde arriba, la geometría ya
      // dice la verdad: la cara se ve salvo desde bien atrás, y entonces se ve la espalda gris.
      const front = R.faces(tilt3(0, 0, hc0), normal), side = front ? 1 : -1;
      if (!front && !Pl.keepX) { R.poly(ring(), Pl.edge); R.poly(ring(Pl.thickM), Pl.back); return; }
      // en 3D (un aparejo sin cámara: `rigMesh.js`) la cara siempre «mira», así que la espalda va también: es lo que
      // se ve de la placa por detrás, donde la calcomanía de la cara es de una sola cara
      if (!R.C) R.poly(ring(Pl.thickM * 1.05).reverse(), Pl.back);
      R.poly(ring(Pl.thickM * side), Pl.edge);     // el canto, asomando detrás
      // EL DIBUJO DE LA CARA, por el aparejo (`R.panel`): en el lienzo la afín de siempre —px del dibujo, x a la
      // derecha del conductor y y hacia abajo, sobre el plano de la placa—, en 3D una calcomanía con esas esquinas
      const o = onPlate(0, 0), ex = onPlate(k / ppm, 0), ey = onPlate(0, -k / ppm);
      const hwM = Pl.rectM ? Pl.rectM[0] / 2 : Pl.rM, bx = hwM * ppm / k * 1.04, by = half * ppm / k * 1.04;
      R.panel(o, [ex[0] - o[0], ex[1] - o[1], ex[2] - o[2]], [ey[0] - o[0], ey[1] - o[1], ey[2] - o[2]], [-bx, -by, bx, by], (g) => {
        paintParts(g, shapes, frame);
        for (const w of words) {
          // la palabra va en el plano de la placa, derecha para el conductor; sólo la UNA VÍA vista desde
          // atrás se des-espeja sobre su propio punto
          if (!(Pl.keepX && side < 0)) { paintParts(g, [w], frame); continue; }
          const wx = w.x || 0, wy = w.y || 0;
          g.save(); g.translate(wx, wy); g.scale(-1, 1);
          paintParts(g, [{ ...w, x: 0, y: 0 }], frame);
          g.restore();
        }
      }, `${plateId(S)}:${side}:${vars ? JSON.stringify(vars) : ""}:${k.toFixed(3)}`);
    });
  });
}
// una firma por receta de señal, para que en 3D todas las placas iguales compartan su textura
const PLATE_IDS = new WeakMap();
const plateId = (S) => { if (!PLATE_IDS.has(S)) PLATE_IDS.set(S, PLATE_IDS.size + 1); return PLATE_IDS.get(S); };


/**
 * Portón corredizo. El panel se dibuja sobre el mismo segmento que usa el choque.
 */
export function drawGate3d(G, panel, K) {
  const ppm = PX_PER_M, I = K.inks, H = K.heightM, T = K.leafTM, ang = Math.atan2(G.dy, G.dx);
  const x = (panel.hx + panel.ex) / 2 - G.mx, y = (panel.hy + panel.ey) / 2 - G.my;
  const u = (x * G.dx + y * G.dy) / ppm, v = (-x * G.dy + y * G.dx) / ppm;
  const S = G.span / ppm, travel = G.travel / ppm, top = Math.max(H, K.postHM);
  const leafInk = { top: I.leaf, side: I.leaf, bottom: I.frame };
  rigged(G.mx, G.my, ang, top, K, (S + Math.abs(travel)) * ppm, (R) => {
    R.at(0.045, () => R.box(travel / 2, v, 0, 0.045, S + Math.abs(travel), 0.16, I.frame));
    R.at(H, () => {
      R.box(u, v, 0.08, H, S, T, leafInk);
      R.box(u, v, H - K.frameM, H + 0.02, S, T + 0.04, I.frame);
      for (let r = 0; r < K.reliefRows; r++) {
        const z = 0.4 + (H - 0.8) * (r + 0.5) / K.reliefRows;
        R.box(u, v, z - 0.05, z + 0.05, S * 0.9, T + 0.03, I.relief);
      }
    });
    for (const hu of [-S / 2 - K.postM / 2, S / 2 + K.postM / 2]) {
      R.at(K.postHM, () => {
        R.box(hu, 0, 0, K.postHM, K.postM, K.postM, { top: I.postTop, side: I.post, bottom: I.post });
      });
    }
  });
}
