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

// EL BUZÓN SE CIERRA HASTA SUS BORDES. Con `railSegments`, la rampa dejaba sin baranda los primeros 0,46 m junto al
// buzón y todo el fondo: se veía la cerca cortada. Aquí los costados llegan al borde de las tablas del lado del buzón
// y dos tramos al fondo cierran contra sus costados (`mailboxHalfM`: la base de `c2d/villa.js → mailbox` mide 1 m
// y su tapa 1,05). La entrada de la calle queda abierta como antes.
export const mailboxHalfM = 0.53;
export function mailRails(paths) {
  const path = paths[0], [c, a, b, w] = path, half = w / 2, end = b - 0.65;
  // `nearRails` mide con cada tramo de menor a mayor
  const back = s => [c + s * mailboxHalfM, c + s * half].sort((p, q) => p - q);
  return [-1, 1].flatMap(s => [
    { from: [c + s * half, a], to: [c + s * half, end], path },
    { from: [back(s)[0], a], to: [back(s)[1], a], path },
  ]);
}

export function nearRails(edges, u, v, radius) {
  return edges.some(({from:[x,y],to:[a,b]}) =>
    Math.hypot(u - Math.max(x, Math.min(a,u)), v - Math.max(y, Math.min(b,v))) < radius + 0.08);
}
