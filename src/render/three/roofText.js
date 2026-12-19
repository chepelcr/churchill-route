import { BufferGeometry, CanvasTexture, DoubleSide, Float32BufferAttribute, Mesh, MeshBasicMaterial, SRGBColorSpace } from "three";
import MATERIALS from "../../assets/materials.json" with { type: "json" };
import { WORLD2D as W } from "../../world2d/index.js";
import { paintAt } from "../c2d/shapes.js";

const style = MATERIALS.centro.capText;
const fontPx = 96;

function roofHeight(tier, x, y) {
  const facet = tier.facet;
  if (facet) {
    const [a, b, c] = facet;
    const bx = b[0] - a[0], by = b[1] - a[1], cx = c[0] - a[0], cy = c[1] - a[1];
    const det = bx * cy - by * cx;
    if (Math.abs(det) > 1e-6) {
      const bz = b[2] - a[2], cz = c[2] - a[2];
      return a[2] + ((bz * cy - cz * by) * (x - a[0]) + (bx * cz - cx * bz) * (y - a[1])) / det;
    }
  }
  return tier.capText.zM ?? tier.z1;
}

/** Un rótulo proyectado sobre la cara del techo, con el mismo texto que pinta Canvas. */
export function roofTextMesh(tier, base, vars) {
  const C = tier.capText;
  const canvas = document.createElement("canvas"), g = canvas.getContext("2d");
  const font = `${C.weight || style.weight} ${fontPx}px ${style.family}`;
  g.font = font;
  const pad = 4, gap = (C.lineK || style.lineK) * fontPx;
  canvas.width = Math.ceil(Math.max(...C.lines.map((line) => g.measureText(line).width))) + pad * 2;
  canvas.height = Math.ceil(fontPx * 1.25 + gap * (C.lines.length - 1));
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 4;
  const paint = () => {
    g.clearRect(0, 0, canvas.width, canvas.height);
    g.font = font;
    g.textAlign = "center";
    g.textBaseline = "middle";
    const ink = C.ink?.startsWith("$") ? vars?.[C.ink.slice(1)] : MATERIALS.centro.inks[C.ink] ?? C.ink;
    g.fillStyle = ink || MATERIALS.centro.missing;
    C.lines.forEach((line, i) => g.fillText(line, canvas.width / 2,
      canvas.height / 2 + (i - (C.lines.length - 1) / 2) * gap, canvas.width - pad * 2));
    map.needsUpdate = true;
  };
  paint();
  if (!document.fonts.check(font)) document.fonts.load(font).then(paint).catch(() => {});

  const scale = Math.min(C.heightM / fontPx, C.maxWM ? C.maxWM / (canvas.width - pad * 2) : Infinity) * C.ppm;
  const hw = canvas.width * scale / 2, hh = canvas.height * scale / 2;
  const ca = Math.cos(C.ang), sa = Math.sin(C.ang);
  const positions = [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]].flatMap(([u, v]) => {
    const x = C.x + u * ca - v * sa, y = C.y + u * sa + v * ca;
    return [x / W.PX_PER_M, base + roofHeight(tier, x, y) + 0.02, y / W.PX_PER_M];
  });
  const geo = new BufferGeometry();
  geo.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new Float32BufferAttribute([0, 1, 1, 1, 1, 0, 0, 0], 2));
  geo.setIndex([0, 2, 1, 0, 3, 2]);
  const mesh = new Mesh(geo, new MeshBasicMaterial({ map, alphaTest: 0.16, side: DoubleSide }));
  mesh.name = C.lines.join(" ");
  return mesh;
}

// EL ESTAMPADO DEL TOLDO (`decal.roof`): lo que vende un quiosco, pintado en la cara del techo que da a la calle,
// igual que en el lienzo (`c2d/bodies.js`, «EL ESTAMPADO DEL TOLDO»): el mismo dibujo (`VARS._decal`), centrado en
// la caída, del ancho que cabe (`materials.json → centro.decalRoof`) y con su proporción. Es un cuadro con textura
// apenas encima del techo, una vez por cuerpo.
const DECAL_PX = 8;     // píxeles de textura por unidad del marco del dibujo
export function roofDecalMeshes(tier, base, vars) {
  const D = vars?._decal, R = tier.roof;
  if (!D || !tier.decal?.roof || !R?.ridge || !tier.pts) return [];
  const F = MATERIALS.centro.decalRoof, ppm = W.PX_PER_M, pts = tier.pts, n = pts.length / 2;
  const [bx0, by0, bw, bh] = D.box;
  const canvas = document.createElement("canvas"), g = canvas.getContext("2d");
  canvas.width = Math.ceil(bw * DECAL_PX); canvas.height = Math.ceil(bh * DECAL_PX);
  g.scale(DECAL_PX, DECAL_PX); g.translate(-bx0, -by0);
  g.fillStyle = D.bg; g.fillRect(bx0, by0, bw, bh);
  paintAt(D.parts, 0, 0, { g });
  g.strokeStyle = F.frame; g.lineWidth = F.frameW; g.strokeRect(bx0, by0, bw, bh);
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 4;
  const material = new MeshBasicMaterial({ map, side: DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 });
  const [ax, ay, bx, by] = R.ridge, out = [];
  // un punto (px, px, metros) → three
  const P = (x, y, z) => [x / ppm, base + z, y / ppm];
  for (const e of tier.decal.edges) {
    const px = pts[2 * e], py = pts[2 * e + 1], qx = pts[(2 * e + 2) % (2 * n)], qy = pts[(2 * e + 3) % (2 * n)];
    const near = (x, y) => (Math.hypot(x - ax, y - ay) < Math.hypot(x - bx, y - by) ? [ax, ay] : [bx, by]);
    const ra = near(px, py), rb = near(qx, qy);
    if (ra[0] === rb[0] && ra[1] === rb[1]) continue;           // un hastial no lleva estampado
    const mx = (px + qx) / 2, my = (py + qy) / 2, rmx = (ra[0] + rb[0]) / 2, rmy = (ra[1] + rb[1]) / 2;
    const zE = tier.z1, zR = tier.z1 + (R.rise || 0);
    const L = Math.hypot(qx - px, qy - py) / ppm, ux = (qx - px) / ppm / L, uy = (qy - py) / ppm / L;
    const hx = (mx - rmx) / ppm, hy = (my - rmy) / ppm, hz = zE - zR, H = Math.hypot(hx, hy, hz) || 1;
    const sw = Math.min(L * F.widthK, H * F.heightK * bw / bh), sh = sw * bh / bw;
    const cx = (rmx / ppm + hx * 0.5), cy = (rmy / ppm + hy * 0.5), cz = zR + hz * 0.5 + 0.04;
    const dx = hx / H, dy = hy / H, dz = hz / H;
    const at = (a, b) => P((cx + ux * a + dx * b) * ppm, (cy + uy * a + dy * b) * ppm, cz + dz * b);
    const pos = [...at(-sw / 2, -sh / 2), ...at(sw / 2, -sh / 2), ...at(sw / 2, sh / 2), ...at(-sw / 2, sh / 2)];
    const geo = new BufferGeometry();
    geo.setAttribute("position", new Float32BufferAttribute(pos, 3));
    geo.setAttribute("uv", new Float32BufferAttribute([0, 1, 1, 1, 1, 0, 0, 0], 2));
    geo.setIndex([0, 2, 1, 0, 3, 2]);
    const mesh = new Mesh(geo, material);
    mesh.name = "estampado del toldo";
    out.push(mesh);
  }
  return out;
}
