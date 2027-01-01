// LA GEOMETRÍA DE UN CUERPO 2.5D — compartida por el juego y por las herramientas.
//
// Un «cuerpo» es una pila de bloques (`tiers`), cada uno una huella en METROS
// (`box` [largo, fondo] | `disc` radio | `arc` | `ring` | `poly`) levantada de
// `z[0]` a `z[1]`, con su techo, sus bandas y sus vanos. Esto la lleva de
// metros a píxeles de mundo y deja cada bloque listo para `c2d/bodies.js`.
//
// NO IMPORTA NADA, a propósito: la usa `tools/shot-centro-preview.mjs` desde
// node para emitir el centro cívico, y el juego para armar en el momento los
// cuerpos que no vienen del mundo (la Capitanía, los quioscos, los cañones).
// Una sola copia de la regla — escrita dos veces, el techo de una salía con la
// cumbrera de la otra.
const RAD = Math.PI / 180;
const r1 = (v) => Math.round(v * 10) / 10;

export const bbox = (pts, b = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity }) => {
  for (let i = 0; i < pts.length; i += 2) {
    b.x0 = Math.min(b.x0, pts[i]); b.x1 = Math.max(b.x1, pts[i]);
    b.y0 = Math.min(b.y0, pts[i + 1]); b.y1 = Math.max(b.y1, pts[i + 1]);
  }
  return b;
};
export const area2 = (pts) => {
  let a = 0;
  for (let i = 0, j = pts.length - 2; i < pts.length; j = i, i += 2) a += pts[j] * pts[i + 1] - pts[i] * pts[j + 1];
  return a;
};
// todos los contornos con el MISMO giro: la sombra de una estructura se rellena
// en un solo camino `nonzero`, y dos giros contrarios que se montan abren un hueco
export const wound = (pts) => {
  if (area2(pts) >= 0) return pts;
  const o = [];
  for (let i = pts.length - 2; i >= 0; i -= 2) o.push(pts[i], pts[i + 1]);
  return o;
};


// el contorno de un vano en la pared, en (u, z): rectángulo, arco de medio punto, óculo u OCHAVADO (las
// esquinas de arriba cortadas a 45°, los vanos de la torre del tanque). `grow` lo agranda parejo: un marco.
export function openingOutline(op, lenM, base, grow = 0, segments = 12) {
  const u0 = op.f[0] * lenM - grow, u1 = op.f[1] * lenM + grow, z0 = base + op.z[0] - grow, z1 = base + op.z[1] + grow;
  if (op.shape === "arch") {
    const r = (u1 - u0) / 2, uc = (u0 + u1) / 2, spring = Math.max(z0, z1 - r), out = [[u0, z0], [u1, z0]];
    for (let k = 0; k <= segments; k++) { const a = Math.PI * k / segments; out.push([uc + r * Math.cos(a), spring + r * Math.sin(a)]); }
    return out;
  }
  if (op.shape === "disc") {
    const a = (u1 - u0) / 2, b = (z1 - z0) / 2, uc = (u0 + u1) / 2, zc = (z0 + z1) / 2;
    return Array.from({ length: segments * 2 }, (_, k) => { const t = k / (segments * 2) * Math.PI * 2; return [uc + a * Math.cos(t), zc + b * Math.sin(t)]; });
  }
  if (op.shape === "chamfer") {
    const c = Math.min(op.chamferM ?? (u1 - u0) * 0.22, (u1 - u0) / 2, (z1 - z0) / 2);
    return [[u0, z0], [u1, z0], [u1, z1 - c], [u1 - c, z1], [u0 + c, z1], [u0, z1 - c]];
  }
  return [[u0, z0], [u1, z0], [u1, z1], [u0, z1]];
}

// Barrotes y marcos de una reja, en el plano de la pared (metros).
export function grilleStrips(op, lenM, bar, strip) {
  const G = op.grille, u0 = op.f[0] * lenM, u1 = op.f[1] * lenM;
  const [z0, z1] = op.z;
  const n = Math.max(2, Math.round((u1 - u0) / (G.everyM || 0.25)));
  const topZ = op.shape === "chamfer" ? z1 - Math.min(op.chamferM ?? (u1 - u0) * 0.22, (u1 - u0) / 2) : z1;
  for (let k = 1; k < n; k++) { const u = u0 + (u1 - u0) * k / n; strip(u - bar / 2, u + bar / 2, z0, topZ); }
  for (let r = 0; r <= (G.rings || 0); r++) {
    const i = r * (G.insetM ?? 0.18), a = u0 + i, b = u1 - i, c = z0 + i, d = (G.transomM ? z1 - G.transomM : topZ) - i;
    if (b - a < bar * 3 || d - c < bar * 3) break;
    strip(a, b, c, c + bar); strip(a, b, d - bar, d); strip(a, a + bar, c, d); strip(b - bar, b, c, d);
  }
  if (G.transomM) {
    const zt = z1 - G.transomM;
    strip(u0, u1, zt - bar, zt);
    const cells = Math.max(2, Math.round((u1 - u0) / G.transomM));
    for (let k = 1; k < cells; k++) { const u = u0 + (u1 - u0) * k / cells; strip(u - bar / 2, u + bar / 2, zt, z1); }
  }
}

export // una huella en metros, en el marco de su estructura (`at`, `rotDeg`) → [[u, v]…] del lugar
function footprint(t, base, rot) {
  const [du, dv] = t.at || [0, 0];
  let loc;
  if (t.box) {
    const [w, d] = t.box;
    loc = [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]];
  } else if (t.disc) {
    const n = t.n || 16;
    loc = Array.from({ length: n }, (_, k) => [Math.cos(k / n * 2 * Math.PI) * t.disc, Math.sin(k / n * 2 * Math.PI) * t.disc]);
  } else if (t.arc) {
    const { rM: r, a0, a1, n = 12 } = t.arc;
    loc = Array.from({ length: n + 1 }, (_, k) => { const a = (a0 + (a1 - a0) * k / n) * RAD; return [Math.cos(a) * r, Math.sin(a) * r]; });
  } else if (t.ring) {
    // un muro curvo: el arco de afuera de ida y el de adentro de vuelta
    const { rM, wM, a0, a1, n = 10 } = t.ring, arc = (r, k) => { const a = (a0 + (a1 - a0) * k / n) * RAD; return [Math.cos(a) * r, Math.sin(a) * r]; };
    loc = [...Array.from({ length: n + 1 }, (_, k) => arc(rM, k)), ...Array.from({ length: n + 1 }, (_, k) => arc(rM - wM, n - k))];
  } else if (t.poly || t.quad) loc = t.poly || t.quad;
  else throw new Error(`[centro] cuerpo sin huella: ${JSON.stringify(t).slice(0, 80)}`);
  const tr = (t.rotDeg || 0) * RAD, ct = Math.cos(tr), st = Math.sin(tr);
  const c = Math.cos(rot), s = Math.sin(rot);
  return loc.map(([x, y]) => {
    const lx = du + x * ct - y * st, ly = dv + x * st + y * ct;        // en la estructura
    return [base[0] + lx * c - ly * s, base[1] + lx * s + ly * c];       // en el lugar
  });
}

// la cumbrera de un techo, en metros del lugar: dos puntos (iguales = un ápice)
export function ridgeOf(t, uv) {
  const R = t.roof;
  if (!R || R.kind === "dome") return null;
  const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const cen = uv.reduce((q, p) => [q[0] + p[0] / uv.length, q[1] + p[1] / uv.length], [0, 0]);
  if (R.kind === "pyramid") return [cen, cen];
  if (R.kind === "fan") { const m = mid(uv[0], uv[uv.length - 1]); return [m, m]; }   // el centro del arco
  // UN `quad` (cuatro esquinas en el orden de una `box`) lleva techo como una caja: un lote en paralelogramo
  if (!t.box && !t.quad) throw new Error(`[centro] un techo ${R.kind} pide una huella \`box\` o \`quad\``);
  if (R.kind === "shed") {
    // A UN AGUA: la cumbrera ES la arista alta (`high`: n/e/s/w en el marco de la caja) y el techo baja
    // de ahí hasta la arista de enfrente — las naves de los lados de la Aduana, que bajan hacia la calle
    const side = { n: [0, 1], e: [1, 2], s: [2, 3], w: [3, 0] }[R.high];
    if (!side) throw new Error(`[centro] un techo a un agua pide \`high\`: n, e, s o w`);
    return [uv[side[0]], uv[side[1]]];
  }
  const [w, d] = t.box || [Math.hypot(uv[1][0] - uv[0][0], uv[1][1] - uv[0][1]), Math.hypot(uv[2][0] - uv[1][0], uv[2][1] - uv[1][1])], alongX = R.axis === "x" || (R.axis === "long" ? w >= d : R.axis === "short" ? w < d : w >= d);
  // los puntos medios de los dos lados cortos de la cumbrera
  let a = alongX ? mid(uv[3], uv[0]) : mid(uv[0], uv[1]);
  let b = alongX ? mid(uv[1], uv[2]) : mid(uv[2], uv[3]);
  if (R.kind === "hip") {                     // a cuatro aguas: la cumbrera se acorta medio fondo por punta
    const len = alongX ? w : d, dep = alongX ? d : w, k = Math.min(0.5, dep / 2 / len);
    const A = [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k], B = [b[0] + (a[0] - b[0]) * k, b[1] + (a[1] - b[1]) * k];
    a = A; b = B;
  }
  return [a, b];
}

// LAS ALAS DEL PALACIO (`arms`), piso por piso, como en las fotos: CADA PISO MÁS ANCHO Y MÁS LARGO QUE EL DE
// ABAJO —`widenM` por lado y `stepM` en la punta—, de modo que el último mide `widthM` × `reachM` y la planta
// baja queda metida debajo de todo. Cada piso es una caja por ala más el cuadrado del cruce (`center`), del
// ancho de su piso, y lo que sobresale de un piso sobre el de abajo tiene la PANZA EN CHAFLÁN (`skirtM`): una
// cara inclinada del borde del piso de abajo al del de arriba, en la tinta de su cara. El lienzo no la ve
// —desde arriba es panza— y la vista 3D sí (`only3d`).
//
// Cada piso se dibuja con la receta de SU cara, todo en metros desde el piso de su planta (`floorsM`):
//   * `front` —la punta del ala—: el antepecho en franja (`parapet`: [desde, hasta, tinta, sale]), el resto
//     de vidrio (`strip`) con sus ALETAS de concreto (`fins`), y el alero arriba del último piso (`fascia`);
//   * `side` —los dos costados—: el antepecho de concreto, la pared clara y sus VENTANAS CUADRADAS (`windows`,
//     con su marco);
//   * `ground` —la planta baja, de las cuatro caras—: el zócalo y las oficinas cerradas, con sus ventanales.
// Las cajas de un piso arrancan un chaflán más arriba de su piso (la caja de abajo sube hasta ahí), así la
// panza tapa en 3D el pedazo de pared que queda detrás de ella y en el lienzo cada piso apoya en el de abajo.
export const alongWall = (lenM, everyM, wM, marginM = 0) => {
  // ventanas o aletas a lo largo de una pared: tantas como quepan a `everyM`, centradas, sin tocar las puntas
  const n = Math.max(0, Math.floor((lenM - 2 * marginM - wM) / everyM) + 1);
  if (!n) return [];
  const start = (lenM - (n - 1) * everyM) / 2;
  return Array.from({ length: n }, (_, i) => [(start + i * everyM - wM / 2) / lenM, (start + i * everyM + wM / 2) / lenM]);
};

export function armTiers(A) {
  const tiers = [], F = A.floorsM, n = F.length - 1, c = A.skirtM || 0;
  const width = (arm, k) => (arm.wM ?? A.widthM) - 2 * (A.widenM || 0) * (n - 1 - k);
  const reachOf = (k) => A.reachM - (A.stepM || 0) * (n - 1 - k);
  const lo = (k) => (k === 0 ? F[0] : F[k] + c), hi = (k) => (k === n - 1 ? F[n] : F[k + 1] + c);
  const r2 = (v) => Math.round(v * 1000) / 1000;
  // [desde, hasta, tinta(, sale)] en metros absolutos → la franja de la caja que va de z0 a z1, en fracciones
  const bandsIn = (z0, z1, list) => list.flatMap(([a, b, ink, out]) => {
    const p = Math.max(a, z0), q = Math.min(b, z1);
    return q - p > 0.01 ? [[r2((p - z0) / (z1 - z0)), r2((q - z0) / (z1 - z0)), ink, ...(out ? [out] : [])]] : [];
  });
  // las franjas de cada cara en la caja del piso `k`: su antepecho, el del piso de arriba que la caja alcanza,
  // y el alero del último
  // el alero (`fascia`: [alto, tinta, sale]) puede SALIR de la pared: las aletas del último piso cuelgan de él
  const faceBands = (S, k) => {
    const out = [];
    if (k > 0) out.push([F[k] + S.parapet[0], F[k] + S.parapet[1], S.parapet[2]]);
    if (k < n - 1) out.push([F[k + 1] + S.parapet[0], F[k + 1] + S.parapet[1], S.parapet[2]]);
    else if (S.fascia) out.push([F[n] - S.fascia[0], F[n], S.fascia[1], S.fascia[2]]);
    return out;
  };
  const G = A.ground, Fr = A.front, Sd = A.side;
  for (const arm of A.list) {
    const a = arm.dirDeg * RAD, ca = Math.cos(a), sa = Math.sin(a);
    const P = (u, v, z) => [r2(ca * u - sa * v), r2(sa * u + ca * v), r2(z)];
    for (let k = 0; k < n; k++) {
      const w = width(arm, k), from = w / 2, reach = reachOf(k), len = reach - from, mid = from + len / 2;
      const z0 = lo(k), z1 = hi(k), top = k === n - 1;
      // la cara de un costado y la de la punta: su pared, sus franjas y lo que se abre en ella
      const sideBands = k === 0 ? bandsIn(z0, z1, [[0, G.plinth[0], G.plinth[1]], ...faceBands(Sd, k)]) : bandsIn(z0, z1, faceBands(Sd, k));
      const frontBands = k === 0 ? bandsIn(z0, z1, [[0, G.plinth[0], G.plinth[1]], ...faceBands(Fr, k)]) : bandsIn(z0, z1, faceBands(Fr, k));
      const side = { wall: k === 0 ? G.wall : Sd.strip, bands: sideBands };
      const openings = [];
      if (k === 0) {
        // LA PLANTA BAJA: oficinas cerradas —abandonadas—, un ventanal tras otro en las dos caras largas y la punta
        const Wn = G.windows;
        for (const [e, L] of [[0, len], [1, w], [2, len]]) {
          for (const f of alongWall(L, Wn.everyM, Wn.wM, Wn.marginM || 0)) openings.push({ edge: e, f, z: Wn.z, ink: Wn.ink, rim: Wn.frame });
        }
      } else {
        // LOS COSTADOS: ventanas cuadradas con su marco, sobre el antepecho de cada piso
        const Wn = Sd.windows, z = [r2(F[k] + Wn.z[0]), r2(F[k] + Wn.z[1])];
        for (const e of [0, 2]) for (const f of alongWall(len, Wn.everyM, Wn.wM, Wn.marginM || 0)) openings.push({ edge: e, f, z, ink: Wn.ink, rim: Wn.frame });
      }
      // EN EL LIENZO LOS PISOS DE UN ALA SE ORDENAN COMO UNO (`near`: la huella del último): de lejos a cerca por
      // su propia huella, la planta baja —que llega más adentro del cruce— salía más cerca de la cámara que el último
      // piso y le pintaba la tapa encima del techo
      const wTop = width(arm, n - 1), lenTop = A.reachM - wTop / 2;
      tiers.push({
        box: [r2(len), r2(w)], at: P(mid, 0, 0).slice(0, 2), rotDeg: arm.dirDeg, z: [r2(z0), r2(z1)],
        near: { box: [r2(lenTop), r2(wTop)], at: P(wTop / 2 + lenTop / 2, 0, 0).slice(0, 2), rotDeg: arm.dirDeg },
        wall: side.wall, cap: A.cap, bands: side.bands,
        // la punta (arista 1) con su propia receta; los costados (0 y 2) con la de la caja. La de adentro (3) toca el
        // cruce: es la misma pared vista desde dos cuerpos, y pintada se montaba en su techo
        faces: { 1: { wall: k === 0 ? G.wall : Fr.strip, bands: frontBands } }, hideEdges: [3],
        ...(openings.length ? { openings } : {}),
        // LAS ALETAS, de punta a punta de la cara del frente: ménsulas bajo la panza del piso de arriba —su canto de
        // arriba sube con ella (`riseM` en lo que sale la aleta)— o, en el último, bajo el alero
        ...(k > 0 && Fr.fins ? { fins: { ...Fr.fins, edges: [1], z: [r2(F[k] + Fr.parapet[1]), r2(top ? F[n] - (Fr.fascia ? Fr.fascia[0] : 0) : F[k + 1])],
          riseM: top ? 0 : r2(c * Fr.fins.depthM / (A.stepM || 1)) } } : {}),
        // el último piso lleva la celosía —volando `tipM` más allá de la punta— y el techo de su ala
        ...(top ? { stains: A.stains, ...(arm.roof ? { roof: arm.roof } : {}), ...(arm.capText ? { capText: arm.capText } : {}),
          ...(A.truss ? { truss: { ...A.truss, edges: [0, 2], extM: { 0: [0, A.truss.tipM || 0], 2: [A.truss.tipM || 0, 0] } } } : {}) } : {}),
      });
      // LA PANZA EN CHAFLÁN, del borde del piso de abajo (en su techo) al de éste (un chaflán más arriba)
      if (k > 0 && c > 0) {
        const wl = width(arm, k - 1), fl = wl / 2, rl = reachOf(k - 1), zl = F[k], zu = F[k] + c;
        const facet = (pts, ink) => tiers.push({ facet: pts, ink, ink2: ink, only3d: true, wallFacet: true });
        facet([P(rl, -wl / 2, zl), P(rl, wl / 2, zl), P(reach, w / 2, zu), P(reach, -w / 2, zu)], Fr.skirt);
        facet([P(fl, -wl / 2, zl), P(rl, -wl / 2, zl), P(reach, -w / 2, zu), P(from, -w / 2, zu)], Sd.skirt);
        facet([P(rl, wl / 2, zl), P(fl, wl / 2, zl), P(from, w / 2, zu), P(reach, w / 2, zu)], Sd.skirt);
      }
    }
  }
  // EL CRUCE: un cuadrado por piso, del ancho del piso, que las cuatro alas tapan por sus cuatro lados. El último
  // lleva su techo y la celosía en sus cuatro lados: por ahí pasa la de cada barra de la X, de lado a lado
  const C = A.center;
  if (C) for (let k = 0; k < n; k++) {
    const w = width({}, k), top = k === n - 1;
    const wTop = width({}, n - 1);
    tiers.push({ box: [r2(w), r2(w)], rotDeg: 45, z: [r2(lo(k)), r2(hi(k))], wall: Sd.strip, cap: A.cap, hideEdges: [0, 1, 2, 3],
      near: { box: [r2(wTop), r2(wTop)], rotDeg: 45 },
      ...(top ? { ...(C.roof ? { roof: C.roof } : {}), ...(A.truss ? { truss: { ...A.truss, edges: [0, 1, 2, 3] } } : {}) } : {}) });
  }
  return tiers;
}


/**
 * Arma un cuerpo: `spec` trae `tiers` (y opcionalmente `arms`), `base` es su
 * centro en el marco del lugar (metros), `rot` su giro (radianes) y `F` el
 * marco del lugar: `{ at([u, v]) → [x, y] px de mundo, ang, ppm }`.
 * Devuelve `{ tiers, x, y, zMax, x0, y0, x1, y1 }` en píxeles de mundo.
 */
// EL NOMBRE PINTADO SOBRE UNA TAPA o un faldón (`bodies.js → paintCapText`): su punto `atM` en metros de
// la estructura, llevado al lugar como cualquier huella, y el eje `u` de la estructura en pantalla —su giro
// y cuántos px mide un metro—, así las letras corren con el edificio y no con la pantalla. `rotDeg` las gira
// dentro de ese marco (un edificio cuyo `u` corre de sur a norte las lee de lado si no)
function capTextOf(C, base, rot, F) {
  const [du, dv] = C.atM || [0, 0], c = Math.cos(rot), sn = Math.sin(rot);
  const p = F.at([base[0] + du * c - dv * sn, base[1] + du * sn + dv * c]);
  const q = F.at([base[0] + (du + 1) * c - dv * sn, base[1] + (du + 1) * sn + dv * c]);
  const ang = Math.atan2(q[1] - p[1], q[0] - p[0]) + (C.rotDeg || 0) * RAD;
  return { ...C, x: r1(p[0]), y: r1(p[1]), ang: +ang.toFixed(4), ppm: Math.hypot(q[0] - p[0], q[1] - p[1]) };
}

/**
 * DÓNDE SE PARA EL CUERPO DE UN LOTE (`world-props.json → parcels.byId`): en el centro del lote, corrido
 * `placeM` metros en su marco y girado `turnDeg` más que él. `F` es el marco del lote ({cx, cy, ang}); devuelve
 * el punto, el ángulo y `at` (metros del cuerpo → px de mundo). Lo piden el lienzo (`landmarks.js →
 * drawParcels`), la capa 3D (`three/bodies.js`) y el velo del túnel (`tunnelVeil.js`): escrito tres veces, el
 * velo miraría la huella de un edificio que no es el que se pinta.
 */
export function lotBodyPose(F, spec, ppm) {
  const [du, dv] = spec.placeM || [0, 0], c = Math.cos(F.ang), s = Math.sin(F.ang);
  const x = F.cx + (du * c - dv * s) * ppm, y = F.cy + (du * s + dv * c) * ppm;
  const ang = F.ang + (spec.turnDeg || 0) * Math.PI / 180, ca = Math.cos(ang), sa = Math.sin(ang);
  return { x, y, ang, ca, sa, at: ([u, v]) => [x + (u * ca - v * sa) * ppm, y + (u * sa + v * ca) * ppm] };
}

export function buildBody(spec, base, rot, F) {
  const ppm = F.ppm;
  const flat = (uv) => uv.flatMap((p) => F.at(p).map(r1));
  const src = [...(spec.arms ? armTiers(spec.arms) : []), ...(spec.tiers || [])];
  const tiersOut = src.map((t) => {
    if (t.facet) {
      // UNA CARA DE TECHO: un plano con su propia altura en cada vértice ([u, v, zM]). Así se arma un
      // techo que una caja con `roof` no puede — dos aguas que se cruzan en L o en T, con su canal en
      // diagonal. Se ordena por su altura MÁS BAJA, para que lo que está sobre ella (un tragaluz) se
      // pinte después.
      const [du, dv] = t.at || [0, 0], c = Math.cos(rot), sn = Math.sin(rot);
      const p3 = t.facet.map(([u, v, z]) => { const lx = du + u, ly = dv + v; return [...F.at([base[0] + lx * c - ly * sn, base[1] + lx * sn + ly * c]).map(r1), z]; });
      const zs = p3.map((p) => p[2]);
      return { facet: p3, pts: p3.flatMap((p) => [p[0], p[1]]), z0: Math.min(...zs), z1: Math.max(...zs), sortZ: Math.min(...zs) + 0.01,
        ink: t.ink, ink2: t.ink2, wallFacet: !!t.wallFacet, ...(t.sortM != null ? { sortZ: t.sortM } : {}),
        ...(t.noShadow ? { noShadow: true } : {}), ...(t.seam === false ? { noSeam: true } : {}), ...(t.only3d ? { only3d: true } : {}), ...(t.only2d ? { only2d: true } : {}),
        ...(t.capText ? { capText: capTextOf(t.capText, base, rot, F) } : {}) };
    }
    const uv = footprint(t, base, rot), o = { pts: flat(uv), z0: t.z[0], z1: t.z[1], wall: t.wall, cap: t.cap };
    if (t.discTop != null) o.round = [t.disc * ppm, t.discTop * ppm];
    // `sortM`: a qué altura entra este bloque en el orden de pintado, si no es la de su tapa. Los pilotes
    // de una gradería suben hasta debajo de ella, pero se pintan PRIMERO: siempre quedan bajo el techo.
    if (t.sortM != null) o.sortZ = t.sortM;
    const flip = area2(o.pts) < 0;
    if (flip) o.pts = wound(o.pts);
    for (const k of ["edge", "bands", "windows", "parapet", "stains", "mosaic", "shadowOnly", "noShadow", "roll", "railing", "taper", "stones", "drops", "hollow", "soffit", "fins", "only3d", "only2d", "openTop"]) if (t[k]) o[k] = t[k];
    if (t.sculpt) {
      // UNA ESCULTURA (`three/sculpture.js`): su centro en el mundo y hacia dónde MIRA — el +v de su bloque,
      // girado con él y con la estructura — más el ancho y el fondo de su huella, en metros
      const [du, dv] = t.at || [0, 0], c = Math.cos(rot), sn = Math.sin(rot);
      const cen = [base[0] + du * c - dv * sn, base[1] + du * sn + dv * c], tr = rot + (t.rotDeg || 0) * RAD;
      const p = F.at(cen), q = F.at([cen[0] - Math.sin(tr), cen[1] + Math.cos(tr)]);
      o.sculpt = { ...t.sculpt, x: r1(p[0]), y: r1(p[1]), ang: +Math.atan2(q[1] - p[1], q[0] - p[0]).toFixed(4),
        w: t.box ? t.box[0] : t.disc * 2, d: t.box ? t.box[1] : t.disc * 2, ppm };
    }
    if (t.decal) {
      // el estampado: en qué paredes va (índices de vértice, como `openings.edge`), re-numeradas si el giro se invirtió
      const n = o.pts.length / 2;
      o.decal = { roof: !!t.decal.roof, edges: t.decal.edges.map((e) => (flip ? (n - 2 - e + n) % n : e)), ...(t.decal.key ? { key: t.decal.key } : {}) };
    }
    if (t.hideEdges) {
      // las paredes que no se pintan (`bodies.js`): índices de arista, re-numerados si el giro se invirtió
      const n = o.pts.length / 2;
      o.hideEdges = t.hideEdges.map((e) => (flip ? (n - 2 - e + n) % n : e));
    }
    if (t.faces) {
      // una cara distinta por arista (`bodies.js`), re-numerada como `openings` si el giro se invirtió
      const n = o.pts.length / 2;
      o.faces = Object.fromEntries(Object.entries(t.faces).filter(([e]) => !e.startsWith("_"))
        .map(([e, f]) => [flip ? (n - 2 - +e + n) % n : +e, f]));
    }
    if (t.openings) {
      // `edge` se cuenta sobre la huella como se escribió; si el giro se invirtió, se re-numera
      const n = o.pts.length / 2;
      o.openings = t.openings.map((op) => (op.edge == null || !flip ? op : { ...op, edge: (n - 2 - op.edge + n) % n, f: [1 - op.f[1], 1 - op.f[0]] }));
    }
    if (t.capText) o.capText = capTextOf(t.capText, base, rot, F);
    // `near`: la huella con la que el lienzo ordena este bloque de lejos a cerca (`bodies.js → nearOrder`)
    if (t.near) o.nearPts = wound(flat(footprint(t.near, base, rot)));
    // `edges`: en qué lados de la huella va (índices de arista); sin decirlo, los dos largos de una caja (0 y 2)
    // `extM` ({arista: [antes, después]} en metros): cuánto vuela la cuerda de arriba más allá de cada punta de su
    // arista, re-numerada como las demás si el giro se invirtió (y entonces sus dos puntas se cambian de lado)
    if (t.truss) {
      const n = o.pts.length / 2, ext = t.truss.extM && Object.fromEntries(Object.entries(t.truss.extM).map(([e, [a, b]]) =>
        (flip ? [(n - 2 - +e + n) % n, [r1(b * ppm), r1(a * ppm)]] : [+e, [r1(a * ppm), r1(b * ppm)]])));
      o.truss = { ink: t.truss.ink, h: t.truss.hM, every: r1(t.truss.everyM * ppm),
        ...(t.truss.edges ? { edges: flip ? t.truss.edges.map((e) => (n - 2 - e + n) % n) : t.truss.edges } : {}), ...(ext ? { ext } : {}) };
    }
    if (t.roof) {
      const rg = ridgeOf(t, uv);
      o.roof = { kind: t.roof.kind, rise: t.roof.riseM, ink: t.roof.ink, ink2: t.roof.ink2 };
      if (t.roof.smooth && t.disc) o.roof.smoothRadius = t.disc * ppm;
      if (rg) o.roof.ridge = [...F.at(rg[0]), ...F.at(rg[1])].map(r1);
      if (t.roof.seamsM) o.roof.seams = r1(t.roof.seamsM * ppm);
      if (t.roof.stripes) o.roof.stripes = t.roof.stripes;
      if (t.roof.cross) {
        // la cruz: en qué punta de la cumbrera va (`front` = la primera) y hacia dónde apunta su cabeza
        o.roof.cross = t.roof.cross;
        if (t.roof.crossAt === "front") o.roof.crossAt = 0;
        if (t.roof.crossDeg != null) o.roof.crossAng = +(F.ang + t.roof.crossDeg * RAD).toFixed(4);
      }
    }
    return o;
  });
  tiersOut.sort((a, b) => (a.sortZ ?? a.z1) - (b.sortZ ?? b.z1));       // lo más alto, al final: tapa lo de abajo
  const all = tiersOut.reduce((b, t) => bbox(t.pts, b), bbox([]));
  // `anchor: "centroid"`: el cuerpo se ordena en la cola por el centro de lo que ocupa y no por su base —una PIEZA
  // de un lugar grande (un pabellón, un tramo de pasillo de la Clínica) tiene la base del lote entero—
  const [cx, cy] = spec.anchor === "centroid" ? [(all.x0 + all.x1) / 2, (all.y0 + all.y1) / 2] : F.at(base);
  return { perspective: !!spec.perspective, noFade: !!spec.noFade, ...(spec.under ? { under: true } : {}), ...(spec.sortNear ? { sortNear: true } : {}), ...(spec.anchor === "centroid" ? { near: true } : {}), x: r1(cx), y: r1(cy), zMax: Math.max(...tiersOut.map((t) => t.z1 + (t.roof?.rise || 0) + (t.truss?.h || 0))),
    x0: Math.floor(all.x0), y0: Math.floor(all.y0), x1: Math.ceil(all.x1), y1: Math.ceil(all.y1), tiers: tiersOut };
}
