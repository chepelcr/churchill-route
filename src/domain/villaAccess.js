// LA ENTRADA ES UNA SOLA RAMPA LUMINOSA de 2,50 m, sin poste central que cierre el embarque, por la que suben todos,
// a pie y en silla. Tuvo una escalera con una rampa de 1,47 m al costado, y juntas dejaban el acceso demasiado ancho.
// Sus tiras de luz van cada `glowStepM` (`c2d/villa.js → deck`).
export const glowStepM = 0.42;
export const entryLane = radius => [0, -8.62, -radius + 0.28, 2.5];
export const rampEnd = radius => -radius - 0.05;

// Contorno exterior de las tablas. Los dos codos dejan el ancho completo
// del pasillo libre. El centro de cada tramo coincide con la ruta de los NPC.
export function railSegments(paths) {
  const edges = [];
  for (const [i, path] of paths.entries()) {
    const [c, a, b, w, axis] = path;
    const half = w / 2;
    for (const s of [-1, 1]) {
      let start = a, end = b;
      if (axis === "u") {
        if (s < 0) start -= w;
        else end += w;
      } else if (paths[i+1]?.[4] === "u" && s < 0) end -= w;
      else if (paths[i-1]?.[4] === "u" && s > 0) start += w;
      // Dejar libre el giro de los paseantes al entrar y salir del sendero.
      if (a < 0 && !axis) { start += 0.52; end -= 0.32; }
      if (i === paths.length - 1) end -= 0.65;
      if (a === 0) start += 0.46;
      if (i === 1) start += 0.88;
      const at = t => axis === "u" ? [t, c + s * half] : [c + s * half, t];
      edges.push({ from: at(start), to: at(end), path });
    }
  }
  return edges;
}

export function nearRails(edges, u, v, radius) {
  return edges.some(({from:[x,y],to:[a,b]}) =>
    Math.hypot(u - Math.max(x, Math.min(a,u)), v - Math.max(y, Math.min(b,v))) < radius + 0.08);
}
