import { inMood } from "../../avatar/index.js";
import { greetMood } from "../../avatar/gestures.js";
import { showGuest } from "../../game/nativityShow.js";
import { jumpBody } from "../../game/faroPlay.js";
import { kartGrips } from "./faroPlay.js";
import { rigBoxes, detailBody, displayBody, churchill } from "../vehicleModels.js";
import { carriesDrum, dressForVilla } from "../../avatar/holiday.js";
import { walkEquipment, vehicleLantern } from "./villa.js";
// Moving things + the player: peds, swimmers, traffic, trains, gulls, boats,
// vendors, animals, the delivery target, arcade coins and the vehicle sprite.
import { state } from "../../game/state.js";
import { WORLD2D as W } from "../../world2d/index.js";
import { nightLevel } from "../../game/daynight.js";
import { PX_PER_M } from "../../domain/units.js";
import { evalOn, silhouetteOutline, traceVehicleSilhouette } from "../vehicleShapes.js";
import { partColor, tintHex, vehicleCargo, vehicleEffects, vehicleParts } from "../../game/vehicles.js";
import { castShadow, sunShadow } from "./shadows.js";
import { parallaxOffset } from "./depth.js";
import EFFECTS from "../../assets/effects.json" with { type: "json" };
import { npcArt, npcType } from "../../game/npcs.js";
import { identityOf, lookFor } from "../../avatar/people.js";
import { paintPersonTop } from "./people3d.js";
import { FREE_K, TUNING, crownRows, modelNow, rigOf, statureOf } from "../../avatar/index.js";
import { paintParts } from "./shapes.js";
import {
  applyVehicleHeel, paintHeadlights as paintSystemHeadlights, paintHeadlightLenses,
  paintTurnWind, paintWake, turnWindArcs, vehicleBank, wheelTurn,
} from "./systemShapes.js";
import { actorAnimationValues, paintActor, paintActorForm, resolveActorRecord } from "./actorShapes.js";
import { VEHICLE_MEDIUM } from "../../domain/vocabulary.generated.js";
import { ctx, lastT, mixColor } from "./gfx.js";
import MATERIALS from "../../assets/materials.json" with { type: "json" };
import ACTORS from "../../assets/actors.json" with { type: "json" };
import AVATARS3D from "../../assets/avatars.json" with { type: "json" };
import { hslHex, paintPerson3d, personShadow, paintRider, riderScale, scaledDriver, seatPerson } from "./people3d.js";
import { drawCart3d } from "./furniture3d.js";
import { drawPet } from "./pets.js";
import VEHICLE_REG from "../../assets/vehicles.json" with { type: "json" };
import { fillRigShadow, makeRig } from "./rig3d.js";
import { hull3d, hullOutline, paintHullSides } from "./vesselRigs.js";
import { emitLight, registerLampSource } from "./nightlights.js";
import { hexRgb, LIGHT } from "../lightModel.js";
import { FLOOR_M as FARO_FLOOR } from "../../domain/faro.js";
import { sink3d, claimed3d } from "../sink3d.js";
import FOOTBALL from "../../content/football.json" with { type: "json" };
import { stanceOf } from "../../game/shootout.js";
import { pullAngle } from "../../game/penalties.js";
import PRODUCTS_JSON from "../../../content/world/products.json" with { type: "json" };

// actors.json is the visual source of truth. This file only maps simulation
// state into the interpreter's finite frame: pose, variant, time and the sun's
// shadow vector. No actor identity owns Canvas geometry here.
const A = ACTORS.actors;
const PRODUCTS = PRODUCTS_JSON.products;

function poseFromState(record, entity) {
  for (const rule of record.statePoses || []) {
    if (entity[rule.field] === rule.equals) return rule.pose;
  }
  return undefined;
}

function actorFrame(id, entity = {}, timeMs = lastT, extra = {}) {
  const record = resolveActorRecord(ACTORS, id);
  const pose = extra.pose ?? poseFromState(record, entity);
  const sh = sunShadow(record.heightM ?? 1.7);
  const rotationField = pose && record.poseRotation?.[pose];
  return {
    x: entity.x || 0,
    y: entity.y || 0,
    phase: entity.ph || 0,
    timeMs,
    hue: Number.isFinite(entity.hue) ? entity.hue : 200,
    color: entity.color,
    nx: entity.nx || 1,
    ny: entity.ny || 0,
    pose,
    rotation: rotationField ? Number(entity[rotationField] || 0) : 0,
    scale: Number(entity.scale || 1),
    shadowDx: sh.dx,
    shadowDy: sh.dy,
    shadowAlpha: sh.alpha,
    ...extra,
  };
}

/**
 * UNA FIGURA EN ALZADO SE PARA EN LA PANTALLA. La gente se dibuja de pie —la
 * cabeza en -y del MUNDO— y con la cámara girada (El Cocal, 90°) peatones,
 * vendedores y el cliente que espera salían ACOSTADOS. Se gira de vuelta
 * alrededor de sus pies, y el offset solar entra girado al revés para que la
 * sombra siga cayendo hacia donde cae la de un edificio. Lo visto desde arriba
 * (carros, lanchas, gaviotas, cardúmenes) NO pasa por aquí.
 */
function paintStanding(id, frame) {
  const rot = state.cam.rot || 0;
  if (!rot) return paintActor(ctx, ACTORS, id, frame);
  const c = Math.cos(rot), s = Math.sin(rot);
  const { shadowDx: dx, shadowDy: dy } = frame;
  ctx.save();
  ctx.translate(frame.x, frame.y); ctx.rotate(-rot); ctx.translate(-frame.x, -frame.y);
  const out = paintActor(ctx, ACTORS, id,
    { ...frame, shadowDx: c * dx - s * dy, shadowDy: s * dx + c * dy });
  ctx.restore();
  return out;
}

function paintHull(g, L, H, topsides = ACTORS.hull.topsides) {
  paintActorForm(g, ACTORS, ACTORS.hull.form, { L, H, topsides });
}

function drawArcadeCoin(c, t) {
  const fallback = c.silver ? ACTORS.coins.silver : ACTORS.coins.gold;
  const metal = c.palette || ACTORS.coins[c.coinType] || fallback;
  paintActorForm(ctx, ACTORS, metal.form || "coin", {
    x: c.x, y: c.y, phase: c.t || 0, timeMs: t * 1000,
    radius: metal.r, fontBase: c.silver ? 11 : 9,
    rim: metal.rim, face: metal.face, mark: metal.mark,
  });
}

// LA GENTE ES UN CUERPO (`people3d.js`): el papel de cada uno sólo dice qué viste y qué hace.
// …y QUIÉN ES: un avatar de Tsuru de su guardarropa (`npcTypes.json → wardrobe`), por su identidad
// (`avatar/people.js`). Se guarda en la persona: el mismo peatón se ve igual mientras exista.
// SU PERSONA DE TSURU: la de su guardarropa (el de su tipo en `npcTypes.json`, o el que pida quien la dibuja).
// Un tipo sin guardarropa no es una persona de Tsuru (la mascota es un disfraz): null, y se dibuja con su arte
function avatarOf(pe, wardrobe) {
  if (pe._avatar !== undefined) return pe._avatar;
  const w = wardrobe || npcType(pe.kind || "walker").wardrobe;
  return (pe._avatar = w ? lookFor(w, identityOf(pe)) : null);
}
function lookOf(id) {
  const r = resolveActorRecord(ACTORS, id);
  return { shirt: r.shirt, skin: r.skin, raised: Boolean(r.values?.raised),
    jump: r.values?.raised ? ACTORS.person3d.raiseM * 0.4 : 0 };
}
// CADA TIPO CON SU PINTOR: quien toma el sol se acuesta, quien nada nada, el muellero lleva su caña. `drawPed`
// mandaba a todos a la figura de pie —bañistas parados en la piscina, gente de pie en su toalla— y estos
// pintores habían quedado sin nadie que los llamara
const BY_ART = { playero: (pe) => drawPlayero(pe), jugador: (pe) => drawJugador(pe), passenger: (pe) => drawPassenger(pe),
  muellero: (pe) => drawMuellero(pe), swimmer: (pe) => drawSwimmer(pe), fisher: (pe) => drawFisher(pe) };
const PHOTO = { phone: true };
// …y la gente también (`claimed3d("people")`): su persona de Tsuru en 3D, su toalla en el piso de la escena
function drawPed(pe) { claimed3d("people", () => drawPedNow(pe)); }
function drawPedNow(pe) {
  if (pe.editorNpc) { drawEditorNpc(pe); return; }
  // la gente de la feria (`game/feriaLife.js`): quien ya va sentado lo pinta su juego
  if (pe.feriaGuest) {
    if (pe.hidden) return;
    const P = pe.pose, chair = pe._avatar.wheelchair?.enabled ? pe._avatar.wheelchair : null;
    if (!pe.rider && !pe.basis) personShadow(pe.x, pe.y, Math.max(0, pe.foot || 0));
    if (!sink3d()?.avatar?.(pe, pe._avatar, { x: pe.x, y: pe.y, facing: pe.ang, baseM: pe.foot, rider: pe.rider, basis: pe.basis, reach: pe.reach || P?.reach, ph: pe.ph,
      arms: pe.dance || P?.arms, jump: P?.jump, chair, seated: !!chair, steps: !chair && pe.steps, held: pe.food ? (pe.food.held ??= { food: { ...pe.food } }) : P?.photo ? PHOTO : null, bite: pe.bite }))
      paintPerson3d(pe, { ...lookOf("walker"), noShadow: !!sink3d(), baseM: pe.foot, avatar: pe._avatar, dance: pe.dance, reach: pe.reach, raised: P?.arms === "raised", wave: P?.arms === "wave", phone: P?.arms === "phone", jump: P?.jump || 0 });
    return;
  }
  if (pe.villaGuest) {
    const avatar = avatarOf(pe);
    const reach = pe.activity === "christmas-mail" && pe.wait > 1.45
      ? { R: [0.42 + 0.23 * Math.min(1, (4 - pe.wait) / 2), 1.36, 0.24] } : pe.reach;
    if (!pe.rider) personShadow(pe.x, pe.y, Math.max(0, pe.baseM || 0));
    if (sink3d()?.avatar?.(pe, avatar, {
      // a la estatura de toda la gente a pie (`collector.avatar`): con 1,99 m fijos quedaban un 20 % más chicas que tu
      // personaje, y en el reel la vecina crecía de golpe al pasar a ser la que actúa
      x: pe.x, y: pe.y, facing: pe.ang, baseM: pe.baseM, rider: pe.rider,
      reach, arms: pe.activity === "lantern-workshop" ? "type" : null, ph: pe.ph,
    })) return;
    paintPerson3d(pe, { ...lookOf("walker"), noShadow: !!sink3d(), baseM: pe.baseM, avatar });
    return;
  }
  const art = npcArt(pe.kind || "walker");
  if (BY_ART[art]) { BY_ART[art](pe); return; }
  const id = ACTORS.artMap[art] || ACTORS.artMap.walker;
  paintPerson3d(pe, { ...lookOf(id), avatar: avatarOf(pe), ...(pe.cheering ? CHEER : null), dance: pe.dance, reach: sink3d()?.avatar ? pe.reach : undefined });
}
const CHEER = { raised: true, jump: 0.35 };

// EL PARTIDO (`game/matches.js`): los dos equipos, el árbitro —el pito a la boca cuando suena, el brazo en alto
// después— y la bola. Son personas de Tsuru con su uniforme, por el mismo camino que la gente.
const inView = (o, view) => o.x > view.x0 - 20 && o.x < view.x1 + 20 && o.y > view.y0 - 20 && o.y < view.y1 + 20;
function drawMatch(g, view) {
  if (sink3d()?.ground) return;   // nada de lo que anda se hornea en el suelo de cerca
  const Q = FOOTBALL.ring, shoot = state.shootout?.G === g ? state.shootout : null;
  if (!(shoot?.progress > 0.9)) {
  ctx.save();
  // el aro del equipo es de la vista de arriba: se va mientras la cámara baja
  ctx.globalAlpha = Q.alpha * (shoot ? 1 - shoot.progress : 1); ctx.lineWidth = Q.widthM * PX_PER_M;
  for (const o of g.players) {
    if (!inView(o, view)) continue;
    ctx.strokeStyle = o.ring;
    ctx.beginPath(); ctx.arc(o.x, o.y, Q.radiusM * PX_PER_M, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.restore();
  }
  claimed3d("people", () => {
    for (const o of g.players) {
      if (!inView(o, view)) continue;
      if (shoot) { paintPlayerIn(shoot, o); continue; }
      paintPerson3d(o, { ...lookOf("walker"), avatar: o._avatar, raised: o.p.cheer > 0 || o.p.dive > 0, jump: o.p.cheer > 0 ? 0.3 : 0 });
    }
    const R = g.referee, w = g.match.ref.whistle;
    if (inView(R, view)) paintPerson3d(R, { ...lookOf("walker"), avatar: R._avatar, phone: w > 0.55, wave: w > 0 && w <= 0.55 });
  });
  if (inView(g.ball, view)) drawMatchBall(g.ball, shoot ? BALL_R + (FOOTBALL.penalties.ballR * shoot.ky * 1.25 - BALL_R) * shoot.progress : BALL_R);
}
// ALGUIEN DE LA TANDA (`game/shootout.js`), con lo que esté haciendo: el portero tirado, el que celebra, quien espera
function paintPlayerIn(shoot, o, extra = null) {
  const s = stanceOf(shoot, o), SK = sink3d(), chair = o._avatar.wheelchair?.enabled ? o._avatar.wheelchair : null;
  if (SK?.avatar && (s?.reach || s?.roll !== undefined || extra)) {
    personShadow(s?.x ?? o.x, s?.y ?? o.y, s?.baseM || 0);
    if (SK.avatar(o, o._avatar, { x: s?.x ?? o.x, y: s?.y ?? o.y, facing: s?.ang ?? o.ang, baseM: s?.baseM, roll: s?.roll, reach: s?.reach,
      arms: s?.raised ? "raised" : null, seated: !!chair, chair, ph: o.ph, ...extra })) return;
  }
  paintPerson3d(s?.x === undefined ? o : { ...o, x: s.x, y: s.y, ang: s.ang }, { ...lookOf("walker"), avatar: o._avatar, owner: o, raised: s?.raised, jump: s?.jump || 0, baseM: s?.baseM || extra?.baseM || 0 });
}
/** Tu vehículo y vos en la tanda: estacionándose, bajándote, corriendo al punto, tirando y atajando. */
export function drawShootoutPlayer(shoot, p, veh) {
  const aboard = shoot.stage === "park" || shoot.stage === "done", door = shoot.door;
  const seated = aboard || ((shoot.stage === "off" || shoot.stage === "on") && door.progress < 0.12);
  claimed3d("player", () => paintPlayer3d(p.x, p.y, p.a, veh, { rider: seated, parkedHelmet: seated ? null : door }));
  if (seated) return;
  const moving = shoot.stage === "off" || shoot.stage === "on";
  const { g, G, end } = shoot;
  if (g?.phase === "aim" && shoot.settled && shoot.started) sink3d()?.pullArrow?.({ x: shoot.shooter.x, y: shoot.shooter.y, t: performance.now() / 1000,
    back: [-end * G.ca, -end * G.sa], side: [-end * G.sa, end * G.ca], power: g.power, angle: pullAngle(g) + (shoot.down || 0), rest: shoot.down || 0 });
  claimed3d("people", () => paintPlayerIn(shoot, shoot.shooter, moving ? { baseM: door.footHeightM, rider: door.transfer, reach: door.transfer?.reach } : null));
}
const BALL = FOOTBALL.ball, BALL_R = FOOTBALL.match.ballM;
function drawMatchBall(b, BALL_R) {
  const top = b.zM + BALL_R * 2;
  fillRigShadow(ctx, (m) => {
    const R = makeRig(ctx, b.x, b.y, 0, PX_PER_M, state.cam, m, V3D.shade, top); R.ball([0, 0, b.zM + BALL_R], BALL_R, BALL.white); R.flush(); return R;
  });
  claimed3d("people", () => {
    const R = makeRig(ctx, b.x, b.y, b.heading, PX_PER_M, state.cam, "cam", V3D.shade, top), z = b.zM + BALL_R;
    R.at(z, () => R.ball([0, 0, z], BALL_R, BALL.white));
    // los parches ruedan con lo que anduvo: así se ve girar
    for (let i = 0; i < 5; i++) {
      const a = b.roll / BALL_R + i * Math.PI * 0.4, side = (i % 2 ? 1 : -1) * 0.34 * BALL_R, up = Math.sin(a);
      R.at(z + 0.01 + up * 0.01, () => R.ball([Math.cos(a) * BALL_R * 0.72, side, z + up * BALL_R * 0.72], BALL_R * 0.36, BALL.patch, 6));
    }
    R.flush();
  });
}

// EL PLAYERO. A person on the sand is a person in a swimsuit, and from above
// that is two things: bare skin instead of a shirt, and a towel under whoever
// is not walking. The sunbather is drawn LYING DOWN — a standing figure that
// happens not to move reads as somebody waiting for a bus on the beach.
function drawPlayero(pe) {
  // acostado en su toalla es plano de verdad: se queda en su dibujo; caminando, es un cuerpo
  if (pe.stationary) {
    // ACOSTADA EN SU TOALLA, boca arriba: su persona de Tsuru vista desde arriba, la cabeza hacia donde la
    // tenía el dibujo; la toalla es del lienzo (en 3D, la arena)
    const r = resolveActorRecord(ACTORS, "playero"), ang = pe.ang || 0, look = avatarOf(pe, "playa");
    // la toalla: en el lienzo, pintada; en 3D, una pieza plana bajo su cuerpo (`three/avatars.js → towelOf`)
    if (!sink3d()) paintTowel(pe, ang, r);
    if (paintPersonTop(pe, look, { facing: ang + Math.PI, lying: true, towel: towelInk(pe, r) })) return;
    paintStanding("playero", actorFrame("playero", pe));
    return;
  }
  const r = resolveActorRecord(ACTORS, "playero");
  paintPerson3d(pe, { shirt: r.swimsuit, skin: r.skin, avatar: avatarOf(pe, "playa") });
}

// EL JUGADOR. Leaning into the run, arms out for balance, facing the ball —
// `ang` is set by the advancer every frame, which is what makes a mejenga read
// as a game: eight people all looking at the same point.
function drawJugador(pe) {
  paintPerson3d(pe, { ...lookOf("jugador"), avatar: avatarOf(pe, "playa") });
}

// LA BOLA. One per mejenga, drawn in the ped pass so it sits among the players
// rather than under the whole world. The panels turn with `ph`, which the game
// advances by how far the ball has actually rolled.
function drawBeachBall(G) {
  const b = G.ball;
  paintActor(ctx, ACTORS, "ball", actorFrame("ball", b));
}

function drawEditorNpc(pe, style = pe.drawStyle) {
  const id = ACTORS.artMap[style || "person"] || ACTORS.artMap.person;
  paintPerson3d(pe, { ...lookOf(id), avatar: avatarOf(pe, "puerto") });
}
// Somebody at a parada. The whole point of the type is the WAITING: standing
// still with a bag, looking down the street the bus comes from, which is what
// tells you at a glance that the caseta is in use. Once they are moving — to
// the door, or off it and down the acera — they are drawn as the walker they
// are about to become, so the handover to `advancePed` has no visible seam.
// This branch is TEMPORARY per person: `joinTheSidewalk` drops the kind.
function drawPassenger(pe) {
  const r = resolveActorRecord(ACTORS, "passenger");
  paintPerson3d(pe, { ...lookOf("passenger"), bag: r.bag, avatar: avatarOf(pe) });
}
// EL PESCADOR. He is the same person as everyone else in the puerto — the same
// narrow body in his own `hue`, the same 2.2 px head, the same soft shadow —
// SITTING DOWN: the body is shorter and the head rides lower, because he is on
// a thwart and not on his feet. What makes him a fisher is only what he carries:
// the sombrero against the sun (from above you see the hat first and the back of
// his head behind it), the caña out over the bow, and a line whose ripple ring
// moves with the swell.
//
// He is drawn in HIS BOAT'S FRAME, not on a surface — the panga leans and bobs
// and he goes with her — which is why his registry host is `water` and his
// movement `stationary`. `pe.x`/`pe.y` are therefore boat-local when the estero
// draws him, and world coordinates when he is an authored NPC; the drawing is
// the same either way, and the caller owns the transform.
function drawFisher(pe) {
  // una persona de Tsuru sentada, vista desde arriba (la del estero va en su panga: `estero.js → drawPanga`)
  if (paintPersonTop(pe, avatarOf(pe, "muellero"), { seated: true })) return;
  paintStanding("fisher", actorFrame("fisher", pe));
}
// EL MUELLERO. People used to fish off the Muelle de Cruceros and do not any
// more, and this is that, kept — drive to the end of the muelle and they are
// leaning on the rail with a caña over the side.
//
// He is the SAME PERSON as everyone else in the port: the walker's body, head
// and hue, standing rather than seated (which is the whole difference from
// `fisher`, who rides a panga). What he adds is the lean and the tackle — and
// the direction of both comes from `nx,ny`, the outboard normal of the deck
// edge he picked, so a muelle that runs north-south and one that runs at 45°
// both get people facing the water instead of facing screen-right.
function drawMuellero(pe) {
  const r = resolveActorRecord(ACTORS, "muellero");
  paintPerson3d(pe, { ...lookOf("muellero"), hat: { brim: r.hatBrim, crown: r.hatCrown }, rod: r.rod, avatar: avatarOf(pe, "muellero") });
}

// A swimmer: a head just above the water with a ripple wake + stroking arms.
// …y ahora es una persona de Tsuru nadando: sumergida hasta el pecho, de crol, con su estela. Mientras su modelo
// se talla, el dibujo de siempre
function drawSwimmer(pe) {
  const look = avatarOf(pe, "playa");
  if (!sink3d()) {
    const r = resolveActorRecord(ACTORS, "swimmer"), a = Number.isFinite(pe.ang) ? pe.ang : Math.atan2(pe.vy || 0, pe.vx || 1);
    const wake = 6 + Math.sin((pe.ph || 0) + 6) * 1.5;
    ctx.strokeStyle = r.splash; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.ellipse(pe.x, pe.y + 1, wake, 3, a, 0, Math.PI * 2); ctx.stroke();
  }
  if (paintPersonTop(pe, look, { swim: true })) return;
  paintActor(ctx, ACTORS, "swimmer", actorFrame("swimmer", pe));
}

/** La tinta de la toalla: el tono de su dueño con la saturación y la luz del registro. */
const towelInk = (pe, r) => `hsl(${pe.hue || 0}, ${r.towel[0]}%, ${r.towel[1]}%)`;

/** LA TOALLA de quien toma el sol, en el tono de su dueño, a lo largo de su cuerpo (como el dibujo de siempre). */
function paintTowel(pe, ang, r) {
  const c = Math.cos(ang), s = Math.sin(ang), ink = (sl, a = 1) => `hsla(${pe.hue || 0}, ${sl[0]}%, ${sl[1]}%, ${a})`;
  const rect = (x, y, w, h, fill) => {
    ctx.fillStyle = fill; ctx.beginPath();
    for (const [u, v] of [[x, y], [x + w, y], [x + w, y + h], [x, y + h]]) ctx.lineTo(pe.x + u * c - v * s, pe.y + u * s + v * c);
    ctx.fill();
  };
  rect(-7, -4, 14, 7, ink(r.towel));
}
// EL TRÁFICO EN 3D. La sombra es el contorno corrido por el sol (como siempre) y el cuerpo es su
// receta de cajas (`actors.json → traffic.kinds.<tipo>.body3d`), armada con el aparejo de la feria
// con la MISMA perspectiva que los edificios: llantas, carrocería, cabina con sus vidrios, techo y
// focos. `at`/`size` son fracciones del vehículo, así que un carro de 23 px y un bus de 41 salen de
// recetas sin números por tamaño.
const V3D = ACTORS.vehicle3d;
// UN CARRO SON DOS PASADAS: `drawCar(c, "shadow")` y después `drawCar(c, "body")`. El compositor
// pinta primero las sombras de TODOS los carros y después las carrocerías, así la sombra de un carro
// ya no le cae encima al de al lado. La sombra es UN relleno de su silueta (`rigShadow`), sin el lienzo
// aparte que costaba una sincronización por carro. Sin pasada, las dos, como antes.
// EN EL MUNDO MIXTO el tráfico va en 3D (`sink3d.js → claimed3d`): el mismo pintor, entregando
const STILL_FRAME = { p: [0, 0, 0], f: [1, 0, 0], up: [0, 0, 1], s: [0, 1, 0] }, VEHICLE_PIECE = { vehicle: true };
function drawCar(c, pass = null) { claimed3d("traffic", () => drawCarNow(c, pass)); }
function drawCarNow(c, pass = null) {
  const kind = A.traffic.kinds[c.kind] || A.traffic.kinds.car;
  // EN 3D, CON SUS PROPORCIONES DE VERDAD (`realM`, agrandadas como la gente: `gait.js → FREE_K`), igual que tu
  // vehículo: el arte de juego es largo para leerse desde arriba, y de costado la moto medía siete metros
  // …PERO SÓLO CON LA CÁMARA LIBRE (`sink.vehicleReal`, de 0 en la vista de arriba a 1 a pie o en el dron): desde
  // arriba conserva el tamaño de juego de siempre, el mismo del lienzo. Un sumidero que no lo dice (el expositor
  // del garaje) lo muestra en sus proporciones de verdad.
  const SKr = pass !== "shadow" && kind.realM ? sink3d() : null, realK = SKr ? SKr.vehicleReal ?? 1 : 0;
  const zk = 1 + (FREE_K - 1) * realK;
  const heightM = (kind.heightM ?? A.traffic.heightM) * zk;
  const angle = c.ang || 0;
  const body = detailBody(c.kind === "moto" ? "scooter" : c.kind || "car", kind.body3d, kind.realM);
  const color = (spec) => {
    if (spec === "$color") return c.color;
    if (spec === "$light" || spec === "$shade") return tintHex(c.color, spec === "$light" ? 0.38 : -0.28);
    if (typeof spec === "string" && spec.startsWith("$")) {
      return A.car[spec.slice(1)] ?? A.traffic[spec.slice(1)] ?? spec;
    }
    return spec;
  };
  const hw = c.w / 2, hh = c.h / 2, ppm = PX_PER_M;
  const hwM = hw / ppm + ((kind.realM?.[0] ?? 0) * FREE_K / 2 - hw / ppm) * realK;
  const hhM = hh / ppm + ((kind.realM?.[1] ?? 0) * FREE_K / 2 - hh / ppm) * realK;
  // la sombra es la de sus piezas: la misma receta con el mapeo del sol
  if (pass !== "body") rigShadow((m) => {
    const S = makeRig(ctx, c.x, c.y, angle, ppm, state.cam, m, V3D.shade, heightM);
    rigBoxes(S, body, hwM, hhM, color, zk);
    if (kind.driver?.open) paintRider(S, scaledDriver(kind.driver, zk), VEHICLE_REG.driver3d, color, hwM, hhM);
    S.flush(); return S;
  });
  if (pass === "shadow") return;
  // EL TRÁFICO TAMBIÉN ALUMBRA. Un carro sin faros en una calle con pozos de
  // luz y oscuridad entre ellos es un carro invisible que se te viene encima —
  // y las calaveras son lo único que se ve de uno que se aleja.
  if (!c.parked && nightLevel() > 0.001) {
    const key = c.vehicleKey || c.kind;
    headlightsAt(c, c.x, c.y, angle, hwM * ppm, hhM * ppm, trafficLights.get(key));
  }
  const R = makeRig(ctx, c.x, c.y, angle, ppm, state.cam, "cam", V3D.shade, heightM);
  // LA MISMA RECETA EN EL LIENZO Y EN 3D (`vehicleModels.js → detailBody`): desde arriba se ven los mismos adornos
  // En la escena cada modelo se arma UNA vez por color y después sólo se mueve (con la cámara bajando su tamaño va cambiando: ahí no)
  if (R.part && (realK === 0 || realK === 1)) R.part(`tráfico:${c.kind}:${c.color}:${hwM.toFixed(2)}:${hhM.toFixed(2)}:${realK}`, STILL_FRAME, (P) => rigBoxes(P, body, hwM, hhM, color, zk), VEHICLE_PIECE);
  else rigBoxes(R, body, hwM, hhM, color, zk);
  // QUIEN LO MANEJA: una persona del puerto, la misma de vóxeles que camina por la acera, sentada como tu chofer
  // (`actors.json → traffic.kinds.<tipo>.driver`). Dentro de un carro, sólo en 3D; en la moto, también desde arriba
  if (kind.driver) {
    const look = c._driver ??= lookFor("puerto", c.seed ?? identityOf(c));
    seatPerson(R, c, look, scaledDriver(kind.driver, zk), VEHICLE_REG.driver3d, color, hwM, hhM, null, !!kind.driver.open);
  }
  R.flush();
}

/** La sombra de un cuerpo armado con el aparejo: su silueta en UN relleno, con su alfa, sin lienzo
 *  aparte (`rig3d.js → fillRigShadow`). `build(mode)` arma el aparejo en ese modo, lo vacía y lo devuelve. */
function rigShadow(build) {
  fillRigShadow(ctx, build);
}

/** El vehículo del jugador EN 3D: su receta de cajas y su chofer, donde está el carro (x, y). */
function paintPlayer3d(x, y, a, veh, { body = true, rider = true, shadow = true, bank = null, parkedHelmet = null } = {}) {
  const ppm = PX_PER_M, topM = (veh.heightM || 1.5) + 1.5;
  // El garaje, el tráfico y la conducción 3D comparten escala y puntos de apoyo.
  // …con sus proporciones de verdad sólo en la cámara libre (`sink.vehicleReal`): desde arriba, el tamaño de juego
  const SKr = veh.realM ? sink3d() : null, realK = SKr ? SKr.vehicleReal ?? 1 : 0, zk = 1 + (FREE_K - 1) * realK;
  const hwM = veh.w / 2 / ppm + (veh.realM?.[0] * FREE_K / 2 - veh.w / 2 / ppm || 0) * realK;
  const hhM = veh.h / 2 / ppm + (veh.realM?.[1] * FREE_K / 2 - veh.h / 2 / ppm || 0) * realK;
  const driver = veh.driver && scaledDriver(veh.driver, zk);
  const ink = (spec) => partColor(spec, veh);
  // EN LA CURVA (`bank`, de `systemShapes.js → vehicleBank`): todo el aparejo se acuesta —piezas, chofer y
  // sombra— y lo que tiene `steer` gira con el manubrio, las manos del chofer incluidas
  const roll = bank ? bank.roll : 0, steer = bank && (bank.steer || bank.wheel) ? { ang: bank.steer || 0, at: bank.steerAt || 0, wheel: bank.wheel || 0 } : null;
  const build = (R) => {
    if (body && veh.body3d) rigBoxes(R, displayBody(state.vehicleKey, veh), hwM, hhM, ink, zk * (veh.bodyK || 1), steer);
    // LA CARGA CON VOLUMEN, en su lugar del vehículo (`cargo3d`): sólo en 3D; en el lienzo sigue su arte de siempre
    if (body && state.carrying && veh.cargo3d && sink3d() && !R.shadow) paintCargo3d(R, state.vehicleKey, veh, hwM, hhM, zk);
    if (body && (!state.parkWalk || state.parkWalk.progress < 0.5)) vehicleLantern(R, hwM, hhM, veh.heightM * zk);
    if (rider && driver) paintRider(R, driver, VEHICLE_REG.driver3d, ink, hwM, hhM, steer);
    if (parkedHelmet && driver?.helmet) {
      const { side, progress } = parkedHelmet;
      const u = driver.at[0] * hwM, seatV = driver.at[1] * hhM;
      const r = 0.23 * (driver.scale || 1), color = ink(driver.helmet);
      const t = Math.min(1, Math.max(0, (progress - 0.09) / 0.46));
      const reach = Math.sin(t * Math.PI);
      const v = seatV + side * reach * 0.26;
      const z = driver.seatM + 0.96 * (1 - t) + r * t + reach * 0.18;
      R.at(z + r, () => {
        R.ball([u, v, z], r, color, 10);
        R.box(u + r * 0.73, v, z - 0.055, z + 0.055, r * 0.72, r * 1.62, VEHICLE_REG.driver3d.shoe);
      });
    }
    R.flush();
  };
  // la sombra es la de sus piezas y la de su chofer
  if (shadow) rigShadow((m) => { const R = makeRig(ctx, x, y, a, ppm, state.cam, m, V3D.shade, topM, { roll }); build(R); return R; });
  build(makeRig(ctx, x, y, a, ppm, state.cam, "cam", V3D.shade, topM, { roll }));
}

/** La sombra de una lancha del jugador: su SILUETA, corrida por el sol a la altura de su borda, y la
 *  de su chofer — en el mismo lienzo, de una vez. */
function paintBoatShadow(p, veh) {
  const h = veh.heightM ?? V3D.defaultHeightM, sh = sunShadow(h), ppm = PX_PER_M;
  // EL CASCO ES UNA SILUETA trazada, no cajas, y entra al mismo camino que su chofer: una sola sombra
  const hull = new Path2D(), O = silhouetteOutline(state.vehicleKey, veh);
  hull.addPath(O.path, new DOMMatrix().translateSelf(p.x + sh.dx, p.y + sh.dy).rotateSelf(p.a * 180 / Math.PI).scaleSelf(1, O.flip));
  if (veh.driver) {
    const R = makeRig(ctx, p.x, p.y, p.a, ppm, state.cam, "sil", V3D.shade, h + 1.5);
    paintRider(R, veh.driver, VEHICLE_REG.driver3d, (spec) => partColor(spec, veh), veh.w / 2 / ppm, veh.h / 2 / ppm);
    R.flush();
    if (R.silhouette) hull.addPath(R.silhouette);
  }
  castShadow(ctx, () => ctx.fill(hull));
}

// The Ferrocarril heritage train: red loco + two cream wagons, each posed
// on the rail by spawns.js (tr.cars[0] = loco).
function drawTrain(tr, t) {
  const rec = resolveActorRecord(ACTORS, "train");
  const C = rec.composition, B = rec.body3d;
  if (B) {
    // EN 3D, como el tráfico: cajas del registro sobre el aparejo, primero todas
    // las sombras y después los coches, del último al primero
    const ppm = PX_PER_M, sh = sunShadow(rec.heightM);
    const color = (spec) => (typeof spec === "string" && spec.startsWith("$") ? rec[spec.slice(1)] ?? spec : spec);
    const each = (fn) => {
      for (let k = tr.cars.length - 1; k >= 0; k--) {
        const c = tr.cars[k], f = k === 0 ? B.first : B.rest;
        fn(c, f, f.halfPx[0] / ppm, f.halfPx[1] / ppm);
      }
    };
    each((c, f, hwM, hhM) => rigShadow((m) => {
      const S = makeRig(ctx, c.x, c.y, c.ang, ppm, state.cam, m, V3D.shade, rec.heightM);
      rigBoxes(S, f.boxes, hwM, hhM, color); S.flush(); return S;
    }));
    each((c, f, hwM, hhM) => {
      const R = makeRig(ctx, c.x, c.y, c.ang, ppm, state.cam, "cam", V3D.shade, rec.heightM);
      rigBoxes(R, f.boxes, hwM, hhM, color); R.flush();
    });
  } else {
    for (let k = tr.cars.length - 1; k >= 0; k--) {
      const c = tr.cars[k];
      paintActorForm(ctx, ACTORS, k === 0 ? C.first : C.rest, {
        x: c.x, y: c.y, rotation: c.ang, timeMs: t * 1000,
      });
    }
  }
  const l = tr.cars[0];
  if (l) paintActorForm(ctx, ACTORS, C.smoke, {
    x: l.x, y: l.y, angle: l.ang, timeMs: t * 1000,
  });
}

/** «ARRIBA DE LA PANTALLA», en el mundo: lo que se levanta del suelo sube en
 *  la pantalla, no hacia el norte. Con la cámara derecha es (0, -k), lo de
 *  siempre; en El Cocal (90°) el norte del mundo es la derecha de la pantalla
 *  y el carro «subía» de costado al pisar la avenida de barro. */
function screenUp(k) {
  const r = state.cam.rot || 0;
  return r ? [-Math.sin(r) * k, -Math.cos(r) * k] : [0, -k];
}

// The boats on the water. Both were flat rectangles seen from directly above,
// which is not how anything else in this game is drawn: the loading screen's
// little lancha has a white hull, a red boot-top and a cabin, and that is the
// boat people expect to find when they get out on the gulf. This is that boat,
// at world scale — a curved hull, a stripe at the waterline, a wake that knows
// which way she is going.
function drawBoat(b) {
  const dir = Math.sign(b.vx) || 1;
  const record = resolveActorRecord(ACTORS, "boat");
  const variant = record.variants?.[b.kind] ? b.kind : "panga";
  const size = record.variants[variant].values;
  const source = { timeMs: lastT, worldX: b.x, worldY: b.y };
  const { bob = 0 } = actorAnimationValues(record.animations, source);
  if (nightLevel() > 0.001) headlightsAt(b, b.x, b.y + bob, dir < 0 ? Math.PI : 0, size.L, size.H);
  // EL CASCO TIENE COSTADO: del agua a la borda, y el arte de siempre arriba, levantado
  const HS = V3D.hullSide;
  // en 3D, el casco por el aparejo (`vesselRigs.js → hull3d`): con cabina el grande, abierta y con motor la panga
  if (hull3d(b.x, b.y + bob, 0, dir, hullOutline(size.L, size.H), ACTORS.hull.heightM, ACTORS.hull.boottop, ACTORS.hull.topsides,
    HS.bandK, PX_PER_M, size.big
      ? { floorK: 1, floor: ACTORS.hull.topsides, cabin: { uK: -0.15, lenK: 0.42, hM: record.heightM - ACTORS.hull.heightM, ink: record.cabin, window: record.window, funnel: record.funnel } }
      : { thwarts: [{ uK: 0.25 }, { uK: -0.35 }], outboard: record.outboard })) return;
  const ro = paintHullSides(ctx, b.x, b.y + bob, 0, dir, hullOutline(size.L, size.H), ACTORS.hull.heightM,
    ACTORS.hull.boottop, ACTORS.hull.topsides, HS.bandK, HS, PX_PER_M);
  ctx.save(); ctx.translate(ro.dx, ro.dy);
  paintActor(ctx, ACTORS, "boat", actorFrame("boat", b, lastT, {
    variant, scaleX: dir, worldX: b.x, worldY: b.y,
  }));
  ctx.restore();
}

// UN BANCO DE ATÚN. Out in the gulf a school working the surface is visible
// from a long way off: the water boils, the birds pile in over it, and every
// panga within sight converges on the edge of it. All three are one entity in
// `state.schools`, so they are drawn together here — the shoal, then the boats
// turning around it with their fishers aboard.
//
// The shoal itself is NOT drawn as fish. From above, a school on the surface is
// disturbed water — a pale, seething patch — and painting individual bodies at
// this zoom reads as confetti. Silver flashes inside it are what sells it, and
// they are keyed off `hash01` + the entity's own phase, never `Math.random`.
function drawSchool(sc, t) {
  const C = resolveActorRecord(ACTORS, "school").composition;
  paintActor(ctx, ACTORS, "school", actorFrame("school", sc, t, { radius: sc.r }));
  const SK = sink3d(), FB = ACTORS.forms[C.boat].values, R = resolveActorRecord(ACTORS, "school");
  for (const b of sc.fleet) {
    if (b.x === undefined) continue;
    // EN 3D, cada panga por el aparejo (`vesselRigs.js → hull3d`), con su consola y su motor, y su pescador una
    // persona de Tsuru sentada a popa; el lienzo no se vería
    if (SK && hull3d(b.x, b.y, b.a || 0, 1, hullOutline(FB.L, FB.H), ACTORS.hull.heightM, ACTORS.hull.boottop, ACTORS.hull.topsides,
      V3D.hullSide.bandK, PX_PER_M, { thwarts: [{ uK: 0.3 }, { uK: -0.4 }], console: { uK: -0.05, ink: R.console }, outboard: R.outboard })) {
      const a = b.a || 0, back = -0.4 * FB.L;
      SK.avatar?.(b._fisher ??= {}, lookFor("muellero", `atun:${Math.round((b.ph || 0) * 1000)}`), {
        x: b.x + Math.cos(a) * back, y: b.y + Math.sin(a) * back, facing: a, seated: true,
        baseM: ACTORS.hull.heightM * ACTORS.hull.view3d.thwartK,
      });
      continue;
    }
    paintActorForm(ctx, ACTORS, C.boat, {
      x: b.x, y: b.y, rotation: b.a || 0, timeMs: t * 1000,
    });
    paintActor(ctx, ACTORS, C.fisher, actorFrame(C.fisher, {
      ...b, y: b.y - 1, ph: b.ph || 0,
    }, t));
  }
}

// Street vendor cart: box cart with a striped parasol
// LA CARRETA EN 3D (`actors.vendor.view3d`, pintada por `furniture3d.js → drawCart3d`): la caja, las
// ruedas, el palo y la sombrilla a su altura, encolada con los cuerpos, y el vendedor de pie en el
// manubrio. Sin `view3d` queda el dibujo en alzado de siempre. El rumbo es de la carreta y fijo: sale
// de su fase, que el mundo le da al nacer y no cambia.
function drawVendor(vn, t) {
  const rec = resolveActorRecord(ACTORS, "vendor"), V = rec.view3d;
  if (!V) { paintStanding("vendor", actorFrame("vendor", vn, t)); return; }
  const hue = Number.isFinite(vn.hue) ? vn.hue : 200, ang = vn.ph || 0;
  const look = vn._look || (vn._look = { band: hslHex(hue, rec.band), parasol: hslHex(hue, rec.parasol) });
  const sway = Math.sin((t || 0) * V.swayRate + (vn.ph || 0)) * V.swayRad;
  if (V.person) {
    const d = (V.boxM[0] / 2 + V.handleM + V.person.backM) * PX_PER_M, c = Math.cos(ang), s = Math.sin(ang);
    paintPerson3d({ x: vn.x - c * d, y: vn.y - s * d, ang, ph: 0, hue: (hue + 180) % 360 },
      { owner: vn, avatar: avatarOf(vn, "vendedora") });
  }
  drawCart3d(vn.x, vn.y, ang, V, look, sway);
}

// Stray dog / cat ambling around the streets
// EL GATO Y EL PERRO SON CUERPOS DE VÓXELES (`c2d/pets.js`): la calcomanía `animalCat`/`animalDog` queda en el registro
// para las hojas de arte, pero en el mundo se levantan como todo lo demás
function drawAnimal(an) { drawPet(an, lastT / 1000); }

// The active delivery target: a waiting customer on a concrete pad, waving.
function drawTargetCustomer(t) {
  if (!state.carrying) return;
  const c = state.carrying.customer, r = resolveActorRecord(ACTORS, "targetCustomer");
  // su plataforma y el aro que late quedan en el suelo; ella se para encima, saludando
  const P = ACTORS.person3d.customer, pulse = P.ringPx + Math.sin(t * 1000 * P.pulseRate) * P.pulsePx;
  const pad = (g, x, y) => {
    g.fillStyle = r.pad; g.beginPath(); g.arc(x, y, P.padPx, 0, Math.PI * 2); g.fill();
    g.strokeStyle = r.ring; g.lineWidth = 2; g.beginPath(); g.arc(x, y, pulse, 0, Math.PI * 2); g.stroke();
  };
  // EN 3D, una calcomanía que se va con el pedido (`collector.decal`): pintada en el lienzo, el suelo de cerca la
  // horneaba en su trozo y el aro seguía latiendo en la acera después de entregar
  const SK = sink3d();
  if (SK) {
    const R = P.ringPx + P.pulsePx + 3;
    SK.decal?.(c, { x: c.x, y: c.y, wPx: 2 * R, hPx: 2 * R, zM: 0.03, paint: (g) => pad(g, 0, 0) });
  } else pad(ctx, c.x, c.y);
  // MIRA AL CARRO QUE LE TRAE EL PEDIDO. Se pinta una copia por cuadro, y una copia no recuerda hacia
  // dónde se movió: sin rumbo propio caía al respaldo de `facingOf` y giraba a un ángulo nuevo cada
  // cuadro — la clienta temblaba en su plataforma.
  const p = state.p, ang = p ? Math.atan2(p.y - c.y, p.x - c.x) : 0;
  // …Y ES ALGUIEN: su avatar del puerto por quién es (su id), el mismo cada vez que pide
  paintPerson3d({ ...c, ang, ph: t * 4 }, { wave: true, owner: c, avatar: avatarOf(c, "puerto") });
}

// THE VEHICLE SPRITE IS AN INTERPRETER NOW.
//
// What used to be here: `paintBoat`, plus a 90-line `if (kind === bike) … else
// if (key === "tuktuk") … else if (key === "cart") …` chain of raw Canvas calls
// — one branch per vehicle, art and engine welded together. Adding a vehicle
// meant editing this function, which is precisely the thing `docs/inventory.md`
// §12 says a designer should never have to do.
//
// What is here instead: a walk over the vehicle's `parts` from
// `src/assets/vehicles.json`, in order, outward from the centre. The finite
// shape vocabulary below IS the engine's half of the contract — data may
// compose these, never invent one — exactly as the feria catalog's `SHAPES`
// works for the rides.
//
// Drawn centred at (0,0) facing +x; reused by the in-game player draw and by
// the UI vehicle preview.
function paintVehicle(g, key, veh) {
  paintParts(g, vehicleParts(key, veh.finish), {
    pxPerM: PX_PER_M,
    // A vehicle measures in HALF-EXTENTS of its own body (`[-1, 3]` is three
    // pixels in from the transom); a landmark measures in plain pixels from its
    // anchor. That difference is the whole reason the interpreter takes the
    // frame from the caller instead of owning one.
    X: (v) => evalOn(v, veh.w / 2),
    Y: (v) => evalOn(v, veh.h / 2),
    color: (spec) => partColor(spec, veh),
    skip: (part) => part.silhouette === "only",   // shadow-only, never painted
  });
}

// Insulated delivery backpacks for the courier-style vehicles. Coordinates are
// in vehicle-local space (+x is the nose) and come from the vehicle's own
// record now — `DELIVERY_BAG_MOUNTS` used to sit here, four per-vehicle mount
// points in the renderer while every other per-vehicle fact had moved to
// `vehicles.json`. On the two-wheelers and kart the straps reach forward over
// the rider, so the bag reads as worn rather than as a box bolted onto the
// chassis; the tuk-tuk carries the same bag in its rear passenger compartment
// and therefore wears none.
// Placement is a finite engine concern: the registry chooses one frame family,
// while the complete bag/cooler/freezer shape, spoil gauge and the three product
// contents forms stay in JSON.
const CARGO_PLACERS = Object.freeze({
  "vehicle-mount": (mount) => {
    const frame = {
      x: mount?.x || 0, y: mount?.y || 0, scale: mount?.scale || 1,
      straps: Boolean(mount?.straps),
    };
    return { ...frame, contents: { x: frame.x, y: frame.y, scale: frame.scale } };
  },
  "pickup-bed": () => ({
    x: -8, y: 0,
    contents: { x: -8, y: 0, scale: 0.8 },
  }),
  "cart-lid": (_mount, veh) => {
    const x = -veh.w / 2 + 4;
    const y = veh.h / 2 - 6;
    const width = veh.w - 8;
    return {
      x, y, width, handleX: -2 - x,
      contents: { x: x + width / 2, y: y + 1.5, scale: 0.55 },
    };
  },
});

// PRODUCT CONTENT IS A FORM, NOT A SECOND CONTAINER. `products.json` owns the
// closed cargo vocabulary (`cup` / `box` / `leaf`); actor forms follow the
// `cargo${PascalCase}` convention so there is no second map to drift away from
// it. The content validator in `tests/test_actors.py` proves every authored
// token resolves. An old save with no product remains a churchill cup.
function cargoContentsForm(productId) {
  const kind = PRODUCTS[productId]?.cargo || PRODUCTS.churchill?.cargo || "cup";
  const form = `cargo${kind.charAt(0).toUpperCase()}${kind.slice(1)}`;
  return ACTORS.forms[form] ? form : "cargoCup";
}

function drawCarriedCargo(g, key, veh, carrying) {
  const { style, mount } = vehicleCargo(key);
  // The vehicle still decides HOW the order travels. A bici keeps its bag, a
  // pickup its cooler and the cart its freezer; changing food cannot move it.
  const container = ACTORS.cargo[style] || ACTORS.cargo.bag;
  const place = CARGO_PLACERS[container.placement] || CARGO_PLACERS["vehicle-mount"];
  const placed = place(mount, veh);
  const { contents, ...containerFrame } = placed;
  const melt = Math.max(0, Math.min(1, carrying.melt / (carrying.total || 1)));
  paintActorForm(g, ACTORS, container.form, { ...containerFrame, melt });
  // …and the product decides WHAT is inside that unchanged container. Paint it
  // last so the cup/box/leaf reads through the container's top/label window.
  paintActorForm(g, ACTORS, cargoContentsForm(carrying.product), { ...contents, melt });
}

// Wind swirl: arc streaks whipping around the car, in the direction it's
// turning, opacity/length scaled by angular speed — sells a fast pivot.
//
// `c` is the effect's config: the repository's defaults with this vehicle's
// overrides merged over them (`vehicleEffects`). Every number that used to be
// a literal in this function is one of its keys.
function drawTurnWind(p, veh, t, c) {
  // EN 3D el remolino son cintas alrededor del vehículo (`three/collector.js → swirl`), con los mismos arcos. Con el
  // vehículo en sus proporciones de verdad (el dron) el remolino se achica con él. Un sumidero sin `swirl` —el que
  // pinta el suelo de cerca— no lo recibe: pintado en el lienzo quedaría horneado en la textura del piso
  const SK = sink3d();
  if (SK) {
    const W3 = SK.swirl && turnWindArcs(p, veh, t, c);
    if (!W3) return;
    const real = veh.realM ? 1 : 0, K = FREE_K;
    const scale = 1 + (real ? veh.realM[0] * K / (veh.w / PX_PER_M) - 1 : 0) * real;
    SK.swirl({ x: p.x, y: p.y, ...W3, scale });
    return;
  }
  paintTurnWind(ctx, p, veh, t, c, (state.elev || 0) * 7);
}

// The player's wake: a widening V astern, longer and brighter the faster she
// runs. It replaces the wind swirls on the water — swirls read as air whipping
// past a kart, and the thing a boat actually leaves behind is her wash. Drawn
// in WORLD space (before the body's rotate) so it trails her heading.
function drawWake(p, veh, c) {
  paintWake(ctx, p, veh, lastT, c);
}

// THE PAINTERS — the engine's half of `src/assets/effects.json`.
//
// A `paint` effect draws around the body; a `transform` one bends the frame the
// sprite is then drawn in and paints nothing. Both take the merged config, so
// every number a boat and a car once disagreed about through an `if (afloat)`
// is now that vehicle's own row.
// LOS FAROS. Se dibujan en el marco del vehículo (trompa a +x), así que el
// cono sale de la trompa cualquiera sea el rumbo. `night` lo decide el LLAMADOR
// y no este pintor, porque el mismo dibujo sirve al jugador, al tráfico y a las
// lanchas — y cada uno sabe su propia mitad del marco.
const HEADLIGHTS = EFFECTS.vehicle.headlights.params;
// El tráfico del editor identifica el modelo por vehicleKey. Las motos de la calle usan el tipo «moto».
const trafficLights = new Map();
for (const [key, vehicle] of Object.entries(VEHICLE_REG.vehicles)) {
  if (vehicle.effects?.headlights) trafficLights.set(key, { ...HEADLIGHTS, ...vehicle.effects.headlights });
}
trafficLights.set("moto", trafficLights.get("scooter"));
trafficLights.set("bike", trafficLights.get("bici"));

/** Faros en el marco del vehículo (trompa a +x). Lo llaman el jugador por la
 *  vía de efectos, y el tráfico y las lanchas directo — un carro del tráfico no
 *  tiene registro del que escoger un efecto y aun así tiene que alumbrar. */
export function paintHeadlights(g, hw, hh, c = HEADLIGHTS) {
  g.save(); g.globalAlpha *= nightLevel();
  paintSystemHeadlights(g, hw, hh, c);
  g.restore();
}

/**
 * LOS FAROS DONDE ESTÁ EL VEHÍCULO (`x`, `y`, rumbo `a`). En el lienzo, el dibujo de siempre en su marco. En 3D
 * no se pintan en el lienzo: en el suelo de cerca quedaban HORNEADOS en la textura del trozo —conos pegados donde
 * pasó un carro, sin seguirle la trompa— y en la recolección se perdían. Se entregan como una calcomanía que la
 * vista 3D mueve con su dueño cada cuadro (`collector.decal`); el sumidero del suelo no la tiene, y no se pintan.
 */
function headlightsAt(owner, x, y, a, hw, hh, c = HEADLIGHTS) {
  const SK = sink3d();
  // el suelo de cerca de la vista 3D no tiene calcomanías: ahí no se pinta ni se alumbra nada (quedaría horneado)
  if (SK && !SK.decal) return;
  // LOS FAROS SON LUZ (`render/lightModel.js`): el cono se suma al mapa de luz del lienzo (`nightlights.js`) y, el
  // del jugador, es un foco en la escena 3D (`three/lights3d.js`). Lo que se pinta son sólo las lentes
  // Al volante, centrar las lentes en el borde de la carrocería, a la altura del foco.
  // El píxel de margen del dibujo plano dejaba casi toda la lente debajo del parachoques.
  const player = owner === state.p, mounted = SK && player && state.veh.body3d;
  const lensX = mounted ? hw : hw - 1;
  beams.set(owner, { x, y, t: lastT, intensity: nightLevel(), player, beam: { ang: a, hw, hh, lensX, c } });
  if (SK) {
    SK.decal(owner, {
      x, y, ang: a, wPx: 2 * (hw + c.lampR + 2), hPx: 2 * (hh + c.lampR + 2),
      zM: mounted ? LIGHT.view3d.beamHeightM : 0.04, opacity: nightLevel(),
      sig: `lentes:${hw}|${hh}|${lensX}|${c.frontCount}|${c.rearCount}|${c.lampR}|${c.color}|${c.tailColor}`, glow: true,
      paint: (g) => paintHeadlightLenses(g, lensX, hh, c),
    });
    return;
  }
  ctx.save(); ctx.translate(x, y); ctx.rotate(a);
  ctx.globalAlpha *= nightLevel(); paintHeadlightLenses(ctx, lensX, hh, c);
  ctx.restore();
}
// El lienzo y Three consultan la luz después de dibujar los vehículos del cuadro.
// Descartar de inmediato un faro al bajarse o al cambiar de vehículo.
const beams = new Map();
registerLampSource((view, pad) => {
  const out = [];
  for (const [owner, b] of beams) {
    if (b.t !== lastT) { beams.delete(owner); continue; }
    const reach = b.beam.hw + b.beam.c.beam + pad;
    if (b.x > view.x0 - reach && b.x < view.x1 + reach && b.y > view.y0 - reach && b.y < view.y1 + reach) out.push(b);
  }
  return out;
});

const EFFECT_PAINTERS = {
  // El cono va DEBAJO del casco (`under: true`), o la luz sale encima de la
  // trompa en vez de salir de ella.
  headlights: {
    under: true,
    paint: (p, veh, c) => {
      if (nightLevel() <= 0.001) return;
      // En la vista a pie o de cámara libre la trompa y la cola se desplazan con la escala del modelo.
      const sk = veh.realM && sink3d(), k = sk ? sk.vehicleReal ?? 1 : 0;
      const hw = veh.w / 2, hh = veh.h / 2;
      const w = k ? hw + (veh.realM[0] * FREE_K * PX_PER_M / 2 - hw) * k : hw;
      const h = k ? hh + (veh.realM[1] * FREE_K * PX_PER_M / 2 - hh) * k : hh;
      headlightsAt(p, p.x, p.y, p.a, w, h, c);
    },
  },

  turnWind: { paint: (p, veh, c) => drawTurnWind(p, veh, lastT, c) },
  wake: { paint: (p, veh, c) => drawWake(p, veh, c) },

  // The body's OWN silhouette, dropped behind and faded as she climbs the ramp.
  // Never a generic ellipse — that is what `traceVehicleSilhouette` is for.
  shadow: {
    paint: (p, veh, c) => {
      // EN 3D la sombra es la de sus piezas (`paintPlayer3d`); una lancha tira su silueta según el sol
      if (veh.body3d) return;
      paintBoatShadow(p, veh);
    },
  },

  heel: {
    transform: (p, veh, c) => {
      applyVehicleHeel(ctx, p, veh, lastT, c);
    },
  },
};


function drawPlayer(p, veh) {
  const lift = (state.elev || 0) * 7;   // the barro avenue rides ~1 m up
  const effects = vehicleEffects(state.vehicleKey);
  ctx.save();
  // Under the body: the wash, the swirls, then the shadow over them. PAINT
  // ORDER IS THE REPOSITORY'S, not each vehicle's — a boat that happened to
  // list her wake last should not end up painting it over her own shadow, and
  // that is a property of the effects, not of the boat.
  for (const { id, effect, cfg } of effects) {
    if (effect.layer === "under") EFFECT_PAINTERS[id]?.paint?.(p, veh, cfg);
  }
  const [ux, uy] = screenUp(lift);
  // UN VEHÍCULO CON RECETA 3D es su receta de cajas y su chofer; la carga va donde va (`cargoM`)
  if (veh.body3d) {
    ctx.restore();
    const bank = effects.find((e) => e.id === "bank");
    paintPlayer3d(p.x + ux, p.y + uy, p.a, veh, { bank: bank ? vehicleBank(p, bank.cfg) : veh.driver?.wheel ? { roll: 0, wheel: wheelTurn(p, EFFECTS.vehicle.bank.params, VEHICLE_REG.driver3d.wheelDeg) } : null });
    if (state.carrying) {
      const SK = sink3d();
      // con `cargo3d` la carga ya va armada en el aparejo del vehículo (`paintCargo3d`); sin él, su calcomanía
      if (SK) { if (!veh.cargo3d) carriedCargo3d(SK, p.x + ux, p.y + uy, p.a, veh); return; }
      ctx.save(); ctx.translate(p.x + ux, p.y + uy); ctx.rotate(p.a);
      const ro = bodyLift(p, veh, veh.cargoM); ctx.translate(ro[0], ro[1]);
      drawCarriedCargo(ctx, state.vehicleKey, veh, state.carrying);
      ctx.restore();
    }
    return;
  }
  ctx.translate(p.x + ux, p.y + uy); ctx.rotate(p.a);
  for (const { id, effect, cfg } of effects) {
    if (effect.layer === "transform") EFFECT_PAINTERS[id]?.transform?.(p, veh, cfg);
  }
  // EL VEHÍCULO TOMA PERSPECTIVA: su silueta, repetida del suelo a su alto (`heightM`) en la tinta
  // de costado, es su carrocería vista de lado; encima va su arte de siempre, corrido por la cámara
  // como el techo de un edificio. Mismo tope y misma cámara que todo lo demás.
  const ro = bodyLift(p, veh);
  paintVehicleSides(ctx, state.vehicleKey, veh, ro);
  ctx.translate(ro[0], ro[1]);
  paintVehicle(ctx, state.vehicleKey, veh);
  if (state.carrying) drawCarriedCargo(ctx, state.vehicleKey, veh, state.carrying);
  ctx.restore();
  // y su chofer, sobre la cubierta levantada (las lanchas no tienen receta de cajas: su casco es su arte)
  if (veh.driver) paintPlayer3d(p.x + ux, p.y + uy, p.a, veh, { body: false, shadow: false });
  // LA CARGA DE UNA LANCHA, CON VOLUMEN: en 3D su arte plano no se ve, y la carga con él
  if (state.carrying && veh.cargo3d && sink3d()) {
    const R = makeRig(ctx, p.x + ux, p.y + uy, p.a, PX_PER_M, state.cam, "cam", V3D.shade, (veh.heightM || 1) + 1.5);
    paintCargo3d(R, state.vehicleKey, veh, veh.w / 2 / PX_PER_M, veh.h / 2 / PX_PER_M, 1, ACTORS.person3d.topM / AVATARS3D.gait.scale.humanM);
    R.flush();
  }
}

/** TU PERSONAJE EN LA FOTO DE LA FUNCIÓN (`nativityShow.js → showGuest`): junto al Niño o frente al año en luces. */
export function drawShowGuest() {
  const at = showGuest(), SK = sink3d(), avatar = at && inMood(dressForVilla(state.player?.avatar, null, true), at.mood);
  if (!at || SK?.ground) return;
  const chair = avatar?.wheelchair?.enabled ? avatar.wheelchair : null;
  if (SK?.avatar && avatar) { modelNow(avatar); personShadow(at.x, at.y); }
  if (at.baseM > FARO_FLOOR * 0.7) keyLight("funcion", at, at.facing, at.baseM, ACTORS.person3d.keyLight.walkK);
  if (SK?.avatar && avatar && SK.avatar(at.owner, avatar, { ...at, seated: !!chair, chair })) return;
  const driver = VEHICLE_REG.driver3d;
  paintPerson3d({ x: at.x, y: at.y, ang: at.facing }, { body: driver.shirt, skin: driver.skin, hair: driver.hair, baseM: at.baseM });
}

const FARO_PLAY = MATERIALS.punta.faro.play;
// El asiento y el pelo (incluido el sombrero) se miden con el mismo modelo
// que usa el chofer. Recupera su altura a pie una vez fuera del techo.
export function cabinHeight(avatar, body, driver, seated) {
  const { tall, hip, seatDrop, crown } = rigOf(body);
  const room = (driver.roofM - driver.seatM) * FREE_K;
  const cap = room * .95 * crown / ((tall - hip + seatDrop) * statureOf(avatar));
  const driving = riderScale(avatar, driver, VEHICLE_REG.driver3d).cellM * crownRows();
  const standing = TUNING.gait.scale.walkTopM;
  return standing + (Math.min(cap, driving) - standing) * seated;
}

/** El foco de quien habla o anda por el mirador de noche, del lado hacia donde está la cámara (`actors.json → person3d.keyLight`). */
function keyLight(key, at, ang, floor, k = 1) {
  const L = ACTORS.person3d.keyLight, night = nightLevel() * k, ppm = W.PX_PER_M;
  if (night > 0.001) emitLight(key, { x: at.x, y: at.y, r: L.rM * ppm, rgb: hexRgb(L.ink), baseM: W.groundZAt(at.x, at.y) + floor + L.aimM, intensity: night, first: true,
    from: { x: at.x + Math.cos(ang) * L.outM * ppm, y: at.y + Math.sin(ang) * L.outM * ppm, heightM: floor + L.heightM, candela: L.candela } });
}

export function drawParkWalk(walk, p, veh) {
  const snap = state.portPrize?.photo;
  if (snap?.pending && snap.actor) walk = { ...walk, actor: snap.actor,
    footHeightM: snap.floor ?? walk.footHeightM, eyeInside: false, gaitState: undefined, smile: true };
  if (walk.host) {
    const host = walk.host, faces = ["happy", "joy"].map((m) => inMood(avatarOf(host, "puerto"), m)), look = faces[walk.greeting && greetMood(host.ph) === "joy" ? 1 : 0];
    if (walk.greeting && sink3d()?.avatar) faces.forEach(modelNow);   // las dos caras listas: al cambiar no parpadea
    paintPerson3d(host, { ...lookOf("walker"), avatar: look, baseM: host.floor, greet: !!walk.greeting });
    // DE NOCHE HABLA ALUMBRADA: a contraluz de la linterna no se le veía la sonrisa
    if (walk.greeting) keyLight("piri", host, host.ang, host.floor || 0);
    if (walk.greeting) return;
  }
  // arriba en el Faro no llega ningún farol
  if (walk.place === "faro" && walk.footHeightM > FARO_FLOOR * 0.7) keyLight("mirador", walk.actor, snap?.pending && snap.actor ? walk.actor.ang : walk.cameraFacing + Math.PI, walk.footHeightM, ACTORS.person3d.keyLight.walkK);
  const seated = walk.progress < 0.2;
  if (!walk.direct) paintPlayer3d(p.x, p.y, p.a, veh, { rider: seated, parkedHelmet: seated ? null : walk });
  const trip = walk.visit?.feria ? walk.visit : null;
  const kart = walk.play?.kind === "kart" ? walk.play.kart : null;
  // desde tu asiento no te ves a vos: la cámara está en tus ojos
  if (seated || (walk.photo && !walk.photo.subject) || (trip?.inside > 0.8 && !trip.drive) || walk.eyeInside) return;
  // El aspecto del caminante puede cambiar al equiparse o al soltar el tambor.
  const gear = state.progress?.holiday?.gear;
  // El farol y el tambor siguen en escena mientras la derecha toma la cuerda.
  const equipment = walkEquipment(walk);
  const playing = walk.bellPull?.reach ? { ...equipment, ...walk.bellPull.reach } : equipment;
  const SK = sink3d(), mood = walk.dance ? "joy" : walk.smile || walk.photo?.subject || walk.visit?.snap ? "happy" : null,
    avatar = inMood(dressForVilla(state.player?.avatar, gear, !carriesDrum(state.progress?.holiday, walk)), mood), chair = avatar?.wheelchair?.enabled ? avatar.wheelchair : null;
  const body = SK?.avatar && avatar && modelNow(avatar);
  // EN SILLA DE RUEDAS NO SE PONE DE PIE: mientras se baja (o se sube), la silla la espera vacía junto al vehículo y
  // la persona pasa sentada del asiento a ella; al llegar, la silla va con ella
  const transfer = chair && ((walk.phase !== "walking" && !walk.approach) || !!trip?.rider);
  if (transfer && SK?.avatar && avatar) {
    const spot = trip ? trip.chairAt ??= { ...walk.actor } : walk.phase === "leaving" ? walk.step : walk.start;
    SK.avatar(walk.chairSpot ??= {}, avatar, { x: spot.x, y: spot.y, facing: walk.facing ?? walk.actor.ang, seated: true, chair, chairOnly: true });
  }
  // en el trampolín, volteado alrededor de la cadera (`game/faroPlay.js → jumpBody`)
  const hop = walk.play?.kind === "jump" && !walk.play.out && walk.play.body, H = hop && Math.abs(hop.lean) > 0.02 ? jumpBody(walk.actor.x, walk.actor.y, walk.actor.ang, hop) : null;
  if (SK?.avatar && avatar) personShadow(walk.actor.x, walk.actor.y, Math.max(0, walk.footHeightM || 0));
  if (SK?.avatar && avatar && SK.avatar(walk, avatar, {
    x: H ? H.x : walk.actor.x, y: H ? H.y : walk.actor.y, facing: walk.actor.ang, baseM: H ? walk.footHeightM - hop.z + H.z : walk.footHeightM, gait: walk.gaitState, basis: H ? H.basis : trip?.basis,
    seated: !!chair && !trip?.rider, rider: walk.visit?.rider || walk.transfer, chair: transfer ? null : chair,
    heightM: walk.cabin ? cabinHeight(avatar, body, veh.driver, walk.cabin) : undefined,
    steps: !chair && walk.phase === "walking" && !walk.lift && !walk.play && walk.actor.steps,
    arms: walk.dance?.clap ? "clap" : walk.dance?.arms || walk.arms, ph: walk.dance?.ph ?? walk.armsPh,
    ...(kart ? { seated: true, chair: null, seatM: FARO_PLAY.karts.seatM, baseAt: [kart.x, kart.y] } : {}),
    reach: kart ? kartGrips(kart) : trip ? trip.reach
      : walk.visit?.reach ? { ...playing, ...walk.visit.reach, hold: walk.visit.reach.L ? null : playing?.hold } : walk.transfer?.reach || playing,
  })) return;
  const driver = VEHICLE_REG.driver3d;
  paintPerson3d(walk.actor, {
    noShadow: !!(SK?.avatar && avatar),
    body: driver.shirt, skin: driver.skin, hair: driver.hair,
    baseM: walk.footHeightM, walk: { stride: walk.stride, gait: walk.gait },
  });
}

/**
 * LA CARGA EN 3D va SOBRE el vehículo: su mismo arte, en una calcomanía horizontal que viaja con el aparejo del
 * jugador (`collector.decal` con la marca "player": se esconde y se achica con él). Su altura es `cargoM`, salvo
 * que una caja de `body3d` la cubra: el toldo del tuktuk y la sombrilla del carrito de helados la tapaban, así que
 * sube a la tapa de lo que tiene encima. Pintada en el lienzo, el suelo de cerca la horneaba donde estaba el carro.
 */
const CARGO_TOP = new WeakMap();
function cargoHeight3d(veh, u, v) {
  let memo = CARGO_TOP.get(veh);
  if (!memo) CARGO_TOP.set(veh, memo = new Map());
  const key = `${Math.round(u)},${Math.round(v)}`;
  if (memo.has(key)) return memo.get(key);
  const hw = veh.w / 2, hh = veh.h / 2;
  let z = veh.cargoM ?? veh.heightM ?? V3D.defaultHeightM;
  for (const b of veh.body3d || []) {
    if (b.wheel || b.tube || !b.size || !b.z) continue;
    const du = Math.abs(u - b.at[0] * hw), dv = Math.abs(v - b.at[1] * hh);
    if (du <= b.size[0] * hw && dv <= b.size[1] * hh) z = Math.max(z, b.z[1]);
  }
  memo.set(key, z);
  return z;
}
/**
 * LA CARGA EN 3D, CON VOLUMEN: el recipiente que el vehículo usa (`effects.json → cargo.<estilo>.size3dM`: la mochila
 * con su vivo verde, la hielera con la franja roja que baja al derretirse, el congelador) y encima el producto que va
 * adentro —el vaso de churchill, la caja de papi-carne, la hoja del vigorón—, armados con el aparejo del vehículo en
 * su lugar (`vehicles.json → cargo3d`: `at` en fracciones, `zM` el piso donde se apoya; `bare` sin recipiente).
 * Era una calcomanía plana encima del vehículo: en 3D se veía como un cuadrito.
 */
function paintCargo3d(R, key, veh, hwM, hhM, zk, sizeK = zk) {
  const C = veh.cargo3d, carrying = state.carrying;
  const { style } = vehicleCargo(key), look = ACTORS.cargo[style] || ACTORS.cargo.bag;
  const melt = Math.max(0, Math.min(1, carrying.melt / (carrying.total || 1)));
  // `zk` sube las alturas con el vehículo; `sizeK` agranda la carga como a la gente (en una lancha, que no se arma
  // en sus proporciones de verdad, es la exageración de la gente del puerto)
  const [L, W, H] = (EFFECTS.cargo[style]?.size3dM || [0.4, 0.34, 0.34]).map((m) => m * sizeK);
  const u = C.at[0] * hwM, v = C.at[1] * hhM, z0 = C.zM * zk;
  let top = z0;
  if (!C.bare) {
    top = z0 + H;
    R.at(top, () => {
      if (style === "cooler") {
        R.box(u, v, z0, z0 + H * 0.84, L, W, look.body);
        R.box(u, v, z0, z0 + H * 0.84 * (1 - 0.5 * melt), L + 0.01, W + 0.01, CARGO_HOT(melt));
        R.box(u, v, z0 + H * 0.84, top, L + 0.02, W + 0.02, look.lid);
      } else if (style === "freezer") {
        R.box(u, v, z0, top - 0.04 * zk, L, W, look.lid);
        R.box(u, v, top - 0.04 * zk, top, L + 0.02, W + 0.02, look.lid);
        R.box(u + L / 2, v, top - 0.12 * zk, top - 0.06 * zk, 0.02 * zk, W * 0.4, look.handle);
        R.box(u, v, z0 + H * 0.3, z0 + H * 0.42, L + 0.006, W + 0.006, CARGO_COLD(melt));
      } else {
        R.box(u, v, z0, top, L, W, look.body);
        R.box(u, v, z0 + H * 0.5, z0 + H * 0.57, L + 0.008, W + 0.008, look.seam);
        R.box(u, v, top - 0.02 * zk, top, L + 0.008, W + 0.008, look.seam);
        for (const s of [-1, 1]) R.box(u, v + s * (W / 2 + 0.003), z0 + H * 0.15, z0 + H * 0.42, L * 0.36, 0.006, look.label);
      }
    });
  }
  // el producto, encima: con el tamaño de leerse desde arriba (`effects.json → cargo3d.productK`)
  const K = (EFFECTS.cargo3d.productK || 1) * sizeK, kind = PRODUCTS[carrying.product]?.cargo || "cup";
  if (kind === "cup") {
    const H2 = [hwM / zk, hhM / zk];
    rigBoxes(R, churchill(H2, u / zk, v / zk, top / zk, K / zk, melt), hwM, hhM, (x) => x, zk);
    return;
  }
  R.at(top + 0.2 * K, () => {
    if (kind === "box") {
      const F = ACTORS.forms.cargoBox;
      R.box(u, v, top, top + 0.1 * K, 0.22 * K, 0.18 * K, F.board);
      R.box(u, v, top, top + 0.02 * K, 0.225 * K, 0.185 * K, F.edge);
      R.box(u, v, top + 0.1 * K, top + 0.106 * K, 0.22 * K, 0.025 * K, F.fold);
      R.box(u, v, top + 0.1 * K, top + 0.106 * K, 0.025 * K, 0.18 * K, F.fold);
    } else {
      const F = ACTORS.forms.cargoLeaf;
      R.box(u, v, top, top + 0.05 * K, 0.2 * K, 0.2 * K, F.leaf, Math.PI / 4);
      R.box(u, v, top + 0.05 * K, top + 0.056 * K, 0.27 * K, 0.02 * K, F.vein);
      R.ball([u, v, top + 0.06 * K], 0.05 * K, F.food, 10);
    }
  });
}
/** El color del deterioro: de frío (azul) a caliente (rojo) según cuánto se derritió. */
const mixHex = (a, b, k) => {
  const A = parseInt(a.slice(1), 16), B = parseInt(b.slice(1), 16), f = (s) => Math.round(((A >> s) & 255) + ((((B >> s) & 255) - ((A >> s) & 255)) * k));
  return `#${[16, 8, 0].map((s) => f(s).toString(16).padStart(2, "0")).join("")}`;
};
const CARGO_HOT = (melt) => mixHex(EFFECTS.cargo3d.melt.band, EFFECTS.cargo3d.melt.warm, melt);
const CARGO_COLD = (melt) => mixHex(EFFECTS.cargo3d.melt.cold, EFFECTS.cargo3d.melt.warm, melt);

function carriedCargo3d(SK, x, y, a, veh) {
  if (!SK.decal) return;
  const { style, mount } = vehicleCargo(state.vehicleKey);
  const container = ACTORS.cargo[style] || ACTORS.cargo.bag;
  const { contents } = (CARGO_PLACERS[container.placement] || CARGO_PLACERS["vehicle-mount"])(mount, veh);
  const S = Math.max(veh.w, veh.h) + 16;
  SK.decal(state, {
    x, y, ang: a, wPx: S, hPx: S, zM: cargoHeight3d(veh, contents.x, contents.y) + 0.03, lit: true, player: true,
    paint: (g) => drawCarriedCargo(g, state.vehicleKey, veh, state.carrying),
  });
}

/** El corrimiento de la tapa de un vehículo de `heightM`, ya en SU marco (girado `p.a`). */
function bodyLift(p, veh, heightM = null) {
  const h = heightM ?? veh.heightM ?? V3D.defaultHeightM;
  const o = parallaxOffset(state.cam, p.x, p.y, h, PX_PER_M);
  const c = Math.cos(-p.a), s = Math.sin(-p.a);
  return [o.dx * c - o.dy * s, o.dx * s + o.dy * c];
}

/** Los costados: la silueta del cuerpo repetida del suelo a la tapa, oscurecida hacia `shade.side`. */
function paintVehicleSides(g, key, veh, ro) {
  const len = Math.hypot(ro[0], ro[1]);
  if (len < 0.3) return;
  const n = Math.min(V3D.maxSteps, Math.ceil(len / V3D.stepPx));
  g.fillStyle = mixColor(veh.color, V3D.shade.side, V3D.shade.darkK);
  for (let k = 0; k < n; k++) {
    g.save(); g.translate(ro[0] * k / n, ro[1] * k / n);
    traceVehicleSilhouette(g, key, veh); g.fill();
    g.restore();
  }
}

/**
 * EL VEHÍCULO DE LA PANTALLA DE SELECCIÓN, EN 3D — el mismo que se maneja. La tarjeta pintaba
 * `paintVehicle`, el arte PLANO de antes de las cajas, así que el selector y la tienda mostraban un
 * carro que ya no existe en el juego. Esto arma el MISMO aparejo que `paintPlayer3d` (cajas de
 * `body3d` y chofer de `driver`), o el costado levantado de una lancha, en el lienzo `g` y con una
 * cámara de mentira al suroeste, para que se vean un costado y la trompa como en una vitrina.
 * Centrado en (0, 0), trompa a +x, en píxeles de mundo: quien llama pone la escala.
 */
function paintVehicleModel(g, key, veh, { lean = MODEL_LEAN } = {}) {
  const ppm = PX_PER_M, d = lean * PARALLAX_CAM_H * ppm;
  const cam = { x: -0.45 * d, y: d };
  if (veh.body3d || (veh.driver && !veh.heightM)) {
    const hwM = veh.w / 2 / ppm, hhM = veh.h / 2 / ppm, topM = (veh.heightM || 1.5) + 1.5;
    const R = makeRig(g, 0, 0, 0, ppm, cam, "cam", V3D.shade, topM);
    if (veh.body3d) rigBoxes(R, displayBody(key, veh, false), hwM, hhM, (spec) => partColor(spec, veh), veh.bodyK || 1);
    if (veh.driver) paintRider(R, veh.driver, VEHICLE_REG.driver3d, (spec) => partColor(spec, veh), hwM, hhM);
    R.flush();
    return;
  }
  // una lancha: su silueta levantada a la borda y su arte encima, como en el agua
  const h = veh.heightM ?? V3D.defaultHeightM, o = parallaxOffset(cam, 0, 0, h, ppm), ro = [o.dx, o.dy];
  paintVehicleSides(g, key, veh, ro);
  g.save(); g.translate(ro[0], ro[1]); paintVehicle(g, key, veh); g.restore();
  if (veh.driver) {
    const R = makeRig(g, 0, 0, 0, ppm, cam, "cam", V3D.shade, h + 1.5);
    paintRider(R, veh.driver, VEHICLE_REG.driver3d, (spec) => partColor(spec, veh), veh.w / 2 / ppm, veh.h / 2 / ppm);
    R.flush();
  }
}
const PARALLAX_CAM_H = EFFECTS.parallax?.cameraHeightM || 60;
const MODEL_LEAN = 1.1;
/** La caja que ocupa `paintVehicleModel` en pantalla (px de mundo, centro en 0,0): la huella más lo
 *  que la tapa —y la cabeza del chofer— se corren hacia el noreste. La tarjeta escala y centra con
 *  esto, o un tuktuk alto se sale por arriba de su tarjeta. */
function vehicleModelBounds(veh, lean = MODEL_LEAN) {
  const H = Math.max(veh.heightM ?? 1.5, veh.driver ? (veh.heightM ?? 0.8) + 1.2 : 0) * PX_PER_M * lean;
  const x0 = -veh.w / 2, x1 = veh.w / 2 + 0.45 * H, y0 = -veh.h / 2 - H, y1 = veh.h / 2;
  return { w: x1 - x0, h: y1 - y0, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 };
}

// Hybrid overlay: Pixi owns the player body/shadow; this draws only the
// carried delivery bag / cooler / freezer state (game-critical UI, not bodywork).
function drawPlayerCarrying(p, veh) {
  if (!state.carrying) return;
  const lift = (state.elev || 0) * 7;
  ctx.save();
  { const [ux, uy] = screenUp(lift); ctx.translate(p.x + ux, p.y + uy); } ctx.rotate(p.a);
  { const ro = bodyLift(p, veh, veh.cargoM); ctx.translate(ro[0], ro[1]); }
  drawCarriedCargo(ctx, state.vehicleKey, veh, state.carrying);
  ctx.restore();
}

export {
  drawAnimal, drawArcadeCoin, drawBeachBall, drawMatch, drawBoat, drawCar, drawFisher, drawPed, drawSchool, drawPlayer, drawPlayerCarrying, drawSwimmer, drawTargetCustomer, drawTrain, drawTurnWind, drawVendor, paintHull, paintVehicle, paintVehicleModel, vehicleModelBounds };
