import { VEHICLE_MEDIUM } from "../domain/vocabulary.generated.js";
import ACTORS from "../assets/actors.json" with { type: "json" };
const V3D = ACTORS.vehicle3d;

/** Una receta de cajas (`body3d`) sobre el aparejo: `at`/`size` en fracciones del vehículo, `z` en
 *  metros, y lo pegado a una cara sólo si esa cara mira a la cámara. La comparten el tráfico y el
 *  vehículo del jugador. `steer` ({ ang, at }): las cajas con `steer` —la rueda de adelante, el manubrio—
 *  giran `ang` sobre la pipa, que está en `at` del medio largo (`effects.json → vehicle.bank`). */
export function rigBoxes(R, recipe, hwM, hhM, color, zk = 1, steer = null) {
  const sc = steer ? Math.cos(steer.ang) : 1, ss = steer ? Math.sin(steer.ang) : 0, pu = steer ? steer.at * hwM : 0;
  for (const b of recipe) {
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
const { ink, cream, glass, shine, red, amber, rim, lilac } = V3D.details;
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

// El techo del pickup rodea el hueco del conductor. La cabeza no atraviesa el cristal.
function pickupCab() {
  return [
    box(0.54, 0, 0.045, 0.82, 1.03, 1.7, glass),
    box(0.59, 0, 0.012, 0.71, 1.46, 1.54, shine),
    box(-0.16, 0, 0.04, 0.82, 1.03, 1.7, glass),
    box(0.19, 0, 0.29, 0.65, 1.03, 1.04, ink),
    ...sides(s => [
      box(0.19, s * 0.79, 0.31, 0.045, 1.03, 1.7, glass),
      box(0.19, s * 0.73, 0.38, 0.1, 1.7, 1.8, paint),
      box(0.19 + s * 0.33, 0, 0.05, 0.63, 1.7, 1.8, paint),
      box(-0.16, s * 0.8, 0.05, 0.06, 1.03, 1.7, paint),
      box(0.46, s * 0.94, 0.065, 0.12, 1.03, 1.15, ink),
      box(0.06, s * 0.92, 0.07, 0.03, 0.87, 0.93, ink),
    ]),
  ];
}

function body(key, base) {
  const wheels = base.filter(p => p.wheel);
  switch (key) {
    case "pickup":
    case "car": {
      const truck = key === "pickup", z = truck ? 1.03 : 0.89;
      return [
        ...wheels, box(0, 0, 0.99, 0.84, 0.27, 0.46, ink),
        box(0, 0, 0.98, 0.91, 0.46, z - 0.1, paint),
        box(0, 0, 0.93, 0.88, z - 0.1, z, paint),
        ...lights(0.57), ...(truck ? pickupCab() : cab(-0.1, 0.55, z, 1.55)),
        ...sides(s => [box(0, s * 0.92, 0.37, 0.045, 0.38, 0.48, ink)]),
        ...(truck ? [
          box(-0.58, 0, 0.37, 0.78, z, 1.06, trim),
          box(-0.95, 0, 0.045, 0.9, 0.91, 1.24, paint),
          box(-1, 0, 0.015, 0.2, 1.06, 1.15, ink),
          ...sides(s => [box(-0.57, s * 0.84, 0.37, 0.065, z, 1.24, paint)]),
        ] : []),
      ];
    }
    case "turbo":
      return [
        ...wheels, box(0, 0, 1, 0.53, 0.12, 0.26, ink),
        box(0, 0, 0.94, 0.55, 0.26, 0.36, paint),
        box(0.53, 0, 0.41, 0.32, 0.36, 0.51, paint),
        box(0.5, 0, 0.4, 0.09, 0.51, 0.54, trim),
        box(-0.63, 0, 0.23, 0.44, 0.36, 0.65, ink),
        box(-0.72, 0, 0.13, 0.32, 0.65, 0.73, paint),
        box(0.19, 0, 0.055, 0.39, 0.51, 0.72, glass),
        box(0.02, 0, 0.03, 0.3, 0.8, 0.9, ink), box(0.07, 0, 0.05, 0.04, 0.5, 0.82, ink), // el timón y su columna, a la mano
        box(0.94, 0, 0.08, 0.98, 0.15, 0.24, trim),
        box(-0.89, 0, 0.14, 0.96, 0.86, 0.95, paint),
        ...sides(s => [
          box(-0.11, s * 0.53, 0.36, 0.2, 0.24, 0.55, paint),
          box(-0.11, s * 0.53, 0.25, 0.13, 0.55, 0.58, trim),
          box(-0.86, s * 0.3, 0.05, 0.08, 0.26, 0.86, ink),
          box(-0.89, s * 0.96, 0.15, 0.03, 0.76, 1.03, trim),
          box(0.94, s * 0.22, 0.035, 0.085, 0.29, 0.4, cream),
        ]),
      ];
    case "scooter":
      return scooter(base);
    case "bici":
      return bici();
    case "tuktuk":
      return [
        ...base, box(-0.35, 0, 0.56, 0.86, 2.65, 2.72, trim),
        box(-0.35, 0, 0.64, 1, 2.39, 2.5, paint),
        box(-0.82, 0, 0.07, 0.72, 0.95, 1.85, trim),
        box(-0.1, 0, 0.805, 0.91, 0.75, 0.84, cream),
        box(0.92, 0, 0.12, 0.38, 0.59, 1.14, paint),
        box(1.03, 0, 0.04, 0.23, 0.84, 1.06, ink),
        box(1.07, 0, 0.02, 0.16, 0.87, 1.03, cream),
        ...sides(s => [
          box(0.99, s * 0.33, 0.07, 0.08, 0.89, 1, amber),
          box(-0.55, s * 0.91, 0.29, 0.18, 0.64, 0.72, trim),
          box(-0.91, s * 0.71, 0.04, 0.12, 0.48, 0.7, red),
        ]),
      ];
    case "cart":
      return cart(base);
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

// EL CARRITO DE HELADOS SE MANEJA DESDE ADENTRO: adelante el puesto del chofer —piso, asiento con respaldo, la
// columna y el timón como el del Turbo, la trompa con sus faros—, atrás la hielera con su franja y sus tapas, y
// encima la sombrilla a rayas sobre sus cuatro parales. Cotas del chofer (`driver`): asiento a 0,62 m en u 0,36,
// piso a 0,42 y el timón a la mano en u 0,7.
function cart(base) {
  const wheels = base.filter(p => p.wheel).map(p => ({ ...p, hub: cream, hubK: 0.5 }));
  return [
    ...wheels,
    box(0, 0, 0.98, 0.84, 0.26, 0.36, ink),
    // la hielera
    box(-0.38, 0, 0.55, 0.92, 0.36, 1.16, paint),
    box(-0.38, 0, 0.555, 0.925, 0.74, 0.86, trim),
    box(-0.38, 0, 0.53, 0.88, 1.16, 1.22, cream),
    ...[-0.62, -0.14].map(u => box(u, 0, 0.2, 0.7, 1.22, 1.25, cream)),
    ...[-0.62, -0.14].map(u => box(u, 0, 0.03, 0.2, 1.25, 1.28, ink)),
    // el puesto del chofer: piso, asiento y respaldo
    box(0.58, 0, 0.42, 0.86, 0.36, 0.42, paint),
    box(0.36, 0, 0.13, 0.52, 0.42, 0.62, trim),
    box(0.22, 0, 0.03, 0.52, 0.62, 1.0, trim),
    ...sides(s => [box(0.58, s * 0.86, 0.42, 0.04, 0.42, 0.62, paint)]),
    // la trompa con sus faros, la columna y el timón
    box(0.9, 0, 0.1, 0.86, 0.36, 0.72, paint),
    ...sides(s => [box(1.0, s * 0.55, 0.012, 0.16, 0.56, 0.66, cream)]),
    box(0.77, 0, 0.05, 0.1, 0.5, 0.86, ink),
    box(0.7, 0, 0.03, 0.32, 0.84, 0.92, ink),
    // los parales y la sombrilla a rayas, de capas que se cierran hacia arriba
    ...sides(s => [-0.86, 0.86].map(u => box(u, s * 0.8, 0.025, 0.05, 1.16, 2.3, ink))),
    box(0, 0, 1.02, 1.04, 2.3, 2.38, trim),
    ...Array.from({ length: 6 }, (_, i) => box(-0.85 + i * 0.34, 0, 0.085, 1.045, 2.3, 2.381, i % 2 ? trim : cream)),
    box(0, 0, 0.78, 0.8, 2.38, 2.46, cream),
    box(0, 0, 0.5, 0.52, 2.46, 2.53, trim),
    box(0, 0, 0.18, 0.2, 2.53, 2.6, cream),
  ];
}

// LA BICI BMX: cuadro de tubos finos en su color, horquilla y manubrio alto cromados, sillín gris, plato junto al eje
// de los pedales (la biela y los pedales los arma `people3d.js → solesOf`, girando) y llantas delgadas de aro claro
// con sus rayos. Mismas cotas que antes: el eje de los pedales a 0,40 m, el sillín a 0,95 y el manubrio a 1,05.
const tube = (a, b, wM, color, steer = false) => ({ tube: [a, b], wM, ink: color, steer });
// UNA LLANTA ABIERTA: el anillo de la goma, el aro claro por dentro, ocho rayos y la masa — entre los rayos se ve
// lo de atrás. Anillos de tubos en el plano de la rueda (`u` en fracción, alturas en metros)
function openWheel(u, steer) {
  const R = [0.39, 0.34], z = 0.34, n = 16;
  const ring = (k, wM, color) => Array.from({ length: n }, (_, i) => {
    const a = i * 2 * Math.PI / n, b = (i + 1) * 2 * Math.PI / n;
    return tube([u + Math.cos(a) * R[0] * k, 0, z + Math.sin(a) * R[1] * k], [u + Math.cos(b) * R[0] * k, 0, z + Math.sin(b) * R[1] * k], wM, color, steer);
  });
  return [
    ...ring(0.93, 0.055, ink), ...ring(0.8, 0.02, cream),
    ...Array.from({ length: 8 }, (_, i) => {
      const a = i * Math.PI / 4;
      return tube([u, 0, z], [u + Math.cos(a) * R[0] * 0.8, 0, z + Math.sin(a) * R[1] * 0.8], 0.008, cream, steer);
    }),
    box(u, 0, 0.05, 0.16, z - 0.035, z + 0.035, V3D.hub, steer),
  ];
}
function bici() {
  const chrome = V3D.hub, BB = [-0.05, 0, 0.4], seat = [-0.15, 0, 0.82], head = [[0.33, 0, 0.8], [0.36, 0, 0.95]];
  return [
    ...openWheel(-0.6, false), ...openWheel(0.6, true),
    // el cuadro
    tube(BB, [-0.6, 0, 0.34], 0.035, paint),
    tube(seat, [-0.6, 0, 0.34], 0.03, paint),
    tube(BB, seat, 0.045, paint),
    tube([-0.17, 0, 0.8], head[1], 0.045, paint),
    tube(BB, head[0], 0.05, paint),
    tube(head[0], head[1], 0.06, paint),
    // el plato, del lado de la cadena
    { at: [-0.05, 0.2], size: [0.1, 0.05], z: [0.31, 0.49], ink, wheel: true, wM: 0.015, hub: chrome, hubK: 0.8 },
    // la tija y el sillín
    tube(seat, [-0.17, 0, 0.91], 0.03, chrome),
    box(-0.19, 0, 0.13, 0.26, 0.9, 0.95, chrome),
    box(-0.27, 0, 0.04, 0.2, 0.9, 0.94, chrome),
    // la horquilla y el manubrio alto, que giran con la dirección
    tube([0.35, 0, 0.84], [0.6, 0, 0.34], 0.04, chrome, true),
    tube(head[1], [0.38, 0, 0.99], 0.04, chrome, true),
    ...sides(s => [
      tube([0.38, s * 0.12, 0.97], [0.36, s * 0.55, 1.05], 0.03, chrome, true),
      box(0.37, s * 0.8, 0.05, 0.28, 1.0, 1.06, ink, true),
    ]),
    box(0.38, 0, 0.03, 1.1, 1.0, 1.03, chrome, true),
    box(0.375, 0, 0.02, 0.5, 1.07, 1.09, chrome, true),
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
    box(-0.45, 0, 0.3, 0.38, 0.58, 0.65, trim),
    box(-0.45, 0, 0.27, 0.34, 0.65, 0.7, trim),
    box(-0.8, 0, 0.1, 0.32, 0.58, 0.6, ink),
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

export function detailBody(key, base) {
  if (!base) return [];
  if (!cache.has(base)) cache.set(base, body(key, base));
  return cache.get(base);
}

// Las lanchas del lienzo tienen la planta dibujada. En el expositor el casco
// se estrecha hacia la proa y cada modelo conserva su cubierta y motor.
export function displayBody(key, veh) {
  if (veh.body3d) return detailBody(key, veh.body3d);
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
