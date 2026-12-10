import { BufferGeometry, CanvasTexture, DoubleSide, Float32BufferAttribute, Mesh, MeshBasicMaterial, SRGBColorSpace } from "three";
import MATERIALS from "../../assets/materials.json" with { type: "json" };
import { WORLD2D as W } from "../../world2d/index.js";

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
