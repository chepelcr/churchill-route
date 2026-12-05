import MATERIALS from "../../assets/materials.json" with { type: "json" };
import PROPS from "../../assets/world-props.json" with { type: "json" };
import { tunnelDriveAt, tunnelFloor, tunnelSpec } from "../../game/municipalTunnel.js";
import { WORLD2D as W } from "../../world2d/index.js";
import { buildBody, lotBodyPose } from "../c2d/bodyGeometry.js";
import { polygonPoints, surfacePoint } from "./geometry.js";

const inks = MATERIALS.centro.inks;
const ink = (key, fallback = MATERIALS.centro.missing) => inks[key] ?? key ?? fallback;
const lerp = (a, b, t, z) => [a[0] + (b[0] - a[0]) * t, z, a[2] + (b[2] - a[2]) * t];

function details(mesh, tier, base, a, b, edge, wallInk) {
  const bottom = base + tier.z0, top = base + tier.z1, height = top - bottom;
  const n = Math.hypot(b[0] - a[0], b[2] - a[2]);
  if (n < 1e-8) return;
  const nx = (b[2] - a[2]) / n * 0.022, nz = (a[0] - b[0]) / n * 0.022;
  const wallPoint = (f, z) => {
    const p = lerp(a, b, f, z);
    p[0] += nx;
    p[2] += nz;
    return p;
  };
  const band = (fa, fb, z0, z1, color) => mesh.quad(
    wallPoint(fa, z0), wallPoint(fa, z1), wallPoint(fb, z1), wallPoint(fb, z0), color,
  );
  for (const [low, high, tone] of tier.faces?.[edge]?.bands ?? tier.bands ?? []) {
    band(0, 1, bottom + low * height, bottom + high * height, ink(tone));
  }
  for (const opening of tier.openings ?? []) {
    if (opening.edge !== edge) continue;
    const [left, right] = opening.f;
    const [low, high] = opening.z.map(z => base + z);
    const color = ink(opening.ink, wallInk);
    if (opening.shape === "arch") {
      const spring = high - Math.min((right - left) * n / 2, (high - low) * 0.47);
      const outline = [wallPoint(left, low), wallPoint(right, low)];
      for (let i = 0; i <= 8; i++) {
        const angle = Math.PI * i / 8;
        outline.push(wallPoint((right + left + (right - left) * Math.cos(angle)) / 2,
          spring + (high - spring) * Math.sin(angle)));
      }
      mesh.polygon(outline, color, true);
    } else band(left, right, low, high, color);
  }
}


// Cuando un faldón de la planta baja cruza la rampa, la abertura sigue su
// gálibo. Se conserva la fachada por encima del dintel.
function cutFacade(mesh, a, b, ax, bx, wall) {
  const segments = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[2] - a[2]) * 4));
  const opening = (f) => {
    const [x, , y] = lerp(a, b, f, 0);
    const tunnel = tunnelDriveAt(x * W.PX_PER_M, y * W.PX_PER_M);
    return tunnel ? Math.max(a[1], Math.min(ax[1], tunnelFloor(W, tunnel) + tunnelSpec.insideHeightM)) : null;
  };
  const cut = Array.from({ length: segments + 1 }, (_, i) => opening(i / segments));
  if (!cut.some(z => z > a[1])) return false;
  const wallSpan = (f, g, start, end) => {
    mesh.quad(lerp(a, b, f, start), lerp(ax, bx, f, ax[1]),
      lerp(ax, bx, g, ax[1]), lerp(a, b, g, end), wall);
  };
  for (const [i, start] of cut.slice(0, -1).entries()) {
    const end = cut[i + 1], f = i / segments, g = (i + 1) / segments;
    if ((start === null) === (end === null)) {
      wallSpan(f, g, start ?? a[1], end ?? a[1]);
      continue;
    }
    let lo = f, hi = g;
    for (let iteration = 0; iteration < 9; iteration++) {
      const mid = (lo + hi) / 2;
      if ((opening(mid) === null) === (start === null)) lo = mid;
      else hi = mid;
    }
    const boundary = (lo + hi) / 2;
    wallSpan(f, boundary, start ?? a[1], opening(lo) ?? a[1]);
    wallSpan(boundary, g, opening(hi) ?? a[1], end ?? a[1]);
  }
  return true;
}

export function addBody(mesh, body, municipal = false) {
  const base = W.groundZAt(body.x, body.y);
  for (const tier of body.tiers) {
    if (tier.shadowOnly) continue;
    if (tier.facet) {
      mesh.polygon(tier.facet.map(([x, y, z]) => surfacePoint(x, y, base + z)), ink(tier.ink), tier.wallFacet);
      continue;
    }
    if (!tier.pts || tier.pts.length < 6) continue;
    const low = polygonPoints(tier.pts, base + tier.z0), top = polygonPoints(tier.pts, base + tier.z1);
    for (let i = 0; i < low.length; i++) {
      if (tier.hideEdges?.includes(i)) continue;
      const j = (i + 1) % low.length;
      const wall = ink(tier.faces?.[i]?.wall || tier.wall);
      if (municipal && tier.z0 < 4 && cutFacade(mesh, low[i], low[j], top[i], top[j], wall)) continue;
      mesh.quad(low[i], top[i], top[j], low[j], wall);
      details(mesh, tier, base, low[i], low[j], i, wall);
    }
    const roof = tier.roof;
    if (roof?.ridge && top.length === 4) {
      const [r0, r1] = polygonPoints(roof.ridge, base + tier.z1 + roof.rise);
      // Choose the ridge end nearest each corner, for either orientation of the tier.
      for (let i = 0; i < top.length; i++) {
        const a = top[i], b = top[(i + 1) % top.length];
        const nearest = p => Math.hypot(p[0] - r0[0], p[2] - r0[2]) < Math.hypot(p[0] - r1[0], p[2] - r1[2]) ? r0 : r1;
        const ra = nearest(a), rb = nearest(b);
        const tone = ra === rb && roof.kind === "gable" ? ink(tier.wall) : ink(i % 2 ? roof.ink : roof.ink2 || roof.ink);
        if (ra === rb) mesh.triangle(a, ra, b, tone);
        else mesh.quad(a, ra, rb, b, tone);
      }
    } else if (roof?.kind === "dome" || roof?.kind === "cone") {
      const center = top.reduce((a, p) => [a[0] + p[0] / top.length, a[1], a[2] + p[2] / top.length], [0, base + tier.z1 + roof.rise, 0]);
      top.forEach((a, i) => mesh.triangle(a, center, top[(i + 1) % top.length], ink(roof.ink || tier.cap)));
    } else mesh.polygon(top, ink(tier.cap || tier.wall));
  }
}

export function inTile(tile, x, y) {
  return x >= tile.x && y >= tile.y && x < tile.x + W.TILE_PX && y < tile.y + W.TILE_PX;
}

// `veiled`: la malla aparte del cuerpo que se VELA cuando el carro pasa por el túnel de abajo (`tunnelVeil.js`):
// su material lleva la opacidad del velo; lo bajo del lote (maceteras, la parada) se queda con los demás
export function addParcelBodies(mesh, tile, plants, veiled = null) {
  for (const P of W.PARCELS) {
    const spec = PROPS.bodies[PROPS.parcels.byId[P.id]?.body];
    if (!spec || !inTile(tile, P.cx, P.cy)) continue;
    const ppm = W.PX_PER_M, pose = lotBodyPose({ cx: P.cx, cy: P.cy, ang: P.ang }, spec, ppm);
    const frame = { ppm, ang: pose.ang, at: pose.at }, municipal = P.id === tunnelSpec.parcel;
    const main = [...(spec.tiers || []), ...(spec.parts || []).flat()];
    const rest = [...(spec.low || []), ...(spec.under || []), ...(spec.overhead || [])];
    if (municipal && veiled) {
      addBody(veiled, buildBody({ ...spec, tiers: main }, [0, 0], 0, frame), true);
      if (rest.length) addBody(mesh, buildBody({ ...spec, tiers: rest }, [0, 0], 0, frame), true);
    } else addBody(mesh, buildBody({ ...spec, tiers: [...main, ...rest] }, [0, 0], 0, frame), municipal);
    for (const tree of spec.trees || []) {
      const [tx, ty] = pose.at(tree.atM);
      plants.push({ ...tree, x: tx, y: ty });
    }
  }
}

export function addMapBuilding(mesh, b, x, y) {
  const floor = 4 + ((Math.round(x / 3) + Math.round(y / 4)) % 4) * 0.7;
  addBody(mesh, { x, y, tiers: [{ pts: b.pts, z0: 0, z1: floor, wall: b.color, cap: b.roof }] });
}
