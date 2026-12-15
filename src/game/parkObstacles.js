// El contorno lo da la misma planta que se dibuja, incluidos los pilares de
// las esquinas. El margen se mide contra el segmento, también en sus extremos.
const plans = new WeakMap();

export function parkObstacle(place, x, y, radiusPx) {
  if (!plans.has(place)) {
    const footprints = [];
    for (const building of place.structures || []) {
      for (const tier of building.tiers || []) {
        const pts = tier.pts;
        if (!pts || tier.facet || tier.z0 >= 0.3 || tier.z1 <= 0.26) continue;
        const xs = pts.filter((_,i) => !(i%2)), ys = pts.filter((_,i) => i%2);
        // La reja sobresale del plano de concreto.
        const grille = tier.openings?.some(op => op.grille && op.z[0] === 0);
        footprints.push({ pts, grille, minX: Math.min(...xs), maxX: Math.max(...xs),
          minY: Math.min(...ys), maxY: Math.max(...ys) });
      }
    }
    plans.set(place, footprints);
  }
  for (const {pts, grille, minX, maxX, minY, maxY} of plans.get(place)) {
    const r = radiusPx * (grille ? 1.18 : 1);
    if (x < minX-r || x > maxX+r || y < minY-r || y > maxY+r) continue;
    let inside = false;
    for (let i = 0, j = pts.length-2; i < pts.length; j = i, i += 2) {
      const ax = pts[j], ay = pts[j+1], dx = pts[i]-ax, dy = pts[i+1]-ay;
      const t = Math.max(0, Math.min(1, ((x-ax)*dx + (y-ay)*dy)/(dx*dx+dy*dy || 1)));
      if ((x-ax-t*dx)**2 + (y-ay-t*dy)**2 <= r*r) return true;
      if ((ay>y) !== (pts[i+1]>y) && x < ax + dx*(y-ay)/dy) inside = !inside;
    }
    if (inside) return true;
  }
  return false;
}
