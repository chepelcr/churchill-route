// Per-frame simulation: driving physics, surface handling, collisions
// (cuadras, buildings, barriers, traffic, pedestrians), delivery proximity,
// melt, camera follow, and entity advancement.
import { closureReach, closureX } from "../domain/closures.js";
import { deckRise } from "../domain/feriaDeck.js";
import { WORLD2D as W } from "../world2d/index.js";
import { tunnelAt, tunnelDriveAt, tunnelFloor, tunnelGradeAlong, tunnelHalfWidth, tunnelMouthAt } from "./municipalTunnel.js";
import { GAME_MODE, GEOMETRY_KIND, SURFACE_ROLE, VEHICLE_MEDIUM } from "../domain/vocabulary.generated.js";
import { state, traffic, pedestrians, gulls, boats, trains, schools, gullFlocks, pushFloat, animals } from "./state.js";
import { advanceParade, advanceVisitors, standGuests, musicLevel, paradeBodies } from "./villa.js";
import { pealHush, showCamera, showOwnsFrame, updateNativityShow } from "./nativityShow.js";
import { attractionContact } from "./attractionContact.js";
import { ambientBooms, beachSound } from "./newYear.js";
import { stageSound } from "./djSound.js";
import { standingNear } from "../domain/feriaPosts.js";
import { feriaSounds, isleSounds } from "./feriaSound.js";
import { isleLevel } from "./isleWalk.js";
import { hitsCoastRail } from "./coastRails.js";
import { PARK_DESTINATION, maintainParkOffer, updateParkWalk, parkWalkFloor, parkFooting, feriaFooting } from "./parkWalk.js";
import { isTimed } from "./timers.js";
import { SURFACE, SURFACE_MUL } from "./surfaces.js";
import { HULL, hullBankAssist, hullFriction, hullGlance, hullLean, hullPivot, hullTopMul, hullTurn } from "./boat.js";
import { input, readInput, pollGamepad, applyTouch } from "./input.js";
import { advanceStroller, strollFree } from "./strollers.js";
import { keepApart } from "./crowd.js";
import { makeWay, takeBack } from "./makeWay.js";
import { advanceMatches, inTribune, maintainPenaltyOffer } from "./matches.js";
import { onIsle } from "./feriaRides.js";
import { updateAnimals, maintainStreaming, setSpawnCamera, advanceOnSurface, advancePed, advancePromenade, advanceSignals, streetSignals, advanceFieldPed, advanceSwimmer, advanceBeachGames, advanceBeachPlayer, advanceCarOnRoad, advanceEditorRoute, advanceTrain, advanceSchool, flockSpot, petFree } from "./spawns.js";
import { advanceBus, advancePassenger, maintainBusStops } from "./buses.js";
import { ageMissionTip, keepsMission, maintainMissionOffer } from "./missions.js";
import { nearestKiosk, pickCustomer, pickUpOrder, deliverOrder, dropOrder, spoilRate } from "./delivery.js";
import { sfx } from "./audio.js";
import { t } from "../i18n/index.js";
import { tutorialAllowsPickup, tutorialTick } from "./tutorial.js";
import { economy, COINS_PER_PICKUP } from "./economy.js";
import ACTORS from "../assets/actors.json" with { type: "json" };
import { advanceFeriaLife, fairFree, fairRole } from "./feriaLife.js";
import SIM from "../content/simulation.json" with { type: "json" };
import { tuning } from "./tuning.js";
import { dockAt } from "./ferryDock.js";
import { advanceFerries, carry, deckAt, ferries, muelleAt, routePoint } from "./ferries.js";
import { advanceCrossing, advanceEstero, boostReady, catchFish, crossingState, spendBoost } from "./crossing.js";
import { updateDayCycle , wetGrip } from "./daynight.js";
import { tornadoPull, updateTornado } from "./tornado.js";
import { updateTide } from "./tides.js";
import { updateEditorTriggers } from "./editorGameplay.js";
import { collideGates, updateGates } from "./gates.js";
import { activeEditorBoost, tickEditorBoosts } from "./editorContent.js";
import { nearestEdgePoint, pointInPoly } from "../domain/geometry.js";
import { advanceFlock, advanceLoner, advanceRaid, newRaid, raidPlan } from "./gulls.js";
import { diskContact, gridContact, roadEdges, tankCollider, vehicleFootprint } from "./vehicleContact.js";
import { seasonSolids } from "../content/seasons.js";

//: TECHO DE SUB-PASOS POR CUADRO. El sub-paso está para que un cuadro lento no
//: deje al carro atravesar una pared (ver el lazo de integración), pero un
//: cuadro CATASTRÓFICO —una pestaña que vuelve de segundo plano con un `dt` de
//: varios segundos— no puede convertirse en cientos de pruebas de colisión.
//: Ocho cubren 40 px de avance en la calle, muy por encima de cualquier cuadro que
//: siga siendo jugable; más allá de eso el sub-paso deja de ser exacto, que es
//: preferible a que se congele.
const SUBSTEP_MAX = 8;
const park = W.CENTRO?.places.find(place => place.id === PARK_DESTINATION);
const edgesAt = roadEdges(W, park);
const tankContact = tankCollider(park);

// surface classes pedestrians walk on (aceras only — never the road)
const PED_CLS = [SURFACE.ACERA]; // fallback for free (stadium) peds; rail peds cross via advancePed

//: parqueado, no de paso. Cruzar el estero no puede pasarle a alguien que iba
//: pasando por el muelle a toda.
const PASSAGE_SPEED = 40;

/**
 * LA PUERTA DEL MUELLE — se pregunta al ENTRAR, no mientras se está.
 *
 * La diferencia importa y es la regla que pidió el diseño: al cruzar se sale
 * parado ENCIMA del muelle del otro lado, así que una prueba de «¿estoy en un
 * muelle?» volvería a preguntar en el cuadro siguiente, para siempre. Se
 * compara contra el muelle del cuadro anterior, de modo que la oferta es un
 * FLANCO: hay que salirse y volver a entrar. Lo mismo vale para el «ahorita
 * no», que así no necesita su propia bandera.
 *
 * El sim sólo LEVANTA la oferta; contestarla es de la UI, porque el sim no
 * sabe qué es una pantalla.
 */
function maintainPassageOffer(p) {
  const here = muelleAt(p.x, p.y);
  const was = state.passageMuelle;
  state.passageMuelle = here < 0 ? null : here;
  if (here < 0) { state.passageOffer = null; return; }
  if (was !== null) return;                      // ya estaba aquí: no es un flanco
  if (p.speed > PASSAGE_SPEED) return;           // iba pasando, no parqueando
  state.passageOffer = here;
}

// ----- Polygon collision helpers ------------------------------------------
// Push the player out of a building polygon; returns true on hit.
function collideBuilding(p, b) {
  const inside = pointInPoly(p.x, p.y, b.pts);
  const q = nearestEdgePoint(p.x, p.y, b.pts);
  if (!inside && q.d >= 9) return false;
  let nx, ny;
  if (q.d > 0.0001) {
    nx = (p.x - q.x) / q.d; ny = (p.y - q.y) / q.d;
    if (inside) { nx = -nx; ny = -ny; } // outward through the boundary point
  } else { nx = 0; ny = -1; }
  p.x = q.x + nx * 9; p.y = q.y + ny * 9;
  const vn = p.vx * nx + p.vy * ny;
  if (vn < 0) { p.vx -= vn * 0.95 * nx; p.vy -= vn * 0.95 * ny; } // absorb normal comp (gentle)
  return true;
}

const CAR_PAD_PX = 9;   // medio carro: lo que el centro del jugador se queda afuera del borde

// SALIR REBOTADO de algo que no se estampa —un juego de la feria, el árbol de la temporada—: al borde del
// choque, devolviendo la componente normal como un bumper, y con su costo si se lleva un pedido.
function bounceOff(p, hit, AT) {
  const { nx, ny } = hit;
  p.x = hit.x;
  p.y = hit.y;
  const vn = p.vx * nx + p.vy * ny;
  if (vn < 0) {
    p.vx -= vn * (1 + AT.restitution) * nx;
    p.vy -= vn * (1 + AT.restitution) * ny;
  } else {
    p.vx += nx * AT.minPush;                 // entró casi sin normal: sacalo
    p.vy += ny * AT.minPush;
  }
  state.cam.shake = Math.max(state.cam.shake, AT.shake);
  sfx.play("bump");
  // CHOCAR CON LA FERIA CUESTA, o estorbar no significa nada.
  if (state.carrying) {
    state.carrying.melt = Math.min(state.carrying.total,
      state.carrying.melt + state.carrying.total * AT.meltPenalty);
  }
}

export function update(dt, frameTime) {
  if (state.paused || state.over) return;
  tickEditorBoosts(dt, state);
  state.villaClock = (state.villaClock || 0) + dt;
  updateNativityShow(dt); ageMissionTip(dt);
  if (showOwnsFrame()) {
    // LA FUNCIÓN DEL NACIMIENTO tiene la cámara: la partida espera donde quedó y el puerto sigue vivo alrededor
    // con el telón bajando, la música de la villa se va con él
    sfx.beachParty(null);
    sfx.villaRadio(state.nativityShow.phase === "out" ? musicLevel(state.parkWalk?.actor || state.p, !state.parkWalk) * (1 - pealHush()) : 0); sfx.radioStop(); sfx.dj(0);
    sfx.engine(0, false, state.vehicleKey); sfx.drift(0); sfx.iceCream(false);
    const at = showCamera();
    state.cam.x = at.x; state.cam.y = at.y;
    W.update(at.x, at.y);
    setSpawnCamera(at.x, at.y);
    maintainStreaming(); advanceEntities(dt, false);
    return;
  }
  // mientras el lugar carga detrás de la pantalla, callado (`state.arriving`); la música entra al empezar a bajar
  const level = state.arriving ? 0 : musicLevel(state.parkWalk?.actor || state.p, !state.parkWalk) * (1 - pealHush());
  // la villa dice en qué TIEMPO va su canción (`sfx.villaRadio`); callada, el desfile marcha a su propio reloj
  const beat = sfx.villaRadio(level);
  advanceParade(dt, beat, parkFooting);
  readInput(); pollGamepad();
  if (state.parkWalk) {
    const walk = state.parkWalk;
    const actor = updateParkWalk(dt);
    // el set del DJ, desde donde está parado quien camina; la radio es del vehículo
    const aboard = walk.visit?.feria && walk.visit.stage !== "walk" ? walk.visit.id : null;
    if (!state.arriving) {
      // en la isla el set se apaga y suenan sus parlantes: el mar, el bosque, la caverna
      const yaw = walk.visit?.shown?.yaw ?? walk.cameraFacing, heard = stageSound(actor, yaw), set = heard.level * isleSounds({ x: actor.x, y: actor.y, isleZ: walk.isleZ }, dt, aboard);
      const room = feriaSounds({ x: actor.x, y: actor.y, yaw,
        up: walk.isleZ != null ? walk.isleZ - isleLevel() : walk.footHeightM || 0 }, dt, aboard, frameTime);
      sfx.dj(set, room, heard);
      const beach = beachSound(actor, walk.cameraFacing);
      sfx.beachParty(beach);
      ambientBooms(walk.place);
      if (level || set || beach) sfx.radioStop();
    }
    // a pie también pasa el tornado: se ve desde abajo en 3D (`three/storm3d.js`)
    updateDayCycle(dt); updateTide(dt); updateTornado(dt); advanceFerries(dt, null);
    // La vista al volante mira unos metros por delante del asiento. Conservar ese extremo
    // del recorrido de parkWalkPose al bajar y al subir, incluso el cuadro en que termina.
    const target = walk.phase === "walking" ? actor : walk.driveView;
    state.cam.x = target.x; state.cam.y = target.y;
    W.update(actor.x, actor.y);
    setSpawnCamera(actor.x, actor.y);
    maintainStreaming(); maintainBusStops(actor.x, actor.y, dt);
    advanceEntities(dt, false);
    const kart = walk.play?.kind === "kart" && walk.play.kart;
    sfx.engine(kart ? 0.12 + Math.abs(kart.v) / 12 : 0, false, kart ? "scooter" : state.vehicleKey);
    sfx.drift(0);
    sfx.iceCream(false);
    return;
  }
  const stick = applyTouch(state.cam, state.p, state.veh);

  const p = state.p; const veh = state.veh;
  // FERRIES first, before anything reads the ground. The deck is the only
  // moving surface in the game, so the player has to be carried by it BEFORE
  // the collider runs — otherwise the solver spends the frame pushing them out
  // of the sea the ferry just sailed them into.
  const aboard = deckAt(p.x, p.y);
  // THE TWO GULF FERRIES ARE UNTOUCHED. Park on the Paquera or Playa Naranjo
  // deck, wait, and she still sails you out and home with the car on board —
  // that Easter egg is the reason `deckAt`/`carry` exist and none of the race
  // below has anything to do with it.
  const cross = crossingState();
  advanceFerries(dt, aboard);
  if (aboard) carry(aboard, p);
  // THE TRAVESÍA IS NO LONGER A RIDE ON A DECK. You sail it yourself, in a
  // water-medium vehicle, so the crossing is armed by BEING A BOAT IN THE
  // ESTERO rather than by standing on a hull that is under way. `modes.js`
  // starts it for the crossing stage; in Recorrer, swapping to a lancha at the
  // muelle is what arms it (see `takeTheLancha`).
  state.aboard = aboard ? aboard.id : null;
  // AT SEA. The melt and the surf both key off this, and both are declared up
  // here so neither reads it before it exists (it used to be defined 60 lines
  // below the melt that consumed it). Two ways to be at sea now: riding a gulf
  // ferry under way, or sailing the estero yourself.
  const crossing = (!!aboard && aboard.phase !== "docked") || cross.active;
  // Cast-off / arrival are the only moments the ride has, and without a word
  // for them a ferry leaving under you reads as a bug rather than as the
  // Easter egg firing. The flags are one-shot, cleared as they are consumed.
  for (const f of [aboard]) {
    if (!f) continue;
    if (f.justSailed) { f.justSailed = false; pushFloat(p.x, p.y, 50, "⛴️ " + f.name.toUpperCase(), "#9fd7ef"); }
    if (f.justHome) { f.justHome = false; pushFloat(p.x, p.y, 50, "⚓ PUNTARENAS", "#9fd7ef"); }
  }
  updateDayCycle(dt);          // the sky, when the mode asked for a clock
  updateTide(dt);              // …and the water under it, always
  updateTornado(dt);           // …y el tornado, que sólo existe en las bravas
  const afloat = veh.medium === VEHICLE_MEDIUM.WATER;
  const tunnelHere = afloat ? null : tunnelDriveAt(p.x, p.y);
  const inTunnel = !afloat && (tunnelMouthAt(p.x, p.y) || (state.inMunicipalTunnel && !!tunnelHere));
  const surf = inTunnel ? SURFACE.ROAD : W.surfaceAt(p.x, p.y);
  const onRoad = surf === SURFACE.ROAD || surf === SURFACE.BRIDGE; // road or bridge deck
  const onSand = surf === SURFACE.BEACH;
  const inWater = surf === SURFACE.WATER;
  // A BOAT'S GOOD SURFACE IS THE ONE A CAR DROWNS IN. The water multiplier
  // stays exactly what it is — it describes a CAR in the sea, and a car can
  // still end up there off a deck — but for a hull the estero is the road.
  const surfaceMul = inTunnel ? 0.55
    : aboard ? 1.0                                     // steel deck
    : afloat ? (surf === SURFACE.WATER ? 1.0 : 0.5)     // aground: she barely moves
    : SURFACE_MUL[surf] !== undefined ? SURFACE_MUL[surf] : 0.78;
  // EL ASFALTO MOJADO, y era casi mentira: `state.weather === "storm" ? 0.92 : 1`
  // — un interruptor sobre el NOMBRE del clima, a 0.92 (que no se siente), y que
  // se apagaba en el mismo cuadro en que escampaba. Ahora sale del CHARCO: entra
  // con la rampa de la tormenta, es 0.82 (resbaloso de sentir, no de perder el
  // carro) y se va secando después, así que la calle sigue traicionera un rato
  // con el cielo ya abierto.
  const wetMul = wetGrip();
  // i-frames after a traffic hit so one collision can't roll the churchill
  // drop every frame of contact
  state.hitT = Math.max(0, (state.hitT || 0) - dt);

  // La carrocería se mide en la pose del mapa, incluso al girar parado.
  // El casco conserva sus dos círculos para deslizarse por el manglar.
  const CELL = (W.META && W.META.cell) || 4;
  // A point ON a ferry deck is never a wall, whatever the raster says under it
  // — and the water one pixel outside the deck still is, which is what gives
  // the rails for free instead of needing a fence of their own.
  // UNCONDITIONAL, not `aboard && …`: gating it on already being aboard is a
  // chicken-and-egg, since the ramp you board across is itself deck.
  const isWall = (x, y, detail = false) => {
    if (inTunnel) {
      const t = tunnelAt(x, y);
      if (t && t.distance <= tunnelHalfWidth) return false;
      if (t?.grade > 0.85) return true;
    }
    if (deckAt(x, y) || dockAt(x, y)?.t !== undefined) return false;
    if (W.driveUnderAt(x, y)) return false;
    // LA ARENA ES PARED PARA UN CARRO (2026-11-14). Fue manejable un tiempo —el
    // build la cuenta en `DRIVABLE` y SURFACE_MUL[BEACH] le da una velocidad—,
    // pero la playa es de la gente: el frente nuevo de La Punta y el Paseo la
    // dibuja entre el malecón y el mar, y meterle el carro la convertía en otra
    // calle. Lo que tiene que alcanzarse sigue alcanzable: las entregas caen
    // en asfalto o muelle (`reachablePointNear`), los kioscos se sirven desde
    // su calle auxiliar y las bajadas y el Muelle del Faro son ROAD/BRIDGE.
    // El build todavía la cuenta en DRIVABLE para su compuerta de alcance; eso
    // sólo la hace más permisiva, nunca deja una entrega sin calle.
    if (!afloat && inTribune(x, y)) return true;
    const c = W.surfaceAt(x, y);
    // A BOAT'S WORLD IS THE INVERSE OF A CAR'S. Water is the only ground she
    // has, and everything else is a wall — including the muelle deck (BRIDGE),
    // because a pier is something a hull goes AROUND, not a ramp she climbs.
    // Inverting the test rather than listing water's complement is deliberate:
    // the surface classes are append-only, so a class added later is a wall to
    // a boat by default, which is the safe direction to be wrong in.
    if (afloat) return c !== SURFACE.WATER;
    if (detail && !inTunnel && !aboard) {
      const edge = edgesAt(x, y, c);
      if (edge !== null) return edge;
    }
    // …and the MALECÓN is a wall to a car, like the acera. It was drivable
    // at 0.55 — "you crawl among people" — which was an attempt to say "this is
    // not really for you" in the only vocabulary the surface table had. The
    // honest version is that a promenade is somewhere people walk. The two
    // Paseo kiosks standing on it are served from their nearby-street spawn,
    // the bajadas onto the sand are stamped ROAD, and the campo ferial is a
    // BRIDGE deck, so nothing that has to be reachable went with it.
    return c === SURFACE.LAND || c === SURFACE.ACERA || c === SURFACE.WATER ||
           c === SURFACE.MALECON || c === SURFACE.BEACH;
  };
  const br = veh.h * 0.5 * HULL.probeF + 1.5;
  const bo = Math.max(0, veh.w * 0.5 * HULL.probeF - br);
  // `core`: con el cuerpo corto (`vehicleContact.js`), el que choca mientras se da la vuelta en una calle angosta
  const contactAt = (x, y, ang = p.a, core = p.tight) => {
    if (!afloat) {
      const shape = vehicleFootprint(state.vehicleKey, veh, ang, W.PX_PER_M, core);
      const ground = gridContact(shape, x, y, CELL, (cx, cy) => isWall(cx, cy, true));
      const tank = tankContact(shape, x, y);
      return tank && (!ground || tank.depth > ground.depth) ? tank : ground;
    }
    const ca = Math.cos(ang), sa = Math.sin(ang);
    let best = null;
    for (let e = -1; e <= 1; e += 2) {
      const cx = x + ca * bo * e, cy = y + sa * bo * e;
      const c0 = Math.floor((cx - br) / CELL), c1 = Math.floor((cx + br) / CELL);
      const r0 = Math.floor((cy - br) / CELL), r1 = Math.floor((cy + br) / CELL);
      for (let r = r0; r <= r1; r++) {
        for (let c = c0; c <= c1; c++) {
          const ax0 = c * CELL, ay0 = r * CELL;
          if (!isWall(ax0 + CELL * 0.5, ay0 + CELL * 0.5)) continue;
          const qx = Math.min(Math.max(cx, ax0), ax0 + CELL);
          const qy = Math.min(Math.max(cy, ay0), ay0 + CELL);
          let dx = cx - qx, dy = cy - qy;
          let d = Math.hypot(dx, dy);
          if (d >= br) continue;
          if (d < 1e-6) {
            // centre buried in the cell: leave by the shallowest face
            const l = cx - ax0, rt = ax0 + CELL - cx, tp = cy - ay0, bt = ay0 + CELL - cy;
            const mn = Math.min(l, rt, tp, bt);
            dx = mn === l ? -1 : mn === rt ? 1 : 0;
            dy = mn === tp ? -1 : mn === bt ? 1 : 0;
            d = 1;
          }
          const depth = br - d;
          if (!best || depth > best.depth) best = { depth, nx: dx / d, ny: dy / d };
        }
      }
      if (bo === 0) break;                    // one bubble covers a stubby body
    }
    return best;
  };
  const blockedAt = (x, y, ang = p.a) => contactAt(x, y, ang) !== null;

  // turning — during a touch snap window (finger re-placed) the low-speed
  // floor rises so the car pivots instead of trailer-arcing; the held-finger
  // curve is untouched, and both meet at the same top-speed rate (1.3).
  input.snapT = Math.max(0, input.snapT - dt);
  const turning = input.right - input.left;
  const spdFac = Math.min(1, Math.abs(p.speed) / (veh.top * tuning.speed));
  // THROTTLE AND BOOST ARE READ HERE, not at the thrust below, because a hull's
  // turn rate depends on them: an outboard pushes water past the rudder the
  // moment you open it. For a car nothing changed — the same two values, a few
  // lines earlier.
  // …and in a crossing the turbo runs on IMPULSO, which you earn by brushing
  // things, taking gates and jumping a yate's wake. Everywhere else it is the
  // ordinary turbo and `boostReady()` answers true.
  const boosting = (input.boost && boostReady())
    || (state.headstartT || 0) > 0 || Boolean(activeEditorBoost(state, "turbo"));
  if (boosting && input.boost) spendBoost(dt);
  // ONE THROTTLE FOR BOTH MEDIA. A hull used to get an idle floor here, which
  // meant she made way with the controls untouched — see `boat.js`.
  const throttle = input.up - input.down * 0.6;
  let turnRate;
  if (afloat) {
    // See `boat.js` for why this is a curve and not a suppression, and for the
    // no-speed/no-turn deadlock the old `pivot = 0` + `0.25 + 0.75*spdFac` made.
    turnRate = veh.turn * hullTurn(spdFac, throttle, boosting, input.brake);
    // …AND SHE PIVOTS TOO. This term used to be the car's alone, on the grounds
    // that a hull with no way on has no steerage — which is true of a boat and
    // false of a game: it left "point her, then go" impossible on water, and the
    // hole was plugged with idle thrust that drove her without being asked. Pay
    // for the pointing directly instead.
    turnRate += veh.turn * hullPivot(p.speed);
  } else {
    turnRate = veh.turn * (input.snapT > 0 ? 0.75 + spdFac * 0.55 : 0.4 + spdFac * 0.9);
    // Pivot-in-place: when nearly stopped, spin fast toward the steer target so
    // a tap turns the car ON ITS OWN AXIS immediately, then it drives off facing
    // the finger (instead of arcing forward to turn). Fades out by ~60px/s.
    turnRate += veh.turn * 1.5 * Math.max(0, 1 - Math.abs(p.speed) / 60);
    // Al apuntar en sentido contrario gira sobre el sitio, incluso si el
    // pulgar cruzó el centro sin levantarse. Conserva la maniobra junto al bordillo.
    if (stick) turnRate = Math.max(turnRate, veh.turn * (1.5 + 1.5 * (1 - stick.forward)));
  }
  const prevA = p.a;
  // The brake's turn bonus is the car's handbrake. A hull gets hers inside
  // `hullTurn` (`driftTurn`), where it belongs with the grip cut it goes with.
  p.a += turning * turnRate * dt * (!afloat && input.brake ? 1.35 : 1);
  // angular velocity (rad/s) this frame — the renderer draws wind swirls around
  // the car when it whips around, scaled by this
  p.av = dt > 0 ? (p.a - prevA) / dt : 0;
  if (afloat) hullLean(p, turning, spdFac, dt);   // heel — renderer only
  // A clear spot the car may be nudged to: its box must be unblocked AND its
  // CENTER must be on a DRIVABLE street (class 3 road / 5 bridge). Requiring
  // drivable-center is what makes unstick nudges safe — they can never place
  // the car in a cuadra/acera/beach (that was the "entering cuadras" bug).
  // For a boat the same rule reads the other way round: the only safe centre is
  // open water. Leaving the street test in place gave a hull NO legal nudge
  // anywhere in the estero, so the shimmy below never fired and she locked
  // against the mangrove exactly like the dead end this guard exists to avoid.
  const clearSpot = (x, y) => {
    if (deckAt(x, y) || dockAt(x, y)?.t !== undefined) return !blockedAt(x, y);
    const c = W.surfaceAt(x, y);
    if (afloat) return c === SURFACE.WATER && !blockedAt(x, y);
    // …Y PARA UN CARRO, TODO LO QUE NO ES PARED. Pedía asfalto o puente, y el piso gris de los parques
    // (`boulevard`), el barro y el lastre se manejan igual: dentro del Parque Mora y Cañas el carro no
    // tenía ningún empujoncito legal y, al trabarse en la boca diagonal, no podía girar.
    return !isWall(x, y) && !blockedAt(x, y);
  };

  // Turning must never sweep the body INTO a wall (that penetration was the
  // pass-through bug). But a flat veto deadlocks narrow streets: with walls
  // on both sides every rotation penetrates, and touch has no reverse — the
  // car locks facing a dead end. So first try a SMALL shimmy onto a drivable
  // spot that gives the rotation room; only veto the turn if none exists.
  const turnHit = p.a !== prevA && contactAt(p.x, p.y);
  if (turnHit && !blockedAt(p.x, p.y, prevA)) {
    // Al girar junto al cordón, corregir sólo lo que sobresalió.
    const tx = p.x + turnHit.nx * (turnHit.depth + 0.01), ty = p.y + turnHit.ny * (turnHit.depth + 0.01);
    let ok = !afloat && turnHit.depth < 8 && clearSpot(tx, ty);
    if (ok) { p.x = tx; p.y = ty; }
    for (let rr = 2; rr <= 8 && !ok; rr += 2) {
      for (let k = 0; k < 8; k++) {
        const aa = (k / 8) * Math.PI * 2;
        const nx = p.x + Math.cos(aa) * rr, ny = p.y + Math.sin(aa) * rr;
        if (clearSpot(nx, ny)) { p.x = nx; p.y = ny; ok = true; break; }
      }
    }
    // DAR LA VUELTA DONDE EL CARRO NO CABE ATRAVESADO. El pickup y el jeep son más largos que una calle auxiliar, así
    // que ningún empujoncito alcanza y el veto los dejaba pegados mirando la pared. Mientras gira, choca sólo su cuerpo
    // corto —la trompa y la cola pasan un poco sobre la acera, como quien maniobra— y al caber entero vuelve a chocar
    // entero (`p.tight`, abajo)
    if (!ok && !afloat && !contactAt(p.x, p.y, p.a, true)) ok = p.tight = true;
    if (!ok) p.a = prevA;
  }
  // ATRAVESADO EN LA CALLE: lo que sobresale no avanza más sobre la acera (se le quita la velocidad hacia allá, después
  // de acelerar) y, apenas el carro cabe entero, se acaba la maniobra
  if (afloat) p.tight = false;
  const over = p.tight ? contactAt(p.x, p.y, p.a, false) : null;
  if (p.tight && !over) p.tight = false;

  // WALL CONTACT from the previous frame (the collision response below records
  // the kerb's normal). Sliding along a wall was still ending in a dead stop:
  // the wall removes the into-wall velocity, which leaves the car moving
  // SIDEWAYS relative to a heading that still points at the kerb — and grip
  // then eats exactly that, every frame. So while in contact, thrust is
  // redirected ALONG the kerb and grip is relaxed: you keep driving down the
  // acera like you keep driving down the muelle, instead of stopping dead.
  p.wallT = Math.max(0, (p.wallT || 0) - dt);
  const onWall = p.wallT > 0;

  // acceleration (headstart consumable = free turbo for its first seconds).
  // `boosting` and `throttle` were read up at the turning block — see there.
  let ax = Math.cos(p.a), ay = Math.sin(p.a);
  if (onWall) {
    const an = ax * p.wallNX + ay * p.wallNY;   // wallN points AWAY from the wall
    if (an < 0) { ax -= an * p.wallNX; ay -= an * p.wallNY; }
  }
  // SUBIR CUESTA. `state.grade` es dz/ds firmado en la dirección del vehículo,
  // así que un mismo cerro frena de subida y suelta de bajada con el mismo
  // número y sin una rama. Los topes están porque el campo es interpolado cada
  // 32 m y un artefacto local no puede dejar el carro clavado ni dispararlo.
  const gcfg = SIM.grade;
  const gAccel = Math.max(gcfg.accelMin, Math.min(gcfg.accelMax,
    1 + state.grade * gcfg.accelPerGrade));
  p.vx += ax * veh.accel * tuning.speed * throttle * gAccel * dt;
  p.vy += ay * veh.accel * tuning.speed * throttle * gAccel * dt;
  if (boosting) { p.vx *= 1 + 0.7 * dt; p.vy *= 1 + 0.7 * dt; }

  // grip (kill lateral)
  const heading = { x: Math.cos(p.a), y: Math.sin(p.a) };
  const fwd = p.vx * heading.x + p.vy * heading.y;
  const side = -p.vx * heading.y + p.vy * heading.x;
  const gripBoost = activeEditorBoost(state, "grip-multiplier")?.value || 1;
  // SAND FIGHTS BACK. It is slow through SURFACE_MUL, but a beach that only
  // capped the top speed would drive like a narrow road: the loose surface is
  // what makes it a shortcut you take on purpose rather than by accident.
  // A HULL LETS GO HARDER AND HOLDS ON LONGER. The brake is her drift verb, so
  // it cuts grip past what a handbrake does; and the car's 0.15 wall relax is
  // tuned for a kerb you can see, which makes a boat skate along a ragged
  // mangrove edge instead of running down it.
  // EL TORNADO ES UNA CORRIENTE, igual que el remolino del estero: no choca, tira
  // — y le tuerce la trompa además de moverla, que es lo que lo hace sentir
  // viento y no muro. Se aplica acá, con el resto de las fuerzas, en vez de
  // escribir en `p` desde su propio módulo.
  const twist = tornadoPull(p);
  if (twist) {
    p.vx += twist.ax * dt;
    p.vy += twist.ay * dt;
    p.a += twist.spin * dt;
  }
  const grip = veh.grip * gripBoost * (input.brake ? (afloat ? HULL.driftGrip : 0.55) : 1) * wetMul
    * (onWall ? (afloat ? HULL.wallGrip : 0.15) : 1) * (onSand ? 0.62 : 1);
  const kept = side * (1 - Math.min(1, grip * dt * 6));
  p.vx = heading.x * fwd - heading.y * kept;
  p.vy = heading.y * fwd + heading.x * kept;
  p.drift = Math.abs(side) > 60 ? Math.min(1, p.drift + dt * 3) : Math.max(0, p.drift - dt * 2);

  // rolling friction
  // `drag` is why a boat coasts. Friction is DIVIDED by the surface multiplier,
  // and on open water at mul 1.0 a car's rolling friction stops a hull dead in
  // her own length — which reads as driving through treacle, not as sailing.
  // …and once she is up on the plane there is less of her in the water, which
  // is what turns "hold the throttle" from an instruction into a reward.
  const fric = afloat ? hullFriction(Boolean(input.up || input.down), spdFac)
    : (input.up || input.down) ? 0.4 : 1.8;
  const sp2 = Math.hypot(p.vx, p.vy);
  if (sp2 > 0.1) {
    const k = Math.max(0, sp2 - fric * (veh.drag || 1) * (1 / surfaceMul) * dt * 60) / sp2;
    p.vx *= k; p.vy *= k;
  }
  // Brake / stop button: an EXAGGERATED, snappy stop (arcade handbrake) — bleed
  // the velocity hard so a tap kills momentum near-instantly instead of a slow
  // coast, and clamp to a dead stop once slow.
  // A BOAT STILL HAS NO TYRES — astern thrust bleeds way rather than killing it,
  // which is why the decay is 3.2 against a car's 16. But she DOES come to a
  // stop at the end of it: the dead-stop clamp used to be the car's alone, and a
  // hull that could never quite stop is a hull that is always drifting somewhere
  // you did not steer.
  if (input.brake) {
    // los frenos del taller (`economy.json → parts.lines.frenos`) muerden más
    const decay = Math.max(0, 1 - (afloat ? 3.2 : 16) * (veh.brake || 1) * dt);
    p.vx *= decay; p.vy *= decay;
    if (Math.hypot(p.vx, p.vy) < 12) { p.vx = 0; p.vy = 0; }
  }
  // turbotank upgrade raises the boost speed cap (1.35 stock → up to 1.55)
  const speedBoost = activeEditorBoost(state, "speed-multiplier")?.value || 1;
  // Y EL TECHO TAMBIÉN PAGA LA CUESTA, no sólo la aceleración. Con sólo lo
  // segundo una subida larga se acaba corriendo igual de rápido, nada más que
  // tardando en llegar ahí — y una cuesta que no se nota al final no es una
  // cuesta. Un casco no: en el agua no hay pendiente que subir.
  const gTop = afloat ? 1 : Math.max(SIM.grade.topMin, Math.min(SIM.grade.topMax,
    1 + state.grade * SIM.grade.topPerGrade));
  const top = veh.top * speedBoost * tuning.speed * surfaceMul * gTop
    * (boosting ? economy.upgradeEffect("turbotank") : 1) * wetMul
    * (afloat ? hullTopMul(spdFac) : 1);
  const sp3 = Math.hypot(p.vx, p.vy);
  // A media palanca se puede sostener un paso lento. Al recoger el pulgar o
  // dar media vuelta se pierde velocidad progresivamente, sin invertir la marcha.
  const limit = stick && !afloat
    ? Math.min(top, Math.max(top * stick.power * stick.forward, p.speed - veh.accel * 3 * dt))
    : top;
  if (sp3 > limit) { p.vx *= limit / sp3; p.vy *= limit / sp3; }
  if (over) {
    const into = p.vx * over.nx + p.vy * over.ny;
    if (into < 0) { p.vx -= into * over.nx; p.vy -= into * over.ny; }
    // …y sin girar, el carro se acomoda solo hacia la calle
    if (!turning) {
      const step = Math.min(over.depth, 40 * dt), sx = p.x + over.nx * step, sy = p.y + over.ny * step;
      if (!contactAt(sx, sy)) { p.x = sx; p.y = sy; }
    }
  }

  // THE BANK YOU FEEL BEFORE YOU TOUCH IT. The manglar is still solid — see
  // `isWall`; "no walls" means the estero must not feel FENCED, not that a hull
  // may sail over the mangrove. What it means in practice is this cushion: you
  // are bled off the shore before you reach it. It only ever REMOVES velocity
  // heading into the bank now — see `hullBankAssist` for why pushing was wrong.
  // Before the integration, so it is a force and not a shove.
  if (afloat) hullBankAssist(p, veh, dt, (x, y) => W.surfaceAt(x, y) === SURFACE.WATER);
  // En tierra, cada subpaso cubre como máximo una celda mientras haya
  // presupuesto. En el agua conserva el radio de la cápsula del casco.
  // Resolver todos los subpasos permite deslizarse a lo largo del borde
  // sin perder el resto del avance cuando se roza la acera.
  const stepPx = Math.hypot(p.vx, p.vy) * dt;
  const subs = Math.min(SUBSTEP_MAX, Math.max(1, Math.ceil(stepPx / (afloat ? Math.max(2, br) : CELL))));
  let hit0 = null, nx = 0, ny = 0, stuck = null;
  for (let s = 0; s < subs; s++) {
    p.x += (p.vx * dt) / subs;
    p.y += (p.vy * dt) / subs;
    let hit = contactAt(p.x, p.y);
    if (!hit) continue;
    // RESOLVE: push out along the contact normal by the penetration depth,
    // re-measure, repeat. Each pass takes the DEEPEST contact, so an inside
    // corner settles over a couple of iterations instead of needing a special
    // case. Position is never reverted and the step is never shortened — the
    // body is simply moved to the nearest legal pose, which is what keeps the
    // car travelling ALONG a wall instead of stopping on it.
    hit0 = hit;
    for (let i = 0; i < 4 && hit; i++) {
      p.x += hit.nx * (hit.depth + 0.01);
      p.y += hit.ny * (hit.depth + 0.01);
      nx = hit.nx; ny = hit.ny;
      hit = contactAt(p.x, p.y);
    }
    stuck = hit;          // sigue dentro tras cuatro pasadas
  }
  // Solid cuadras + aceras + open water + malecón + ARENA: the walls a car
  // slides along. See `isWall` above for why the beach joined them.
  if (hit0) {
    // La posición ya quedó resuelta arriba, sub-paso a sub-paso; aquí sólo va
    // la respuesta de VELOCIDAD, que es una por cuadro y no una por sub-paso.
    const hit = stuck;
    // Velocity: remove ONLY the component going into the wall. All tangential
    // speed carries, on an axis wall and a 45° one alike.
    // A HULL GLANCES. Removing all of the into-wall velocity is right for a car
    // against a kerb and wrong for a boat against a bank: it stops her dead on a
    // shore she was passing at 15°, which is most of what "the path gets smaller
    // and smaller" felt like. `hullGlance` keeps most of the tangential speed,
    // gives a little of the normal back and swings the bow off — a brush turns
    // you back down the channel, a square-on ram still stops you.
    let hitSpeed = 0;
    if (afloat) {
      hitSpeed = hullGlance(p, nx, ny, dt);
    } else {
      const vn = p.vx * nx + p.vy * ny;
      if (vn < 0) {
        hitSpeed = Math.hypot(p.vx, p.vy);
        p.vx -= vn * nx; p.vy -= vn * ny;
      }
    }
    if (hitSpeed > 220) state.cam.shake = Math.max(state.cam.shake, Math.min(2, hitSpeed / 220));
    // Hand the kerb to the next frame: thrust gets redirected along it and grip
    // is relaxed, so holding the finger into a wall drives you down it.
    p.wallNX = nx; p.wallNY = ny; p.wallT = 0.12;
    // Only if four passes could not free the body (spawned inside geometry, a
    // one-cell pocket) do we fall back — and even then we keep the along-wall
    // speed rather than dead-stopping.
    if (hit && p.freeX !== undefined && Math.hypot(p.x - p.freeX, p.y - p.freeY) < 60) {
      p.x = p.freeX; p.y = p.freeY;
      const vt = p.vx * -ny + p.vy * nx;
      p.vx = -ny * vt * 0.5; p.vy = nx * vt * 0.5;
      if (p.freeA !== undefined) p.a = p.freeA;
    }
    // (record the free pose ONLY on drivable street, so a fallback always lands
    // back on the road, never on a paseo/acera edge)
    // — and for a hull the drivable street IS the water, or the pose is never
    // recorded at all and the pocket fallback above can never fire.
  } else if (afloat ? W.surfaceAt(p.x, p.y) === SURFACE.WATER : !isWall(p.x, p.y)) {
    // LA ÚLTIMA POSE LIBRE SE GUARDA EN CUALQUIER SUELO MANEJABLE, no sólo en asfalto: guardada sólo en
    // la calle, un roce dentro de un parque (boulevard) devolvía el carro de un salto a la calle — «me
    // regresa a la calle cuando entro por la diagonal del Mora y Cañas».
    p.freeX = p.x; p.freeY = p.y; p.freeA = p.a;
  }
  p.speed = Math.hypot(p.vx, p.vy);

  // On the 2-D world the coastline is enforced by water-as-wall above, so the
  // old corridor peninsula push-back (topY/botY) is gone. Just clamp to the
  // world rect as a final safety net.
  if (p.x < 12) { p.x = 12; p.vx = Math.abs(p.vx) * 0.3; }
  if (p.x > W.W - 12) { p.x = W.W - 12; p.vx = -Math.abs(p.vx) * 0.3; }
  if (p.y < 12) { p.y = 12; p.vy = Math.abs(p.vy) * 0.3; }
  if (p.y > W.H - 12) { p.y = W.H - 12; p.vy = -Math.abs(p.vy) * 0.3; }
  // The sea shakes a CAR because a car in the sea is a mistake. For a boat it is
  // simply where she lives, and shaking every frame she is afloat would make the
  // whole crossing unreadable.
  if (inWater && !afloat && Math.random() < 0.06) state.cam.shake = Math.max(state.cam.shake, 2);

  // Building collisions (polygon buildings via spatial hash)
  //
  // A `ghost` is a NAMED footprint the builder could not find land for, because
  // this world paints a carriageway at ~3x its real size and on the Paseo's
  // divided avenue that swallows the whole seafront frontage — the Hotel Tioga,
  // Las Brisas, the Parroquia del Carmen. It is drawn at its true outline
  // (a landmark you cannot recognise is not a landmark) but it must not be a
  // wall, or the hotels would fence off the street they stand on.
  for (const b of inTunnel && tunnelDriveAt(p.x, p.y) ? [] : W.buildingsNear(p.x, p.y)) {
    if (b.ghost) continue;
    const a = b.aabb;
    if (p.x < a.x0 - 9 || p.x > a.x1 + 9 || p.y < a.y0 - 9 || p.y > a.y1 + 9) continue;
    if (collideBuilding(p, b)) {
      state.cam.shake = Math.max(state.cam.shake, 3);
      if (state.carrying && Math.random() < 0.01) dropOrder();
    }
  }

  // LOS JUEGOS DE LA FERIA ESTORBAN — Y REBOTAN.
  //
  // Eran escenografía que el carro atravesaba, y la razón escrita para dejarlos
  // así era que estampar un carrusel sacaría un destino de la red. Esa razón se
  // conserva ENTERA: nada de esto se estampa. La atracción sigue sin existir
  // para el raster, la compuerta de red manejable ni la ve, y el estorbo vive
  // sólo aquí. Por eso un carrusel no puede desconectar un kiosco por
  // construcción, en vez de por medición.
  //
  // Y REBOTA, no frena. Un edificio absorbe 0.95 de la componente normal —te
  // quedás pegado a la pared, que es lo correcto para una pared—; un juego de
  // feria devuelve, como un bumper. `restitution`, `minPush` y el radio salen
  // de `actors.json -> attraction`, del lado del cliente, porque afinar un
  // rebote no puede costar una reconstrucción del mundo.
  const AT = ACTORS.attraction;
  for (const A of W.ATTRACTIONS || []) {
    const hit = attractionContact(A, p, CAR_PAD_PX, W.PX_PER_M);
    if (hit) bounceOff(p, hit, AT);
  }
  // …y LO QUE PONE LA TEMPORADA: el árbol de Navidad de la entrada sur es un disco del ancho de su copa
  // (`seasons.js → seasonSolids`). Rebota igual que la feria, con las mismas perillas.
  const shape = !afloat && vehicleFootprint(state.vehicleKey, veh, p.a, W.PX_PER_M);
  // …y LO QUE ESTÁ PARADO EN EL TABLADO DE LA FERIA: los postes de las guirnaldas, las torres de parlantes, las patas de la montaña rusa
  if (shape) for (const solid of [...seasonSolids(p.x, p.y, shape.radius, true), ...standingNear(W.FERIA?.[0], W.ATTRACTIONS, p.x, p.y)]) {
    const hit = diskContact(shape, solid.x - p.x, solid.y - p.y, solid.r);
    if (hit) bounceOff(p, { ...hit, x: p.x + hit.nx * hit.depth, y: p.y + hit.ny * hit.depth }, AT);
  }

  // LOS PORTONES QUE SE ABREN SOLOS (`gates.js`): el reloj primero —abre si el jugador llegó a la boca,
  // de afuera o de adentro— y después el choque de las hojas en el ángulo de este cuadro. Como las
  // atracciones, no existen para el ráster: el choque vive sólo aquí.
  updateGates(dt, p, !afloat);
  if (collideGates(p)) state.cam.shake = Math.max(state.cam.shake, 2);

  // Barrier collisions (explore mode locked districts)
  // TWO SHAPES OF BARRIER, because they fence two different things.
  //
  // A PROGRESSION barrier is a LINE at a district's western edge: the districts
  // run west to east along the spit, so "you have not opened this one yet" is
  // genuinely a wall across the road, and you may always come back west.
  //
  // The MVP gate is a BOX, one per closed barrio. It used to be a line too —
  // the westernmost locked district's x0 — and that is the wrong shape in a
  // 2-D world: the closed barrios are INLAND and their x-ranges overlap the
  // coastal ones, so the line stood across the costanera and shut El Cocal,
  // Mata de Limón and Caldera, which ship today and hold three of the stages.
  if (state.barriers && state.barriers.length) {
    for (const br of state.barriers) {
      if (br.x0 !== undefined) {
        // Inside a closed barrio: push out by the SHORTEST way back out, so a
        // player who reaches a corner is returned the way they came rather
        // than flung along the box.
        if (p.x < br.x0 || p.x > br.x1 || p.y < br.y0 || p.y > br.y1) continue;
        const dl = p.x - br.x0, dr = br.x1 - p.x, dt = p.y - br.y0, db = br.y1 - p.y;
        const m = Math.min(dl, dr, dt, db);
        if (m === dl) { p.x = br.x0 - 14; p.vx = -Math.abs(p.vx) * 0.4; }
        else if (m === dr) { p.x = br.x1 + 14; p.vx = Math.abs(p.vx) * 0.4; }
        else if (m === dt) { p.y = br.y0 - 14; p.vy = -Math.abs(p.vy) * 0.4; }
        else { p.y = br.y1 + 14; p.vy = Math.abs(p.vy) * 0.4; }
        state.cam.shake = Math.max(state.cam.shake, 8);
        state.storyTip = t("tip.mvpWall");
        continue;
      }
      // la trompa llega hasta las tablas; de vuelta al oeste se pasa siempre
      const wall = closureX(br.line, p.y), stop = wall - closureReach(veh.w, veh.h, p.a);
      if (p.x > stop && p.x < wall) {
        p.x = stop; p.vx = -Math.abs(p.vx) * 0.4;
        state.cam.shake = Math.max(state.cam.shake, 8);
        const d = W.DISTRICTS.find((q) => q.id === br.district);
        state.storyTip = t("tip.lockedDistrict", { district: d?.name ?? br.district.toUpperCase(), n: br.requiredStage });
      }
    }
  }

  // THE RACE, read AFTER the solver. `advanceCrossing` recovers where she got
  // to by projecting onto the route, so it has to see the pose she actually
  // ended the frame at — running it before the collider would score her at a
  // position the collision resolution was about to take back, and a gate could
  // be credited for a line she never held.
  if (cross.active) {
    advanceCrossing(dt, p);
    advanceEstero(dt, p, veh);
  }
  // RECORRER: the muelle is where the road runs out and the lancha starts.
  // Park on the pier and you take your own boat; land at the far shore and you
  // LA PUERTA DEL MUELLE — Recorrer y Arcade, nunca Historia. En una etapa el
  // recorrido ES el nivel, y una puerta que salta media península convierte
  // cualquier objetivo en un atajo. Y sólo en tierra: el que anda en lancha ya
  // puede navegar hasta la otra orilla, que es de lo que trata su mitad del
  // modo — ofrecerle un teletransporte sería ofrecerle saltarse el juego.
  if ((state.mode === GAME_MODE.EXPLORE || state.mode === GAME_MODE.ARCADE) && !afloat) {
    maintainPassageOffer(p);
  } else if (state.passageOffer !== null || state.passageMuelle !== null) {
    state.passageOffer = null; state.passageMuelle = null;
  }
  // …y EL PARQUE: en Recorrer ciudad, parado cerca del Parque Mora y Cañas, se ofrece bajarse.
  maintainParkOffer(p);
  maintainPenaltyOffer(p);

  // District identity: fire a "you entered X" title card when the player
  // crosses into a new band (free-roam modes only), and age out the card.
  if (state.mode === GAME_MODE.EXPLORE || state.mode === GAME_MODE.ARCADE) {
    const d = W.districtAt(p.x, p.y);
    if (d && d.id !== state.district) {
      // suppress the very first assignment (spawn) so it doesn't pop on start
      if (state.district !== null) state.districtToast = { id: d.id, name: d.name, tone: d.tone, t: 0 };
      state.district = d.id;
    }
  }
  if (state.districtToast) {
    state.districtToast.t += dt;
    if (state.districtToast.t > 2.6) state.districtToast = null;
  }

  // Elevation ramp: the barro avenue rides ~1 m above the cross streets, so the
  // car smoothly climbs onto it and ramps back down at each intersection.
  const elevTarget = W.onElevated(p.x, p.y) ? 1 : 0;
  state.elev += (elevTarget - state.elev) * Math.min(1, dt * 5);

  // LA CUESTA, DERIVADA DEL TERRENO. `state.elev` de arriba sigue siendo lo que
  // era: un booleano por NOMBRE de calle que levanta el dibujo 7 px y no toca
  // una sola ecuación. Esto es otra cosa — la cota real del IGN bajo el carro.
  //
  // Y ES LA PENDIENTE FIRMADA EN LA DIRECCIÓN EN QUE VA, no la magnitud: una
  // cuesta que se siente igual de frente y de espaldas no es una cuesta, es un
  // parche de asfalto lento. Por eso se proyecta el gradiente sobre el rumbo.
  const tunnelEnd = inTunnel ? tunnelDriveAt(p.x, p.y) : null;
  state.inMunicipalTunnel = !!tunnelEnd;
  const gr = W.groundGradeAt(p.x, p.y);
  const along = gr.dzdx * Math.cos(p.a) + gr.dzdy * Math.sin(p.a);
  state.zM = tunnelEnd ? tunnelFloor(W, tunnelEnd) : W.groundZAt(p.x, p.y) + deckRise(p.x, p.y);
  const slope = tunnelEnd ? tunnelGradeAlong(tunnelEnd, p.a) : along;
  state.grade += (slope - state.grade) * Math.min(1, dt * SIM.grade.smoothing);

  // Drift sparks — dust off a sliding tyre, and SPRAY off a hull that is
  // crabbing. Same emitter, different material: the sandy tan that reads as
  // grit kicked off the barro reads as nothing at all on open water.
  if (p.drift > 0.4 && p.speed > 80) {
    state.particles.push({
      x: p.x - Math.cos(p.a) * 10 + (Math.random() - 0.5) * 6,
      y: p.y - Math.sin(p.a) * 10 + (Math.random() - 0.5) * 6,
      vx: (Math.random() - 0.5) * 30, vy: (Math.random() - 0.5) * 30,
      life: afloat ? 0.55 : 0.9,
      r: afloat ? 3 + Math.random() * 4 : 5 + Math.random() * 4,
      c: afloat ? "rgba(226,244,252,0.62)" : "rgba(240,220,180,0.55)",
    });
  }

  maintainMissionOffer(p);
  // Pickup / delivery
  if (!state.carrying && p.speed < 60 && tutorialAllowsPickup()) {
    const nk = nearestKiosk(p);
    if (nk.lm && nk.d < 38 && !keepsMission(nk.lm)) {
      if (!state.pendingOrder) pickCustomer();
      pickUpOrder(nk.lm);
    }
  }
  if (state.carrying) {
    const c = state.carrying.customer;
    const dc = Math.hypot(p.x - c.x, p.y - c.y);
    if (dc < 36 && p.speed < 80) deliverOrder();
  }
  // consumable timers (armed at run start by modes.js)
  if (state.headstartT > 0) state.headstartT = Math.max(0, state.headstartT - dt);
  if (state.icepackT > 0 && state.carrying) state.icepackT = Math.max(0, state.icepackT - dt);
  if (state.carrying) {
    const heat = state.weather === "sunset" ? 0.9 : state.weather === "storm" ? 1.05 : state.weather === "night" ? 0.7 : 1.0;
    // cooler upgrade slows the melt; an active ice pack pauses it entirely —
    // and so does a ferry crossing. The whole point of the Easter egg is a
    // break, and a 45 s break that costs you the delivery is not one.
    // …Y CADA COMIDA TIENE SU RELOJ. El churchill se derrite manejando; el
    // ceviche corre con el cielo; el vigorón lo aguada la lluvia. `spoilRate`
    // en `delivery.js` elige el modelo por el producto que va en la carga —
    // aquí sólo se junta lo que la FÍSICA sabe (si va en calle) con lo que el
    // jugador compró (la hielera). Sin carga es el churchill, o sea lo de antes.
    const meltRate = (state.icepackT > 0 || crossing || activeEditorBoost(state, "melt-freeze")) ? 0
      : spoilRate(state.veh.melt * economy.upgradeEffect("cooler"), onRoad, heat);
    state.carrying.melt += dt * meltRate;
    if (state.carrying.melt >= state.carrying.total) dropOrder();
  }

  updateEditorTriggers();

  // Camera follow with lookahead scaled to the real view (a fixed 70px
  // exceeded the vertical half-view on short screens), then a HARD clamp so
  // the vehicle can never leave the middle of the screen.
  const cam = state.cam;
  const viewHw = cam.zoom ? (cam.vw / cam.zoom) * 0.5 : 160;
  const viewHh = cam.zoom ? (cam.vh / cam.zoom) * 0.5 : 100;
  const look = Math.min(40, viewHh * 0.35);
  const tx = p.x + Math.cos(p.a) * look;
  const ty = p.y + Math.sin(p.a) * look;
  cam.x += (tx - cam.x) * Math.min(1, dt * 4);
  cam.y += (ty - cam.y) * Math.min(1, dt * 4);
  // El tope es de PANTALLA: se acota en el marco de la cámara y se devuelve al
  // mundo. En ejes de mundo, con la cámara a 90° el medio ancho de la pantalla
  // limitaba el desplazamiento VERTICAL y el carro se iba casi al borde.
  const maxOx = viewHw * 0.35, maxOy = viewHh * 0.35;
  const rc = Math.cos(cam.rot || 0), rs = Math.sin(cam.rot || 0);
  const ox = cam.x - p.x, oy = cam.y - p.y;
  const cxs = Math.max(-maxOx, Math.min(maxOx, rc * ox - rs * oy));
  const cys = Math.max(-maxOy, Math.min(maxOy, rs * ox + rc * oy));
  cam.x = p.x + rc * cxs + rs * cys;
  cam.y = p.y - rs * cxs + rc * cys;
  cam.shake = Math.max(0, cam.shake - dt * 22);

  // Stream tiles around the camera and keep camera-local ambient life topped up.
  W.update(cam.x, cam.y);
  setSpawnCamera(cam.x, cam.y);
  maintainStreaming();
  // the paradas near the camera keep their gente esperando (buses.js). Called
  // here rather than from maintainStreaming so spawns.js stays the module the
  // bus logic depends on, and not the other way round as well.
  maintainBusStops(cam.x, cam.y, dt);

  // Tutorial step machine (only set while mission 1 teaches)
  if (state.tutorial) tutorialTick(dt);

  // Collectable churchill coins belong to EVERY run (Historia, Arcade,
  // Recorrer, tutorial). They stream around the player on drivable ground —
  // including the open stadium pitches (class 3), so coins appear inside the
  // estadios just like Recorrer, no special stadium-coin code needed.
  maintainArcadeCoins(dt);

  // Combo decay
  if (state.combo > 1) {
    state.comboTimer -= dt;
    if (state.comboTimer <= 0) state.combo = 1;
  }

  // Las entidades de calle siguen avanzando cuando el jugador pasa por debajo.
  advanceEntities(dt, (tunnelEnd?.grade || 0) < 1.4);

  sfx.engine(p.speed / (veh.top || 1), !!input.boost, state.vehicleKey);
  sfx.drift(p.drift > 0.4 && p.speed > 80 ? p.drift : 0);
  // la cajita de música: `false` si no es el carrito; si lo es, la carga (o null, vacío)
  const jingle = sfx.iceCream(state.vehicleKey === "cart" ? state.carrying || null : false);
  // Water ambience, by WHAT the water is. A park fountain and the Balneario
  // used to share one voice, which meant a sea-water inlet with swimmers in it
  // trickled like a garden jet. Two distances, two beds:
  //   park  → fountain (jet, splash, droplets), audible from ~220px
  //   pool  → pool (lapping + swimmers), audible further out because it is a
  //           whole cuadra of water, not a basin you have to stand next to
  let fdist = Infinity, pdist = Infinity;
  for (const lm of W.LANDMARKS) {
    if (lm.type === "park") fdist = Math.min(fdist, Math.hypot(lm.x - p.x, lm.y - p.y));
    else if (lm.type === "pool") pdist = Math.min(pdist, Math.hypot(lm.x - p.x, lm.y - p.y));
  }
  sfx.fountain(fdist < 220 ? Math.max(0, Math.min(1, (220 - fdist) / 160)) : 0);
  sfx.pool(pdist < 340 ? Math.max(0, Math.min(1, (340 - pdist) / 240)) : 0);
  // LA TARIMA, frente a La Takería, por sus columnas y por los parlantes de la feria. Audible much further out than the pool
  // is — because that is what a sound system on the Paseo does — and the level
  // opens his lowpass as well as his gain, so from down the street you get the
  // kick and only up close the whole set.
  const heard = stageSound(p), dj = heard.level;
  sfx.dj(dj, feriaSounds(p, dt, null, frameTime), heard);
  isleSounds({ onIsle: false }, dt);
  // LA RADIO, the station picked in Ajustes. It ducks under Urtech's set by his
  // own level, so the closer you get to the booth the more it is his music.
  const beach = beachSound(p, p.a);
  sfx.beachParty(beach);
  sfx.radio(Math.max(dj, jingle * jingle, level, pealHush(), ...(beach || []).map((q) => q.k)));   // el nivel va al cuadrado: `radio` lo lee con raíz; la villa también la baja

  if (state.weather === "storm") state.rainT += dt;

  // THE RUN CLOCK. A run either has one or it does not (`timers.js`), and this
  // asks the clock rather than listing the modes that own one — the list was
  // wrong: Recorrer counted 999 s down and set it back to 999 at zero, a
  // treadmill with no consumer, since the HUD hides the timer there anyway.
  if (isTimed(state)) {
    state.timeLeft -= dt;
    if (state.timeLeft <= 0) { state.timeLeft = 0; state.over = true; state.won = false; }
  }
}

// Arcade collectable coins: little churchill coins scattered on the streets
// AROUND the camera (camera-local streaming, like the ambient life). Drive over
// one to bank COINS_PER_PICKUP; the pool tops itself back up and refreshes as
// you roam, so the whole map feels dotted with coins to grab.
const ACOIN_TARGET = 18;        // coins kept alive around the camera
const ACOIN_SPAWN_MIN = 130;    // never drop one on top of the player
const ACOIN_SPAWN_MAX = 1100;   // out to the streamed ring
const ACOIN_KEEP = 1500;        // cull past this (fresh coins as you move on)
const ACOIN_PICK_R = 22;        // grab radius
// COIN RAIN on the estadio / la plaza. It is a treat, not an income stream:
// one burst worth at most ACOIN_RAIN_VALUE, each coin fades after
// ACOIN_RAIN_TTL, and the next burst only comes ACOIN_RAIN_COOLDOWN after the
// last one is gone. Without those three it just printed money.
//
// ONE COIN PER FAN, thrown by the crowd. The burst used to be 30 coins sprayed
// over the bbox, which read as a carpet — a dozen well-spaced SILVER coins,
// each worth many times a street coin, is the same money and looks like a
// celebration. Silver is the tell: gold = ₡10 off the street, silver = loot.
const ACOIN_RAIN_VALUE = 300;   // ₡ per burst (cap, split across the fans)
const ACOIN_RAIN_SPREAD = 34;   // px a coin lands from the fan who threw it
const ACOIN_RAIN_TTL = 11;      // s a rain coin stays before it vanishes
const ACOIN_RAIN_COOLDOWN = 20; // s of quiet after the last one goes
// The stadium/plaza cuadra the point is inside, or null.
function stadiumUnder(x, y) {
  for (const S of W.FIELDS || [])
    if (x >= S.x0 - 60 && x <= S.x1 + 60 && y >= S.y0 - 60 && y <= S.y1 + 60) return S;
  return null;
}
function inFootprint(x, y, S) {
  const f = S.footprint;
  if (!f) return true;
  let inside = false;
  for (let i = 0, j = f.length - 2; i < f.length; j = i, i += 2) {
    const xi = f[i], yi = f[i + 1], xj = f[j], yj = f[j + 1];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

function maintainArcadeCoins(dt) {
  if (!state.arcadeCoins) state.arcadeCoins = [];
  if (!state.editorCoinCooldown) state.editorCoinCooldown = {};
  const arr = state.arcadeCoins, p = state.p, cam = state.cam;
  for (const id of Object.keys(state.editorCoinCooldown)) {
    state.editorCoinCooldown[id] = Math.max(0, state.editorCoinCooldown[id] - dt);
  }
  for (let i = arr.length - 1; i >= 0; i--) {
    const c = arr[i];
    c.t += dt;                                   // spin/bob phase for the renderer
    if (c.rain !== undefined) {                  // rain coins are on a timer
      c.rain -= dt;
      if (c.rain <= 0) { arr.splice(i, 1); continue; }
    }
    if (Math.hypot(p.x - c.x, p.y - c.y) < ACOIN_PICK_R) {
      const val = c.v || COINS_PER_PICKUP;
      economy.addCoins(val, "pickup");
      state.runCoins = (state.runCoins || 0) + val;
      pushFloat(c.x, c.y, 12, `+₡${val}`, c.silver ? "#dfe6ef" : "#f3c969");
      sfx.play("coin");
      if (c.editorSpawnId) state.editorCoinCooldown[c.editorSpawnId] = c.respawn || 5;
      arr.splice(i, 1); continue;
    }
    if (!c.persistent && Math.hypot(c.x - cam.x, c.y - cam.y) > ACOIN_KEEP) arr.splice(i, 1);
  }
  syncEditorCoinSpawns(arr, cam);
  // ONE BURST AT A TIME, one coin per fan on the pitch (the street spawner only
  // ever drops coins on the ring road) — the reward for going in there to do
  // donuts. The fans already wander the grass well inside the footprint, so
  // throwing from them scatters the burst without a rejection loop.
  state.rainWait = Math.max(0, (state.rainWait || 0) - dt);
  const pitch = stadiumUnder(cam.x, cam.y);
  // con partido, las monedas las pone el gol (`matches.js → goalCoins`), no el reloj
  if (pitch && !pitch._ground && !state.rainWait && !arr.some((c) => c.rain)) {
    const fans = pedestrians.filter((pe) => pe.stadium === pitch);
    const val = Math.max(COINS_PER_PICKUP,
                         Math.round(ACOIN_RAIN_VALUE / Math.max(1, fans.length)));
    let made = 0;
    for (const fan of fans) {
      const a = Math.random() * Math.PI * 2, r = Math.random() * ACOIN_RAIN_SPREAD;
      const x = fan.x + Math.cos(a) * r, y = fan.y + Math.sin(a) * r;
      // inside the POLYGON, not just its bbox — a diagonal plaza leaves the
      // bbox corners out on the surrounding streets, and those are drivable
      // too, so a surface test alone let the rain fall outside the field
      if (!inFootprint(x, y, pitch)) continue;
      if (Math.hypot(x - p.x, y - p.y) < 60) continue;
      arr.push({ x, y, t: Math.random() * 6, rain: ACOIN_RAIN_TTL, v: val, silver: true });
      made++;
    }
    if (made) state.rainWait = ACOIN_RAIN_TTL + ACOIN_RAIN_COOLDOWN;
  }
  let guard = 0;
  while (arr.length < ACOIN_TARGET && guard++ < ACOIN_TARGET * 5) {
    const a = Math.random() * Math.PI * 2;
    const r = ACOIN_SPAWN_MIN + Math.sqrt(Math.random()) * (ACOIN_SPAWN_MAX - ACOIN_SPAWN_MIN);
    const x = cam.x + Math.cos(a) * r, y = cam.y + Math.sin(a) * r;
    const s = W.surfaceAt(x, y);
    // streets, pier deck, calle peatonal, malecón
    if (s !== SURFACE.ROAD && s !== SURFACE.BRIDGE && s !== SURFACE.BOULEVARD &&
        s !== SURFACE.MALECON) continue;
    if (Math.hypot(x - p.x, y - p.y) < ACOIN_SPAWN_MIN) continue;
    arr.push({ x, y, t: Math.random() * 6 });
  }
}

function editorSpawnPoint(feature) {
  if (feature.geometry.kind === GEOMETRY_KIND.POINT) return feature.geometry.point;
  const points = feature.geometry.points;
  return [
    points.reduce((sum, point) => sum + point[0], 0) / points.length,
    points.reduce((sum, point) => sum + point[1], 0) / points.length,
  ];
}
function pointInEditorSpawn(x, y, points) {
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const [xi, yi] = points[i], [xj, yj] = points[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi || 1e-9) + xi) inside = !inside;
  }
  return inside;
}
function randomEditorCoinPoint(feature, radius) {
  const center = editorSpawnPoint(feature);
  if (feature.geometry.kind === GEOMETRY_KIND.POINT) {
    const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * radius;
    return [center[0] + Math.cos(a) * r, center[1] + Math.sin(a) * r];
  }
  const points = feature.geometry.points;
  const xs = points.map((point) => point[0]), ys = points.map((point) => point[1]);
  for (let attempt = 0; attempt < 40; attempt++) {
    const x = Math.min(...xs) + Math.random() * (Math.max(...xs) - Math.min(...xs));
    const y = Math.min(...ys) + Math.random() * (Math.max(...ys) - Math.min(...ys));
    if (pointInEditorSpawn(x, y, points)) return [x, y];
  }
  return center;
}
function syncEditorCoinSpawns(arr, cam) {
  for (const feature of W.COIN_SPAWNS || []) {
    const properties = feature.properties || {};
    const center = editorSpawnPoint(feature);
    if (Math.hypot(center[0] - cam.x, center[1] - cam.y) > ACOIN_KEEP) continue;
    if ((state.editorCoinCooldown[feature.id] || 0) > 0) continue;
    const wanted = Math.max(1, Math.min(100, Number(properties.count) || 1));
    const live = arr.filter((coin) => coin.editorSpawnId === feature.id).length;
    for (let index = live; index < wanted; index++) {
      const [x, y] = randomEditorCoinPoint(feature, Number(properties.spawnRadius) || 24);
      arr.push({
        x, y, t: Math.random() * 6,
        v: Math.max(1, Number(properties.coinValue) || COINS_PER_PICKUP),
        coinType: properties.coinType || "gold",
        editorSpawnId: feature.id,
        respawn: Math.max(0.25, Number(properties.respawnSeconds) || 5),
        persistent: true,
      });
    }
  }
}

// LOS CARROS LE DAN PASO A LA GENTE (`simulation.json → yieldToPeople`). A quién: a tu personaje cuando caminás
// (el parque se pisa hasta media calzada) y al peatón que va cruzando. El carro mira su carril hacia adelante y frena
// hasta quedar parado frente a quien esté; con alguien bajo su cuerpo no avanza. Antes pasaba a través.
const ON_CARRIAGEWAY = new Set(SURFACE_ROLE.CARRIAGEWAY);
function peopleOnTheRoad() {
  const out = [], walk = state.parkWalk;
  if (walk?.actor && walk.phase === "walking") out.push(walk.actor);
  // quien va cruzando, y además CUALQUIERA PARADO EN LA CALZADA (`CARRIAGEWAY`): quien se bajó del bus, quien sale
  // de la acera a un lado del cruce, la gente suelta. Sólo con la bandera de cruce el carro pasaba por en medio de
  // quien estuviera en la calle sin ella
  for (const pe of pedestrians) {
    if (pe.dead || pe.swim || pe.field || pe.game) continue;
    // quien espera en la orilla para cruzar: los carros que alcanzan a frenar le paran antes del paso
    if (pe.curb) { const [a, b] = pe.curb; for (const k of [0.25, 0.5, 0.75]) out.push({ x: a[0] + (b[0] - a[0]) * k, y: a[1] + (b[1] - a[1]) * k, wish: true }); }
    if (pe.crossing || ON_CARRIAGEWAY.has(W.surfaceAt(pe.x, pe.y))) out.push(pe);
  }
  return out;
}
function yieldFor(c, people, dt, cars = null) {
  const Y = SIM.yieldToPeople, Q = SIM.trafficQueue, ppm = W.PX_PER_M;
  const half = (c.w || 24) / 2, gap = Y.stopGapM * ppm, reach = half + gap + c.v * Y.reactS;
  const side = (c.h || 12) / 2 + Y.sideM * ppm, cos = Math.cos(c.ang), sin = Math.sin(c.ang);
  let want = 1;
  for (const p of people) {
    const dx = p.x - c.x, dy = p.y - c.y;
    if (Math.abs(dx) > reach + side || Math.abs(dy) > reach + side) continue;
    const ahead = dx * cos + dy * sin, across = dy * cos - dx * sin;
    if (Math.abs(across) > side || ahead < -half || ahead > reach) continue;
    if (p.wish && ahead - half - gap < c.v * (c.go ?? 1) * Y.lateS) continue;   // ya no alcanza a parar: pasa, y quien espera lo deja
    want = Math.min(want, Math.max(0, (ahead - half - gap) / Math.max(1, reach - half - gap)));
  }
  // EL SEMÁFORO (`signals.js`)
  const line = streetSignals().stopAt(c, reach + c.v * Y.reactS);
  if (line < Infinity) want = Math.min(want, Math.max(0, (line - half) / Math.max(1, c.v * Y.reactS)));
  // LAS PRESAS (`simulation.json → trafficQueue`): el de adelante en su carril y con su rumbo, sea tráfico o tu
  // vehículo. Se frena hasta quedar a `gapM` de su COLA, no de su centro
  let byCar = 1;
  if (cars && !(c.grace > 0)) {
    const qgap = Q.gapM * ppm, qreach = half + qgap + c.v * Q.reactS, maxTurn = Math.cos(Q.headingDeg * Math.PI / 180);
    for (const o of cars) {
      if (o === c) continue;
      const dx = o.x - c.x, dy = o.y - c.y, oh = (o.w || 24) / 2;
      if (Math.abs(dx) > qreach + oh + 30 || Math.abs(dy) > qreach + oh + 30) continue;
      if (Math.cos((o.ang ?? 0) - c.ang) < maxTurn) continue;
      const ahead = dx * cos + dy * sin, across = dy * cos - dx * sin;
      if (ahead <= 0 || ahead - oh > qreach) continue;
      if (Math.abs(across) > (c.h || 12) / 2 + (o.h || 12) / 2 + Q.sideM * ppm) continue;
      byCar = Math.min(byCar, Math.max(0, (ahead - oh - half - qgap) / Math.max(1, qreach - half - qgap)));
    }
  }
  if (c.grace > 0) c.grace -= dt;
  // dos que se miran en un cruce no se esperan para siempre: quien lleva `giveUpS` parado por un carro pasa
  c.jam = byCar < 0.05 ? (c.jam || 0) + dt : 0;
  if (c.jam > Q.giveUpS) { c.jam = 0; c.grace = Q.graceS; }
  want = Math.min(want, byCar);
  const go = c.go ?? 1;
  c.go = go + (want - go) * Math.min(1, dt / (want < go ? Y.brakeS : Y.pullAwayS));
}

// EL ESPACIO DE CADA QUIEN (`crowd.js`). Se corre quien anda suelto —paseantes, visitantes de la villa que no van
// montados, la gente de la arena y el malecón—; el caminante de acera va atado a su calle y quien está sentado o
// parado a propósito estorba sin moverse; la hinchada (`advanceFieldPed`), los bañistas, la mejenga y los pasajeros
// del bus se acomodan solos.
function crowdRole(pe) {
  if (pe.feriaGuest) return fairRole(pe);
  if (pe.villaGuest && pe.queueIndex != null) return "fixed";
  if (pe.swim || pe.field || pe.game || pe.bus || pe.slot != null) return null;
  if (pe.stroll || pe.villaGuest) return "move";
  if (pe.road || pe.stationary || pe.editorRoute) return "fixed";
  return "move";
}
function crowdFree(pe, x, y) {
  if (pe.pet) return petFree(pe, x, y);
  if (pe.stroll) return strollFree(pe, x, y);
  if (pe.villaGuest) return parkFooting(x, y);
  if (pe.feriaGuest) return fairFree(pe, x, y);
  return (pe.cls || PED_CLS).includes(W.surfaceAt(x, y)) && !hitsCoastRail(x, y, 0.58);
}
// QUIÉN TE ABRE PASO (`makeWay.js`): todo el que está de pie en el suelo. No quien va montado, subiendo a un juego o por
// un sendero de la isla (ése te pasa de lado, `isleLife.js`), ni quien nada, juega en la cancha o mira desde la gradería
const givesWay = (pe) => !(pe.dead || pe.hidden || pe.trek || pe.rider || pe.foot || pe.swim || pe.field || pe.slot != null) && (!pe.feriaGuest || !!(pe.loose || pe.queued));
// dónde estás a pie y hacia dónde querés ir: lo que pide la palanca aunque estés trabado, o lo que caminás solo hacia una puerta
let strode = null;
function youOnFoot(dt) {
  const walk = state.parkWalk, a = walk?.actor, was = strode; strode = a ? { a, x: a.x, y: a.y } : null; if (walk) walk.you = null;
  if (!a || walk.phase !== "walking" || walk.visit?.rider || walk.play || walk.lift || walk.isleZ != null || walk.towerZ != null || walk.footHeightM > 1.2) return null;
  const v = was?.a === a && dt > 0 ? [(a.x - was.x) / dt, (a.y - was.y) / dt] : [0, 0], want = walk.want && Math.hypot(...walk.want) > Math.hypot(...v) ? walk.want : v;
  return (walk.you = { x: a.x, y: a.y, vx: want[0], vy: want[1], chair: !!state.player?.avatar?.wheelchair?.enabled });
}
const crowdWalking = (pe) => pe.pet ? !(pe.pause > 0) : pe.stroll ? !(pe.stroll.wait > 0) : !(pe.wait > 0) && !pe.stationary;

// World-entity advancement (traffic, pedestrians, animals, gulls, boats,
// floats/particles). Also drives the menu attract mode, where there is no
// player: withPlayer=false skips every player-proximity interaction.
// LAS GAVIOTAS (`gulls.js`): las sueltas, las bandadas y las que se le tiran al vehículo. Lo que roban sale del pedido.
function advanceBirds(dt, withPlayer) {
  const p = state.p, driving = withPlayer && !state.parkWalk && !state.shootout, who = withPlayer && state.parkWalk ? state.parkWalk.actor : p;
  for (const g of gulls) advanceLoner(g, dt);
  for (const f of gullFlocks) {
    advanceFlock(f, dt, (F) => withPlayer ? Math.hypot(F.x - who.x, F.y - who.y) : Infinity, flockSpot);
    if (f.took) { f.took = false; sfx.play("gull_wings"); if (driving && Math.hypot(p.vx, p.vy) > 60) steal(null, 0.5); }
  }
  const raid = state.gullRaid ??= newRaid();
  const plan = driving && !state.over && !(state.veh?.medium === VEHICLE_MEDIUM.WATER) ? raidPlan(raid, { hazard: state.stage?.hazards?.gullRaid, deliveries: state.stageDeliveries, mode: state.stage ? null : state.mode, dt }) : null;
  if (plan && !raid.tip) { raid.tip = true; state.storyTip = t("tip.gulls"); }
  if (plan || raid.birds.length) advanceRaid(raid, who, plan, dt, {
    dive: () => sfx.play("gull_cry"),
    hit: (b) => { state.cam.shake = Math.max(state.cam.shake, SIM.gulls.dive.shake); p.vx *= SIM.gulls.dive.slowK; p.vy *= SIM.gulls.dive.slowK; sfx.play("gull_peck"); steal(b, 1); },
  });
}
function steal(b, k) {
  const p = state.p, at = b || p;
  for (let i = 0; i < 9 * k; i++) state.particles.push({ x: at.x, y: at.y, vx: (Math.random() - 0.5) * 130, vy: (Math.random() - 0.5) * 130, life: 0.9, r: 2.2, c: ACTORS.actors.gull.view3d.inks.white });
  if (!state.carrying) return;
  state.carrying.melt = Math.min(state.carrying.total, state.carrying.melt + state.carrying.total * SIM.gulls.dive.meltK * k);
  if (b) pushFloat(p.x, p.y, 18, t("float.gull"), ACTORS.actors.gull.view3d.inks.bill);
}

export function advanceEntities(dt, withPlayer = true) {
  const p = state.p;

  // Floats / particles
  for (const f of state.floats) { f.t += dt; f.rise += 16 * dt; }
  state.floats = state.floats.filter(f => f.t < f.ttl);
  for (const pt of state.particles) { pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.life -= dt; }
  state.particles = state.particles.filter(pt => pt.life > 0);

  // Traffic — lane-follows its road polylines (spawns.js), handing off to a
  // connecting way at intersections; recycled only by the far cull.
  advanceSignals(dt);
  const crossing = peopleOnTheRoad();
  // los vehículos que estorban en la fila: el tráfico y, manejando, tu vehículo (`trafficQueue`)
  const queueing = withPlayer && !state.parkWalk && state.veh
    ? [...traffic, { x: p.x, y: p.y, ang: p.a, w: state.veh.w, h: state.veh.h }] : traffic;
  for (const t of traffic) {
    if (!t.editorRoute) yieldFor(t, crossing, dt, queueing);
    // a bus is the same vehicle on the same road network — it just stops
    if (t.editorRoute) advanceEditorRoute(t, dt);
    else if (t.kind === "bus") advanceBus(t, dt);
    else advanceCarOnRoad(t, dt);
    if (withPlayer && Math.abs(t.x - p.x) < 14 && Math.abs(t.y - p.y) < 10) {
      p.vx -= (t.x - p.x) * 0.35; p.vy -= (t.y - p.y) * 0.35;
      state.cam.shake = Math.max(state.cam.shake, 6);
      // one drop roll per collision event, not per frame of contact
      if (state.hitT <= 0) {
        state.hitT = 1.5;
        if (state.carrying && Math.random() < 0.35) dropOrder();
      }
    }
  }


  // nadie se encima: antes de caminar, cada quien se corre lo que se metió en el espacio del otro (`crowd.js`)
  // el tamborilero entra como estorbo fijo: quien se le cruza se corre (`villa.js → paradeBodies`)
  // …y los animales también: un gato se aparta de la gente y la gente de él. Con vos no: cada quien sigue su camino
  // como si no estuvieras, y al final del cuadro te rodea o se hace a un lado (`makeWay.js`)
  const me = youOnFoot(dt);
  takeBack(pedestrians, me, W.PX_PER_M); takeBack(animals, me, W.PX_PER_M);
  keepApart([...pedestrians, ...animals, ...paradeBodies()], W.PX_PER_M, (pe) => (pe.drummer ? "fixed" : crowdRole(pe)), crowdFree, crowdWalking);
  advanceVisitors(dt, parkWalkFloor);
  advanceFeriaLife(dt, feriaFooting, state.cam);
  // Pedestrians — RAIL-BOUND to a road, walk the aceras + cross (main model);
  for (const pe of pedestrians) {
    if (pe.villaGuest || pe.feriaGuest) continue;
    if (pe.stroll) advanceStroller(pe, dt);                                       // paseando por el parque o la Catedral
    else if (pe.editorRoute) { advanceEditorRoute(pe, dt); pe.ph += dt * 6; }
    else if (pe.stationary) pe.ph += dt * 2;
    else if (pe.bus) advancePassenger(pe, dt);                                   // waiting at / boarding / leaving a parada
    else if (pe.road) advancePed(pe, dt);
    else if (pe.field) advanceFieldPed(pe, dt);                                  // estadio/plaza crowd wandering the pitch
    else if (pe.swim) advanceSwimmer(pe, dt);                                    // balneario swimmers
    else if (pe.game) advanceBeachPlayer(pe, dt);                                // la mejenga on the sand
    else if (pe.cls && pe.v) advancePromenade(pe, dt, pe.cls);                  // por el malecón, la playa o el bulevar
    else { pe.ph += dt * 6; advanceOnSurface(pe, dt, pe.cls || PED_CLS, 0.03); } // free (surface) peds
    if (withPlayer && Math.abs(pe.x - p.x) < 14 && Math.abs(pe.y - p.y) < 12 && p.speed > 40) {
      for (let i = 0; i < 6; i++) state.particles.push({ x: pe.x, y: pe.y, vx: (Math.random()-0.5)*180, vy: (Math.random()-0.5)*180, life: 0.7, r: 3, c: "#fff" });
      if (pe.pause > 0) pe.pause = 0;   // del susto sigue andando: nadie se lanza a la calle
    }
  }

  updateAnimals(dt);
  // …y de último, el paso que te abren
  makeWay(pedestrians, me, dt, W.PX_PER_M, { gives: givesWay, free: crowdFree });
  makeWay(animals, me, dt, W.PX_PER_M, { free: crowdFree });
  if (me) standGuests(parkWalkFloor);
  advanceBeachGames(dt);       // the ball each mejenga is played with
  advanceMatches(dt, state.cam, withPlayer);   // los partidos de las canchas (`matches.js`)

  // The heritage train ping-pongs its rail piece (decorative, no collision —
  // the rails aren't drivable)
  for (const tr of trains) advanceTrain(tr, dt);

  advanceBirds(dt, withPlayer);

  // Boats drift
  for (const b of boats) {
    b.wake += dt;
    if (b.balneario) {                        // leisure boat penned in the inlet
      const B = b.balneario;
      b.x += b.vx * dt;
      if (b.x < B.x0 + 24) { b.x = B.x0 + 24; b.vx = Math.abs(b.vx); }
      if (b.x > B.x1 - 24) { b.x = B.x1 - 24; b.vx = -Math.abs(b.vx); }
      continue;
    }
    // UNA LANCHA NO SALE DEL AGUA. Andaba en línea recta de un extremo del mundo al otro y cruzaba la península
    // —el Parque Mora y Cañas incluido—. En la costa da la vuelta; si la tierra que streameó después la dejó varada,
    // se va (`maintainStreaming` siembra otra en el agua). Sólo se pregunta donde el mosaico ya llegó: sin él,
    // `surfaceAt` dice agua en todas partes.
    const nx = b.x + b.vx * dt;
    const ashore = (x) => (W.tileResident(x, b.y) && !W.inWater(x, b.y)) || onIsle(x, b.y, W.ATTRACTIONS);
    if (ashore(nx)) {
      if (ashore(b.x)) { b.dead = true; continue; }
      b.vx = -b.vx;
    } else b.x = nx;
    if (b.x < -120) b.x = W.W + 80;
    if (b.x > W.W + 120) b.x = -80;
  }
  // Los bancos de atún: the shoal drifts, its fleet turns around it, and a boat
  // that runs through the middle gets paid. Only a BOAT — a car cannot reach
  // open water, and a churchill delivery has no business scoring fish.
  const afloatNow = state.veh?.medium === VEHICLE_MEDIUM.WATER;
  for (const sc of schools) {
    advanceSchool(sc, dt);
    if (sc.taken || !afloatNow) continue;
    if (Math.hypot(sc.x - p.x, sc.y - p.y) > sc.r) continue;
    sc.taken = true;
    // In the crossing it feeds the level's own fish count; out in the gulf in
    // Recorrer there is no crossing to score, so it pays coins instead.
    if (crossingState().active) catchFish(6);
    else {
      const coins = 40;
      economy.addCoins(coins, "fish");
      state.runCoins = (state.runCoins || 0) + coins;
      pushFloat(p.x, p.y, 40, `+${coins} 🐟`, "#9fd7ef");
    }
  }
}
