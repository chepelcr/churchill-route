// LA FERIA DEL PASEO — drawn from a catalog, not from thirteen functions.
//
// The world says WHERE each ride stands (`manifest.attractions`, seated inside
// the campo ferial by `service/attraction.py`); `feriaAssets.json` says WHAT IT
// LOOKS LIKE; and this file is the small interpreter between them. That split
// is the point, and it is the same one the repo already makes for the design
// tokens and the i18n catalogs: the art is the part a person is going to want
// to change, and changing it should not mean editing a render function. An
// engine or the world editor can read the JSON, build a form from it, draw a
// preview and write it back — none of which is possible against a switch
// statement full of `ctx.arc`.
//
// A kind is a list of PARTS, drawn from the ride's centre outward in order, in
// the ride's own frame. Lengths are fractions of `r` unless the field ends in
// `Px`. A part may carry ONE animation — `spin` (turns/sec), `swing` (a
// pendulum about the centre) or `bob` — because a ride that does two things at
// once reads as a glitch at this scale.
//
// Everything here is DRAWN, NEVER STAMPED. The ground under it is the campo
// ferial's raised wooden deck and that is what the car interacts with; a ride
// is scenery you drive around, like a vendor's cart or a parada.
import { drawGate3d } from "./gate3d.js";
import { WORLD2D as W } from "../../world2d/index.js";
import { aabbInView, blendPalette, ctx, lastT, flatMultiPath, hash01, mixColor } from "./gfx.js";
import { lightLevel, nightLevel } from "../../game/daynight.js";
import { PX_PER_M } from "../../domain/units.js";
import MATERIALS from "../../assets/materials.json" with { type: "json" };
import PROPS from "../../assets/world-props.json" with { type: "json" };
import { bodyAt, queueBody, queueBodyLike } from "./bodies.js";
import { liftPoint, parallaxOffset } from "./depth.js";
import { fillRigShadow, makeRig, withShadowLayer } from "./rig3d.js";
import { FERIA_FORMS } from "./feriaRigs.js";
import { djScreenCorners } from "./djStage.js";
import { djBeams, ledCells } from "../djShow.js";
import { hexRgb } from "../lightModel.js";
import { state } from "../../game/state.js";
import { localShadow, sunShadow } from "./shadows.js";
import { upright } from "./primitives.js";
import { emitLight, registerLampSource } from "./nightlights.js";
import { paintLight } from "./lights.js";
import { FERIA_SHAPES } from "./feriaShapes.js";
import ASSETS from "./feriaAssets.json";
import SIM from "../../content/simulation.json" with { type: "json" };
const AUDIENCE = SIM.crowds.feriaAudience;
import ACTORS_REG from "../../assets/actors.json" with { type: "json" };
import { avatarInks, lookFor } from "../../avatar/index.js";
import { paintAvatarSprite } from "./avatar2d.js";
import { sink3d, sinkAt } from "../sink3d.js";

/**
 * LA GENTE DE LOS JUEGOS ES DE TSURU, la misma en las dos capas (`view3d.person`: su guardarropa). Cada juego
 * le da a cada papel (`dj`, `car3`) su persona —su identidad es el juego y el papel— y un dueño estable. `place`
 * la para o la sienta en (u, v, z) del aparejo mirando a `face` (rad, en ese marco): en 3D su avatar en vóxeles
 * (`three/avatars.js`), en el lienzo su sprite (`avatar2d.js`). Devuelve false en la pasada de la sombra o
 * mientras su modelo se talla, y entonces quien llama dibuja sus cajas con `inks`: las de esa misma persona.
 */
function crewOf(A) {
  const lookOf = (role, person) => lookFor(person.wardrobe, `${A.id}:${role}`);
  return {
    inks: (role, person) => (person ? avatarInks(lookOf(role, person)) : null),
    place(R, role, person, u, v, z, face, m = {}) {
      if (R.shadow || !person) return false;
      const look = lookOf(role, person), owner = ((A._crew ??= {})[role] ??= {}), SK = sink3d();
      if (SK) {
        if (!SK.avatar || !R.ground) return false;
        const [x, y] = R.ground(u, v);
        // `beat`: un brinco por tiempo (|sen| del compás), en la fase con que brinca la gente (`person3d.jumpRate`)
        const ph = m.beat === undefined || person.dance ? m.beat ?? m.ph : m.beat / ACTORS_REG.person3d.jumpRate;
        return !!SK.avatar(owner, look, { x, y, facing: R.rot + face, baseM: z, seated: m.seated, arms: person.dance || m.arms, jump: person.dance ? 0 : m.jump, ph });
      }
      if (!R.g) return false;
      const base = R.P(u, v, 0), lean = (h) => { const p = R.P(u, v, h); return [p[0] - base[0], p[1] - base[1]]; };
      return paintAvatarSprite(R.g, look, {
        x: base[0], y: base[1], facing: R.rot + face, lean, floorZ: z + (person.dance ? 0 : m.bob || 0), heightM: ACTORS_REG.person3d.topM,
        ppm: R.ppm, moving: false, seated: !!m.seated, arms: person.dance || m.arms, ph: m.beat || m.ph2d || 0,
      });
    },
  };
}
/** El radio con que se DIBUJA y se choca un juego: el del mundo por su escala (`actors.json → attraction.scaleByKind`). */
const attractionR = (A) => (A.r || 24) * (ACTORS_REG.attraction.scaleByKind?.[A.kind] ?? 1);

// LOS VALORES POR OMISIÓN Y EL DECORADO DEL CAMPO. Distinto del resto de las
// paletas del juego, y vale decir por qué: acá los JUEGOS ya eran data desde
// que existe el campo ferial. Lo que seguía en código era lo que dibuja un
// verbo cuando la receta NO trae ese campo (`p.fill || "#dfe5ec"`), así que se
// podía pintar una rueda y no el gris de la que se olvidaron de pintar; y el
// decorado que no es de ningún juego — las guirnaldas, las sombras y la tierra.
const D = ASSETS.$defaults, CH = ASSETS.$chrome;

const TAU = Math.PI * 2;

// Deterministic per-ride phase, so two chocones do not pulse in lockstep and
// nothing shimmers between frames.
function phaseOf(A) { return hash01(A.x * 0.013 + A.y * 0.017) * TAU; }

// ---- the shapes ------------------------------------------------------------
// LOS 28 VERBOS SE MUDARON a `feriaShapes.js`, parametrizados en su superficie.
// Este archivo se queda con lo que de verdad es suyo: DÓNDE va cada juego, con
// qué fase, y el suelo del campo ferial. La tabla se fue porque un catálogo de
// arte que sólo sabe pintar sobre el canvas del juego no se puede meter en una
// hoja sintética ni en la vista previa del editor — y porque escribía en `ctx`
// mientras `paintRide` escribía en `g`, que es cómo la hoja nueva salió con
// 66 164 px de tinta que eran sólo las sombras.
const SHAPES = FERIA_SHAPES;

// ---- one attraction --------------------------------------------------------
/**
 * UN JUEGO, EN EL ORIGEN Y EN LA SUPERFICIE QUE LE DEN.
 *
 * Es el mismo cuerpo que `drawAttraction` corría con el `ctx` compartido, sacado
 * a una función con costura por dos razones concretas: `tools/shot-feria.mjs`
 * necesita dibujar los 16 juegos en una hoja sintética —el campo ferial era el
 * ÚNICO catálogo de arte sin hoja, o sea lo único que no se podía refactorizar
 * con prueba— y el editor necesita previsualizar el juego que está editando con
 * ESTE dibujante y no con uno paralelo.
 *
 * El reloj y la fase entran como parámetros en vez de derivarse acá, que es lo
 * que permite congelarlos: una hoja que se mueve no se puede diffear.
 *
 * `A` es la INSTANCIA, y casi ninguna forma la mira: las cuatro que sí leen
 * `A.food`, que es cuál de sus comidas vende ese chinamo. Por eso el defecto es
 * `{ food: 0 }` y no `null` — con `null` las cuatro reventaban, y un dibujante
 * que sólo funciona dentro de la escena real no sirve ni para una hoja ni para
 * una vista previa.
 */
export function paintRide(g, kind, r, t = 0, ph = 0, A = { food: 0 }) {
  const spec = ASSETS[kind];
  if (!spec || !spec.parts) return;
  if (spec.stage) {
    const S = spec.stage, sh = sunShadow(S.heightM);
    const rotation = (A.ang || 0) + FACING_OFFSET[spec.facing || "+x"];
    const { dx, dy } = localShadow(sh, rotation);
    g.save();
    g.globalAlpha = sh.alpha;
    g.fillStyle = CH.stageShadow;
    g.fillRect(S.x * r + dx, S.y * r + dy, S.w * r, S.h * r);
    g.restore();
  } else {
    g.fillStyle = CH.rideShadow;
    g.beginPath(); g.ellipse(1, r * 0.28, r * 0.95, r * 0.4, 0, 0, TAU); g.fill();
  }
  for (const part of spec.parts) {
    const draw = SHAPES[part.shape];
    if (!draw) {
      warnMissingShape(part.shape, kind);
      continue;
    }
    g.save();
    const spinA = part.spin ? t * part.spin * TAU + ph : 0;
    if (spinA) g.rotate(spinA);
    if (part.bob) g.translate(0, Math.sin(t * part.bob.speed * TAU + ph) * part.bob.amp);
    draw(g, part, r, t, ph, A, spec, spinA);
    g.restore();
  }
}

//: Cuánto hay que corregir el `ang` del mundo según el eje al que mira el arte.
const FACING_OFFSET = Object.freeze({ "+x": 0, "+y": -Math.PI / 2,
  "-x": Math.PI, "-y": Math.PI / 2 });

// EL CHINAMO ES EL TOLDO DE UN QUIOSCO. Se levanta con el mismo pintor 2.5D que los quioscos del juego
// (`world-props.json → bodies.chinamo`): sólo su techo a rayas, en los colores de su comida, sin rótulo. El arte plano de `feriaAssets.json → chinamo` queda para la hoja de la
// feria y el editor (`paintRide`).
function queueChinamo(A) {
  const food = foodOf(A), spec = PROPS.bodies.chinamo;
  // el arte plano del chinamo mira a +y; el cuerpo pone su frente en +v, que con este giro queda
  // del lado contrario: se le suma media vuelta para que el mostrador dé al pasillo de la feria
  const ang = (A.ang || 0) + FACING_OFFSET[ASSETS.chinamo.facing || "+x"] + Math.PI;
  queueBody(bodyAt(spec, A.x, A.y, ang, `chinamo:${A.food}`),
    { body: KIOSK.chinamoBody, awning: food.accent, awning2: food.ink });
  // debajo del toldo: el puesto de verdad (sólo en 3D; desde arriba lo tapa) y su bombillo
  const V = ASSETS.chinamo.view3d, L = V?.light, on = lightLevel();
  if (!V || !sinkAt(A.x, A.y)) return;
  runForm(FERIA_FORMS[V.form], A, A.x, A.y, ang + Math.PI, V, { t: lastT / 1000, V, food, crew: crewOf(A) });
  if (L && on > 0.001) emitLight(`puesto:${A.id}`, { x: A.x, y: A.y, r: L.rM * PX_PER_M, rgb: L.rgb, heightM: L.heightM, intensity: L.strength, soft: true });
}
/** Una forma en 3D, en dos aparejos: lo quieto, que el sumidero guarda armado, y lo que se mueve, que se rearma cada cuadro. */
function runForm(form, A, x, y, rot, V, data) {
  const SK = sinkAt(A.x, A.y), it = (A._still ??= {});
  if (it.x !== x || it.y !== y || it.angle !== rot) A._still = { x, y, angle: rot };
  if (SK.fixedRig) SK.fixedRig(`feria:${A.id}`, A._still, PX_PER_M, (R) => form(R, { ...data, part: "still" }));
  const R = makeRig(ctx, x, y, rot, PX_PER_M, state.cam, "cam", SHADE(), V.topM ?? V3.topM);
  form(R, { ...data, part: "live" }); R.flush();
}
function foodOf(A) {
  const foods = ASSETS.chinamo.foods, keys = Object.keys(foods);
  return foods[A.food] || foods[keys[(Number(A.food) || 0) % keys.length]];
}
const KIOSK = PROPS.landmarks.kiosk.chinamo;

function drawAttraction(A, t) {
  const spec = ASSETS[A.kind];
  if (!spec || !spec.parts) return;
  if (A.kind === "chinamo" && PROPS.bodies?.chinamo) { queueChinamo(A); return; }
  const r = attractionR(A);
  const ph = phaseOf(A);
  if (V3 && (!spec.stage || spec.view3d?.form)) { drawRide3d(A, spec, r, t, ph); return; }
  ctx.save();
  ctx.translate(A.x, A.y);
  // UNA ATRACCIÓN PUEDE TENER RUMBO. Una rueda o un pulpo giran sobre su eje y
  // no lo necesitan, pero la TARIMA mira al público: el mundo emite la normal
  // hacia la calle y el arte declara su propio eje con `facing`.
  if (A.ang != null) ctx.rotate(A.ang + FACING_OFFSET[spec.facing || "+x"]);
  paintRide(ctx, A.kind, r, t, ph, A);
  ctx.restore();
}

// ---- LA FERIA EN 2.5D -------------------------------------------------------
// `paintRide` sigue siendo el arte PLANO (la hoja de la feria y el editor lo usan); en el mundo cada
// juego se levanta con la cámara, igual que los edificios. Todo lo que se puede afinar está en
// `feriaAssets.json → $view3d` y en el `liftM`/`baseM` de cada pieza; acá queda la geometría.
const V3 = ASSETS.$view3d;
const isInk = (v) => typeof v === "string" && (v[0] === "#" || v.startsWith("rgb"));
// la misma pieza en otra tinta: cada color que trae se pasa por `fn` (el costado la oscurece, la
// sombra la vuelve una sola tinta). Se agregan `fill`/`stroke` por si el verbo cae a su omisión.
const inkCache = new WeakMap();
function inked(part, key, fn) {
  let m = inkCache.get(part);
  if (!m) inkCache.set(part, (m = new Map()));
  if (m.has(key)) return m.get(key);
  const walk = (v) => isInk(v) ? fn(v) : Array.isArray(v) ? v.map(walk)
    : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x)])) : v;
  const out = walk(part);
  if (out.fill == null) out.fill = fn(D.box);
  if (out.stroke == null) out.stroke = fn(D.arms);
  m.set(key, out);
  return out;
}
const sideOf = (part) => inked(part, "side", (c) => mixColor(c, V3.sideInk, V3.sideK));
const shadowOf = (part) => inked(part, "shadow", () => V3.shadowInk);

function drawPart(g, part, r, t, ph, A, spec) {
  const draw = SHAPES[part.shape];
  if (!draw) { warnMissingShape(part.shape, A.kind); return; }
  g.save();
  const spinA = part.spin ? t * part.spin * TAU + ph : 0;
  if (spinA) g.rotate(spinA);
  if (part.bob) g.translate(0, Math.sin(t * part.bob.speed * TAU + ph) * part.bob.amp);
  draw(g, part, r, t, ph, A, spec, spinA);
  g.restore();
}

// la sombra de un juego: opaca en su propio lienzo y compuesta con alfa una sola vez (`rig3d.js`)
function withShadow(A, r, alpha, draw) {
  withShadowLayer(ctx, A.x, A.y, r * (ASSETS[A.kind].view3d?.boundsK ?? V3.boundsK), alpha, draw);
}

const SHADE = () => ({ ...V3.shade, shadow: V3.shadowInk });

// las formas que saben armar lo quieto aparte de lo que se mueve (`part`)
const SPLIT = new Set(["stage", "rink", "shooting", "foodstall"]);

/**
 * LAS LUCES DE LA TARIMA ALUMBRAN DE VERDAD (`djShow.js`): cada cabeza móvil tira su foco desde el puente hasta donde cae,
 * cada láser que baja deja su punto, y la pantalla tiñe lo que tiene delante. En 3D, además, el haz se ve en el aire
 * (`three/beams.js`); en el lienzo solo lo pinta el pase nocturno (`drawFeriaNightEffects`).
 */
function lightShow(A, V, rM, t, night, ox, oy, rot) {
  if (night <= 0.001) return;
  const ppm = PX_PER_M, c = Math.cos(rot), s = Math.sin(rot), H = V.deckM, S = V.show, SK = sinkAt(A.x, A.y);
  const at = ([u, v, h]) => [ox + (u * c - v * s) * ppm, oy + (u * s + v * c) * ppm, h];
  for (const b of djBeams(V, rM, t)) {
    const o = at(b.o), e = at(b.end), wash = b.kind === "wash", C = wash ? S.wash : S.lasers, key = `dj:${A.id}:${b.kind}${b.i}`;
    if (wash) emitLight(key, { x: e[0], y: e[1], r: b.rM * ppm, rgb: hexRgb(b.ink), heightM: o[2], intensity: C.strength * night, from: { x: o[0], y: o[1], heightM: o[2], candela: C.candela } });
    else if (b.lands) emitLight(key, { x: e[0], y: e[1], r: b.rM * ppm, rgb: hexRgb(b.ink), heightM: H + 1, intensity: C.strength * night, soft: true });
    if (!SK?.beam) continue;
    if (wash) SK.beam({ at: [A.x, A.y], a: o, b: e, r0: C.lensM, r1: b.rM * 0.72, ink: b.ink, k: C.haloK * night, fade: 0.12 });
    else {
      SK.beam({ at: [A.x, A.y], a: o, b: e, r0: C.coreM, r1: C.coreM, ink: b.ink, k: C.coreK * night, fade: b.lands ? 1 : 0.1, softK: 0 });
      SK.beam({ at: [A.x, A.y], a: o, b: e, r0: C.haloM * 0.6, r1: C.haloM, ink: b.ink, k: C.haloK * night, fade: b.lands ? 1 : 0.1 });
    }
  }
  const W3 = S.wall, SC = V.screen, k = Math.floor(t * SC.beatHz), wall = djScreenCorners(V, rM)[0], p = at([0, wall[1] + W3.atM, 0]);
  emitLight(`dj:${A.id}:pantalla`, { x: p[0], y: p[1], r: W3.rM * ppm, rgb: hexRgb(SC.palette[k % SC.palette.length]), heightM: H + V.curtainM, intensity: W3.strength * night, soft: true });
  S.house.spots.forEach((h, i) => { const q = at([...h.atM, 0]); emitLight(`dj:${A.id}:puente${i}`, { x: q[0], y: q[1], r: h.rM * ppm, rgb: hexRgb(S.house.ink), heightM: S.house.heightM, intensity: S.house.strength * night, soft: true }); });
  if (SK?.beam) shownIn3d = performance.now();
}
// cuándo se entregó por última vez el show a la escena: ese cuadro el pase nocturno del lienzo no lo repite
let shownIn3d = -1e9;

function drawRide3d(A, spec, r, t, ph) {
  const ppm = PX_PER_M, rot = A.ang != null ? A.ang + FACING_OFFSET[spec.facing || "+x"] : 0;
  const ca = Math.cos(-rot), sa = Math.sin(-rot);
  const local = (o) => [o.dx * ca - o.dy * sa, o.dx * sa + o.dy * ca];
  // cuánto se corre algo a `hM` metros: cada altura pasa por `parallaxOffset`, con su TOPE, igual que
  // los edificios (lineal sin tope, la rueda en la orilla de la vista se estiraba cien píxeles)
  const lift = (hM) => local(parallaxOffset(state.cam, A.x, A.y, hM, ppm));
  const sun = sunShadow(1), V = spec.view3d || {}, rM = r / ppm;
  const signs = V3.signs === false ? [] : spec.parts.filter((p) => p.shape === "sign");
  const enter = (g) => { g.translate(A.x, A.y); if (rot) g.rotate(rot); };
  const drawSigns = () => { ctx.save(); enter(ctx); for (const p of signs) drawPart(ctx, p, r, t, ph, A, spec); ctx.restore(); };
  const lit = sun.alpha > 0 && (sun.dx || sun.dy);

  // ── UNA FORMA: la geometría del juego, en metros, la arma `feriaRigs.js` ──
  const form = V.form && FERIA_FORMS[V.form];
  if (form) {
    // `originK`: la forma entera corrida dentro de su marco (el rótulo se queda donde está)
    const [ou, ov] = (V.originK || [0, 0]).map((k) => k * r), cr = Math.cos(rot), sr = Math.sin(rot);
    const ox = A.x + ou * cr - ov * sr, oy = A.y + ou * sr + ov * cr;
    const night = nightLevel(), data = { rM, t, ph, V, A, crew: crewOf(A), night };
    const run = (g, mode) => { const R = makeRig(g, ox, oy, rot, ppm, state.cam, mode, SHADE(), V.topM ?? V3.topM); form(R, data); R.flush(); return R; };
    // la sombra en UN relleno, sin lienzo aparte (`rig3d.js → fillRigShadow`)
    if (lit) fillRigShadow(ctx, sun.alpha * V3.shadowAlpha, V3.shadowInk, (m) => run(ctx, m));
    const G = V3.glow, on = lightLevel();
    if (!V.show && on > 0.001) emitLight(`juego:${A.id}`, { x: A.x, y: A.y, r: r * G.rK, rgb: G.rgb, heightM: G.heightM, intensity: G.strength * on, soft: true });
    if (V.show) lightShow(A, V, rM, t, night, ox, oy, rot);
    queueBodyLike({ x: A.x, y: A.y, paint: () => {
      if (sinkAt(A.x, A.y) && SPLIT.has(V.form)) runForm(form, A, ox, oy, rot, V, data); else run(ctx, "cam");
      for (const strand of feriaStrings()) if (strand.owner === A.id) drawStrand(strand);
      drawSigns();
    } });
    return;
  }

  // ── POR PIEZAS: cada una es un piso a `liftM`, con costados desde `baseM` ──
  const parts = spec.parts.filter((p) => p.shape !== "sign");
  const casters = parts.filter((p) => !V3.noShadow.includes(p.shape));
  if (lit) withShadow(A, r, sun.alpha * V3.shadowAlpha, (g) => {
    g.save(); enter(g);
    for (const p of casters) {
      const top = p.liftM || 0;
      if (top <= 0) continue;
      const b = p.baseM ?? top, n = b < top ? 3 : 1;
      for (let k = 0; k < n; k++) {
        const hM = n > 1 ? b + (top - b) * k / (n - 1) : top, o = local({ dx: sun.dx * hM, dy: sun.dy * hM });
        g.save(); g.translate(o[0], o[1]); drawPart(g, shadowOf(p), r, t, ph, A, spec); g.restore();
      }
    }
    g.restore();
  });

  // ── lo que se levanta va con los cuerpos: encima de la gente que pasa por debajo ──
  const paint = () => {
    ctx.save(); enter(ctx);
    const order = parts.map((p, i) => [p, i]).sort((a, b) => (a[0].liftM || 0) - (b[0].liftM || 0) || a[1] - b[1]);
    for (const [p] of order) {
      const top = p.liftM || 0;
      if (p.baseM != null && p.baseM < top) {
        const n = Math.min(V3.maxSteps, Math.max(2, Math.ceil((top - p.baseM) * V3.extrudePerM)));
        for (let k = 0; k < n; k++) {
          const o = lift(p.baseM + (top - p.baseM) * k / n);
          ctx.save(); ctx.translate(o[0], o[1]); drawPart(ctx, sideOf(p), r, t, ph, A, spec); ctx.restore();
        }
      }
      const o = lift(top);
      ctx.save(); ctx.translate(o[0], o[1]); drawPart(ctx, p, r, t, ph, A, spec); ctx.restore();
    }
    ctx.restore();
    drawSigns();
  };
  queueBodyLike({ x: A.x, y: A.y, paint });
}

// A catalog this file cannot draw is the failure mode of making the art data:
// someone adds a shape to the JSON (or the editor writes one) and it silently
// does not appear. Say so, once per shape, and carry on drawing the rest of the
// ride. The editor now catches this BEFORE it ships — its validator asks the
// interpreter which verbs exist instead of keeping a copy of the list.
const warnedShapes = new Set();
function warnMissingShape(shape, kind) {
  if (warnedShapes.has(shape)) return;
  warnedShapes.add(shape);
  console.warn(`[feria] no drawer for shape "${shape}" (kind ${kind})`);
}

// EL SUELO DEL TURNO ES UN TABLADO, JUNTO A LA CALLE.
//
// Esto ya pintó dos suelos que no debía: una losa de barro opaca (cuando el
// build estampaba `Surface.BARRO` sobre el paseo y la arena) y un lavado café
// con un canto (cuando el turno cerraba la calzada sur y el suelo ERA la
// calle). Los dos pintaban encima de algo que ya existía.
//
// Ahora sí hay un suelo propio que pintar: `W.FERIA` es el lote que el build
// corta del malecón y estampa como cubierta, pegado al cordón. Se pinta
// DESPUÉS de las calles —su contorno no incluye una sola celda de calzada, así
// que no tapa asfalto— y antes de todo lo que se para encima. La receta es de
// `materials.json -> feria.deck`; aquí sólo va el orden de las pasadas.
const DECK = MATERIALS.feria.deck;
const LIGHTING = MATERIALS.feria.lighting;

function deckColors() { return blendPalette(DECK, "clear"); }

let foodStrings = [], foodStringsKey = "";

function feriaStrings() {
  const attractions = W.ATTRACTIONS || [];
  const stalls = attractions.filter((A) => A.kind === "chinamo")
    .sort((a, b) => a.y - b.y || a.x - b.x);
  const bumperCars = attractions.filter((A) => A.kind === "chocones");
  const key = [...stalls, ...bumperCars]
    .map((A) => `${A.id}:${A.x},${A.y},${A.r},${A.ang || 0}`).join("|");
  if (key === foodStringsKey) return foodStrings;
  foodStringsKey = key;
  foodStrings = [];

  // UNA GUIRNALDA CUELGA EN EL AIRE: de un poste a otro a `hangM` de alto, con su comba HACIA ABAJO
  // (`sagM`, en metros de alto, no hacia abajo de la pantalla). Se guarda en planta; la cámara la
  // levanta en cada cuadro (`strandAt`). El bombillo, en planta, es donde cae su pozo de luz.
  const addString = (a, b, sagM, spacing, intensity, poolEvery, hangM, owner = null) => {
    const bulbs = [];
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    const n = Math.max(2, Math.round(length / spacing));
    for (let i = 0; i <= n; i++) {
      const q = i / n;
      bulbs.push({ x: a.x + (b.x - a.x) * q, y: a.y + (b.y - a.y) * q, q });
    }
    foodStrings.push({ a, b, sagM, hangM, bulbs, intensity, poolEvery, owner });
  };

  if (stalls.length) {
    const margin = LIGHTING.strandMarginM * PX_PER_M;
    const x0 = Math.min(...stalls.map((A) => A.x)) - margin;
    const x1 = Math.max(...stalls.map((A) => A.x)) + margin;
    const rows = [...new Set(stalls.map((A) => A.y))];
    const strandYs = rows.slice(1).map((y, i) => (rows[i] + y) / 2);
    for (const y of strandYs) addString({ x: x0, y }, { x: x1, y },
      LIGHTING.sagM, LIGHTING.bulbSpacingM * PX_PER_M,
      LIGHTING.foodIntensity, LIGHTING.poolEvery, LIGHTING.hangM);
  }

  const body = ASSETS.chocones.parts.find((p) => p.shape === "box");
  if (body) for (const A of bumperCars) {
    const c = Math.cos(A.ang || 0), s = Math.sin(A.ang || 0), m = LIGHTING.choconesMarginPx;
    const corners = [[body.x - m / A.r, body.y - m / A.r],
      [body.x + body.w + m / A.r, body.y - m / A.r],
      [body.x + body.w + m / A.r, body.y + body.h + m / A.r],
      [body.x - m / A.r, body.y + body.h + m / A.r]]
      .map(([x, y]) => ({ x: A.x + (x * c - y * s) * A.r,
        y: A.y + (x * s + y * c) * A.r }));
    for (let i = 0; i < corners.length; i++) addString(corners[i], corners[(i + 1) % corners.length],
      LIGHTING.choconesSagM, LIGHTING.choconesBulbSpacingM * PX_PER_M,
      LIGHTING.choconesIntensity, LIGHTING.choconesPoolEvery, LIGHTING.choconesHangM, A.id);
  }
  return foodStrings;
}

let areaLights = [], areaLightsKey = "";

function feriaAreaLights() {
  const rides = (W.ATTRACTIONS || []).filter((A) => !["dj", "chinamo", "chocones"].includes(A.kind));
  const key = rides.map((A) => `${A.id}:${A.x},${A.y},${A.r},${A.ang || 0}`).join("|");
  if (key === areaLightsKey) return areaLights;
  areaLightsKey = key;
  areaLights = [];
  const rows = [];
  for (const A of [...rides].sort((a, b) => a.y - b.y)) {
    const row = rows[rows.length - 1];
    if (row && A.y - row[row.length - 1].y < LIGHTING.rowClusterM * PX_PER_M) row.push(A);
    else rows.push([A]);
  }
  const dj = (W.ATTRACTIONS || []).find((A) => A.kind === "dj");
  const entrance = (W.FERIA || [])[0]?.entrance;
  const clearance = LIGHTING.rowClusterM * PX_PER_M / 2;
  for (const row of rows) {
    row.sort((a, b) => a.x - b.x);
    for (let i = 0; i < row.length - 1; i++) {
      const a = row[i], b = row[i + 1];
      const x = (a.x + b.x) / 2, y = (a.y + b.y) / 2;
      if (x - a.x < a.r + clearance || b.x - x < b.r + clearance) continue;
      // ni sobre la tarima ni entre su público: el hueco llega hasta el último (`feriaAudience`)
      if (dj && Math.hypot(x - dj.x, y - dj.y) < attractionR(dj) * AUDIENCE.depthK[1] + clearance * 2) continue;
      if (entrance && Math.abs(x - entrance.x) < entrance.w / 2 + clearance
        && Math.abs(y - entrance.y) < clearance * 2) continue;
      areaLights.push({ x, y, type: "warm", intensity: LIGHTING.areaIntensity });
    }
  }
  return areaLights;
}

function feriaLightPilings(L) {
  const gate = L.entrance;
  if (!gate) return feriaPilings(L);
  return feriaPilings(L).filter((p) => Math.hypot(p.x - gate.x, p.y - gate.y) >= gate.w / 2 + 1);
}

function feriaLampsIn(view, pad) {
  const out = [];
  const visible = (p) => p.x >= view.x0 - pad && p.x <= view.x1 + pad && p.y >= view.y0 - pad && p.y <= view.y1 + pad;
  for (const strand of feriaStrings()) {
    for (let i = 0; i < strand.bulbs.length; i += strand.poolEvery) {
      const b = strand.bulbs[i];
      if (visible(b)) out.push({ x: b.x, y: b.y, type: "warm", intensity: strand.intensity });
    }
  }
  for (const lamp of feriaAreaLights()) if (visible(lamp)) out.push(lamp);
  for (const L of W.FERIA || []) for (const pile of feriaLightPilings(L)) {
    if (visible(pile)) out.push({ x: pile.x, y: pile.y, type: "pile", intensity: LIGHTING.pileIntensity });
  }
  return out;
}

// un punto de la guirnalda a la fracción `q`, `dropM` por debajo del cable, ya levantado por la cámara
function strandAt(st, q, dropM = 0) {
  const x = st.a.x + (st.b.x - st.a.x) * q, y = st.a.y + (st.b.y - st.a.y) * q;
  const h = st.hangM - st.sagM * 4 * q * (1 - q) - dropM, o = parallaxOffset(state.cam, x, y, h, PX_PER_M);
  return [x + o.dx, y + o.dy];
}

// la guirnalda: sus dos postes, el cable con su comba y los bombillos colgando un poco más abajo. Con el aparejo, así que
// en 3D cuelga en el aire de verdad, con sus bombillos prendidos
function drawStrand(st) {
  if (sinkAt(st.a.x, st.a.y)) shownIn3d = performance.now();
  const ppm = PX_PER_M, L = LIGHTING, len = Math.hypot(st.b.x - st.a.x, st.b.y - st.a.y) / ppm, on = lightLevel() > 0.02;
  const R = makeRig(ctx, st.a.x, st.a.y, Math.atan2(st.b.y - st.a.y, st.b.x - st.a.x), ppm, state.cam, "cam", SHADE(), st.hangM);
  const at = (q, drop = 0) => [len * q, 0, st.hangM - st.sagM * 4 * q * (1 - q) - drop];
  for (const q of [0, 1]) R.line([[len * q, 0, 0], [len * q, 0, st.hangM + L.postTopM]], L.postM, L.post);
  R.line(Array.from({ length: 21 }, (_, i) => at(i / 20)), L.cableM, L.cableInk);
  for (const b of st.bulbs) {
    R.line([at(b.q), at(b.q, L.bulbDropM)], L.cableM * 0.8, L.cableInk);
    if (on) R.glow(at(b.q, L.bulbDropM), L.bulbM, L.bulbCore); else R.dot(at(b.q, L.bulbDropM), L.bulbM, L.bulbCore);
  }
  R.flush();
}

// las guirnaldas de la comida van con los cuerpos (encima de la gente); las de los chocones las pinta
// su propio juego, DESPUÉS de la pista, o la pista las tapaba
function drawFeriaStringLights(view) {
  for (const strand of feriaStrings()) {
    if (strand.owner) continue;
    const x0 = Math.min(strand.a.x, strand.b.x), x1 = Math.max(strand.a.x, strand.b.x);
    if (x1 < view.x0 || x0 > view.x1 || Math.max(strand.a.y, strand.b.y) < view.y0 - 40 || Math.min(strand.a.y, strand.b.y) > view.y1 + 40) continue;
    queueBodyLike({ x: (strand.a.x + strand.b.x) / 2, y: (strand.a.y + strand.b.y) / 2, paint: () => drawStrand(strand) });
  }
}

function drawFeriaAreaLights() {
  for (const lamp of feriaAreaLights()) {
    paintLight(lamp.type, lamp.x, lamp.y, { intensity: lamp.intensity });
  }
  for (const L of W.FERIA || []) for (const pile of feriaLightPilings(L)) {
    paintLight("pile", pile.x, pile.y, { intensity: LIGHTING.pileIntensity });
  }
}

function drawFeriaNightEffects(view, t, toScreen, zoom) {
  const lamps = lightLevel(), night = nightLevel();
  if (lamps <= 0.001) return;
  const in3d = performance.now() - shownIn3d < 150;
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  ctx.globalAlpha = lamps;
  if (!in3d) for (const strand of feriaStrings()) for (const b of strand.bulbs) {
    if (b.x < view.x0 || b.x > view.x1 || b.y < view.y0 || b.y > view.y1) continue;
    const at = strandAt(strand, b.q, LIGHTING.bulbDropM);
    const [x, y] = toScreen(at[0], at[1]), r = Math.max(1.2, LIGHTING.bulbPx * zoom);
    ctx.fillStyle = LIGHTING.bulbGlow;
    ctx.beginPath(); ctx.arc(x, y, r * 3.2, 0, TAU); ctx.fill();
    ctx.fillStyle = LIGHTING.bulbCore;
    ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
  }
  ctx.restore();
  if (night > 0.001 && !in3d) for (const A of W.ATTRACTIONS || []) if (A.kind === "dj" && ASSETS.dj.view3d?.show) paintShow(A, t, toScreen, night, view, zoom);
}

// EL SHOW DEL DJ EN EL LIENZO SOLO (el modo 2D): la pantalla prendida y los haces, proyectados desde su altura con la MISMA
// cámara que la tarima. Se pinta en este pase, después de la noche, así que brilla. En 3D lo hace la escena (`lightShow`).
function paintShow(A, t, toScreen, night, view, zoom) {
  const spec = ASSETS.dj, V = spec.view3d, S = V.show, r = attractionR(A), ppm = PX_PER_M, rM = r / ppm, reach = S.lasers.lengthM * ppm + r;
  if (A.x + reach < view.x0 || A.x - reach > view.x1 || A.y + reach < view.y0 || A.y - reach > view.y1) return;
  const rot = (A.ang || 0) + FACING_OFFSET[spec.facing || "+x"], cr = Math.cos(rot), sr = Math.sin(rot);
  const [ou, ov] = (V.originK || [0, 0]).map((k) => k * r);
  const R = makeRig(null, A.x + ou * cr - ov * sr, A.y + ou * sr + ov * cr, rot, ppm, state.cam, "cam", SHADE(), V.topM ?? V3.topM);
  const at = (p) => toScreen(...R.P(...p));
  ctx.save();
  // la cara de la pantalla: si la cámara está detrás, no se ve
  const c = djScreenCorners(V, rM), th = V.screen.tiltDeg * Math.PI / 180;
  if (R.faces(c[0], [0, Math.cos(th), Math.sin(th)])) {
    const p00 = at(c[0]), p10 = at(c[1]), p01 = at(c[3]);
    ctx.save();
    // el cuadrado unidad es la pantalla: x de izquierda a derecha, y de abajo hacia arriba
    ctx.transform(p10[0] - p00[0], p10[1] - p00[1], p01[0] - p00[0], p01[1] - p00[1], p00[0], p00[1]);
    ctx.globalAlpha = night; ctx.fillStyle = V.screen.bg; ctx.fillRect(0, 0, 1, 1);
    for (const [x0, y0, x1, y1, ink] of ledCells(V.screen, t, true)) { ctx.fillStyle = ink; ctx.fillRect(x0, y0, x1 - x0, y1 - y0); }
    ctx.restore();
  }
  ctx.globalCompositeOperation = "lighter"; ctx.lineCap = "round";
  for (const b of djBeams(V, rM, t)) {
    const [x0, y0] = at(b.o), [x1, y1] = at(b.end), dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy) || 1, px = zoom * ppm;
    if (b.kind === "wash") {
      const w = b.rM * 0.72 * px, g = ctx.createLinearGradient(x0, y0, x1, y1);
      g.addColorStop(0, b.ink); g.addColorStop(1, "transparent");
      ctx.globalAlpha = night * S.wash.haloK * 2; ctx.fillStyle = g;
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1 - dy / l * w, y1 + dx / l * w); ctx.lineTo(x1 + dy / l * w, y1 - dx / l * w); ctx.closePath(); ctx.fill();
      continue;
    }
    ctx.strokeStyle = b.ink; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1);
    ctx.globalAlpha = night * S.lasers.haloK; ctx.lineWidth = Math.max(4, S.lasers.haloM * 4 * px); ctx.stroke();
    ctx.globalAlpha = night * S.lasers.coreK; ctx.lineWidth = Math.max(1.1, S.lasers.coreM * 2 * px); ctx.stroke();
  }
  ctx.restore();
}

/** LA BARANDA DEL TABLADO EN 3D: sus postes y dos pasamanos alrededor, abierta en la boca de la entrada (`feria.deck.rail3d`). */
function drawFeriaRail3d(L, C, SK) {
  const V = DECK.rail3d, ppm = PX_PER_M, gate = L.entrance, runs = [];
  let run = null;
  const pen = { moveTo(x, y) { runs.push(run = [[x, y]]); }, lineTo(x, y) { run.push([x, y]); } };
  for (const ring of L.polys) railRing(pen, ring, gate, DECK.postM * ppm);
  if (gate) {
    const tx = Math.cos(L.ang || 0), ty = Math.sin(L.ang || 0), [sx, sy] = L.sea || [0, 1], k = gate.len * 0.7;
    for (const e of [-1, 1]) { const x = gate.x + tx * e * gate.w / 2, y = gate.y + ty * e * gate.w / 2; runs.push([[x, y], [x - sx * k, y - sy * k]]); }
  }
  const [ox, oy] = [L.cx, L.cy];
  SK.fixedRig(`feria:baranda:${ox},${oy}`, (L._rail ??= { x: ox, y: oy, angle: 0 }), ppm, (R) => {
    for (const pts of runs) {
      const P = pts.map(([x, y]) => [(x - ox) / ppm, (y - oy) / ppm]);
      for (const [u, v] of P) R.box(u, v, 0, V.heightM, V.postM, V.postM, C.post);
      if (P.length > 1) for (const h of V.railsM) R.line(P.map(([u, v]) => [u, v, h]), V.tubeM, C.rail);
    }
  });
}

/** La baranda de un anillo del contorno: tramos entre postes, con un HUECO en
 *  la boca de la entrada. Devuelve los postes; los tramos se trazan en `g`. */
function railRing(g, ring, gate, step) {
  const posts = [];
  const n = ring.length / 2;
  for (let i = 0; i < n; i++) {
    const ax = ring[i * 2], ay = ring[i * 2 + 1];
    const bx = ring[((i + 1) % n) * 2], by = ring[((i + 1) % n) * 2 + 1];
    const len = Math.hypot(bx - ax, by - ay);
    if (len < 1) continue;
    const k = Math.max(1, Math.round(len / step));
    let pen = false;
    for (let j = 0; j <= k; j++) {
      const x = ax + (bx - ax) * (j / k), y = ay + (by - ay) * (j / k);
      const open = gate && Math.hypot(x - gate.x, y - gate.y) < gate.w / 2 + 1;
      if (open) { pen = false; continue; }
      if (pen) g.lineTo(x, y); else g.moveTo(x, y);
      pen = true;
      posts.push(x, y);
    }
  }
  return posts;
}

const pilingsByLot = new WeakMap();

function feriaPilings(L) {
  const cached = pilingsByLot.get(L);
  if (cached) return cached;
  const piles = [], step = DECK.pileM * PX_PER_M;
  for (const ring of L.polys) {
    const n = ring.length / 2;
    for (let i = 0; i < n; i++) {
      const ax = ring[i * 2], ay = ring[i * 2 + 1];
      const bx = ring[((i + 1) % n) * 2], by = ring[((i + 1) % n) * 2 + 1];
      const len = Math.hypot(bx - ax, by - ay);
      if (len < 1) continue;
      const k = Math.max(1, Math.round(len / step));
      for (let j = 0; j < k; j++) {
        const x = ax + (bx - ax) * (j / k), y = ay + (by - ay) * (j / k);
        const dx = x - L.cx, dy = y - L.cy, d = Math.hypot(dx, dy) || 1;
        piles.push({ x: x + dx / d * DECK.pileOffsetPx, y: y + dy / d * DECK.pileOffsetPx });
      }
    }
  }
  pilingsByLot.set(L, piles);
  return piles;
}

/** EL TABLADO TIENE CANTO, Y EL CANTO BAJA HASTA EL AGUA. Era un relleno del mismo contorno corrido
 *  `facePx` hacia abajo de la pantalla: el mismo canto a cualquier hora y desde cualquier lado, y
 *  ninguno en los costados que no miraban al sur. Ahora la tabla de frente baja `sides.depthM` con el
 *  pinhole de la casa (`liftPoint` con altura NEGATIVA: lo que baja del suelo se corre hacia la
 *  cámara, como el canto de un muelle), cada cara con su luz según el sol, la viga del borde arriba
 *  y los pilotes de pie del agua al tablado. Los juegos se paran sobre la cubierta, que sigue siendo
 *  el plano del carro: el canto se mete por debajo y se ve sólo donde la cámara lo deja ver. */
function drawFeriaSides(L, C, sh) {
  const cam = state.cam, S3 = DECK.sides, H = S3.depthM;
  const down = (x, y, z = H) => liftPoint(cam, x, y, -z);
  const sun = sunShadow(1);
  for (const ring of L.polys) {
    const n = ring.length / 2;
    const lit = new Set(facingEdgesOf(ring, sun.dx, sun.dy));
    for (let i = 0; i < n; i++) {
      const ax = ring[i * 2], ay = ring[i * 2 + 1], bx = ring[((i + 1) % n) * 2], by = ring[((i + 1) % n) * 2 + 1];
      const a2 = down(ax, ay), b2 = down(bx, by);
      ctx.fillStyle = mixColor(C.fascia, lit.has(i * 2) ? S3.lit : S3.dark, lit.has(i * 2) ? S3.litK : S3.darkK);
      ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.lineTo(b2[0], b2[1]); ctx.lineTo(a2[0], a2[1]); ctx.closePath(); ctx.fill();
      // la viga del borde: una franja más oscura bajo la cubierta
      const a3 = down(ax, ay, S3.beamM), b3 = down(bx, by, S3.beamM);
      ctx.fillStyle = C.edge;
      ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.lineTo(b3[0], b3[1]); ctx.lineTo(a3[0], a3[1]); ctx.closePath(); ctx.fill();
    }
  }
  // LOS PILOTES, de pie: del agua al canto, con su sombra en el agua y la cabeza al pie
  const rad = DECK.pilePx;
  for (const { x: px, y: py } of feriaPilings(L)) {
    const foot = down(px, py);
    ctx.save(); ctx.globalAlpha *= sh.alpha;
    ctx.fillStyle = C.shadow;
    ctx.beginPath(); ctx.ellipse(foot[0] + sh.dx * 0.25, foot[1] + sh.dy * 0.25, rad * 1.15, rad * 0.75, 0, 0, TAU); ctx.fill();
    ctx.restore();
    ctx.strokeStyle = DECK.pile; ctx.lineWidth = rad * 1.4; ctx.lineCap = "butt";
    ctx.beginPath(); ctx.moveTo(foot[0], foot[1]); ctx.lineTo(px, py); ctx.stroke();
    // LA CABEZA VA ARRIBA, a ras del tablado: ahí está su luz (`feriaLampsIn`, `drawFeriaAreaLights`).
    // Pintada al pie, en el agua, las luces se veían corridas de sus pilotes.
    ctx.fillStyle = DECK.pileCap;
    ctx.beginPath(); ctx.arc(px, py, rad * 0.7, 0, TAU); ctx.fill();
  }
}
/** Las aristas de un anillo plano cuya normal exterior mira hacia (vx, vy) — al sol. */
function facingEdgesOf(ring, vx, vy) {
  let a = 0; const n = ring.length;
  for (let i = 0; i < n; i += 2) { const j = (i + 2) % n; a += ring[i] * ring[j + 1] - ring[j] * ring[i + 1]; }
  const sgn = a >= 0 ? 1 : -1, out = [];
  for (let i = 0; i < n; i += 2) {
    const j = (i + 2) % n, ex = ring[j] - ring[i], ey = ring[j + 1] - ring[i + 1];
    if (ey * sgn * vx - ex * sgn * vy < 0) out.push(i);
  }
  return out;
}

function drawFeriaDeck(view) {
  const lots = W.FERIA;
  if (!lots || !lots.length) return;
  for (const L of lots) {
    if (!L.polys || !L.polys.length) continue;
    if (!L._aabb) L._aabb = { x0: L.x0, y0: L.y0, x1: L.x1, y1: L.y1 };
    if (!aabbInView(L._aabb, view, 60)) continue;
    if (!L._path) L._path = flatMultiPath(L.polys);
    if (!L._ramp && L.ramp && L.ramp.length) L._ramp = flatMultiPath(L.ramp);
    const C = deckColors();
    const plank = DECK.plankM * PX_PER_M, joist = DECK.joistM * PX_PER_M;
    // ESTÁ EN EL AIRE: la sombra cae al paseo, con el sol y con su altura. Es lo
    // que lo despega del suelo — sin ella es un rectángulo café sobre el malecón.
    const sh = sunShadow(DECK.heightM);
    ctx.save(); ctx.globalAlpha *= sh.alpha;
    ctx.translate(sh.dx, sh.dy);
    ctx.fillStyle = C.shadow;
    ctx.fill(L._path, "evenodd");
    if (L._ramp) ctx.fill(L._ramp, "evenodd");
    ctx.restore();
    drawFeriaSides(L, C, sh);
    // la rampa: tablas más claras, del cordón a la boca
    if (L._ramp) { ctx.fillStyle = C.ramp; ctx.fill(L._ramp, "evenodd"); }
    ctx.fillStyle = C.plank;
    ctx.fill(L._path, "evenodd");
    ctx.save();
    ctx.clip(L._path, "evenodd");
    // en el marco del lote: u a lo largo de la calle, v mar adentro
    ctx.translate(L.cx, L.cy); ctx.rotate(L.ang || 0);
    const hu = (L.x1 - L.x0) * 0.6 + 40, hv = (L.y1 - L.y0) * 0.6 + 40;
    const n = Math.ceil(hu / plank);
    ctx.fillStyle = C.plankAlt;
    for (let i = -n; i <= n; i += 2) ctx.fillRect(i * plank, -hv, plank, hv * 2);
    ctx.strokeStyle = C.seam; ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = -n; i <= n; i++) { ctx.moveTo(i * plank, -hv); ctx.lineTo(i * plank, hv); }
    ctx.stroke();
    ctx.strokeStyle = C.joist; ctx.lineWidth = 2;
    ctx.beginPath();
    for (let v = -Math.ceil(hv / joist) * joist; v <= hv; v += joist) { ctx.moveTo(-hu, v); ctx.lineTo(hu, v); }
    ctx.stroke();
    ctx.restore();
    // el canto: la tabla de frente que tapa la estructura
    ctx.strokeStyle = C.fascia; ctx.lineWidth = DECK.fasciaPx; ctx.lineJoin = "round";
    ctx.stroke(L._path);
    const SK = sinkAt(L.cx, L.cy);
    if (SK) { if (SK.fixedRig) drawFeriaRail3d(L, DECK.clear, SK); continue; }
    // LA BARANDA, alrededor de todo menos de la boca. Sigue el contorno que el
    // mundo emitió, que es también donde el carro deja de poder pasar: lo que
    // se ve como baranda ES la pared.
    const gate = L.entrance || null;
    ctx.beginPath();
    let posts = [];
    for (const ring of L.polys) posts = posts.concat(railRing(ctx, ring, gate, DECK.postM * PX_PER_M));
    if (gate) {
      // los dos pasamanos de la rampa, de la boca hacia la calle
      const tx = Math.cos(L.ang || 0), ty = Math.sin(L.ang || 0);
      const [sx, sy] = L.sea || [0, 1];
      for (const side of [-1, 1]) {
        const x = gate.x + tx * side * gate.w / 2, y = gate.y + ty * side * gate.w / 2;
        ctx.moveTo(x, y); ctx.lineTo(x - sx * gate.len * 0.7, y - sy * gate.len * 0.7);
        posts.push(x, y, x - sx * gate.len * 0.7, y - sy * gate.len * 0.7);
      }
    }
    ctx.lineCap = "round";
    ctx.save(); ctx.globalAlpha *= sh.alpha;
    ctx.translate(sh.dx * 0.35, sh.dy * 0.35);
    ctx.strokeStyle = C.shadow; ctx.lineWidth = DECK.railPx + 1; ctx.stroke();
    ctx.restore();
    ctx.strokeStyle = C.rail; ctx.lineWidth = DECK.railPx; ctx.stroke();
    ctx.fillStyle = C.post;
    const ps = DECK.postPx;
    for (let i = 0; i < posts.length; i += 2) ctx.fillRect(posts[i] - ps / 2, posts[i + 1] - ps / 2, ps, ps);
  }
}

/** EL CARTEL, SOBRE EL TRAMO DE LA RAMPA QUE DA A LA CALLE. `rampFraction`
 *  lo acerca a la boca sin devolverlo al interior: desde el Paseo se lee el
 *  nombre antes de subir. El carro pasa por DEBAJO del rótulo: postes y tablero
 *  en 3D, con el letrero sobre la cara que mira a la cámara. */
function drawFeriaSign(L, view) {
  const gate = L.entrance;
  if (!gate || !L.sign) return;
  const [sx, sy] = L.sea || [0, 1];
  const C = deckColors(), S = DECK.sign;
  const along = S.rampFraction ?? 1;
  const x = gate.x - sx * gate.len * along, y = gate.y - sy * gate.len * along;
  if (x < view.x0 - 200 || x > view.x1 + 200 || y < view.y0 - 200 || y > view.y1 + 200) return;
  // EN 3D (`gate3d.js`): postes y tablero con su grosor, el letrero en la cara que mira a la cámara
  drawGate3d(x, y, L.ang || 0, gate.w, L.sign, S, { post: C.signPost, board: C.signBoard, trim: C.signTrim, ink: C.signInk });
}

function drawAttractions(view, t) {
  const arr = W.ATTRACTIONS;
  drawFeriaStringLights(view);
  for (const L of W.FERIA || []) drawFeriaSign(L, view);
  if (!arr || !arr.length) return;
  for (const A of arr) {
    const pad = attractionR(A) * 2 + 30;
    if (A.x + pad < view.x0 || A.x - pad > view.x1
      || A.y + pad < view.y0 || A.y - pad > view.y1) continue;
    drawAttraction(A, t);
  }
  drawFeriaAreaLights();
}

registerLampSource(feriaLampsIn);

export { drawAttractions, drawFeriaDeck, drawFeriaNightEffects };
