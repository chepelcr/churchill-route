import MATERIALS from "../../assets/materials.json" with { type: "json" };
import AVATARS from "../../assets/avatars.json" with { type: "json" };

const ink = MATERIALS.seasons.nativity;
const { bark, grain, sheaves, curls, cheek, lip, iris, fold, sash } = ink.manger;
const sides = [-1, 1];

// Ejes locales en metros: de izquierda a derecha, de la cabeza a los pies y
// hacia fuera del colchón. El respaldo y la cabeza tienen inclinaciones distintas.
// `k` agranda todo el conjunto desde su origen y `yaw` lo gira hacia un lado.
function frame(R, origin, pitch, k = 1, yaw = 0) {
  const c = Math.cos(pitch) * k, s = Math.sin(pitch) * k;
  const cy = Math.cos(yaw), sy = Math.sin(yaw);
  const turn = (u, v) => [u * cy + v * sy, v * cy - u * sy];
  const axis = (x, y, z) => [...turn(x * k, c * y + s * z), -s * y + c * z];
  function point(x, y, z) {
    const [u, v] = turn(x * k, c * y + s * z);
    return [origin[0] + u, origin[1] + v, origin[2] - s * y + c * z];
  }
  function block(x, y, z, w, d, h, color) {
    R.obox(point(x, y, z), axis(w / 2, 0, 0), axis(0, d / 2, 0), axis(0, 0, h / 2), color);
  }
  // Prisma orientado entre dos articulaciones, también para las hebras del lecho.
  function bar(a, b, width, height, color) {
    const [x, y, z] = a.map((v, i) => (b[i] - v) / 2);
    const r = Math.hypot(x, y), len = Math.hypot(r, z);
    const u = x / r, v = y / r;
    R.obox(point(a[0] + x, a[1] + y, a[2] + z), axis(x, y, z),
      axis(-v * width / 2, u * width / 2, 0),
      axis(-u * z * height / (2 * len), -v * z * height / (2 * len), r * height / (2 * len)), color);
  }
  return { point, block, bar, pitch, k, yaw, turn };
}

function strawBed(R, bed) {
  const { block, bar, point } = bed;
  // Dos rollizos con corteza y círculos de crecimiento visibles en los extremos.
  for (const side of sides) {
    const x = side * 0.49;
    const disk = (y, radius) => Array.from({ length: 10 }, (_, i) =>
      point(x + radius * Math.cos(i * Math.PI / 5), y, -0.19 + radius * Math.sin(i * Math.PI / 5)));
    const back = disk(-0.89, 0.123), front = disk(0.92, 0.123);
    for (let i = 0; i < 10; i++) {
      const j = (i + 1) % 10;
      R.poly([back[i], back[j], front[j], front[i]], i % 3 ? bark : ink.wood);
    }
    R.poly(back, grain);
    for (const [i, color] of [ink.wood, grain, bark, grain].entries()) R.poly(disk(0.92 + i * 0.003, 0.123 - i * 0.028), color);
  }
  block(0, 0, -0.15, 0.97, 1.68, 0.13, ink.crib);
  block(0, 0, -0.062, 1.05, 1.67, 0.13, ink.hay);
  // Haces que se curvan desde el fondo hasta el labio, con puntas de largo desigual.
  for (let i = 0; i < 13; i++) {
    const y = (i - 6) * 0.127;
    block(0, y, -0.016, 0.99, 0.132, 0.054, i % 3 ? ink.hay : ink.straw);
    for (const s of sides) {
      const x = 0.612 - 0.125 * y * y, h = 0.118 + 0.042 * Math.cos(i * 3.7 + s);
      const p = [s * 0.395, y, -0.012], q = [s * x, y, h], end = [s * (x + 0.082), y + 0.033, -0.12];
      bar(p, q, 0.139, 0.124, sheaves[(i + s + 2) % 3]);
      bar(q, end, 0.131, 0.104, sheaves[(i + 1) % 3]);
      bar([p[0] - 0.052 * s, y, 0.023], [q[0], y + 0.018, h + 0.085], 0.033, 0.036, sheaves[2 + i % 2]);
      bar([q[0], y + 0.018, h + 0.083], [end[0] + 0.043 * s, y + 0.024, -0.074], 0.032, 0.037, sheaves[2 + i % 2]);
    }
  }
  for (const s of sides) for (let i = -4; i <= 4; i++) {
    const x = i * 0.095, y = 0.956 - x * x * 0.49 + 0.021 * Math.sin(i * 11), tip = -0.195 + 0.053 * Math.cos(8 * i + s);
    bar([x, s * 0.66, -0.032], [x, s * y, 0.064], 0.101, 0.123, sheaves[2 + i % 2]);
    bar([x, s * y, 0.085], [x * 1.1, s * (y + 0.07), tip], 0.092, 0.072, sheaves[(i + 4) % 3 + 1]);
    bar([x, s * y, 0.122], [x * 1.1 + 0.021, s * (y + 0.105), tip + 0.02], 0.026, 0.036, sheaves[3]);
  }
}

// La misma curva de talla que usa Tsuru. Cada franja se estrecha hacia
// los extremos y deja una superficie frontal plana para pintar los ojos.
function carveFace(head, skin) {
  const { exp } = AVATARS.voxel.round.shape.head;
  for (let i = -6; i < 6; i++) {
    const t = (i + 0.5) / 6, y = t * 0.276;
    const scale = (1 - Math.abs(t) ** exp) ** (1 / exp);
    const width = 0.598 * scale, depth = Math.min(0.254, 0.322 * scale);
    head(0, y, -0.086, width, 0.047, 0.29 * scale, curls[0]);
    head(0, y, 0.061, width, 0.047, 0.211 * scale, skin);
    head(0, y, 0.09, width * 0.93, 0.047, 0.259 * scale, skin);
    head(0, y, depth - 0.072, width * 0.802, 0.046, 0.144, skin);
  }
}

function child(R, bed, infant) {
  const { block, bar, point } = bed;
  const { skin, swaddle, halo } = infant;
  // la cara, siempre un poco más parada que el lecho: mira a quien lo visita
  const face = frame(R, point(0, -0.542, 0.302), Math.min(1.35, bed.pitch + 0.47), bed.k, bed.yaw);
  const rim = (i, r) => face.point(r * Math.cos(i * Math.PI / 16), -0.112 + r * Math.sin(i * Math.PI / 16), -0.095);
  if (R.glowPoly) {
    for (let i = 0; i < 32; i++) {
      R.glowPoly([rim(i, 0.445), rim(i + 1, 0.445), rim(i + 1, 0.409), rim(i, 0.409)], halo);
    }
  } else R.glowLine(Array.from({ length: 33 }, (_, i) => rim(i, 0.427)), 0.036, halo);

  block(0, -0.269, 0.18, 0.214, 0.22, 0.176, skin);
  block(0, -0.035, 0.154, 0.445, 0.437, 0.253, skin);
  block(0, 0.04, 0.263, 0.351, 0.245, 0.066, skin);
  for (const s of sides) {
    const lift = s === 1 ? 0.077 : 0;
    const elbow = [s * 0.433, -0.08 - lift, 0.161];
    const palm = [s * 0.68, -0.157 - lift, 0.254 + lift];
    bar([s * 0.163, -0.157, 0.18], elbow, 0.171, 0.169, skin);
    bar([elbow[0] - s * 0.032, elbow[1], elbow[2]], palm, 0.137, 0.14, skin);
    block(...palm, 0.119, 0.145, 0.101, skin);
    block(s * 0.744, palm[1] - 0.009, palm[2] + 0.018, 0.057, 0.114, 0.074, skin);
    block(s * 0.648, palm[1] - 0.079, palm[2] + 0.025, 0.057, 0.088, 0.061, skin);

    const knee = [s * 0.161, 0.482, 0.264];
    const ankle = [-s * 0.003, 0.756, s === 1 ? 0.103 : 0.224];
    bar([s * 0.1, 0.26, 0.145], knee, 0.208, 0.193, skin);
    bar(knee, ankle, 0.158, 0.154, skin);
    block(...knee, 0.175, 0.165, 0.172, skin);
    block(ankle[0] - s * 0.042, 0.787, ankle[2], 0.158, 0.149, 0.124, skin);
    block(ankle[0] - s * 0.056, 0.862, ankle[2] + 0.01, 0.123, 0.047, 0.095, skin);
  }
  // Pañal marfil y paño dorado en pliegues superpuestos.
  block(0, 0.248, 0.154, 0.449, 0.226, 0.269, swaddle);
  block(0, 0.248, 0.199, 0.497, 0.215, 0.228, sash);
  block(0, 0.355, 0.214, 0.181, 0.127, 0.191, sash);
  for (const s of sides) {
    bar([s * 0.246, 0.183, 0.313], [0, 0.294, 0.311], 0.111, 0.052, fold);
    bar([s * 0.246, 0.155, 0.333], [0, 0.256, 0.335], 0.055, 0.038, ink.gilt);
    bar([s * 0.231, 0.261, 0.346], [0, 0.362, 0.337], 0.076, 0.045, sash);
  }

  if (R.g && !R.shadow) {
    const [x,y] = R.P(...point(0,0,0.24)), r = 1.68 * R.ppm;
    const glow = R.g.createRadialGradient(x,y,0,x,y,r);
    glow.addColorStop(0,halo + "76");
    glow.addColorStop(1,halo + "00");
    R.g.save();
    R.g.globalCompositeOperation = "lighter";
    R.g.fillStyle = glow;
    R.g.fillRect(x-r,y-r,2*r,2*r);
    R.g.restore();
  }
  // Silueta escalonada y rasgos de píxel como en los avatares de José y María.
  const head = face.block;
  carveFace(head, skin);
  head(0, 0.023, 0.225, 0.401, 0.343, 0.061, skin);
  head(0, -0.237, 0.015, 0.494, 0.104, 0.404, curls[1]);
  head(0, -0.286, 0.006, 0.379, 0.073, 0.348, curls[0]);
  head(-0.031, -0.318, 0.017, 0.236, 0.041, 0.213, curls[1]);
  for (const s of sides) {
    head(s * 0.295, 0.05, 0.044, 0.08, 0.109, 0.107, skin);
    head(s * 0.258, -0.133, 0.074, 0.09, 0.182, 0.329, curls[0]);
    head(s * 0.227, -0.166, 0.217, 0.108, 0.12, 0.098, curls[1]);
    head(s * 0.238, -0.137, 0.265, 0.056, 0.056, 0.021, curls[2]);
    head(s * 0.126, -0.215, 0.223, 0.139, 0.088, 0.106, curls[2]);
    head(s * 0.115, -0.08, 0.259, 0.102, 0.025, 0.017, curls[0]);
    head(s * 0.119, 0.013, 0.26, 0.092, 0.093, 0.022, iris);
    head(s * 0.104, -0.008, 0.274, 0.031, 0.031, 0.009, infant.swaddle);
    head(s * 0.174, 0.094, 0.258, 0.077, 0.042, 0.014, cheek);
  }
  head(0, -0.201, 0.218, 0.144, 0.118, 0.13, curls[1]);
  head(0.026, -0.15, 0.257, 0.071, 0.081, 0.068, curls[2]);
  head(0, 0.072, 0.267, 0.045, 0.04, 0.04, skin);
  head(0, 0.151, 0.262, 0.078, 0.029, 0.02, lip);
}

// Cuánto se inclina el lecho hacia quien mira: acostado, el Niño quedaba tapado por la paja. En el Faro, más (`f.crib`,
// `simulation.json → nativityShow.family.crib`): ahí se le ve de lejos.
const TILT = 0.5;
const bedOf = (R, f, z) => frame(R, [f.u, f.v, z + 1.015], f.crib ? f.crib.tiltDeg * Math.PI / 180 : TILT, f.crib?.scaleK, (f.crib?.yawDeg || 0) * Math.PI / 180);

/** El Niño solo, sobre su cuna: en 3D es una malla aparte, para que aparezca sin volver a armar el pesebre. */
export function mangerChild(R, f, z, infant) {
  R.at(z + 1, () => child(R, bedOf(R, f, z), infant));
}

export function manger(R, f, z, infant) {
  const bed = bedOf(R, f, z);
  R.at(z + 1, () => {
    for (const s of sides) {
      const foot = (v) => { const [u, w] = bed.turn(s * 0.41 * bed.k, v); return [f.u + u, f.v + w, z + 0.06]; };
      R.line([foot(-0.46), bed.point(s * 0.41, 0.57, -0.17)], 0.149, ink.wood);
      R.line([foot(0.46), bed.point(s * 0.41, -0.57, -0.17)], 0.149, bark);
    }
    strawBed(R, bed);
    if (infant) child(R, bed, infant);
  });
}
