// El trazado de los tramos y las hojas lo comparten el pintor y el ráster del centro cívico.
export function centroGateLeaves(half, openDeg = 0) {
  const a = openDeg * Math.PI / 180;
  return [[-half, 0, -half + Math.cos(a) * half, Math.sin(a) * half], [half, 0, 0, 0]];
}

export function centroFencePieces(fence) {
  const pieces = [], P = fence.pts;
  for (let i = 0; i + 3 < P.length; i += 2) {
    const ax = P[i], ay = P[i + 1], bx = P[i + 2], by = P[i + 3], L = Math.hypot(bx - ax, by - ay);
    if (L < 1) continue;
    const ux = (bx - ax) / L, uy = (by - ay) / L, ang = Math.atan2(uy, ux), cuts = [];
    for (const gate of fence.gates || []) {
      const s = (gate.x - ax) * ux + (gate.y - ay) * uy, d = Math.abs((gate.x - ax) * uy - (gate.y - ay) * ux);
      if (d < 3 && s > 0 && s < L) cuts.push({ gate, lo: Math.max(0, s - gate.w / 2), hi: Math.min(L, s + gate.w / 2) });
    }
    const piece = (a, b, gate = null) => {
      const len = b - a, half = len / 2, mid = (a + b) / 2;
      const x = ax + ux * mid, y = ay + uy * mid;
      const at = (u, v) => [x + ux * u - uy * v, y + uy * u + ux * v];
      const runs = gate ? centroGateLeaves(half, gate.openDeg) : [[-half, 0, half, 0]];
      const lines = runs.map(([a, b, c, d]) => [...at(a, b), ...at(c, d)]);
      const points = lines.flat(), xs = points.filter((_, i) => i % 2 === 0), ys = points.filter((_, i) => i % 2 === 1);
      pieces.push({ gate, x, y, ang, len, lines,
        box: { x0: Math.min(...xs) - 2, y0: Math.min(...ys) - 2, x1: Math.max(...xs) + 2, y1: Math.max(...ys) + 2 } });
    };
    let a = 0;
    for (const { gate, lo, hi } of cuts.sort((p, q) => p.lo - q.lo)) {
      if (lo - a > 1) piece(a, lo);
      piece(lo, hi, gate);
      a = hi;
    }
    if (L - a > 1) piece(a, L);
  }
  return pieces;
}
