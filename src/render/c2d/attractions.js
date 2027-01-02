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
import { drawGate3d, drawGateLight } from "./gate3d.js";
import { rideGates, rideLeaves } from "./feriaGates.js";
import { WORLD2D as W } from "../../world2d/index.js";
import { ctx, lastT, mixColor } from "./gfx.js";
import { lightLevel, nightLevel } from "../../game/daynight.js";
import { PX_PER_M } from "../../domain/units.js";
import MATERIALS from "../../assets/materials.json" with { type: "json" };
import PROPS from "../../assets/world-props.json" with { type: "json" };
import { bodyAt, queueBody, queueBodyLike } from "./bodies.js";
import { parallaxOffset } from "./depth.js";
import { fillRigShadow, makeRig } from "./rig3d.js";
import { FERIA_FORMS } from "./feriaRigs.js";
import { motionOf, phaseOf, rideAt } from "../../game/feriaRides.js";
import { stageBeat } from "../../game/stageMusic.js";
import { djScreenCorners, screenShow } from "./djStage.js";
import { djBeams, ledCells, stageView } from "../djShow.js";
import { isOrchestra, stageAct } from "../../game/stageAct.js";
import { bandBeat } from "../../game/bandParts.js";
import { hexRgb } from "../lightModel.js";
import { state } from "../../game/state.js";
import { tuning } from "../../game/tuning.js";
import { castShadow, localShadow, sunShadow, sweptShadow } from "./shadows.js";
import { deckColors, signGate, railGlow } from "./feriaDeck.js";
import { personShadow } from "./people3d.js";
import { emitLight } from "./nightlights.js";
import { FERIA_SHAPES } from "./feriaShapes.js";
import ASSETS from "./feriaAssets.json" with { type: "json" };
import EFFECTS from "../../assets/effects.json" with { type: "json" };
import ACTORS_REG from "../../assets/actors.json" with { type: "json" };
import { avatarInks, lookFor, performerLook } from "../../avatar/index.js";
import { paintAvatarSprite } from "./avatar2d.js";
import { eye3d, sink3d, sinkAt } from "../sink3d.js";
import { setStillsLeft, stillsKept } from "../three/stills.js";
import { LIVE } from "./world3dLive.js";
import { deckLevel } from "../../domain/feriaDeck.js";
import { isleCrowd } from "../../game/isleLife.js";
import { isleLevel, toIsle } from "../../game/isleWalk.js";
import { isleOf } from "../../domain/isle.js";

/**
 * LA GENTE DE LOS JUEGOS ES DE TSURU, la misma en las dos capas (`view3d.person`: su guardarropa). Cada juego
 * le da a cada papel (`dj`, `car3`) su persona —su identidad es el juego y el papel— y un dueño estable. `place`
 * la para o la sienta en (u, v, z) del aparejo mirando a `face` (rad, en ese marco): en 3D su avatar en vóxeles
 * (`three/avatars.js`), en el lienzo su sprite (`avatar2d.js`). Devuelve false en la pasada de la sombra o
 * mientras su modelo se talla, y entonces quien llama dibuja sus cajas con `inks`: las de esa misma persona.
 */
export function seatedAvatar(R, F, m = {}) {
  const [x, y] = R.ground(F.p[0], F.p[1]), c = Math.cos(R.rot), s = Math.sin(R.rot), w = ([a, b, h]) => [a * c - b * s, a * s + b * c, h];
  return { x, y, baseAt: R.ground(0, 0), baseM: F.p[2], facing: 0, basis: { f: w(F.f), up: w(F.up) },
    rider: { seated: 1, swing: 0, bench: !F.astride, armLift: F.armLift }, reach: F.reach, ...m };
}
function crewOf(A) {
  const lookOf = (role, person) => (person.performer && performerLook(person.performer)) || lookFor(person.wardrobe, `${A.id}:${role}`);
  return {
    inks: (role, person) => (person ? avatarInks(lookOf(role, person)) : null),
    /** Sentada en un asiento de un juego (`game/feriaMotion.js → seatFrame`): el marco entero, así que se ladea y se voltea con él. */
    sit(R, role, person, F, m = {}) {
      const SK = sink3d(), look = m.guest?._avatar;
      if (R.shadow || !person) return false;
      if (!SK) return F.up[2] > 0.6 && this.place(R, role, person, F.p[0], F.p[1], F.p[2], Math.atan2(F.f[1], F.f[0]),
        { seated: true, arms: F.armLift == null ? null : "ride", ph2d: F.armLift, reach: F.reach, look });
      return !!SK.avatar && SK.avatar((A._crew ??= {})[role] ??= {}, look || lookOf(role, person), seatedAvatar(R, F, m));
    },
    place(R, role, person, u, v, z, face, m = {}) {
      if (R.shadow || !person) return false;
      const look = m.look || lookOf(role, person), owner = ((A._crew ??= {})[role] ??= {}), SK = sink3d();
      if (SK) {
        if (!SK.avatar || !R.ground) return false;
        const [x, y] = R.ground(u, v);
        // `beat`: un brinco por tiempo (|sen| del compás), en la fase con que brinca la gente (`person3d.jumpRate`)
        const ph = m.beat === undefined || person.dance ? m.beat ?? m.ph : m.beat / ACTORS_REG.person3d.jumpRate;
        if (!m.seated) personShadow(x, y, Math.max(0, z));
        return !!SK.avatar(owner, look, { x, y, facing: R.rot + face, baseM: z, seated: m.seated, seatM: m.seatM, feet: m.feet, arms: person.dance || m.arms, jump: person.dance ? 0 : m.jump, ph, reach: m.reach, play: m.play });
      }
      if (!R.g) return false;
      const base = R.P(u, v, 0), lean = (h) => { const p = R.P(u, v, h); return [p[0] - base[0], p[1] - base[1]]; };
      return paintAvatarSprite(R.g, look, {
        x: base[0], y: base[1], facing: R.rot + face, lean, floorZ: z + (person.dance ? 0 : m.bob || 0), heightM: ACTORS_REG.person3d.topM,
        ppm: R.ppm, moving: false, seated: !!m.seated, arms: person.dance || m.arms, reach: m.reach, ph: m.beat || m.ph2d || 0,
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
    castShadow(g, (to) => to.fill(sweptShadow(new Path2D(), [[0, 0], [1, 0], [1, 1], [0, 1]].map(([u, v]) => [(S.x + S.w * u) * r, (S.y + S.h * v) * r]), dx, dy, true)));
    g.restore();
  } else {
    castShadow(g, (to) => { to.beginPath(); to.ellipse(1, r * 0.28, r * 0.95, r * 0.4, 0, 0, TAU); to.fill(); });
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
    (food._vars ||= { body: KIOSK.chinamoBody, awning: food.accent, awning2: food.ink }));   // el mismo objeto siempre: con uno nuevo el toldo se rearmaba cada cuadro
  // debajo del toldo: el puesto de verdad (sólo en 3D; desde arriba lo tapa) y su bombillo (`feriaLights.js`)
  const V = ASSETS.chinamo.view3d;
  if (!V || !sinkAt(A.x, A.y)) return;
  runForm(FERIA_FORMS[V.form], A, A.x, A.y, ang + Math.PI, V, { t: lastT / 1000, V, food, crew: crewOf(A) });
}
const FAR = new Set(["coaster", "flume", "cableway"]), AWAY_M = 20;
const stillOf = (A, V) => (FAR.has(V.form) ? { kind: A.kind, rM: attractionR(A) / PX_PER_M, parts: V.isle ? ["land", "rest"] : null } : null);
LIVE.emitLight = emitLight; LIVE.hexRgb = hexRgb; LIVE.deckZ = () => deckLevel(W.FERIA[0]); LIVE.islePoint = () => { const E = eye3d(); return E && toIsle(E.x, E.y); };
LIVE.walker = () => { const a = state.parkWalk?.actor; return a ? toIsle(a.x, a.y) : null; };
LIVE.lifts = () => {
  const w = state.parkWalk, trip = w?.visit;
  const p = w?.isleZ != null ? [...toIsle(w.actor.x, w.actor.y), w.isleZ - isleLevel()] : null;
  return { p, chair: !!state.player?.avatar?.wheelchair?.enabled, ride: w?.lift, found: w?.seen?.has("star"), car: trip?.kind === "iriria" && !trip.fixed ? trip.seatFrame?.p : null };
};
LIVE.walkers = () => { const w = state.parkWalk, me = w?.actor, isle = isleCrowd().map((q) => [...toIsle(q.x, q.y), q.trek.h ?? 0]); if (me && w.isleZ != null) isle.push([...toIsle(me.x, me.y), w.isleZ - isleLevel()]); return isle; };
// dónde se para la forma: `originK`, la forma entera corrida dentro de su marco (el rótulo se queda donde está)
function standOf(A, V, r, rot) { const [ou, ov] = (V.originK || [0, 0]).map((k) => k * r), c = Math.cos(rot), s = Math.sin(rot); return [A.x + ou * c - ov * s, A.y + ou * s + ov * c]; }
/** LA ISLA SE VA ARMANDO ANTES DE VERLA (`three/stills.js`): al acercarse a la feria ya está lista, y el juego no se detiene. */
function warmStills() {
  const kept = stillsKept(); let all = 0, done = 0;
  for (const A of W.ATTRACTIONS) {
    const spec = ASSETS[A.kind], V = spec?.view3d; if (!V || !FAR.has(V.form)) continue;
    all++; if ((!kept && Math.hypot(A.x - state.p.x, A.y - state.p.y) > EFFECTS.view3d.stills.warmM * PX_PER_M) || !W.tileResident(A.x, A.y)) continue;
    const SK = sinkAt(A.x, A.y); if (!SK?.fixedRig) continue;
    const rot = A.ang != null ? A.ang + FACING_OFFSET[spec.facing || "+x"] : 0, [x, y] = standOf(A, V, attractionR(A), rot), it = A._still;
    if (it?.x !== x || it.y !== y || it.angle !== rot) A._still = { x, y, angle: rot };
    if (SK.fixedRig(`feria:${A.id}`, A._still, PX_PER_M, null, { pixel: V.pixel, still: stillOf(A, V), ahead: true })) done++;
  }
  if (all) setStillsLeft(1 - done / all);
}
/** ¿Está el ojo cerca de lo de adentro de la isla? Para dejar de verlo hay que irse un poco más lejos. */
function nearInside(it, V) {
  const e = LIVE.islePoint(), S = EFFECTS.view3d.stills; if (!e) return true;
  const m = Math.min(...isleOf(V).halls.map((H) => Math.hypot(e[0] - H.at[0], e[1] - H.at[1]) - H.rM[0]));
  return (it.inside = m < S.insideM * (it.inside ? S.lod.holdK : 1));
}
/** Una forma en 3D, en dos aparejos: lo quieto, que el sumidero guarda armado, y lo que se mueve, que se rearma cada cuadro. */
function runForm(form, A, x, y, rot, V, data) {
  // (y en la tarima, quién toca: si sube otro, lo quieto se arma de nuevo)
  const SK = sinkAt(A.x, A.y), it = (A._still ??= {}), act = V.form === "stage" ? stageAct() : undefined;
  if (it.x !== x || it.y !== y || it.angle !== rot || it.act !== act) A._still = { x, y, angle: rot, act };
  // mientras se arma en su hilo no se ve nada del juego: con sólo lo que se mueve, el agua y las góndolas flotarían sueltas
  if (SK.fixedRig && SK.fixedRig(`feria:${A.id}`, A._still, PX_PER_M, (R) => { form(R, { ...data, part: "still" }); rideGates(R, V); }, { pixel: V.pixel, still: stillOf(A, V) }) === false) return;
  // ADENTRO DE LOS CERROS, sólo de cerca: se pide cuando el ojo llega a `insideM` de un salón, y más allá no se dibuja
  if (V.isle && SK.fixedRig && nearInside(it, V)) SK.fixedRig(`feria:${A.id}:adentro`, A._still, PX_PER_M, (R) => form(R, { ...data, part: "inside" }), { pixel: V.pixel, still: { ...stillOf(A, V), parts: ["inside"], later: true } });
  // lo que se mueve, sólo si está a la vista: con el margen caben su sombra y lo que alumbra (los que andan por media isla, siempre)
  if (!FAR.has(V.form) && SK.away?.(A.x, A.y, attractionR(A) / PX_PER_M + (V.topM ?? V3.topM) + AWAY_M)) return;
  const R = makeRig(ctx, x, y, rot, PX_PER_M, state.cam, "cam", V3.shade, V.topM ?? V3.topM);
  form(R, { ...data, part: "live" }); rideLeaves(R, V, data.M); R.flush();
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


// las formas que saben armar lo quieto aparte de lo que se mueve (`part`)
const SPLIT = new Set(["stage", "rink", "shooting", "foodstall", "wheel", "hammer", "swingboat", "carousel", "tagada", "octopus", "swings", "teacups", "coaster", "flume", "cableway"]);

/**
 * LAS LUCES DE LA TARIMA ALUMBRAN DE VERDAD (`djShow.js`): cada cabeza móvil tira su foco desde el puente hasta donde cae,
 * cada láser que baja deja su punto, y la pantalla tiñe lo que tiene delante. En 3D, además, el haz se ve en el aire
 * (`three/beams.js`); en el lienzo solo lo pinta el pase nocturno (`drawFeriaNightEffects`).
 */
function lightShow(A, V, rM, t, night, ox, oy, rot) {
  if (night <= 0.001) return;
  const ppm = PX_PER_M, c = Math.cos(rot), s = Math.sin(rot), H = V.deckM, S = V.show, SK = sinkAt(A.x, A.y);
  const at = ([u, v, h]) => [ox + (u * c - v * s) * ppm, oy + (u * s + v * c) * ppm, h];
  for (const b of djBeams(V, rM, t, isOrchestra() ? 0 : topOf(A))) {
    const o = at(b.o), e = at(b.end), wash = b.kind === "wash", C = wash ? S.wash : S.lasers, key = `dj:${A.id}:${b.kind}${b.i}`;
    if (b.kind === "key") {
      // EL FOCO DE QUIEN TOCA, del frente hacia atrás: la luz de verdad apunta por encima del tablado, así que su pozo cae más atrás; el
      // baño a su altura (`faceM`) es lo que lo alumbra en el mapa
      const K = b.of, g = at(b.ground), f = at(b.aim);
      emitLight(key, { x: g[0], y: g[1], r: K.poolM * 1.7 * ppm, rgb: hexRgb(K.ink), heightM: o[2], intensity: K.strength * night, from: { x: o[0], y: o[1], heightM: o[2], candela: K.candela }, first: true });
      emitLight(`${key}:cara`, { x: f[0], y: f[1], r: K.faceM * ppm, rgb: hexRgb(K.ink), heightM: f[2] + 1.5, intensity: K.strength * night, soft: true });
      if (SK?.beam) SK.beam({ at: [A.x, A.y], a: o, b: e, r0: K.lensM, r1: b.rM * 0.8, ink: b.ink, k: K.haloK * night, fade: 0.25 });
      continue;
    }
    if (wash) emitLight(key, { x: e[0], y: e[1], r: b.rM * ppm, rgb: hexRgb(b.ink), heightM: o[2], intensity: C.strength * night, from: { x: o[0], y: o[1], heightM: o[2], candela: C.candela }, shadow: b.i === S.wash.count >> 1 });
    else if (b.lands) emitLight(key, { x: e[0], y: e[1], r: b.rM * ppm, rgb: hexRgb(b.ink), heightM: b.hit ? e[2] + 0.4 : H + 1, intensity: C.strength * night, soft: true });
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
  const F = V.floor;
  if (F) { const q = at([...F.atM, H]); emitLight(`dj:${A.id}:piso`, { x: q[0], y: q[1], r: F.light.rM * ppm, rgb: hexRgb(F.light.ink), heightM: H + 1, intensity: F.light.strength * night, soft: true }); }
  if (SK?.beam) shownIn3d = performance.now();
}
// cuándo se entregó por última vez el show a la escena: ese cuadro el pase nocturno del lienzo no lo repite
let shownIn3d = -1e9;

// la tarima lleva el reloj de su música: sus segundos son los golpes de la canción que suena, al pulso con que está dibujada
const stageClock = (V) => stageBeat().beats / V.pump.speed;
/** Lo que mide la gente en esta vista: a pie, menos que desde arriba. */
const topOf = (A) => sinkAt(A.x, A.y)?.personTopM?.() ?? ACTORS_REG.person3d.topM;
/** La orquesta en este cuadro, o null si en la tarima está DJ Urtech: lo que suena, cuántos músicos caben en esta calidad y lo que miden. */
const bandOf = (A) => (isOrchestra() ? { beat: bandBeat(), n: tuning.quality().band, topM: topOf(A) } : null);

function drawRide3d(A, spec, r, t, ph) {
  if (spec.view3d?.form === "stage") t = stageClock(spec.view3d);
  const ppm = PX_PER_M, rot = A.ang != null ? A.ang + FACING_OFFSET[spec.facing || "+x"] : 0;
  const ca = Math.cos(-rot), sa = Math.sin(-rot);
  const local = (o) => [o.dx * ca - o.dy * sa, o.dx * sa + o.dy * ca];
  // cuánto se corre algo a `hM` metros: cada altura pasa por `parallaxOffset`, con su TOPE, igual que
  // los edificios (lineal sin tope, la rueda en la orilla de la vista se estiraba cien píxeles)
  const lift = (hM) => local(parallaxOffset(state.cam, A.x, A.y, hM, ppm));
  const sun = sunShadow(1), rM = r / ppm, band = spec.view3d?.form === "stage" ? bandOf(A) : null, V = stageView(spec.view3d || {}, !!band);
  const signs = V3.signs === false ? [] : spec.parts.filter((p) => p.shape === "sign");
  const enter = (g) => { g.translate(A.x, A.y); if (rot) g.rotate(rot); };
  const drawSigns = () => { ctx.save(); enter(ctx); for (const p of signs) drawPart(ctx, p, r, t, ph, A, spec); ctx.restore(); };
  const lit = sun.alpha > 0 && (sun.dx || sun.dy);

  // ── UNA FORMA: la geometría del juego, en metros, la arma `feriaRigs.js` ──
  const form = V.form && FERIA_FORMS[V.form];
  if (form) {
    const [ox, oy] = standOf(A, V, r, rot);
    const night = nightLevel(), data = { rM, t, ph, V, A, crew: crewOf(A), night, band, ...(rideAt(A) && { M: motionOf(A, V, t, ph) }) };
    const run = (g, mode) => { const R = makeRig(g, ox, oy, rot, ppm, state.cam, mode, V3.shade, V.topM ?? V3.topM); form(R, data); rideGates(R, V); rideLeaves(R, V, data.M); R.flush(); return R; };
    // la sombra en UN relleno, sin lienzo aparte (`rig3d.js → fillRigShadow`)
    if (lit) fillRigShadow(ctx, (m) => run(ctx, m));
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
  const addString = (a, b, sagM, spacing, light, poolEvery, hangM, owner = null) => {
    const bulbs = [];
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    const n = Math.max(2, Math.round(length / spacing));
    for (let i = 0; i <= n; i++) {
      const q = i / n;
      bulbs.push({ x: a.x + (b.x - a.x) * q, y: a.y + (b.y - a.y) * q, q });
    }
    foodStrings.push({ a, b, sagM, hangM, bulbs, light, poolEvery, owner });
  };

  // los pasillos: donde no llega la luz de ningún juego (`feria.lighting.aisles`)
  const F = W.FERIA?.[0];
  if (F) for (const run of LIGHTING.aisles) for (let i = 1; i < run.length; i++) {
    const [a, b] = [run[i - 1], run[i]].map(([x, y]) => ({ x: F.cx + x * PX_PER_M, y: F.cy + y * PX_PER_M }));
    addString(a, b, LIGHTING.sagM, LIGHTING.bulbSpacingM * PX_PER_M, null, 0, LIGHTING.hangM);
  }
  // una lamparita colgada al medio de cada tramo, con su distancia; en la pista del DJ, ninguna
  const N = LIGHTING.lantern, D = LIGHTING.floor, lit = [];
  for (const st of foodStrings) {
    const b = st.bulbs[st.bulbs.length >> 1];
    if (Math.hypot(b.x - F.cx - D.at[0] * PX_PER_M, b.y - F.cy - D.at[1] * PX_PER_M) < (D.rM + N.radiusM) * PX_PER_M || lit.some((o) => Math.hypot(o.x - b.x, o.y - b.y) < N.everyM * PX_PER_M)) continue;
    lit.push(b); st.lantern = b;
  }

  if (stalls.length) {
    const margin = LIGHTING.strandMarginM * PX_PER_M;
    const x0 = Math.min(...stalls.map((A) => A.x)) - margin;
    const x1 = Math.max(...stalls.map((A) => A.x)) + margin;
    const rows = [...new Set(stalls.map((A) => A.y))];
    const strandYs = rows.slice(1).map((y, i) => (rows[i] + y) / 2);
    for (const y of strandYs) addString({ x: x0, y }, { x: x1, y },
      LIGHTING.sagM, LIGHTING.bulbSpacingM * PX_PER_M,
      LIGHTING.food, LIGHTING.poolEvery, LIGHTING.hangM);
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
      LIGHTING.chocones, LIGHTING.choconesPoolEvery, LIGHTING.choconesHangM, A.id);
  }
  return foodStrings;
}

/** A cuántos metros sobre el tablado cuelga el cable a la fracción `q` de su largo. */
const strandHeight = (st, q) => st.hangM - st.sagM * 4 * q * (1 - q);
// un punto de la guirnalda a la fracción `q`, `dropM` por debajo del cable, ya levantado por la cámara
function strandAt(st, q, dropM = 0) {
  const x = st.a.x + (st.b.x - st.a.x) * q, y = st.a.y + (st.b.y - st.a.y) * q;
  const h = strandHeight(st, q) - dropM, o = parallaxOffset(state.cam, x, y, h, PX_PER_M);
  return [x + o.dx, y + o.dy];
}

// la guirnalda: sus dos postes, el cable con su comba y los bombillos colgando un poco más abajo. Con el aparejo, así que
// en 3D cuelga en el aire de verdad, con sus bombillos prendidos
function drawStrand(st) {
  if (sinkAt(st.a.x, st.a.y)) shownIn3d = performance.now();
  const ppm = PX_PER_M, len = Math.hypot(st.b.x - st.a.x, st.b.y - st.a.y) / ppm, on = lightLevel() > 0.02;
  const R = makeRig(ctx, st.a.x, st.a.y, Math.atan2(st.b.y - st.a.y, st.b.x - st.a.x), ppm, state.cam, "cam", V3.shade, st.hangM);
  // en 3D no se vuelve a armar cada cuadro: es una pieza, prendida o apagada
  if (R.part) R.part((st.parts ||= [0, 1].map((k) => `guirnalda:${st.a.x},${st.a.y},${st.b.x},${st.b.y}:${k}`))[on ? 1 : 0], STILL, (Q) => hang(Q, st, len, on)); else hang(R, st, len, on);
  R.flush();
}
const STILL = { p: [0, 0, 0], f: [1, 0, 0], up: [0, 0, 1], s: [0, 1, 0] };
function hang(R, st, len, on) {
  const L = LIGHTING, at = (q, drop = 0) => [len * q, 0, st.hangM - st.sagM * 4 * q * (1 - q) - drop];
  for (const q of [0, 1]) R.line([[len * q, 0, 0], [len * q, 0, st.hangM + L.postTopM]], L.postM, L.post);
  R.line(Array.from({ length: 21 }, (_, i) => at(i / 20)), L.cableM, L.cableInk);
  for (const b of st.bulbs) {
    R.line([at(b.q), at(b.q, L.bulbDropM)], L.cableM * 0.8, L.cableInk);
    if (on) R.glow(at(b.q, L.bulbDropM), L.bulbM, L.bulbCore); else R.dot(at(b.q, L.bulbDropM), L.bulbM, L.bulbCore);
  }
  if (st.lantern) {
    const N = L.lantern, q = st.lantern.q, k = N.sizeM / 2, [u, , h] = at(q, N.dropM);
    R.line([at(q), [u, 0, h + k]], L.cableM, L.cableInk);
    for (const e of [-1, 1]) R.obox([u, 0, h + e * k * 1.2], [k * 1.15, 0, 0], [0, k * 1.15, 0], [0, 0, 0.03], N.frame);
    if (on) R.glow([u, 0, h], k * 0.85, N.ink); else R.dot([u, 0, h], k * 0.85, N.ink);
  }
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

function drawFeriaNightEffects(view, t, toScreen, zoom) {
  const lamps = lightLevel(), night = nightLevel();
  if (lamps <= 0.001) return;
  const in3d = performance.now() - shownIn3d < 1000;   // (con 150 ms, un cuadro lento las prendía encima por un instante)
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  ctx.globalAlpha = lamps;
  if (!in3d) for (const L of W.FERIA || []) railGlow(L, view, toScreen, zoom);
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
  // el rótulo, prendido por encima de la noche (y de los bombillos de la baranda, que quedan debajo de él)
  if (!in3d) for (const L of W.FERIA || []) {
    const g = L.sign && signGate(L);
    if (!g || g.x < view.x0 - 200 || g.x > view.x1 + 200 || g.y < view.y0 - 200 || g.y > view.y1 + 200) continue;
    const o = toScreen(g.x, g.y), ex = toScreen(g.x + 1, g.y), ey = toScreen(g.x, g.y + 1);
    ctx.save();
    ctx.globalAlpha = lamps;
    const a = ex[0] - o[0], b = ex[1] - o[1], c = ey[0] - o[0], d = ey[1] - o[1];
    ctx.transform(a, b, c, d, o[0] - a * g.x - c * g.y, o[1] - b * g.x - d * g.y);
    drawGateLight(g.x, g.y, g.ang, g.w, L.sign, DECK.sign);
    ctx.restore();
  }
  if (night > 0.001 && !in3d) for (const A of W.ATTRACTIONS || []) if (A.kind === "dj" && ASSETS.dj.view3d?.show) paintShow(A, stageClock(ASSETS.dj.view3d), toScreen, night, view, zoom);
}

// EL SHOW DE LA TARIMA EN EL LIENZO SOLO (el modo 2D): la pantalla prendida y los haces, proyectados desde su altura con la MISMA
// cámara que la tarima. Se pinta en este pase, después de la noche, así que brilla. En 3D lo hace la escena (`lightShow`).
function paintShow(A, t, toScreen, night, view, zoom) {
  const spec = ASSETS.dj, band = bandOf(A), V = stageView(spec.view3d, !!band), S = V.show, r = attractionR(A), ppm = PX_PER_M, rM = r / ppm, reach = S.lasers.lengthM * ppm + r;
  if (A.x + reach < view.x0 || A.x - reach > view.x1 || A.y + reach < view.y0 || A.y - reach > view.y1) return;
  const rot = (A.ang || 0) + FACING_OFFSET[spec.facing || "+x"], cr = Math.cos(rot), sr = Math.sin(rot);
  const [ou, ov] = (V.originK || [0, 0]).map((k) => k * r);
  const R = makeRig(null, A.x + ou * cr - ov * sr, A.y + ou * sr + ov * cr, rot, ppm, state.cam, "cam", V3.shade, V.topM ?? V3.topM);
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
    const show = screenShow(V, rM, t, band), { G } = show;
    for (const [x0, y0, x1, y1, ink] of ledCells(V.screen, t, true, show.cells)) { ctx.fillStyle = ink; ctx.fillRect(x0, y0, x1 - x0, y1 - y0); }
    ctx.restore();
    if (G) {
      const add = (e) => at(G.o.map((v, i) => v + e[i])), o = at(G.o), ex = add(G.ex), ey = add(G.ey);
      ctx.save(); ctx.globalAlpha = night;
      ctx.transform(ex[0] - o[0], ex[1] - o[1], ey[0] - o[0], ey[1] - o[1], o[0], o[1]);
      show.paint(ctx, V.screen.logo.ink);
      ctx.restore();
    }
  }
  ctx.globalCompositeOperation = "lighter"; ctx.lineCap = "round";
  for (const b of djBeams(V, rM, t, band ? 0 : topOf(A))) {
    const [x0, y0] = at(b.o), [x1, y1] = at(b.end), dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy) || 1, px = zoom * ppm;
    if (b.kind !== "laser") {
      const w = b.rM * 0.72 * px, g = ctx.createLinearGradient(x0, y0, x1, y1);
      g.addColorStop(0, b.ink); g.addColorStop(1, "transparent");
      ctx.globalAlpha = night * (b.of || S[b.kind]).haloK * 2; ctx.fillStyle = g;
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1 - dy / l * w, y1 + dx / l * w); ctx.lineTo(x1 + dy / l * w, y1 - dx / l * w); ctx.closePath(); ctx.fill();
      continue;
    }
    ctx.strokeStyle = b.ink; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1);
    ctx.globalAlpha = night * S.lasers.haloK; ctx.lineWidth = Math.max(4, S.lasers.haloM * 4 * px); ctx.stroke();
    ctx.globalAlpha = night * S.lasers.coreK; ctx.lineWidth = Math.max(1.1, S.lasers.coreM * 2 * px); ctx.stroke();
  }
  ctx.restore();
}

/** EL CARTEL, SOBRE LA RAMPA (`rampFraction` 0 = en la boca, 1 = en la calle), con una pata a cada costado de ella
 *  (`feriaDeck.js → signGate`: la rampa es sesgada, y centrado en la boca quedaba una pata adentro y otra afuera). El nombre
 *  va en las dos caras y sobre la marquesina, que es lo que se ve desde arriba. */
function drawFeriaSign(L, view) {
  const gate = L.entrance;
  if (!gate || !L.sign) return;
  const C = deckColors(), S = DECK.sign, at = signGate(L);
  if (!at) return;
  const { x, y } = at;
  if (x < view.x0 - 200 || x > view.x1 + 200 || y < view.y0 - 200 || y > view.y1 + 200) return;
  // EN 3D (`gate3d.js`): postes y tablero con su grosor, el letrero en la cara que mira a la cámara
  drawGate3d(x, y, at.ang, at.w, L.sign, S, { post: C.signPost, board: C.signBoard, trim: C.signTrim, ink: C.signInk }, lightLevel() > 0.02);
}

function drawAttractions(view, t) {
  const arr = W.ATTRACTIONS;
  drawFeriaStringLights(view);
  for (const L of W.FERIA || []) drawFeriaSign(L, view);
  if (!arr || !arr.length) return;
  warmStills();
  for (const A of arr) {
    const pad = attractionR(A) * Math.max(2, ...(ASSETS[A.kind]?.view3d?.deckK || []).map(Math.abs)) + 30 + (ASSETS[A.kind]?.view3d?.spreadM || 0) * PX_PER_M + Math.max(0, ...(ASSETS[A.kind]?.view3d?.gates?.rectM || []).map(Math.abs)) * PX_PER_M;
    if (A.x + pad < view.x0 || A.x - pad > view.x1
      || A.y + pad < view.y0 || A.y - pad > view.y1) continue;
    drawAttraction(A, t);
  }
}

export { drawAttractions, drawFeriaNightEffects, feriaStrings, strandHeight };
