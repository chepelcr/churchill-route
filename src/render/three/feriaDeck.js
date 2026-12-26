// EL PISO DEL TABLADO DE LA FERIA, a su altura (`domain/feriaDeck.js`): una malla del contorno del lote y otra de la rampa,
// que baja hasta la calle, con un mosaico de tablas (`c2d/feriaDeck.js → paintBoardTile`) que se repite: nítido en todo el lote. Lo que lo sostiene y la
// baranda los entrega el recolector. En el MUNDO MIXTO las tablas las pinta el lienzo de abajo, así que aquí la malla sólo
// escribe profundidad: sin ella, la viga y los pilotes de debajo se verían a través del piso.
import { applyLook } from "./look.js";
import {
  CanvasTexture, Color, DoubleSide, Float32BufferAttribute, BufferGeometry, Group, Mesh, MeshBasicMaterial, MeshLambertMaterial, RepeatWrapping, ShapeUtils, SRGBColorSpace, Vector2,
} from "three";
import MATERIALS from "../../assets/materials.json" with { type: "json" };
import { WORLD2D as W } from "../../world2d/index.js";
import { deckLots, deckLevel, deckRise } from "../../domain/feriaDeck.js";
import { BOARD_TILE_M, paintBoardTile } from "../c2d/feriaDeck.js";

const D = MATERIALS.feria.deck, ppm = W.PX_PER_M;
const NEAR_M = 260, WHITE = new Color(1, 1, 1);
// el tono de la rampa sobre las tablas del piso
const RAMP = (() => { const a = new Color(D.clear.ramp), b = new Color(D.clear.plank); return new Color(a.r / b.r, a.g / b.g, a.b / b.b); })();

function geometry(lot) {
  const pos = [], uv = [], tint = [], { L } = lot, [wm, lm] = BOARD_TILE_M.map((m) => m * ppm);
  // las tablas corren mar adentro en el marco del lote; las de la rampa, atravesadas
  const put = (pts, rise, across = false) => {
    const ang = (L.ang || 0) + (across ? Math.PI / 2 : 0), cu = Math.cos(ang), su = Math.sin(ang), ink = across ? RAMP : WHITE;
    const ring = Array.from({ length: pts.length / 2 }, (_, i) => new Vector2(pts[i * 2], pts[i * 2 + 1]));
    for (const [a, b, c] of ShapeUtils.triangulateShape(ring, [])) {
      const A = ring[a], B = ring[b], C = ring[c], up = (B.x - A.x) * (C.y - A.y) - (B.y - A.y) * (C.x - A.x) < 0;
      for (const p of up ? [A, B, C] : [A, C, B]) {
        pos.push(p.x / ppm, rise(p), p.y / ppm);
        const dx = p.x - L.cx, dy = p.y - L.cy;
        uv.push((dx * cu + dy * su) / wm, (dy * cu - dx * su) / lm);
        tint.push(ink.r, ink.g, ink.b);
      }
    }
  };
  for (const ring of lot.L.polys) put(ring, () => deckLevel(lot.L));
  // el borde de la rampa cae justo sobre su contorno: se mide un pelo adentro
  for (const r of lot.ramps) {
    const n = r.pts.length / 2; let cx = 0, cy = 0;
    for (let i = 0; i < n; i++) { cx += r.pts[i * 2] / n; cy += r.pts[i * 2 + 1] / n; }
    put(r.pts, (p) => W.groundZAt(p.x, p.y) + Math.max(0.05, deckRise(p.x + (cx - p.x) * 0.002, p.y + (cy - p.y) * 0.002)), true);
  }
  const geo = new BufferGeometry();
  geo.setAttribute("position", new Float32BufferAttribute(pos, 3));
  geo.setAttribute("uv", new Float32BufferAttribute(uv, 2));
  geo.setAttribute("color", new Float32BufferAttribute(tint, 3));
  geo.computeVertexNormals();
  return geo;
}

export function createFeriaDeck(applyLamps, anisotropy) {
  const group = new Group(), built = new Map();
  group.name = "tablado";
  // con el suelo de cerca (`ground.js`): sobre él y DEBAJO del mapa que se desvanece mientras baja la cámara. Con el
  // tablado invisible en ese paso se veía la playa de abajo
  group.renderOrder = -1;
  const depthOnly = new MeshBasicMaterial({ colorWrite: false });
  let mat = null;
  // siempre la paleta del día: en 3D la hora la pone la luz
  function boards() {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = D.structure.boards.texPx;
    paintBoardTile(canvas.getContext("2d"), canvas.width, canvas.height, D.clear);
    const map = new CanvasTexture(canvas);
    map.wrapS = map.wrapT = RepeatWrapping; map.colorSpace = SRGBColorSpace; map.anisotropy = anisotropy;
    const m = new MeshLambertMaterial({ map, vertexColors: true, side: DoubleSide });
    applyLook(applyLamps(m), "wood");
    return m;
  }
  function build(lot) {
    mat ??= boards();
    const mesh = new Mesh(geometry(lot), mat);
    mesh.receiveShadow = true; mesh.castShadow = true;
    group.add(mesh);
    return mesh;
  }
  /** Un cuadro: `x, y` lo que se mira (px); `mixed`: el suelo lo pinta el lienzo. */
  function update(x, y, mixed) {
    for (const lot of deckLots()) {
      const d = Math.hypot(Math.max(lot.x0 - x, 0, x - lot.x1), Math.max(lot.y0 - y, 0, y - lot.y1)) / ppm;
      let it = built.get(lot);
      if (d > NEAR_M) { if (it) it.visible = false; continue; }
      if (!it && !deckLevel(lot.L)) continue;
      if (!it) built.set(lot, it = build(lot));
      it.visible = true;
      it.material = mixed ? depthOnly : mat;
      it.renderOrder = 0.5;
    }
  }
  return { group, update };
}
