import { VEHICLE_MEDIUM } from "../domain/vocabulary.generated.js";
import ACTORS from "../assets/actors.json" with { type: "json" };
import REGISTRY from "../assets/vehicles.json" with { type: "json" };
import { wheelAt, wheelLines } from "../domain/steering.js";
const V3D = ACTORS.vehicle3d;

/** Una receta de cajas (`body3d`) sobre el aparejo: `at`/`size` en fracciones del vehículo, `z` en
 *  metros, y lo pegado a una cara sólo si esa cara mira a la cámara. La comparten el tráfico y el
 *  vehículo del jugador. `steer` ({ ang, at }): las cajas con `steer` —la rueda de adelante, el manubrio—
 *  giran `ang` sobre la pipa, que está en `at` del medio largo (`effects.json → vehicle.bank`). */
export function rigBoxes(R, recipe, hwM, hhM, color, zk = 1, steer = null) {
  const sc = steer ? Math.cos(steer.ang) : 1, ss = steer ? Math.sin(steer.ang) : 0, pu = steer ? steer.at * hwM : 0;
  for (const b of recipe) {
    if (b.steering) {
      // EL VOLANTE, redondo y en metros (`domain/steering.js`): la misma cuenta que lleva las manos de quien maneja
      const D = V3D.details, W = b.steering, c = [W.at[0] * hwM, b.v * hhM, W.at[1] * zk], w = { ...W, rM: W.rM * zk, tubeM: W.tubeM * zk, columnM: (W.columnM ?? 0.3) * zk };
      R.at(c[2] + w.rM, () => {
        const L = wheelLines(c, w, steer?.wheel || 0);
        if (W.race) return raceWheel(R, c, w, steer?.wheel || 0, color, L.column);
        R.line(L.column, w.tubeM * 1.3, color(D.ink)); for (const p of L.spokes) R.line(p, w.tubeM * 0.8, color(D.steel)); R.line(L.rim, w.tubeM, color(W.ink || D.ink));
        R.ball(c, w.tubeM * 1.5, color(D.ink), 8);
      });
      continue;
    }
    if (b.tube) {
      // UN TUBO (`tube`: [[u, v, z], [u, v, z]], el cuadro de la bici): en el lienzo un trazo, en 3D un prisma. Con `steer`
      // gira sobre la pipa como las cajas
      const P = b.tube.map(([tu, tv, tz]) => {
        let u = tu * hwM, v = tv * hhM;
        if (steer && b.steer) { const du = u - pu; [u, v] = [pu + du * sc - v * ss, du * ss + v * sc]; }
        return [u, v, tz * zk];
      });
      R.at(b.key ?? Math.max(P[0][2], P[1][2]), () => R.line(P, (b.wM || 0.05) * zk, color(b.ink)));
      continue;
    }
    if (b.ball) {
      // UNA BOLA (`ball`: [u, v, z], `rM` su radio en metros): la bola de helado del churchill
      let u = b.ball[0] * hwM, v = b.ball[1] * hhM;
      if (steer && b.steer) { const du = u - pu; [u, v] = [pu + du * sc - v * ss, du * ss + v * sc]; }
      const r = b.rM * zk, z = b.ball[2] * zk;
      R.at(b.key ?? z + r, () => R.ball([u, v, z], r, color(b.ink), 12));
      continue;
    }
    const z0 = b.z[0] * zk, z1 = b.z[1] * zk, turn = steer && b.steer;
    let u = b.at[0] * hwM, v = b.at[1] * hhM, face = b.face;
    if (turn) {
      const du = u - pu;
      u = pu + du * sc - v * ss; v = du * ss + v * sc;
      if (face) face = [face[0] * sc - face[1] * ss, face[0] * ss + face[1] * sc];
    }
    if (face && !R.faces([u, v, (z0 + z1) / 2], [face[0], face[1], 0])) continue;
    const ink = { top: color(b.top || b.ink), side: color(b.side || b.ink) };
    // UNA LLANTA EN 3D MIDE LO QUE MIDE (`wM`, metros): el ancho en fracción sale del medio ancho del arte, que en
    // una bici es cuatro veces el real, y la llanta salía de un tercio de metro. En el lienzo, desde arriba, sigue
    // la fracción: es lo que la deja leerse
    const across = b.wheel && b.wM && !R.g ? b.wM * zk : b.size[1] * 2 * hhM;
    R.at(b.key ?? z1, () => (b.wheel
      ? R.wheel(u, v, z0, z1, b.size[0] * 2 * hwM, across, ink, turn ? steer.ang : 0, b.hub || V3D.hub, b.hubK || V3D.hubK)
      : R.box(u, v, z0, z1, b.size[0] * 2 * hwM, b.size[1] * 2 * hhM, ink, turn ? steer.ang : 0)));
  }
}

// Carrocerías en escalones de píxel. Conservamos ejes, asientos y puntos de
// giro del catálogo. El visor y el mundo comparten la receta ya construida.
// u/v son fracciones del semieje, largo/ancho del eje completo, altura en m.
const paint = "$color", trim = "$roof";
const { ink, cream, glass, shine, red, amber, rim, lilac, steel, board, carbon, seat, cone } = V3D.details;
const light = "$light", shade = "$shade";
const CUP = ACTORS.forms.cargoCup;
const box = (u, v, length, width, bottom, top, color, steer = false) =>
  ({ at: [u, v], size: [length, width], z: [bottom, top], ink: color, steer });
const sides = fn => [-1, 1].flatMap(fn);
const cache = new WeakMap();

function lights(z) {
  return [
    box(0.99, 0, 0.026, 0.44, z, z + 0.17, ink),
    box(1.02, 0, 0.012, 0.11, z + 0.04, z + 0.12, cream),
    ...sides(s => [
      box(0.99, s * 0.62, 0.035, 0.16, z, z + 0.19, cream),
      box(0.99, s * 0.81, 0.028, 0.055, z, z + 0.13, amber),
      box(-0.99, s * 0.67, 0.035, 0.14, z, z + 0.2, red),
    ]),
  ];
}

function cab(u, half, z, top) {
  return [
    box(u, 0, half, 0.83, z, top - 0.23, glass),
    box(u, 0, half - 0.06, 0.79, top - 0.23, top - 0.1, glass),
    box(u, 0, half - 0.1, 0.81, top - 0.1, top, paint),
    box(u + half, 0, 0.012, 0.71, top - 0.34, top - 0.26, shine),
    ...sides(s => [
      box(u - half + 0.04, s * 0.8, 0.05, 0.04, z, top - 0.1, paint),
      box(u, s * 0.83, 0.035, 0.024, z, top - 0.22, ink),
      box(u + half - 0.13, s * 0.94, 0.065, 0.12, z, z + 0.12, ink),
      box(u - 0.08, s * 0.92, 0.07, 0.03, z - 0.16, z - 0.1, ink),
    ]),
  ];
}

function body(key, base, H) {
  const wheels = base.filter(p => p.wheel);
  switch (key) {
    case "pickup":
      return pickup(base, H);
    case "jeep":
      return jeep(base, H);
    case "car":
      return [
        ...wheels, box(0, 0, 0.99, 0.84, 0.27, 0.46, ink),
        box(0, 0, 0.98, 0.91, 0.46, 0.79, paint),
        box(0, 0, 0.93, 0.88, 0.79, 0.89, paint),
        ...lights(0.57), ...cab(-0.1, 0.55, 0.89, 1.55),
        ...sides(s => [box(0, s * 0.92, 0.37, 0.045, 0.38, 0.48, ink)]),
      ];
    case "turbo":
      return turbo(base, H);
    case "scooter":
      return scooter(base);
    case "bici":
      return bici(H);
    case "chopper":
      return chopper(H);
    case "tuktuk":
      return tuktuk(base, H);
    case "cart":
      return iceCreamVan(base, H);
    case "bus":
    case "truck": {
      const bus = key === "bus";
      return [
        ...wheels, box(0, 0, 1, 0.93, 0.34, 0.92, paint), ...lights(0.55),
        box(0, 0, 0.99, 0.95, 0.92, 1.06, cream),
        ...(bus ? [
          box(0, 0, 0.99, 0.92, 1.06, 1.5, paint),
          box(0, 0, 0.98, 0.9, 1.5, 2.59, glass),
          box(0, 0, 0.98, 0.94, 2.59, 2.88, paint),
          box(0, 0, 0.94, 0.88, 2.88, 3.06, cream),
          box(-0.12, 0, 0.24, 0.42, 3.06, 3.17, ink),
          ...Array.from({ length: 7 }, (_, i) => box(-0.95 + i * 0.309, 0, 0.026, 0.92, 1.5, 2.59, ink)),
        ] : [
          box(-0.38, 0, 0.61, 0.93, 1.06, 2.63, cream),
          box(-0.38, 0, 0.62, 0.95, 2.63, 2.7, ink),
          box(0.61, 0, 0.35, 0.91, 1.06, 1.37, paint),
          ...cab(0.61, 0.35, 1.37, 2.22),
        ]),
      ];
    }
    default: return base;
  }
}

// LAS DOS BICIS. `tube` une dos puntos (`u`, `v` en fracción, altura en metros); lo que gira con el manubrio lleva `steer`.
const tube = (a, b, wM, color, steer = false) => ({ tube: [a, b], wM, ink: color, steer });
/** Una línea quebrada de tubos: el cuadro curvo, un manubrio, la barra del respaldo. */
const pipe = (points, wM, color, steer = false) => points.slice(1).map((b, i) => tube(points[i], b, wM, color, steer));
// UNA LLANTA ABIERTA: el anillo de la goma, el aro claro por dentro, ocho rayos y la masa — entre los rayos se ve
// lo de atrás. Anillos de tubos en el plano de la rueda. `r` es su radio en metros y `k` lo pasa a fracción del largo
function openWheel(u, r, k, steer, { tyre = ink, tyreM = 0.055, rimInk = cream } = {}) {
  const R = [r / k, r], z = r, n = 16, in1 = 1 - tyreM / 2 / r, in2 = 1 - tyreM / r - 0.04;
  const ring = (f, wM, color) => Array.from({ length: n }, (_, i) => {
    const a = i * 2 * Math.PI / n, b = (i + 1) * 2 * Math.PI / n;
    return tube([u + Math.cos(a) * R[0] * f, 0, z + Math.sin(a) * R[1] * f], [u + Math.cos(b) * R[0] * f, 0, z + Math.sin(b) * R[1] * f], wM, color, steer);
  });
  return [
    ...ring(in1, tyreM, tyre), ...ring(in2, 0.02, rimInk),
    ...Array.from({ length: 8 }, (_, i) => {
      const a = i * Math.PI / 4;
      return tube([u, 0, z], [u + Math.cos(a) * R[0] * in2, 0, z + Math.sin(a) * R[1] * in2], 0.008, rimInk, steer);
    }),
    box(u, 0, 0.05, 0.16, z - 0.035, z + 0.035, V3D.hub, steer),
  ];
}
/** El guardabarros: los tramos de un arco sobre la goma, de `a0` a `a1` grados (0 adelante, 90 arriba), desde el eje. */
function fender(u, r, k, a0, a1) {
  const n = 7, at = (i) => { const a = (a0 + (a1 - a0) * i / n) * Math.PI / 180; return [u + Math.cos(a) * r / k, 0, r * Math.sin(a)]; };
  return Array.from({ length: n }, (_, i) => [at(i), at(i + 1)]);
}
const chrome = V3D.hub;

// LA BANANA: la bici playera de cuadro curvo de dos tubos, goma gorda y puños en el segundo color (`$roof`),
// guardabarros, canasta de alambre colgada del manubrio, parrilla atrás, cubrecadena y sillín ancho. El eje de los pedales queda a
// 0,40 m (la biela la arma `people3d.js → solesOf`), el sillín a 0,98 y los puños a 1,08.
function bici([hu]) {
  const BB = [0.08, 0, 0.4], rear = [-0.6, 0, 0.35], front = [0.6, 0, 0.35], head = [[0.37, 0, 0.74], [0.35, 0, 0.9]];
  const guard = (u, a0, a1, steer) => fender(u, 0.385, hu, a0, a1).flatMap(([a, b]) => [
    tube([a[0], 0, a[2] + 0.35], [b[0], 0, b[2] + 0.35], 0.075, paint, steer)]);
  const B = { u0: 0.44, u1: 0.74, v: 0.5, z0: 0.86, z1: 1.11 };
  const loop = (z, k = 1) => pipe([[B.u0, -B.v * k, z], [B.u1, -B.v * k, z], [B.u1, B.v * k, z], [B.u0, B.v * k, z], [B.u0, -B.v * k, z]], 0.018, steel, true);
  return [
    ...openWheel(-0.6, 0.35, hu, false, { tyre: trim, tyreM: 0.085 }), ...openWheel(0.6, 0.35, hu, true, { tyre: trim, tyreM: 0.085 }),
    ...guard(-0.6, 28, 168, false), ...guard(0.6, 62, 158, true),
    // el cuadro: los dos tubos que bajan en curva del manubrio al sillín, el de abajo en ese y el del asiento
    ...pipe([head[1], [0.22, 0, 0.92], [0.05, 0, 0.89], [-0.1, 0, 0.81], [-0.22, 0, 0.72], rear], 0.045, paint),
    ...pipe([[0.37, 0, 0.78], [0.22, 0, 0.79], [0.06, 0, 0.75], [-0.08, 0, 0.68], [-0.19, 0, 0.6]], 0.035, paint),
    ...pipe([head[0], [0.35, 0, 0.6], [0.29, 0, 0.48], [0.19, 0, 0.41], BB], 0.05, paint),
    tube(BB, rear, 0.035, paint), tube(BB, [-0.22, 0, 0.84], 0.042, paint), tube(head[0], head[1], 0.06, paint),
    // el cubrecadena con su franja, y el plato
    { at: [BB[0], 0.2], size: [0.13, 0.05], z: [0.29, 0.51], ink: paint, wheel: true, wM: 0.02, hub: trim, hubK: 0.72 },
    box((BB[0] + rear[0]) / 2, 0.26, 0.33, 0.05, 0.37, 0.45, paint), box((BB[0] + rear[0]) / 2, 0.29, 0.28, 0.04, 0.395, 0.425, trim),
    // la parrilla de atrás, donde va la mochila (`cargo3d`), sobre sus patas
    ...[-0.32, 0, 0.32].map(v => tube([-0.42, v, 0.8], [-0.9, v, 0.8], 0.02, ink)),
    ...[-0.44, -0.66, -0.88].map(u => tube([u, -0.32, 0.8], [u, 0.32, 0.8], 0.02, ink)),
    ...sides(s => [tube([-0.7, s * 0.3, 0.8], [-0.6, s * 0.16, 0.36], 0.016, ink)]),
    // el sillín ancho, con su franja y la punta angosta
    tube([-0.22, 0, 0.84], [-0.25, 0, 0.93], 0.03, chrome),
    box(-0.31, 0, 0.09, 0.42, 0.92, 0.99, seat), box(-0.2, 0, 0.09, 0.2, 0.92, 0.98, seat), box(-0.35, 0, 0.045, 0.34, 0.99, 0.997, trim),
    ...sides(s => [box(-0.35, s * 0.2, 0.03, 0.08, 0.86, 0.92, chrome)]),
    // la horquilla y el manubrio que vuelve hacia atrás, con los puños del segundo color
    ...sides(s => [tube([0.355, s * 0.16, 0.8], [0.6, s * 0.16, 0.35], 0.03, paint, true)]),
    tube(head[1], [0.32, 0, 1.06], 0.035, ink, true),
    ...sides(s => [
      ...pipe([[0.32, 0, 1.06], [0.4, s * 0.3, 1.13], [0.36, s * 0.66, 1.13], [0.26, s * 0.82, 1.1]], 0.028, ink, true),
      tube([0.28, s * 0.8, 1.105], [0.1, s * 0.92, 1.075], 0.05, trim, true),
    ]),
    // la canasta de alambre: tres aros, el fondo y sus varillas
    ...loop(B.z1), ...loop((B.z0 + B.z1) / 2, 0.92), ...loop(B.z0, 0.84),
    ...sides(s => [0, 0.25, 0.5, 0.75, 1].map(k => B.u0 + (B.u1 - B.u0) * k).map(u => tube([u, s * B.v * 0.84, B.z0], [u, s * B.v, B.z1], 0.01, steel, true))),
    ...[B.u0, B.u1].flatMap(u => [-0.5, 0, 0.5].map(k => tube([u, k * B.v * 0.84, B.z0], [u, k * B.v, B.z1], 0.01, steel, true))),
    ...[-0.3, 0, 0.3].map(v => tube([B.u0, v, B.z0], [B.u1, v, B.z0], 0.012, steel, true)),
    // colgada del manubrio: dos ganchos que lo abrazan arriba y dos tirantes a la dirección abajo; el foco, al frente
    ...sides(s => [
      tube([0.4, s * 0.3, 1.13], [B.u0, s * 0.32, B.z1], 0.026, ink, true),
      tube([0.36, s * 0.08, 0.84], [B.u0 + 0.06, s * 0.24, B.z0], 0.02, ink, true),
    ]),
    box(B.u1 + 0.02, 0, 0.025, 0.18, 0.94, 1.02, cream, true),
  ];
}

// LA CHOPPER, la premium: rueda chica adelante y grande atrás, el cuadro de dos tubos con su consola, manubrio alto
// cromado, asiento banana con respaldo sobre resortes y la barra que lo abraza, guardabarros y cubrecadena cromados.
// `$roof` son los filetes del cuadro. El eje de los pedales a 0,36 m, el asiento a 0,90 y los puños a 1,32.
function chopper([hu]) {
  const BB = [0.09, 0, 0.36], rear = [-0.58, 0, 0.31], front = [0.7, 0, 0.23], head = [[0.45, 0, 0.6], [0.41, 0, 0.82]];
  const guard = (u, r, a0, a1, steer) => fender(u, r + 0.035, hu, a0, a1).map(([a, b]) => tube([a[0], 0, a[2] + r], [b[0], 0, b[2] + r], 0.06, chrome, steer));
  return [
    ...openWheel(-0.58, 0.31, hu, false, { tyreM: 0.06 }), ...openWheel(0.7, 0.23, hu, true, { tyreM: 0.05 }),
    ...guard(-0.58, 0.31, 30, 150, false), ...guard(0.7, 0.23, 50, 150, true),
    { at: [-0.58, 0.14], size: [0.12, 0.05], z: [0.21, 0.41], ink: cream, wheel: true, wM: 0.02, hub: chrome, hubK: 0.6 },
    // el cuadro: los dos tubos de arriba que siguen hasta atrás, el grueso de abajo, el del asiento y las vainas
    ...sides(s => [
      ...pipe([[0.43, s * 0.09, 0.74], [-0.26, s * 0.12, 0.66], [-0.66, s * 0.16, 0.62]], 0.028, paint),
      ...pipe([[-0.6, s * 0.16, 0.62], [-0.52, s * 0.16, 0.44], [-0.58, s * 0.16, 0.31]], 0.03, paint),
    ]),
    tube(head[0], BB, 0.066, paint), tube([0.36, 0.12, 0.575], [0.16, 0.12, 0.43], 0.018, trim), tube([0.36, -0.12, 0.575], [0.16, -0.12, 0.43], 0.018, trim),
    tube(BB, [-0.24, 0, 0.72], 0.05, paint), tube(head[0], head[1], 0.062, paint), tube(BB, rear, 0.03, paint),
    box(0.17, 0, 0.17, 0.15, 0.72, 0.775, ink), box(0.17, 0, 0.13, 0.08, 0.775, 0.782, trim),
    // el cubrecadena cromado y el plato
    { at: [BB[0], 0.2], size: [0.11, 0.05], z: [0.27, 0.45], ink, wheel: true, wM: 0.015, hub: chrome, hubK: 0.8 },
    box((BB[0] + rear[0]) / 2, 0.26, 0.29, 0.05, 0.34, 0.43, chrome),
    // el asiento banana, su respaldo y los resortes; la barra cromada sube por los lados y cierra arriba
    tube([-0.24, 0, 0.72], [-0.25, 0, 0.84], 0.035, chrome),
    box(-0.09, 0, 0.09, 0.2, 0.82, 0.88, seat), box(-0.28, 0, 0.12, 0.28, 0.83, 0.9, seat), box(-0.48, 0, 0.1, 0.34, 0.84, 0.92, seat),
    box(-0.6, 0, 0.05, 0.34, 0.9, 1.0, seat), box(-0.64, 0, 0.045, 0.34, 1.0, 1.1, seat), box(-0.675, 0, 0.04, 0.3, 1.1, 1.18, seat),
    ...sides(s => [
      ...[0, 1, 2, 3].map(i => box(-0.6, s * 0.32, 0.03, 0.08, 0.63 + i * 0.05, 0.655 + i * 0.05, i % 2 ? ink : chrome)),
      ...pipe([[-0.6, s * 0.36, 0.6], [-0.66, s * 0.38, 0.95], [-0.74, s * 0.36, 1.3], [-0.76, s * 0.22, 1.4], [-0.765, 0, 1.43]], 0.022, chrome),
      box(-0.63, s * 0.36, 0.05, 0.04, 0.88, 0.93, cream),
    ]),
    // la parrilla corta de atrás
    ...sides(s => [tube([-0.66, s * 0.28, 0.63], [-1.0, s * 0.26, 0.63], 0.018, chrome)]),
    ...[-0.8, -0.9, -1.0].map(u => tube([u, -0.27, 0.63], [u, 0.27, 0.63], 0.018, chrome)),
    // la horquilla, la potencia y el manubrio alto
    ...sides(s => [tube([0.44, s * 0.16, 0.64], [0.7, s * 0.16, 0.23], 0.03, paint, true)]),
    box(0.45, 0, 0.05, 0.4, 0.62, 0.66, paint, true),
    tube(head[1], [0.38, 0, 0.99], 0.034, chrome, true),
    ...sides(s => [
      ...pipe([[0.38, 0, 0.99], [0.39, s * 0.28, 1.0], [0.36, s * 0.52, 1.12], [0.32, s * 0.72, 1.3], [0.24, s * 0.8, 1.35]], 0.026, chrome, true),
      tube([0.26, s * 0.8, 1.35], [0.04, s * 0.84, 1.31], 0.045, ink, true),
      tube([0.24, s * 0.76, 1.33], [0.12, s * 0.74, 1.25], 0.014, chrome, true),
    ]),
    box(0.5, 0, 0.03, 0.22, 0.8, 0.88, cream, true),
  ];
}

// LA SCOOTER RETRO EN VÓXELES: la cola redondeada en escalones, el piso, el escudo de las piernas con su cajón,
// el guardafango sobre la rueda, la dirección con su faro y sus espejos redondos, el asiento acolchado, la parrilla
// y la placa; los rines en color. Las cotas que la persona usa quedan donde estaban: el asiento a 0,70 m sobre la
// punta de adelante de la cola (`driver.at`), el piso a 0,45 m (`driver.feet`) y el manubrio a 1,1 m (`hands`).
function scooter(base) {
  const wheels = base.filter(p => p.wheel).map(p => ({ ...p, hub: rim, hubK: 0.62 }));
  return [
    ...wheels,
    // la cola: cuatro capas que se angostan arriba y en las puntas
    box(-0.54, 0, 0.36, 0.42, 0.22, 0.28, paint),
    box(-0.55, 0, 0.41, 0.47, 0.28, 0.46, paint),
    box(-0.54, 0, 0.38, 0.44, 0.46, 0.53, paint),
    box(-0.53, 0, 0.32, 0.36, 0.53, 0.58, paint),
    ...sides(s => [
      // las rejillas del motor y la franja de la cola
      ...[0.33, 0.37, 0.41].map(z => box(-0.64, s * 0.475, 0.12, 0.01, z, z + 0.018, ink)),
      box(-0.55, s * 0.475, 0.36, 0.008, 0.29, 0.31, cream),
      // las direccionales del escudo
      box(0.47, s * 0.6, 0.03, 0.08, 0.84, 0.9, amber),
    ]),
    // el asiento acolchado y la parrilla con la placa
    box(-0.51, 0, 0.3, 0.36, 0.58, 0.7, paint),
    box(-0.45, 0, 0.32, 0.4, 0.7, 0.78, trim),
    box(-0.45, 0, 0.29, 0.36, 0.78, 0.84, trim),
    box(-0.8, 0, 0.1, 0.32, 0.6, 0.62, ink),
    box(-0.96, 0, 0.02, 0.16, 0.44, 0.5, red),
    box(-0.97, 0, 0.012, 0.24, 0.27, 0.38, cream),
    box(-0.98, 0, 0.004, 0.18, 0.3, 0.35, ink),
    // el piso y su alfombra, sobre el cuello que une la cola con el escudo
    box(0.12, 0, 0.3, 0.3, 0.24, 0.36, paint),
    box(0.11, 0, 0.27, 0.44, 0.36, 0.44, paint),
    box(0.13, 0, 0.22, 0.38, 0.44, 0.45, ink),
    // el escudo de las piernas, inclinado hacia adelante en escalones, y su cajón
    box(0.42, 0, 0.05, 0.6, 0.36, 0.72, paint),
    box(0.45, 0, 0.05, 0.56, 0.72, 0.9, paint),
    box(0.48, 0, 0.05, 0.46, 0.9, 1.0, paint),
    box(0.55, 0, 0.06, 0.44, 0.6, 0.82, trim),
    box(0.61, 0, 0.01, 0.07, 0.7, 0.75, amber),
    // la horquilla y el guardafango, que giran con el manubrio
    box(0.66, 0, 0.03, 0.1, 0.26, 0.58, ink, true),
    box(0.72, 0, 0.2, 0.32, 0.52, 0.58, paint, true),
    box(0.71, 0, 0.14, 0.26, 0.58, 0.62, paint, true),
    // la dirección: su cabeza, el faro, el manubrio, los puños y los espejos redondos
    box(0.52, 0, 0.09, 0.3, 0.98, 1.1, paint, true),
    box(0.61, 0, 0.02, 0.13, 1.01, 1.08, cream, true),
    box(0.62, 0, 0.006, 0.07, 1.03, 1.06, shine, true),
    box(0.5, 0, 0.035, 0.86, 1.08, 1.12, ink, true),
    ...sides(s => [
      box(0.5, s * 0.86, 0.05, 0.12, 1.07, 1.13, trim, true),
      box(0.47, s * 0.6, 0.012, 0.025, 1.12, 1.3, ink, true),
      box(0.47, s * 0.62, 0.025, 0.12, 1.3, 1.38, lilac, true),
      box(0.475, s * 0.62, 0.006, 0.07, 1.32, 1.36, shine, true),
    ]),
  ];
}

// ——— LOS VEHÍCULOS DEL JUGADOR EN VÓXELES, SEGÚN SUS REFERENCIAS ———
// `H` = el medio largo y el medio ancho de verdad (`realM` / 2): con él, lo que se mide en metros —un vaso, un faro, un
// grosor— se pasa a fracciones sin que el largo del vehículo lo estire. `$light`/`$shade`: el canto claro y el oscuro
// de la pintura (`vehicles.js → partColor`).
const fr = (H) => [(m) => m / H[0], (m) => m / H[1]];
const ball = (u, v, z, rM, color) => ({ ball: [u, v, z], rM, ink: color });

/** EL CHURCHILL EN VÓXELES: el vaso que se abre hacia arriba, el hielo raspado con sirope en un domo que baja al
 *  derretirse (`melt` 0…1), la bola de helado y la pajilla. Sus tintas son las del vaso de la carga
 *  (`actors.json → forms.cargoCup`). (u0, v0, z0) en metros desde el centro del vehículo; `k` su escala. */
export function churchill(H, u0, v0, z0, k = 1, melt = 0) {
  const [fu, fv] = fr(H), out = [], at = (r, a, b, color) => box(fu(u0), fv(v0), fu(r * k), fv(r * k), z0 + a * k, z0 + b * k, color);
  out.push(at(0.05, 0, 0.05, CUP.cup), at(0.06, 0.05, 0.1, CUP.cup), at(0.07, 0.1, 0.15, CUP.cup), at(0.075, 0.15, 0.165, CUP.rim));
  const h = 1 - 0.7 * Math.max(0, Math.min(1, melt));
  let z = 0.165;
  for (const [r, t] of [[0.072, 0.035], [0.058, 0.03], [0.04, 0.025]]) { out.push(at(r, z, z + t * h, CUP.syrup)); z += t * h; }
  out.push(ball(fu(u0), fv(v0), z0 + (z + 0.02) * k, 0.035 * k, cream));
  out.push(tube([fu(u0 + 0.025 * k), fv(v0), z0 + 0.12 * k], [fu(u0 + 0.06 * k), fv(v0), z0 + 0.33 * k], 0.014 * k, CUP.straw));
  return out;
}

/** LETRAS DE VÓXEL (3x5) en una cara que mira adelante (`dir` 1) o atrás (-1), centradas en el ancho `vHalf`. */
const FONT = { C: ["111", "100", "100", "100", "111"], H: ["101", "101", "111", "101", "101"], U: ["101", "101", "101", "101", "111"],
  R: ["110", "101", "110", "101", "101"], I: ["111", "010", "010", "010", "111"], L: ["100", "100", "100", "100", "111"] };
function voxelText(text, u, z0, z1, vHalf, color, dir = 1) {
  const cols = text.length * 4 - 1, px = (2 * vHalf) / cols, pz = (z1 - z0) / 5, out = [];
  [...text].forEach((ch, k) => (FONT[ch] || []).forEach((row, r) => [...row].forEach((bit, c) => {
    if (bit !== "1") return;
    // de frente, la derecha del vehículo (+v) queda a la izquierda de quien mira: la primera letra va en +v
    const v = dir * (vHalf - (k * 4 + c + 0.5) * px);
    out.push(box(u, v, 0.006, px / 2, z1 - (r + 1) * pz, z1 - r * pz, color));
  })));
  return out;
}

/** UN DIBUJO DE PÍXELES en el costado (`s` el lado), filas de arriba abajo; cada letra es una tinta de `inks`. */
function sidePixels(grid, inks, u0, v, zTop, pu, pz, s) {
  const out = [];
  grid.forEach((row, r) => [...row].forEach((ch, c) => {
    if (!inks[ch]) return;
    out.push(box(u0 + (c - (row.length - 1) / 2) * pu * s, s * v, pu / 2, 0.004, zTop - (r + 1) * pz, zTop - r * pz, inks[ch]));
  }));
  return out;
}

// EL PICKUP CLÁSICO (la referencia naranja): capó redondeado con su canto claro, cabina ABIERTA —sin vidrios, se ve
// quién maneja—, techo, cajón hueco con su forro, guardafangos sombreados, estribos, parrilla, faros y defensas.
// Cotas del chofer: asiento a 0,62 m en u 0,02, el timón en u 0,21 a 1 m, el piso a 0,5.
function pickup(base, H) {
  const wheels = base.filter(p => p.wheel).map(p => ({ ...p, hub: steel, hubK: 0.55 }));
  return [
    ...wheels,
    box(0, 0, 0.94, 0.78, 0.26, 0.41, ink),
    // el capó y la trompa redondeada
    box(0.66, 0, 0.32, 0.9, 0.41, 0.98, paint),
    box(0.64, 0, 0.3, 0.88, 0.98, 1.04, light),
    box(0.975, 0, 0.025, 0.86, 0.41, 0.93, paint),
    // la parrilla, los faros, la defensa y la placa
    box(1.0, 0, 0.008, 0.42, 0.55, 0.8, ink),
    ...[-0.3, -0.15, 0, 0.15, 0.3].map(v => box(1.006, v, 0.004, 0.03, 0.58, 0.77, steel)),
    ...sides(s => [box(0.997, s * 0.66, 0.01, 0.14, 0.74, 0.9, cream), box(0.99, s * 0.66, 0.01, 0.17, 0.72, 0.92, steel)]),
    box(1.0, 0, 0.03, 0.94, 0.33, 0.46, steel),
    box(1.03, 0, 0.004, 0.14, 0.36, 0.43, cream),
    // la cabina abierta: piso, tablero, asiento, puertas con su canto, parales y techo
    box(0.09, 0, 0.25, 0.84, 0.41, 0.5, ink),
    box(0.31, 0, 0.03, 0.84, 0.5, 1.06, ink),
    box(0.0, 0, 0.1, 0.8, 0.5, 0.62, seat),
    box(-0.11, 0, 0.03, 0.8, 0.62, 1.22, seat),
    tube([0.31, 0, 0.92], [0.22, 0, 1.0], 0.04, ink), box(0.21, 0, 0.015, 0.24, 0.95, 1.05, ink),
    ...sides(s => [
      box(0.09, s * 0.865, 0.25, 0.045, 0.41, 1.1, paint),
      box(0.09, s * 0.87, 0.25, 0.042, 1.06, 1.11, light),
      box(0.0, s * 0.913, 0.03, 0.004, 0.9, 0.94, steel),
      tube([0.33, s * 0.86, 1.08], [0.2, s * 0.86, 1.77], 0.09, paint),
      box(0.34, s * 0.99, 0.02, 0.06, 1.18, 1.3, ink),
    ]),
    box(-0.145, 0, 0.03, 0.9, 0.41, 1.78, paint),
    box(0.02, 0, 0.19, 0.9, 1.74, 1.8, paint),
    box(0.02, 0, 0.18, 0.86, 1.8, 1.83, light),
    // los estribos, los guardafangos sombreados y la línea baja de la carrocería
    ...sides(s => [
      box(0.0, s * 0.97, 0.38, 0.05, 0.34, 0.4, board),
      box(0.6, s * 0.904, 0.17, 0.004, 0.41, 0.72, shade),
      box(-0.55, s * 0.904, 0.17, 0.004, 0.41, 0.72, shade),
      box(0.66, s * 0.904, 0.32, 0.004, 0.41, 0.46, shade),
      box(-0.58, s * 0.904, 0.42, 0.004, 0.41, 0.46, shade),
    ]),
    // el cajón hueco: el forro (`$roof`), sus costados con el canto claro, la compuerta y las calaveras
    box(-0.58, 0, 0.42, 0.84, 0.41, 0.75, trim),
    ...sides(s => [
      box(-0.58, s * 0.9, 0.43, 0.06, 0.41, 1.14, paint),
      box(-0.58, s * 0.9, 0.43, 0.065, 1.14, 1.18, light),
      box(-1.0, s * 0.8, 0.008, 0.07, 0.8, 1.0, red),
    ]),
    box(-0.985, 0, 0.015, 0.9, 0.41, 1.14, paint),
    box(-0.985, 0, 0.016, 0.9, 1.14, 1.18, light),
    box(-1.0, 0, 0.03, 0.94, 0.33, 0.45, steel),
  ];
}

// EL JEEP (la referencia verde): abierto, con el marco del parabrisas sin vidrio y la barra antivuelco, capó con su
// parrilla de ranuras y los faros redondos, guardafangos anchos (`$roof`), defensa clara, llantas grandes y dos
// asientos; quien maneja va a la izquierda. Cotas: asiento a 0,85 m en u 0,08 y v -0,38; el timón en u 0,3.
function jeep(base, H) {
  const wheels = base.filter(p => p.wheel).map(p => ({ ...p, hub: steel, hubK: 0.5 }));
  return [
    ...wheels,
    box(0, 0, 0.9, 0.7, 0.42, 0.6, ink),
    ...[0.62, -0.6].map(u => box(u, 0, 0.05, 0.86, 0.34, 0.46, ink)),
    // la tina: piso, costados (bajan en la puerta), atrás con sus calaveras
    box(-0.2, 0, 0.66, 0.84, 0.6, 0.72, ink),
    ...sides(s => [
      box(-0.45, s * 0.87, 0.41, 0.05, 0.6, 1.15, paint),
      box(-0.45, s * 0.875, 0.41, 0.05, 1.12, 1.17, light),
      box(0.18, s * 0.87, 0.22, 0.05, 0.6, 0.98, paint),
      box(0.18, s * 0.875, 0.22, 0.05, 0.95, 1.0, light),
      box(-0.88, s * 0.72, 0.008, 0.06, 0.88, 1.04, red),
    ]),
    box(-0.86, 0, 0.03, 0.92, 0.6, 1.15, paint),
    box(-0.86, 0, 0.032, 0.92, 1.12, 1.17, light),
    // el capó, la parrilla de ranuras, los faros redondos y la defensa clara
    box(0.68, 0, 0.28, 0.84, 0.6, 1.12, paint),
    box(0.68, 0, 0.27, 0.8, 1.12, 1.15, light),
    box(0.962, 0, 0.008, 0.5, 0.66, 1.06, shade),
    ...[-0.3, -0.15, 0, 0.15, 0.3].map(v => box(0.968, v, 0.004, 0.04, 0.72, 1.0, ink)),
    ...sides(s => [box(0.97, s * 0.66, 0.008, 0.13, 0.82, 1.0, cream), box(0.966, s * 0.66, 0.008, 0.17, 0.79, 1.03, steel)]),
    box(1.0, 0, 0.04, 1.0, 0.52, 0.68, cream),
    // los guardafangos anchos sobre las llantas
    ...sides(s => [-0.6, 0.62].flatMap(u => [
      box(u, s * 0.93, 0.27, 0.08, 0.84, 0.92, trim),
      box(u + 0.26, s * 0.93, 0.02, 0.08, 0.6, 0.92, trim),
      box(u - 0.26, s * 0.93, 0.02, 0.08, 0.6, 0.92, trim),
    ])),
    // el parabrisas sin vidrio y la barra antivuelco
    ...sides(s => [box(0.42, s * 0.82, 0.02, 0.04, 1.12, 1.76, ink)]),
    box(0.42, 0, 0.02, 0.86, 1.7, 1.77, ink),
    box(0.42, 0, 0.02, 0.86, 1.12, 1.18, ink),
    ...sides(s => [
      box(-0.38, s * 0.8, 0.025, 0.045, 1.15, 1.86, ink),
      box(0.02, s * 0.8, 0.4, 0.03, 1.8, 1.86, ink),
      box(0.44, s * 0.99, 0.02, 0.06, 1.2, 1.32, ink),
    ]),
    box(-0.38, 0, 0.025, 0.84, 1.8, 1.86, ink),
    // los asientos y el timón, del lado de quien maneja
    ...sides(s => [box(0.08, s * 0.38, 0.12, 0.3, 0.72, 0.85, seat), box(-0.06, s * 0.38, 0.03, 0.3, 0.85, 1.32, seat)]),
  ];
}

// EL TUK-TUK (la referencia azul y amarilla): trompa angosta sobre la rueda de adelante con su faro redondo, el
// parabrisas abierto, el techo redondeado de franjas que cubre a quien maneja y a los pasajeros, la banca a cuadros
// y los parales. Cotas: asiento a 0,95 m en u 0,38; el manubrio en u 0,62 a 1,28; el piso a 0,52.
function tuktuk(base, H) {
  const wheels = base.filter(p => p.wheel).map(p => ({ ...p, hub: steel, hubK: 0.55 }));
  const checks = [];
  for (let i = 0; i < 2; i++) for (let j = 0; j < 3; j++) {
    if ((i + j) % 2) checks.push(box(-0.6 + (i - 0.5) * 0.26, (j - 1) * 0.56, 0.13, 0.28, 0.9, 0.905, paint));
  }
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
    if ((i + j) % 2 === 0) checks.push(box(-0.828, (j - 1) * 0.56, 0.004, 0.28, 0.92 + i * 0.21, 1.13 + i * 0.21, paint));
  }
  return [
    ...wheels,
    box(-0.25, 0, 0.73, 0.86, 0.3, 0.45, ink),
    // la trompa, su canto amarillo, el guardafango de la rueda de adelante y el faro
    box(0.72, 0, 0.26, 0.4, 0.45, 1.05, paint),
    box(0.72, 0, 0.26, 0.41, 1.0, 1.06, trim),
    box(0.8, 0, 0.17, 0.21, 0.6, 0.67, paint, true),
    box(0.985, 0, 0.012, 0.16, 0.78, 1.0, trim),
    box(0.995, 0, 0.008, 0.11, 0.82, 0.96, cream),
    ...sides(s => [box(0.95, s * 0.3, 0.02, 0.06, 0.95, 1.02, amber)]),
    // el puesto del chofer: piso, asiento, respaldo y manubrio
    box(0.38, 0, 0.12, 0.62, 0.45, 0.52, paint),
    box(0.36, 0, 0.1, 0.46, 0.52, 0.95, seat),
    box(0.22, 0, 0.03, 0.62, 0.95, 1.5, seat),
    tube([0.7, 0, 1.0], [0.63, 0, 1.27], 0.04, ink), tube([0.62, -0.3, 1.29], [0.62, 0.3, 1.29], 0.035, steel),
    ...sides(s => [tube([0.62, s * 0.28, 1.29], [0.6, s * 0.5, 1.27], 0.055, ink)]),
    // la caja de pasajeros: costados con su franja, el respaldo, la banca a cuadros y las calaveras
    ...sides(s => [
      box(-0.38, s * 0.9, 0.6, 0.05, 0.45, 1.0, paint),
      box(-0.38, s * 0.905, 0.6, 0.05, 0.8, 0.86, trim),
      box(0.3, s * 0.72, 0.1, 0.05, 0.45, 1.05, paint),
      box(-0.55, s * 0.86, 0.3, 0.16, 0.62, 0.69, paint),
      box(-0.99, s * 0.6, 0.008, 0.08, 0.6, 0.76, red),
    ]),
    box(-0.95, 0, 0.05, 0.94, 0.45, 1.05, paint),
    box(-0.95, 0, 0.051, 0.94, 0.8, 0.86, trim),
    box(-0.6, 0, 0.26, 0.84, 0.45, 0.7, paint),
    box(-0.6, 0, 0.26, 0.84, 0.7, 0.9, trim),
    box(-0.88, 0, 0.05, 0.84, 0.9, 1.55, trim),
    ...checks,
    // los parales y el marco del parabrisas (sin vidrio)
    ...sides(s => [
      box(-0.97, s * 0.9, 0.02, 0.04, 1.05, 2.42, ink),
      box(0.2, s * 0.88, 0.02, 0.04, 1.05, 2.42, ink),
      box(0.6, s * 0.62, 0.02, 0.05, 1.05, 2.42, trim),
    ]),
    box(0.6, 0, 0.02, 0.66, 2.2, 2.42, trim),
    box(0.6, 0, 0.02, 0.66, 1.05, 1.12, trim),
    // el techo redondeado con sus franjas
    box(-0.14, 0, 0.88, 0.98, 2.42, 2.5, paint),
    box(-0.14, 0, 0.86, 0.86, 2.5, 2.57, paint),
    box(-0.14, 0, 0.84, 0.62, 2.57, 2.62, paint),
    ...[-0.86, -0.5, -0.14, 0.22, 0.58].flatMap(u => [
      box(u, 0, 0.02, 0.985, 2.42, 2.505, trim), box(u, 0, 0.02, 0.865, 2.5, 2.575, trim), box(u, 0, 0.02, 0.625, 2.57, 2.625, trim),
    ]),
    ...sides(s => [box(-0.14, s * 0.985, 0.88, 0.012, 2.4, 2.46, trim)]),
    box(0.735, 0, 0.01, 0.98, 2.4, 2.48, trim),
  ];
}

// EL CAMIÓN DE HELADOS (la referencia rosada): cabina con el parabrisas y las ventanas ABIERTOS —se ve quién
// maneja—, el rótulo CHURCHILL en vóxeles sobre el techo, la caja con su ventanilla de servicio, su toldo y su
// mostrador, un cono pintado en cada costado, parrilla, faros redondos y defensas. `$color` es la parte de arriba
// y `$roof` la franja de abajo y el rótulo. Cotas: asiento a 0,62 m en u 0,5; el timón en u 0,73; el piso a 0,48.
function iceCreamVan(base, H) {
  const wheels = base.filter(p => p.wheel).map(p => ({ ...p, at: [p.at[0] > 0 ? 0.62 : -0.6, p.at[1]], hub: steel, hubK: 0.5 }));
  const coneArt = [" ppp ", "pwppp", "ppppp", "ttttt", " ttt ", " ttt ", "  t  "];
  const coneInk = { p: trim, w: cream, t: cone };
  return [
    ...wheels,
    box(0, 0, 0.96, 0.84, 0.24, 0.32, ink),
    // la caja de atrás: franja de abajo, cuerpo, techo
    box(-0.35, 0, 0.65, 0.92, 0.32, 0.95, trim),
    box(-0.35, 0, 0.65, 0.92, 0.95, 2.05, paint),
    box(-0.36, 0, 0.62, 0.89, 2.05, 2.1, paint),
    ...sides(s => [
      // la ventanilla de servicio, su toldo y el mostrador
      box(-0.45, s * 0.922, 0.3, 0.004, 1.15, 1.7, ink),
      box(-0.45, s * 1.0, 0.33, 0.08, 1.72, 1.79, trim),
      box(-0.45, s * 0.98, 0.32, 0.06, 1.1, 1.15, cream),
      ...sidePixels(coneArt, coneInk, -0.82, 0.924, 1.72, 0.03, 0.07, s),
      box(-1.0, s * 0.75, 0.008, 0.08, 0.6, 0.85, red),
      box(0.33, s * 0.88, 0.03, 0.04, 0.95, 2.05, paint),
    ]),
    box(-1.0, 0, 0.004, 0.01, 0.34, 1.95, ink),
    box(-1.01, 0, 0.02, 0.94, 0.3, 0.42, steel),
    // la cabina abierta: piso, trompa con parrilla y faros, puertas, parales, techo
    box(0.64, 0, 0.32, 0.88, 0.32, 0.48, ink),
    box(0.9, 0, 0.1, 0.92, 0.32, 0.95, trim),
    box(1.0, 0, 0.008, 0.42, 0.45, 0.75, ink),
    ...[-0.28, -0.14, 0, 0.14, 0.28].map(v => box(1.005, v, 0.004, 0.025, 0.48, 0.72, steel)),
    ...sides(s => [
      box(1.0, s * 0.66, 0.01, 0.13, 0.58, 0.78, cream), box(0.996, s * 0.66, 0.01, 0.16, 0.56, 0.8, steel),
      box(0.6, s * 0.88, 0.3, 0.04, 0.32, 0.95, trim),
      box(0.96, s * 0.88, 0.04, 0.04, 0.95, 1.95, paint),
      box(0.64, s * 0.88, 0.33, 0.04, 1.85, 1.95, paint),
      box(0.97, s * 0.99, 0.02, 0.05, 1.3, 1.5, ink),
    ]),
    box(0.93, 0, 0.07, 0.92, 0.95, 1.05, paint),
    box(0.975, 0, 0.02, 0.92, 1.85, 1.95, paint),
    box(0.985, 0, 0.012, 0.025, 1.05, 1.85, paint),
    box(0.64, 0, 0.34, 0.92, 1.95, 2.05, paint),
    box(1.01, 0, 0.025, 0.95, 0.3, 0.42, steel),
    box(1.04, 0, 0.004, 0.15, 0.33, 0.4, cream),
    // el tablero, el timón, el asiento y su respaldo
    box(0.86, 0, 0.05, 0.84, 0.48, 1.05, ink),
    box(0.5, 0, 0.1, 0.5, 0.48, 0.62, seat),
    box(0.38, 0, 0.03, 0.5, 0.62, 1.25, seat),
    // EL RÓTULO, con CHURCHILL adelante y atrás
    ...sides(s => [box(0.68, s * 0.6, 0.02, 0.03, 2.05, 2.22, steel)]),
    box(0.68, 0, 0.035, 0.9, 2.2, 2.62, trim),
    ...voxelText("CHURCHILL", 0.718, 2.27, 2.55, 0.8, cream, 1),
    ...voxelText("CHURCHILL", 0.642, 2.27, 2.55, 0.8, cream, -1),
  ];
}

// EL TURBO (la referencia del kart de fórmula): chasis de carbono, nariz en escalones con sus franjas,
// alerón de adelante y de atrás con placas, asiento de cubo, el timón a la mano y, DONDE IBAN LOS COHETES, DOS
// CHURCHILLS. `$roof` son las franjas. Cotas: asiento a 0,35 m en u -0,2; el timón en u 0,03 a 0,84.
function turbo(base, H) {
  const wheels = base.filter(p => p.wheel).map(p => ({ ...p, hub: steel, hubK: 0.5 }));
  return [
    ...wheels,
    // el chasis, del mismo ancho de punta a punta
    box(-0.1, 0, 0.72, 0.36, 0.12, 0.22, carbon),
    // la nariz en escalones, sus dos franjas y las rejillas
    box(0.45, 0, 0.35, 0.3, 0.22, 0.5, paint),
    box(0.47, 0, 0.31, 0.24, 0.5, 0.58, paint),
    box(0.86, 0, 0.09, 0.22, 0.22, 0.44, paint),
    ...sides(s => [
      box(0.47, s * 0.09, 0.31, 0.035, 0.58, 0.587, trim),
      box(0.86, s * 0.09, 0.09, 0.035, 0.44, 0.447, trim),
      box(0.95, s * 0.09, 0.002, 0.035, 0.22, 0.44, trim),
    ]),
    ...[-0.12, -0.04, 0.04, 0.12].map(v => box(0.28, v, 0.03, 0.02, 0.58, 0.6, ink)),
    // el alerón de adelante con sus franjas y placas
    box(1.0, 0, 0.06, 0.96, 0.16, 0.22, paint),
    ...sides(s => [
      box(1.0, s * 0.78, 0.062, 0.07, 0.16, 0.223, trim),
      box(1.0, s * 0.97, 0.07, 0.025, 0.12, 0.34, paint),
      box(1.0, s * 0.975, 0.071, 0.026, 0.2, 0.26, trim),
    ]),
    // el asiento de cubo, el timón con sus puños
    box(-0.255, 0, 0.085, 0.24, 0.22, 0.35, seat),
    box(-0.33, 0, 0.035, 0.24, 0.35, 0.85, seat),
    box(-0.34, 0, 0.04, 0.14, 0.85, 0.95, seat),
    // el motor, el eje, el alerón de atrás en sus patas
    box(-0.56, 0, 0.14, 0.26, 0.22, 0.55, carbon),
    box(-0.65, 0, 0.04, 0.8, 0.22, 0.32, ink),
    ...sides(s => [
      box(-0.86, s * 0.08, 0.02, 0.03, 0.55, 1.0, carbon),
      box(-0.9, s * 0.3, 0.092, 0.1, 1.0, 1.072, trim),
      box(-0.9, s * 0.975, 0.1, 0.02, 0.92, 1.14, paint),
    ]),
    box(-0.9, 0, 0.09, 0.97, 1.0, 1.07, paint),
    // los dos churchills, donde iban los cohetes
    ...[-1, 1].flatMap(s => churchill(H, -0.66 * H[0], s * 0.36 * H[1], 0.55, 2.2)),
  ];
}

/** EL VOLANTE DE CARRERAS (`wheel.race`, en fracciones de `rM`, sólo el lado derecho: el otro es su espejo): el marco achatado, los
 *  puños de color, el tablero con su pantalla, la fila de luces, los botones y las dos paletas de los cambios por detrás. */
function raceWheel(R, c, w, turn, color, column) {
  const Q = w.race, D = V3D.details, at = (x, y, out = 0) => wheelAt(c, w.tiltDeg, turn, [x * w.rM, y * w.rM, out * w.rM]), both = f => { f(1); f(-1); };
  const plate = ([x, y, hw, hh, out], ink) => R.poly([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => at(x + a * hw, y + b * hh, out)), color(ink));
  R.line(column, w.tubeM * 1.8, color(D.steel));
  both(s => {
    for (const path of [Q.top, Q.bottom, Q.arm]) R.line(path.map(([x, y]) => at(s * x, y)), w.tubeM * 0.8, color(D.ink));
    R.line(Q.grip.map(([x, y]) => at(s * x, y)), w.tubeM, color(Q.gripInk));
    for (const [x, y] of Q.grip) R.ball(at(s * x, y), w.tubeM * 0.62, color(D.ink), 8);
    R.line(Q.paddle.map(([x, y, o]) => at(s * x, y, o)), w.tubeM * 0.6, color(Q.paddleInk));
  });
  // el tablero: una caja de canto grueso, con la cara hacia quien maneja
  const [hw, hh, d] = Q.panel, ring = o => [[-hw, -hh * 0.6], [-hw * 0.6, -hh], [hw * 0.6, -hh], [hw, -hh * 0.6], [hw, hh * 0.7], [hw * 0.8, hh], [-hw * 0.8, hh], [-hw, hh * 0.7]].map(([x, y]) => at(x, y, o)), A = ring(-d), B = ring(d);
  R.poly(B, color(D.carbon)); R.poly([...A].reverse(), color(D.ink)); A.forEach((p, i) => { const n = (i + 1) % A.length; R.poly([p, A[n], B[n], B[i]], color(D.ink)); });
  plate([...Q.screen, d + 0.02], Q.screenInk); for (const [x, y, a, b, ink] of Q.marks) plate([x, y, a, b, d + 0.04], ink);
  for (const [x, y, ink] of Q.buttons) R.ball(at(x, y, d + 0.02), w.rM * 0.075, color(ink), 8);
}
/** Su volante, si lo tiene (`driver.wheel`: del registro del jugador o del tráfico), frente al asiento de quien maneja. */
function steeringOf(key) {
  const d = REGISTRY.vehicles[key]?.driver ?? ACTORS.actors.traffic.kinds[key]?.driver;
  return d?.wheel ? [{ steering: d.wheel, v: d.handsOnSeat ? d.at[1] : 0 }] : [];
}
/** La receta 3D detallada de un vehículo. `realM` (largo y ancho de verdad) deja medir en metros lo que tiene que
 *  ser redondo o del tamaño de una persona —un vaso, un faro— sin que el largo del vehículo lo estire. */
export function detailBody(key, base, realM = null) {
  if (!base) return [];
  if (!cache.has(base)) cache.set(base, [...body(key, base, realM ? [realM[0] / 2, realM[1] / 2] : [2.2, 0.9]), ...steeringOf(key)]);
  return cache.get(base);
}

// Las lanchas del lienzo tienen la planta dibujada. En el expositor el casco
// se estrecha hacia la proa y cada modelo conserva su cubierta y motor.
function showroomBody(key, veh) {
  if (veh.body3d) {
    // lo que la receta mide en metros sale de la máquina SIN `bodyK`: `rigBoxes` la agranda entera después
    const k = veh.bodyK || 1;
    return detailBody(key, veh.body3d, veh.realM?.map(m => m / k));
  }
  if (veh.medium !== VEHICLE_MEDIUM.WATER) {
    return detailBody("car", ACTORS.actors.traffic.kinds.car.body3d)
      .map(p => p.ink === "$tyres" ? { ...p, ink } : p);
  }
  const taxi = key === "lanchataxi", fast = key === "deslizador";
  return [
    ...[1, 0.93, 0.8, 0.6, 0.36, 0.15].flatMap((width, i) => {
      const u = i ? 0.12 + i * 0.16 : -0.33, l = i ? 0.08 : 0.53;
      return [
        box(u, 0, l, width * 0.86, 0, 0.3, ink),
        box(u, 0, l, width, 0.3, 0.68, paint),
        box(u, 0, l, width, 0.68, 0.77, trim),
      ];
    }),
    box(-0.24, 0, 0.53, 0.79, 0.77, 0.79, cream),
    box(-0.94, 0, 0.08, 0.24, 0.18, 1, ink),
    box(0.14, 0, 0.06, fast ? 0.68 : 0.36, 0.79, 1.12, glass),
    ...[-0.61, -0.29].map(u => box(u, 0, 0.09, 0.7, 0.79, 0.92, trim)),
    ...(taxi ? [
      ...sides(s => [-0.72, 0.12].map(u => box(u, s * 0.76, 0.03, 0.05, 0.76, 1.88, ink))),
      box(-0.3, 0, 0.54, 0.94, 1.88, 2.02, trim),
    ] : []),
  ];
}

// LOS MOTIVOS PREMIUM (`economy.json → colors.premium[*].pattern`), en coordenadas del panel (-1 a 1 a lo largo y a lo
// ancho). `band(x, y, medio largo, medio ancho, color)`; cada diseño es de un solo vehículo y escoge su motivo aquí.
const PATTERNS = {
  meta(band, trim, accent) {
    for (let i = 0; i < 6; i++) for (let j = 0; j < 2; j++) band((i - 2.5) / 3, (j - 0.5) * 0.26, 1 / 6, 0.13, (i + j) % 2 ? trim : accent);
  },
  marea(band, trim, accent) {
    for (let i = 0; i < 8; i++) {
      const y = Math.sin(i * Math.PI / 4) * 0.32;
      band((i - 3.5) / 4, y, 0.125, 0.19, trim);
      band((i - 3.5) / 4, y + 0.30, 0.125, 0.05, accent);
    }
  },
  ocaso(band, trim, accent) {
    band(0, -0.32, 1, 0.32, trim); band(0, 0.13, 1, 0.08, accent); band(0, 0.37, 1, 0.035, accent);
  },
  gemelas(band, trim, accent) {
    for (const s of [-1, 1]) { band(0, s * 0.21, 1, 0.13, trim); band(0, s * 0.46, 1, 0.028, accent); }
  },
  rasta(band, trim, accent) { band(0, 0, 1, 0.3, trim); band(0, 0.66, 1, 0.34, accent); },
  olas(band, trim, accent) {
    for (const s of [-1, 1]) for (let i = 0; i < 8; i++) {
      const y = s * (0.5 + Math.sin(i * Math.PI / 2) * 0.12);
      band((i - 3.5) / 4, y, 0.125, 0.13, trim); band((i - 3.5) / 4, y - s * 0.2, 0.125, 0.045, accent);
    }
  },
  barras(band, trim, accent) {
    for (let i = 0; i < 4; i++) { band(-0.78 + i * 0.52, 0, 0.13, 0.96, trim); band(-0.62 + i * 0.52, 0, 0.025, 0.96, accent); }
  },
  llamas(band, trim, accent) {
    // las lenguas salen de adelante y se afinan hacia atrás
    [-0.72, -0.24, 0.24, 0.72].forEach((y, k) => {
      const reach = k % 3 ? 1.5 : 1.05;
      for (let i = 0; i < 5; i++) {
        const l = reach / 5, x = 1 - l * (i + 0.5), w = 0.23 * (1 - i / 5.5);
        band(x, y, l / 2, w, trim);
        if (i < 3) band(x, y, l / 2, w * 0.45, accent);
      }
    });
  },
  manchas(band, trim, accent) {
    for (const [x, y, l, w, second] of [[-0.75, -0.5, 0.2, 0.3], [-0.6, 0.45, 0.17, 0.26, 1], [-0.25, -0.1, 0.22, 0.24], [-0.05, 0.7, 0.2, 0.2],
      [0.05, -0.7, 0.18, 0.2, 1], [0.35, 0.3, 0.2, 0.28], [0.55, -0.35, 0.2, 0.26], [0.8, 0.6, 0.15, 0.26, 1]]) {
      band(x, y, l, w, second ? accent : trim); band(x + 0.06, y + 0.12, l * 0.6, w * 0.9, second ? accent : trim);
    }
  },
  chispas(band, trim, accent) {
    band(0, -0.86, 1, 0.06, trim); band(0, 0.86, 1, 0.06, trim);
    for (const [x, y, k] of [[-0.7, -0.3, 1], [-0.35, 0.4, 0], [0, -0.1, 1], [0.35, 0.45, 1], [0.6, -0.4, 0], [0.85, 0.15, 1]]) {
      band(x, y, 0.075, 0.04, k ? trim : accent); band(x, y, 0.022, 0.13, k ? trim : accent);
    }
  },
  // la rueda de la carreta típica: rayos en dos tonos alrededor de un centro
  carreta(band, trim, accent) {
    band(0, -0.9, 1, 0.06, accent); band(0, 0.9, 1, 0.06, accent);
    for (let i = 0; i < 12; i++) for (let r = 1; r < 4; r++) {
      const a = i * Math.PI / 6;
      band(Math.cos(a) * r * 0.17, Math.sin(a) * r * 0.24, 0.045 + r * 0.012, 0.055 + r * 0.02, i % 2 ? trim : accent);
    }
    band(0, 0, 0.09, 0.13, trim);
  },
};
PATTERNS.oro = PATTERNS.gemelas;

// Acabados del taller. Cada panel sigue la superficie del modelo en el
// lienzo y en 3D. Las franjas se arman una sola vez por vehículo pintado.
const finishes = [new WeakMap(), new WeakMap()];
export function displayBody(key, veh, detailed = true) {
  if (!veh.finish) return detailed ? showroomBody(key, veh) : veh.body3d;
  const models = finishes[Number(detailed)];
  if (models.has(veh)) return models.get(veh);
  const { pattern, trim, accent } = veh.finish;
  const base = detailed ? showroomBody(key, veh) : veh.body3d;
  const parts = base.map(p => p.wheel ? { ...p, hub: pattern === "oro" ? trim : accent } : p);

  // Coordenadas locales del panel, de -1 a 1, para poder llevar un mismo
  // motivo del capó de un jeep a la cubierta de una lancha.
  const panel = (u, length, width, z, steer = false) => {
    const band = (x, y, l, w, color) => parts.push(box(u + x * length, y * width,
      l * length, w * width, z + 0.001, z + 0.01, color, steer));
    PATTERNS[pattern]?.(band, trim, accent);
  };
  switch (key) {
    case "bici":
      // El cuadro no tiene capó: el detalle va en el cubrecadena, el tubo de arriba, los guardabarros y el manubrio.
      // La goma y los puños ya son del segundo tono (`$roof`).
      parts.push(box(-0.33, 0.3, 0.22, 0.04, 0.392, 0.428, accent),
        ...pipe([[0.22, 0, 0.945], [0.05, 0, 0.915], [-0.1, 0, 0.835]], 0.03, accent),
        tube([-0.5, 0, 0.745], [-0.7, 0, 0.745], 0.05, accent), tube([0.5, 0, 0.745], [0.62, 0, 0.75], 0.05, accent, true),
        box(-0.35, 0, 0.045, 0.34, 0.998, 1.002, accent));
      break;
    case "chopper":
      parts.push(box(0.17, 0, 0.13, 0.08, 0.783, 0.79, accent), ...sides(s => [
        tube([0.36, s * 0.14, 0.61], [0.02, s * 0.14, 0.455], 0.014, accent),
        tube([0.4, s * 0.12, 0.755], [-0.26, s * 0.15, 0.68], 0.014, trim),
        box(-0.28, s * 0.29, 0.28, 0.02, 0.85, 0.875, pattern === "chispas" ? accent : trim)]));
      break;
    case "scooter":
      panel(0.72, 0.13, 0.25, detailed ? 0.62 : 0.6, true);
      parts.push(box(-0.55, 0, 0.37, 0.48, 0.425, 0.46, trim),
        box(-0.55, 0, 0.37, 0.48, 0.46, 0.48, accent));
      break;
    case "pickup":
      panel(detailed ? 0.64 : 0.8, detailed ? 0.29 : 0.17, 0.84, detailed ? 1.04 : 1);
      panel(detailed ? 0.02 : 0.22, 0.16, 0.82, detailed ? 1.83 : 1.77);
      break;
    case "jeep": panel(0.68, 0.26, 0.79, detailed ? 1.15 : 1.12); break;
    case "cart": panel(-0.36, 0.6, 0.87, detailed ? 2.10 : 2.05); break;
    case "tuktuk": panel(-0.35, 0.59, 0.61, detailed ? 2.625 : 2.65); break;
    case "turbo":
      panel(detailed ? 0.47 : 0.81, 0.28, detailed ? 0.23 : 0.48, detailed ? 0.587 : 0.55);
      panel(detailed ? -0.9 : -0.94, 0.08, 0.91, detailed ? 1.072 : 0.95);
      break;
    default:
      if (veh.medium === VEHICLE_MEDIUM.WATER) {
        if (key === "lanchataxi") panel(-0.3, 0.52, 0.9, 2.02);
        else panel(0.46, 0.18, 0.56, 0.77);
      }
  }
  // Filetes en ambos costados de los modelos con puertas o cajón.
  if (detailed) {
    const line = (center, len, edge, z) => parts.push(...sides(s => [
      box(center, s * edge, len, 0.006, z, z + 0.085, trim),
      box(center, s * edge, len, 0.006, z + 0.085, z + 0.115, accent),
    ]));
    if (key === "pickup") {
      line(-0.58, 0.41, 0.96, 0.87);
      line(0.09, 0.24, 0.91, 0.87);
      line(0.66, 0.31, 0.9, 0.87);
    }
    if (key === "jeep") line(-0.21, 0.64, 0.92, 0.78);
    if (key === "cart") line(-0.35, 0.64, 0.92, 0.88);
    if (key === "tuktuk") line(-0.38, 0.58, 0.95, 0.61);
  }
  models.set(veh, parts);
  return parts;
}
