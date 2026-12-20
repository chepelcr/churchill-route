import { isMixedFrame } from "./sink3d.js";
import { WORLD2D as W } from "../world2d/index.js";
import REGISTRY from "../content/render-zones.json" with { type: "json" };

const exitBuffer = REGISTRY.exitBufferM * W.PX_PER_M;
let zones;

function projectZones() {
  return REGISTRY.zones.flatMap(({ id, ring, edgeWidthsM }) => {
    const points = ring.map(([lat, lon]) => W.geoToWorld(lat, lon));
    if (points.some((point) => !point)) return [];
    const edges = points.map(({ x, y }, i) => {
      const next = points[(i + 1) % points.length], dx = next.x - x, dy = next.y - y;
      const widthM = edgeWidthsM?.[i] ?? REGISTRY.streetWidthM;
      return { x, y, dx, dy, lengthSq: dx * dx + dy * dy || 1, reach: widthM / 2 * W.PX_PER_M + W.ACERA_PX };
    });
    const reach = Math.max(...edges.map((edge) => edge.reach));
    const x0 = Math.min(...points.map((point) => point.x)) - reach;
    const y0 = Math.min(...points.map((point) => point.y)) - reach;
    const x1 = Math.max(...points.map((point) => point.x)) + reach;
    const y1 = Math.max(...points.map((point) => point.y)) + reach;
    return [{ id, edges, x0, y0, x1, y1 }];
  });
}

function reachesZone(zone, x, y, buffer) {
  if (x < zone.x0 - buffer || x > zone.x1 + buffer || y < zone.y0 - buffer || y > zone.y1 + buffer) return false;
  let inside = false;
  for (const edge of zone.edges) {
    const relX = x - edge.x, relY = y - edge.y;
    const t = Math.max(0, Math.min(1, (relX * edge.dx + relY * edge.dy) / edge.lengthSq));
    const reach = edge.reach + buffer;
    if ((relX - t * edge.dx) ** 2 + (relY - t * edge.dy) ** 2 <= reach ** 2) return true;
    if ((relY < 0) !== (relY < edge.dy) && relX < relY * edge.dx / edge.dy) inside = !inside;
  }
  return inside;
}

// Las calles perimetrales cuentan de acera a acera. Una vez dentro, el margen
// de salida evita cambiar de motor repetidamente al manejar sobre el límite.
export function autoRenderZoneAt(x, y, activeZone = null) {
  zones ??= projectZones();
  return zones.find((zone) => reachesZone(zone, x, y, zone.id === activeZone ? exitBuffer : 0))?.id ?? null;
}

// EN 3D LOS LUGARES REFINADOS VAN SIN RÓTULOS (pedido 2026-12-19): el Parque Mora y Cañas y la Municipalidad se leen
// por lo que son, y un nombre flotando encima de la escena estorba. En 2D (la calidad baja) se quedan
export function labelHiddenAt(x, y) {
  return isMixedFrame() && !!autoRenderZoneAt(x, y);
}
