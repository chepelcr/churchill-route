// LA ARBOLEDA — every plant in this world, drawn from ONE idiom.
//
// The first world had three unrelated drawings: almendro, palma and a generic
// mangle. The regional catalog now carries taxons, conditions and placeholders
// with distinct JSON recipes, but every one still speaks this shared idiom.
//
// So the vocabulary is shared and lives in `floraShapes.js`:
//   * `floraCanopyPath` — one soft ragged crown primitive;
//   * a finite generator/root vocabulary whose authored knobs live in JSON;
//   * one deterministic seed and one solar-shadow recipe.
//   * `hash01` — the ONLY source of variation. No `Math.random` in a draw call:
//     a tree that changes shape every frame is a tree that shimmers.
//
// A palm stays a palm — fronds, a leaning trunk, its own sway — but it takes
// its shadow, its scale and its seed from the same three lines as the rest.
import { WORLD2D as W } from "../../world2d/index.js";
import { SURFACE } from "../../game/surfaces.js";
import { state } from "../../game/state.js";
import { blocksRide, disc, riding } from "../rideSight.js";
import { plantLightsAt, seasonTreeHidden } from "../../content/seasons.js";
import { ACERA_PX, ctx, flatPath, hash01, mixColor, textureScale } from "./gfx.js";
import { paintTopdown, topdownKind, topdownRecipe } from "./floraTop.js";
import FLORA from "../../assets/flora.json" with { type: "json" };
import EFFECTS from "../../assets/effects.json" with { type: "json" };
import { sunShadow2 } from "../sun.js";
import { buildingHeightM, localShadow, sunShadow } from "./shadows.js";
import { depthKey, parallaxOffset } from "./depth.js";
import { standingFootprints, standingVersion } from "./bodies.js";
import { sink3d, sinkAt } from "../sink3d.js";
import {
  floraSeed, paintFloraSpecies, resolveFloraMixSpecies,
} from "./floraShapes.js";

// THE SPECIES AND FORM RECIPES ARE DATA; the finite maths vocabulary is code.
// This file owns placement/culling and hands one resolved row to the shared
// interpreter. The editor calls that same interpreter with its unsaved document.
const SPECIES = FLORA.species;
const DEFAULT_SPECIES = FLORA.defaults.treeSpecies;
const DEFAULT_PALM = FLORA.defaults.palmSpecies;

// EVERY PLANT IN THIS WORLD IS A ROW, including the two that are not "trees".
// The palma and the mangle used to be drawn from hardcoded numbers and to take
// their greens from `CANOPY` — which is the ALMENDRO's array — so editing one
// tree in the registry silently restyled every frond and every mangrove in the
// world. They have their own rows now, with the same values, so the look is
// unchanged and the coupling is gone.
/** Missing `k` is the wire-format default; an unknown explicit id is an error. */
function species(name) {
  if (name == null || name === "") return SPECIES[DEFAULT_SPECIES];
  const record = SPECIES[name];
  if (!record) throw new Error(`unknown flora species: ${name}`);
  return record;
}

export function floraSolar(angle = 0) {
  // Desplazamiento por unidad de altura, antes del giro local de la copa.
  const { dx, dy, alpha } = localShadow(sunShadow2(1, 1), angle);
  return { sun: { x: dx, y: dy, alpha }, model: EFFECTS.sunShadow };
}

/**
 * UN ÁRBOL SE DIBUJA EN ALZADO, Y LO QUE ESTÁ EN ALZADO SE PARA EN LA PANTALLA.
 *
 * El tronco sube en -y del MUNDO. Con la cámara derecha eso es «arriba»; en El
 * Cocal (90°) es «a la derecha», y cada árbol, palmera y poste del nivel salía
 * ACOSTADO. Se gira de vuelta alrededor de su PIE, que es lo único que toca el
 * suelo. El sol entra girado al revés para que, deshecho el giro, la sombra
 * caiga hacia donde cae la de un edificio: el sol es del mundo, no de la cámara.
 *
 * Sin giro no hay `save()` ni sol nuevo: el cuadro sale idéntico al de antes.
 */
export function standing(g, x, y, paint) {
  const rot = state.cam.rot || 0;
  if (!rot) { paint(floraSolar()); return; }
  g.save(); g.translate(x, y); g.rotate(-rot); g.translate(-x, -y);
  paint(floraSolar(-rot));
  g.restore();
}

/** NADA ECHA RAÍCES EN UN TABLADO, ni deja su copa encima. El build ya estampa
 *  la feria antes de plantar; este guard también cubre el preview, que inyecta
 *  el lote nuevo sobre tiles emitidos con la arboleda vieja. El margen retira
 *  las palmas del borde cuyas hojas todavía entraban en el campo. */
export function onFeriaDeck(x, y, margin = 32) {
  for (const L of W.FERIA || []) {
    if (x < L.x0 - margin || x > L.x1 + margin || y < L.y0 - margin || y > L.y1 + margin) continue;
    for (const ring of L.polys || []) {
      let inside = false;
      for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
        const xi = ring[i], yi = ring[i + 1], xj = ring[j], yj = ring[j + 1];
        if ((yi > y) !== (yj > y)
          && x < (xj - xi) * (y - yi) / ((yj - yi) || 1e-9) + xi) inside = !inside;
        const dx = xj - xi, dy = yj - yi;
        const q = Math.max(0, Math.min(1, ((x - xi) * dx + (y - yi) * dy) / (dx * dx + dy * dy || 1)));
        if (Math.hypot(x - xi - q * dx, y - yi - q * dy) <= margin) return true;
      }
      if (inside) return true;
    }
  }
  return false;
}

// ───────────────────────── el árbol, en 3D desde arriba ─────────────────────────
// VISTA CENITAL, COMO TODO LO DEMÁS, Y CON CUERPO COMO TODO LO DEMÁS. Lo pinta `floraTop.js` por
// piezas —tronco, capas de copa, sombra—; acá sólo se resuelve dónde va cada una:
//
// * el PINHOLE de los edificios, el mismo de los postes y los carros: `parallaxOffset` a la altura de
//   la cima, y si pasa del tope se encoge TODA la altura por el mismo factor (como `rig3d.makeRig`),
//   así el tronco y las capas conservan su proporción y la cima cae donde caería la tapa de un
//   edificio de ese alto. Se reparte por metro (`lift`) y `floraTop` lo multiplica por cada altura;
// * el SOL de todos (`sunShadow(1)`, por metro): la sombra sale del pie, y de noche no hay
//   (`sun.js → sunlight`);
// * hacia dónde está la luz (`light`), para que las capas claras de la copa miren al sol de verdad.
//
// Las formas sin versión cenital (`flora25.topdown.byGenerator` dice cuáles la tienen) siguen en alzado.
const F25 = EFFECTS.flora25;
const TOP = F25.topdown;
const UNCAPPED = { ...(EFFECTS.parallax || {}), maxOffsetPx: 0 };
const CAP = (EFFECTS.parallax || {}).maxOffsetPx || 0;

/** Las tintas del tronco y de las raíces de una especie, resueltas una vez: el tronco al sol es su
 *  `trunk`, el de la sombra esa misma tinta hacia la de las sombras; el mangle no trae `trunk` y su
 *  corteza son sus raíces (`roots`, "r,g,b"). */
function trunkInks(sp, P) {
  if (sp._inks3d) return sp._inks3d;
  const roots = sp.roots ? `rgb(${sp.roots})` : null;
  const trunk = sp.trunk || roots || TOP.shadowInk;
  return (sp._inks3d = { trunk, trunkDark: mixColor(trunk, TOP.shadowInk, P.trunkDarkK ?? 0.4), roots: roots || trunk });
}

// NINGUNA COPA ENCIMA DE UN EDIFICIO. El mundo sembró ~640 árboles con la copa encima de una huella
// —16 con el pie ADENTRO de una casa—, porque se plantan sobre la tierra y la tierra llega hasta la
// pared. Pintados después de los edificios, se veían brotando del techo. Cada árbol pregunta UNA vez
// (un árbol no se muda, y la respuesta se guarda por posición) qué tan cerca tiene la pared más
// próxima: si el pie cae dentro de una huella no se planta; si la copa no cabe, se achica hasta caber
// (alto incluido: es un árbol más joven, no una copa recortada); y si para caber tendría que quedar
// por debajo de `buildingMinFit` de su tamaño, tampoco se planta. La pregunta es en PLANTA: el
// edificio y el árbol se corren con el mismo pinhole, así que lo que no se pisa en el suelo no se
// pisa arriba.
const FIT = new Map();
function pointInPoly(x, y, p) {
  let inside = false;
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
    const xi = p[i], yi = p[i + 1], xj = p[j], yj = p[j + 1];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / ((yj - yi) || 1e-9) + xi) inside = !inside;
  }
  return inside;
}
function edgeDist(x, y, p) {
  let best = Infinity;
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
    const ax = p[j], ay = p[j + 1], dx = p[i] - ax, dy = p[i + 1] - ay, L = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / L));
    best = Math.min(best, Math.hypot(x - ax - t * dx, y - ay - t * dy));
  }
  return best;
}
/** Cuánto de su tamaño le cabe a una copa de radio `R0` plantada en (x, y): 1 entera, 0 no se planta. */
function buildingFit(x, y, R0) {
  const key = `${x | 0}:${y | 0}`, v = standingVersion();
  const hit = FIT.get(key);
  if (hit !== undefined && hit.v === v) return hit;
  // un tile que no ha llegado no tiene edificios todavía: se contesta «cabe» pero NO se guarda
  if (!W.tileResident(x, y) || !W.buildingsNear) return 1;
  const seen = new Set(), near = [], reach = R0 + CAP + 4;
  let minD = Infinity;
  for (const [qx, qy] of [[x, y], [x - R0, y - R0], [x + R0, y - R0], [x - R0, y + R0], [x + R0, y + R0]]) {
    for (const b of W.buildingsNear(qx, qy)) {
      if (seen.has(b)) continue;
      seen.add(b);
      const a = b.aabb;
      if (x < a.x0 - reach || x > a.x1 + reach || y < a.y0 - reach || y > a.y1 + reach) continue;
      near.push({ polys: [b.pts], cx: (a.x0 + a.x1) / 2, cy: (a.y0 + a.y1) / 2, zTop: buildingHeightM(b) });
      if (x < a.x0 - R0 || x > a.x1 + R0 || y < a.y0 - R0 || y > a.y1 + R0) continue;
      if (pointInPoly(x, y, b.pts)) { minD = 0; break; }
      minD = Math.min(minD, edgeDist(x, y, b.pts));
    }
    if (minD === 0) break;
  }
  // …y los cuerpos de receta que la cola de cuerpos ya vio (Catedral, Mercado, UTN, el centro cívico)
  if (minD > 0) for (const F of standingFootprints()) {
    if (!F || x < F.x0 - reach || x > F.x1 + reach || y < F.y0 - reach || y > F.y1 + reach) continue;
    near.push({ polys: F.polys, cx: (F.x0 + F.x1) / 2, cy: (F.y0 + F.y1) / 2, zTop: F.zTop });
    if (x < F.x0 - R0 || x > F.x1 + R0 || y < F.y0 - R0 || y > F.y1 + R0) continue;
    for (const p of F.polys) {
      if (pointInPoly(x, y, p)) { minD = 0; break; }
      minD = Math.min(minD, edgeDist(x, y, p));
    }
    if (minD === 0) break;
  }
  let fit = minD >= R0 ? 1 : minD / R0;
  if (fit < (TOP.buildingMinFit ?? 0.5)) fit = 0;
  if (FIT.size > 60000) FIT.clear();
  const out = { fit, v, near: fit > 0 ? near : null };
  FIT.set(key, out);
  return out;
}

/** La distancia de (x, y) al contorno de un edificio (0 si cae adentro). */
function polysDist(x, y, polys) {
  let d = Infinity;
  for (const p of polys) { if (pointInPoly(x, y, p)) return 0; d = Math.min(d, edgeDist(x, y, p)); }
  return d;
}

// …Y TAMPOCO SE LE INCLINA ENCIMA. En planta un árbol puede caber y aun así meter la copa sobre el
// techo: los dos se corren hacia afuera de la pantalla con el pinhole, pero la copa (8 m) se corre más
// que el techo de una casa (3 m). Lo que ocupa un edificio en pantalla es el barrido de su planta
// desde el suelo hasta su techo; si la copa —corrida lo que le toca— lo pisa, el árbol se inclina
// menos (`lean` de 1 a 0, en pasos) hasta que no lo pise. Sólo lo preguntan los árboles que tienen
// un edificio a tiro (`near`, guardado con el ajuste), y son pocos.
function leanClear(near, fx, fy, dx, dy, R) {
  const cam = state.cam, ppm = W.PX_PER_M;
  for (const lam of [1, 0.75, 0.5, 0.25]) {
    const cx = fx + dx * lam, cy = fy + dy * lam;
    let ok = true;
    for (const F of near) {
      const L = parallaxOffset(cam, F.cx, F.cy, F.zTop, ppm);
      for (const t of [0, 0.5, 1]) if (polysDist(cx - L.dx * t, cy - L.dy * t, F.polys) < R) { ok = false; break; }
      if (!ok) break;
    }
    if (ok) return lam;
  }
  return 0;
}

function paintFlora(sp, frame) {
  // Montado en el carrusel, la copa que se le mete a la cámara durante la vuelta no se pinta; las demás sí
  // (`rideSight.js`).
  if (riding() && blocksRide(disc(frame.x, frame.y, 2.7 * W.PX_PER_M), 0.4 * W.PX_PER_M)) return;
  const form = FLORA.forms[sp.form], kind = F25.enabled ? topdownKind(TOP, form) : null;
  if (!kind) {
    if (sink3d()) return;   // sólo los árboles con receta desde arriba tienen cuerpo en 3D
    standing(ctx, frame.x, frame.y, (solar) => paintFloraSpecies(ctx, sp, form, { ...frame, solar }));
    return;
  }
  const P = topdownRecipe(TOP, kind, sp.form);
  const { x, y } = frame;
  const FITR = buildingFit(x, y, sp.r * frame.s * (TOP.radiusMul[kind] ?? 1) * (TOP.buildingClearR ?? 1));
  const fit = typeof FITR === "number" ? FITR : FITR.fit;
  if (fit <= 0) return;
  const s = frame.s * fit, ppm = W.PX_PER_M, hTop = (sp.heightM || F25.heightM) * s * (F25.tallK ?? 1);
  const hBase = hTop * (P.trunkFrac ?? 0.4);
  // el pinhole: medido sin tope a la cima, y si pasa del tope se encoge la altura entera
  const leanK = TOP.leanK ?? 1;
  const raw = parallaxOffset(state.cam, x, y, hTop, ppm, UNCAPPED), rawLen = Math.hypot(raw.dx, raw.dy) * leanK;
  let k = (CAP > 0 && rawLen > CAP ? CAP / rawLen : 1) * leanK / (hTop || 1);
  // el sol es el mismo para todo el lote: se pregunta una vez (`sunShadow` recorre el cielo entero)
  const sun = batch ? (batchSun ||= sunShadow(1)) : sunShadow(1), sl = Math.hypot(sun.dx, sun.dy) || 1;
  // LA INCLINACIÓN es de la planta, no de la cámara: una palmera costera no crece a plomo. Fija por su
  // semilla, en metros (`leanM`), hacia un lado cualquiera
  let lean = null;
  if (P.leanM) {
    const a = hash01(frame.seed * 9.7 + 0.3) * Math.PI * 2, m = (P.leanM[0] + (P.leanM[1] - P.leanM[0]) * hash01(frame.seed * 4.9 + 1.1)) * s * ppm;
    lean = { dx: Math.cos(a) * m, dy: Math.sin(a) * m };
  }
  if (FITR.near && FITR.near.length) {
    const hMid = hTop * (1 + (P.trunkFrac ?? 0.4)) / 2, R = sp.r * s * (TOP.radiusMul[kind] ?? 1) * (TOP.buildingClearR ?? 1);
    k *= leanClear(FITR.near, x + (lean?.dx || 0), y + (lean?.dy || 0), raw.dx * k * hMid, raw.dy * k * hMid, R);
  }
  const spin = TOP.spin[kind] && frame.tMs != null ? Math.sin(frame.tMs * 0.001 * TOP.swaySpeed + (frame.phase || 0)) * TOP.swayRad : 0;
  // CON EL SUMIDERO 3D, el árbol se entrega con su receta: especie, forma, tamaño ya acomodado al edificio
  // de al lado (`fit`), tronco, inclinación y tintas — el mismo árbol, armado en metros
  const SK = sinkAt(x, y), decorations = plantLightsAt(x, y);
  let shadowOnly = false;
  if (SK) {
    SK.tree({ sp, kind, P, x, y, s, seed: frame.seed, hTop, hBase, lean, inks: trunkInks(sp, P),
      rPx: sp.r * s * (TOP.radiusMul[kind] ?? 1), ppm, decorations });
    // en el mundo mixto su sombra la sigue pintando el lienzo, en el lote con las demás (`flatShadows`)
    if (!SK.flatShadows || !batch) return;
    shadowOnly = true;
  }
  const args = {
    x, y, s, seed: frame.seed, q: textureScale(), spin, ppm, hTop, hBase, lean, decorations,
    lift: { dx: raw.dx * k, dy: raw.dy * k },
    sun,
    light: { x: -sun.dx / sl, y: -sun.dy / sl },
    inks: trunkInks(sp, P), aboveFence: frame.aboveFence, beneathRoof: frame.beneathRoof, shadowOnly,
  };
  if (batch) { batch.push([sp, kind, P, args]); return; }
  paintTopdown(ctx, TOP, sp, kind, P, args);
}

// EL LOTE: NINGUNA SOMBRA ENCIMA DE OTRO ÁRBOL. Pintados uno por uno, la sombra del segundo caía
// sobre la copa del primero. Entre `beginFloraBatch` y `endFloraBatch` los árboles se juntan y se
// pintan en tres pasadas: todas las sombras —que son suelo—, todos los troncos y después todas las
// copas, DE LEJOS A CERCA como los edificios (`depthKey`): con el tronco y las capas levantadas, la copa de uno que
// está más cerca de la cámara tapa a la del que está más lejos, y no al revés. Las sombras de los
// troncos van en UN camino y un relleno: donde dos se cruzan no se oscurece dos veces.
let batch = null, batchSun = null;
export function beginFloraBatch() { batch = []; batchSun = null; }
/** Abre un lote si no hay uno abierto; devuelve si lo abrió (y entonces le toca cerrarlo). */
function beginFloraBatchIfIdle() { if (batch) return false; batch = []; batchSun = null; return true; }
export function endFloraBatch(deferredCrowns = null) {
  const list = batch;
  batch = null;
  if (!list || !list.length) return;
  const sun = list[0][3].sun, base = ctx.getTransform();
  if (sun.alpha > 0.002) {
    const trunks = new Path2D(), prev = ctx.globalAlpha;
    ctx.globalAlpha = prev * sun.alpha * TOP.shadowAlpha;
    for (const [sp, kind, P, args] of list) paintTopdown(ctx, TOP, sp, kind, P, { ...args, only: "shadow", trunkShadows: trunks, base, shadowAlphaSet: true });
    ctx.fillStyle = TOP.shadowInk; ctx.fill(trunks);
    ctx.globalAlpha = prev;
  }
  // los que van en 3D (mundo mixto) dejaron sólo su sombra
  for (let i = list.length - 1; i >= 0; i--) if (list[i][3].shadowOnly) list.splice(i, 1);
  if (!list.length) return;
  const cam = state.cam;
  for (const it of list) it.push(depthKey(cam, it[3].x, it[3].y));
  list.sort((a, b) => a[4] - b[4]);
  // los troncos y las raíces, todos antes que cualquier copa: están ABAJO de todas, y en orden de
  // distancia el tronco de una palmera cercana se pintaba encima de la corona de la de al lado
  const trunkPaths = new Map();
  for (const [sp, kind, P, args] of list) paintTopdown(ctx, TOP, sp, kind, P, { ...args, only: "trunk", trunkPaths });
  // las raíces primero (salen de abajo del tronco), después la mitad oscura de cada tronco y encima la clara
  const groups = [...trunkPaths.values()], order = { roots: 0, dark: 1, lit: 2 };
  groups.sort((a, b) => order[a.kind] - order[b.kind]);
  for (const e of groups) {
    if (e.kind === "roots") { ctx.strokeStyle = e.ink; ctx.lineWidth = e.width; ctx.lineCap = "round"; ctx.stroke(e.path); }
    else { ctx.fillStyle = e.ink; ctx.fill(e.path); }
  }
  for (const [sp, kind, P, args] of list) {
    if (args.decorations) paintTopdown(ctx, TOP, sp, kind, P, { ...args, only: "trunkLights" });
  }
  paintTreeCrowns(list, deferredCrowns);
}

// Los árboles de copa alta junto a una cerca pueden componer sus hojas después de la malla.
export function paintTreeCrowns(list, deferredCrowns = null) {
  if (!list.length) return;
  const base = ctx.getTransform();
  for (const tree of list) {
    const [sp, kind, P, args] = tree;
    if (deferredCrowns && args.aboveFence) deferredCrowns[args.beneathRoof ? "underRoof" : "overRoof"].push(tree);
    else if (deferredCrowns?.overlapsArch?.(args, sp.r * args.s * (TOP.radiusMul[kind] ?? 1))) {
      deferredCrowns.overArches.push(tree);
    } else paintTopdown(ctx, TOP, sp, kind, P, { ...args, only: "crown", base });
  }
}

/** Draw one tree of any species. `tr.k` names it; no `k` is the almendro. */
function paintTree(tr) {
  if (seasonTreeHidden(tr) || onFeriaDeck(tr.x, tr.y)) return;
  paintFlora(species(tr.k), {
    x: tr.x, y: tr.y, s: tr.s || 1, seed: floraSeed(tr.x, tr.y),
    aboveFence: tr.aboveFence, beneathRoof: tr.beneathRoof,
  });
}

// A palm keeps its clock/instance phase in this placement module; the authored
// trunk/frond silhouette is executed by the same shared family interpreter.
function paintPalm(pa, t) {
  if (onFeriaDeck(pa.x, pa.y)) return;
  paintFlora(species(pa.k || DEFAULT_PALM), {
    x: pa.x, y: pa.y, s: pa.s || 1, seed: floraSeed(pa.x, pa.y), tMs: t, phase: pa.sway || 0,
  });
}

// --------------------------------------------------------------- monte ----
// EL MONTE. A wood is an AREA and a MIX, and the trees in it are computed here,
// per frame, from the ground itself — the build emits none of them.
//
// It has to be that way: 95 % of this world's cuadra ground is 55 rural blobs
// (the largest 270 M px²), and a forest over that is 300 000 to 950 000 trees.
// The whole world is 16.7 MB. So `cuadra.wood` names a mix and the scatter
// happens here, which costs a few hundred bytes of manifest and nothing per
// tree.
//
// The cost per FRAME is bounded by the VIEW, not by the wood: the lattice is
// walked over the visible rectangle only, so a 270 M px² forest and a small one
// cost the same ~60 candidates. And the position hash is the same one the
// roadside planting uses, so a tree stands in the same place every frame — the
// one thing a draw-time scatter must never get wrong.
const MIXES = FLORA.mixes;

/** Species for a lattice point, by the mix's weights. Deterministic in (gx,gy). */
function woodSpecies(mix, gx, gy) {
  return resolveFloraMixSpecies(
    mix.weights,
    hash01(gx * 3.71 + gy * 7.13 + 41.9),
  );
}

/**
 * Walk the wood lattice of one cuadra inside [x0,x1]×[y0,y1] and hand each
 * tree to `fn({x, y, k, s})`. The ONE place the scatter lives: Canvas walks it
 * over the view every frame, and the 3-D layer walks it once per tile — the
 * same lattice, the same hashes, so a tree stands in the same spot in both.
 */
function forEachWoodTree(cu, x0, y0, x1, y1, fn) {
  const mix = MIXES[cu.wood];
  if (!mix) return;
  const step = Math.sqrt(mix.d);
  // the lattice is GLOBAL, so a tree does not move when the camera does
  const gx0 = Math.floor(Math.max(cu.x0, x0) / step);
  const gx1 = Math.ceil(Math.min(cu.x1, x1) / step);
  const gy0 = Math.floor(Math.max(cu.y0, y0) / step);
  const gy1 = Math.ceil(Math.min(cu.y1, y1) / step);
  for (let gy = gy0; gy <= gy1; gy++) {
    for (let gx = gx0; gx <= gx1; gx++) {
      const h = hash01(gx * 1.93 + gy * 5.17);
      if (h < 0.18) continue;                       // clearings, and they matter:
      // a tree in EVERY lattice cell reads as an orchard. The jitter is nearly
      // a whole cell for the same reason — at ±0.4 the rows were still visible.
      const x = (gx + 0.5 + (hash01(gx * 11.7 + gy * 2.3) - 0.5) * 0.96) * step;
      const y = (gy + 0.5 + (hash01(gx * 4.1 + gy * 13.9) - 0.5) * 0.96) * step;
      // THE GROUND DECIDES, not the polygon. `surfaceAt` is one tile lookup and
      // it is the exact question — solid cuadra interior is the countryside,
      // and it already excludes the roads, the sand, the water and the aceras
      // that a 6 000-vertex point-in-polygon test would have cost a frame to
      // answer less well.
      if (W.surfaceAt(x, y) !== SURFACE.LAND) continue;
      fn({ x, y, k: woodSpecies(mix, gx, gy),
           s: 0.85 + hash01(gx * 8.3 + gy * 3.7) * 0.4 });
    }
  }
}

/**
 * Plant every wood that reaches the view. `trees: false` paints only the
 * forest FLOOR.
 */
function paintWoods(view, { trees = true } = {}) {
  const woods = W.CUADRAS;
  if (!woods || !woods.length) return;
  for (const cu of woods) {
    if (!cu.wood) continue;
    if (cu.x1 < view.x0 - 40 || cu.x0 > view.x1 + 40 ||
        cu.y1 < view.y0 - 40 || cu.y0 > view.y1 + 40) continue;
    const mix = MIXES[cu.wood];
    if (!mix) continue;
    // THE FOREST FLOOR. Bare land tan under a wood reads as trees standing on a
    // beach; a wash of the mix's own shade under them reads as woodland. The
    // path is built once per wood and kept on the record, the same way a road
    // keeps its roadside planting — the biggest of these is 6 392 vertices and
    // rebuilding it per frame would be the one expensive thing here.
    if (cu._woodPath === undefined) {
      cu._woodPath = cu.poly && cu.poly.length >= 6 ? flatPath(cu.poly, true) : null;
    }
    if (cu._woodPath) {
      ctx.fillStyle = mix.floor;
      ctx.fill(cu._woodPath);
    }
    if (trees) forEachWoodTree(cu, view.x0 - 40, view.y0 - 40, view.x1 + 40, view.y1 + 40, paintTree);
  }
}

// ----------------------------------------------------------- roadside ----
// LOS ÁRBOLES DE LA CALLE. The world plants the cuadra interiors, the parks and
// the medians; the acera between them was bare, so an ordinary calle read as
// two kerbs and nothing else.
//
// Three rules, and all three are load-bearing:
//   * NEVER ON THE CARRIAGEWAY. The only surface a street tree may stand on is
//     the ACERA (6) — the class is tested at the tree's own point, so road (3),
//     paseo (4) and bridge/pier (5) are excluded by construction, and so are
//     water, sand and the cuadra interior.
//   * DETERMINISTIC. Every offset, gap and size comes from `hash01` of the
//     ROAD'S OWN GEOMETRY, so the same street is planted the same way in every
//     session and the row never crawls between frames.
//   * TASTEFUL. A street lined edge to edge is as wrong as a bare one, so the
//     spacing varies, each kerb is decided on its own, and whole stretches are
//     deliberately left blank (`RUN` slots at a time).
const ROADSIDE_PITCH = 46;    // nominal px between slots
const RUN = 5;                // slots per planted / blank stretch

function roadsideTrees(r) {
  // an empty list is also "not resolved yet" — a kerb whose tile had not
  // streamed in reads as water, so a road that yielded nothing is retried
  // rather than cached bare for the rest of the session
  if (r._roadside && r._roadside.length) return r._roadside;
  const out = [];
  // no street trees on a deck over the water, on the paseo's own promenade (it
  // has its palm median) or on a piece too short to hold a row
  if (r.bridge || r.cls === "bridge" || r.cls === "paseo" || r.len < 70) {
    return (r._roadside = out);
  }
  const pts = r.pts, cum = r.cum;
  const base = hash01(pts[0] * 0.013 + pts[1] * 0.0071 + r.w);
  const off = r.w / 2 + ACERA_PX * 0.55;
  let i = 1;
  let s = 12 + base * ROADSIDE_PITCH;
  for (let slot = 0; s < r.len - 12; slot++) {
    const h = hash01(base * 97.3 + slot * 1.37);
    s += ROADSIDE_PITCH * (0.72 + h * 0.7);
    if (s >= r.len - 12) break;
    if (((slot / RUN) | 0) % 2 === 1) continue;   // the blank stretch
    while (i < cum.length - 1 && cum[i] < s) i++;
    const s0 = cum[i - 1], seg = (cum[i] - s0) || 1;
    const tt = Math.max(0, Math.min(1, (s - s0) / seg));
    const x0 = pts[(i - 1) * 2], y0 = pts[(i - 1) * 2 + 1];
    const x1 = pts[i * 2], y1 = pts[i * 2 + 1];
    const dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy) || 1;
    const px = x0 + dx * tt, py = y0 + dy * tt;
    const nx = -dy / L, ny = dx / L;
    for (const side of [-1, 1]) {
      const hs = hash01(base * 53.9 + slot * 3.11 + (side > 0 ? 0.41 : 0));
      if (hs < 0.42) continue;                     // this kerb stays empty here
      const d = off + hs * 3.5;
      const x = px + nx * side * d, y = py + ny * side * d;
      if (W.surfaceAt(x, y) !== SURFACE.ACERA) continue;   // acera or nothing
      out.push({ x, y, s: 0.62 + hash01(base * 71.3 + slot * 5.7 + side) * 0.34 });
    }
  }
  return (r._roadside = out);
}

// One pass over the streets in view, before the world's own flora.
function paintRoadsideTrees(roads, view) {
  if (!FLORA.roadside.enabled) return;   // las aceras, despejadas — ver `flora.json → roadside`
  for (const r of roads) {
    for (const tr of roadsideTrees(r)) {
      if (tr.x < view.x0 - 30 || tr.x > view.x1 + 30
        || tr.y < view.y0 - 30 || tr.y > view.y1 + 30) continue;
      paintTree(tr);
    }
  }
}

// ------------------------------------------------------------ medians ----
// A DOUBLE-ANCHOR MEDIAN CARRIES ONE ROW OF TREES, NOT TWO. Paseo León Cortés
// is a dual carriageway, so the world emits its separator as two parallel
// strips and plants a row of almendros along EACH — two rows 11 px apart, which
// is not what a divider looks like. `paintTileMedians` draws that pair as ONE
// divider between two rails; this puts its trees down the middle of it, and
// thins the two interleaved rows back to a single row at the spacing one of
// them had.
//
// The Paseo de los Turistas is NOT this feature: its separator is a single
// dashed palm median and `medianPairs` never pairs it, so nothing here touches
// it.
const MERGE_GAP = 24;         // min px between two trees on a merged median

// Nearest point on a flat polyline, and how far off it we are.
function nearestOnPoly(pts, x, y) {
  let bd = Infinity, bx = 0, by = 0;
  for (let i = 0; i + 3 < pts.length; i += 2) {
    const x0 = pts[i], y0 = pts[i + 1];
    const dx = pts[i + 2] - x0, dy = pts[i + 3] - y0;
    const L2 = dx * dx + dy * dy;
    const t = L2 ? Math.max(0, Math.min(1, ((x - x0) * dx + (y - y0) * dy) / L2)) : 0;
    const cx = x0 + dx * t, cy = y0 + dy * t;
    const d = Math.hypot(x - cx, y - cy);
    if (d < bd) { bd = d; bx = cx; by = cy; }
  }
  return { d: bd, x: bx, y: by };
}

// The tile's trees, with any standing on a merged median moved onto its centre
// and thinned. Computed ONCE per tile — it is pure geometry off emitted data,
// so it can never differ between two frames.
/** ¿Está este árbol sembrado sobre la acera? Se pregunta una vez y se guarda en el registro:
 *  un árbol no se muda. Con `roadside.enabled` en false ésos no se pintan. */
function onAcera(tr) {
  if (tr._acera === undefined && W.tileResident(tr.x, tr.y)) {
    const c = W.surfaceAt(tr.x, tr.y);
    tr._acera = c === SURFACE.ACERA;
    tr._water = c === SURFACE.WATER;
  }
  return !!tr._acera;
}
/** ¿Está este árbol en un CAMELLÓN del tile (`tile.medians`)? Se responde una vez y se guarda. */
function onMedian(tr, medians) {
  if (tr._median === undefined) {
    tr._median = (medians || []).some((m) => nearestOnPoly(m.pts, tr.x, tr.y).d <= (m.w || 10) / 2 + 6);
  }
  return tr._median;
}
/** ¿Se pinta este árbol del mundo? No, si está sobre la acera y las aceras van despejadas. */
// …y NUNCA EN EL AGUA: 291 palmeras del mundo tienen el pie en una celda de mar o de piscina (sembradas
// antes de que la costa o la piscina quedaran donde están). Una palma no echa raíz en el agua.
// …PERO UN CAMELLÓN NO ES ACERA, aunque el ráster lo estampe con esa clase. Las filas del centro del
// Paseo de los Turistas (116 palmeras) y del León Cortés están en celdas de ACERA, y despejar las
// aceras se las llevó a todas: el Paseo quedó sin su separador. Lo que está sobre un camellón del
// tile (`medians`) se queda.
function keepsTree(tr, medians) {
  const acera = onAcera(tr);
  return !tr._water && (FLORA.roadside.enabled || tr.own || !acera || onMedian(tr, medians));
}

function tileTrees(tile, pairs) {
  if (tile._flora) return tile._flora;
  if (!pairs || !pairs.length) return (tile._flora = tile.trees);
  const rest = [], onMed = [];
  for (const tr of tile.trees) {
    let hit = null;
    for (const P of pairs) {
      const n = nearestOnPoly(P.centre, tr.x, tr.y);
      if (n.d <= P.sep / 2 + P.w / 2 + 4 && (!hit || n.d < hit.d)) hit = n;
    }
    if (hit) onMed.push({ x: hit.x, y: hit.y, s: tr.s });
    else rest.push(tr);
  }
  // thin: walk the merged row in order and drop anything crowding its neighbour
  onMed.sort((a, b) => (a.x - b.x) || (a.y - b.y));
  const kept = [];
  for (const tr of onMed) {
    const last = kept[kept.length - 1];
    if (last && Math.hypot(tr.x - last.x, tr.y - last.y) < MERGE_GAP) continue;
    kept.push(tr);
  }
  return (tile._flora = rest.concat(kept));
}

export {
  beginFloraBatchIfIdle, keepsTree, paintFlora,
  forEachWoodTree, nearestOnPoly, paintPalm, paintRoadsideTrees, paintTree, species,
  paintWoods, roadsideTrees, tileTrees,
};
