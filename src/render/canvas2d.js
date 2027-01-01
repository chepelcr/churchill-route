// La Ruta del Churchill — Canvas2D render backend.
//
// This file is the COMPOSITOR: it applies camera.js's shared transform and owns
// the draw ORDER, one layer per call. Every drawer lives in ./c2d/* (ground,
// streets, structures, landmarks, entities, hud), sharing the live `ctx`
// binding from ./c2d/gfx.js. The Pixi backend (src/render/pixi) is the WebGL alternative
// behind Renderer.js.
// The game loop (src/game/index.js) calls setupCanvas(canvas) then render(t).
import { drawDiveMark, drawGull } from "./c2d/gulls.js";
import { WORLD2D as W } from "../world2d/index.js";
import { vehicleEffects } from "../game/vehicles.js";
import {
  state, traffic, pedestrians, gulls, gullFlocks, boats, parked, vendors, animals, trains, schools,
  beachGames,
} from "../game/state.js";
import { content } from "../content/remote.js";
import { activeGrounds } from "../game/matches.js";
import {
  canvas, ctx, dpr, ZOOM,
  setLastT, setupCanvas, weatherColors,
} from "./c2d/gfx.js";
import { drawMangroves, drawWaterAll } from "./c2d/ground.js";
import { drawWorld2D } from "./c2d/world.js";
import { drawNightLights, drawStreetHalos, setLightZoom } from "./c2d/nightlights.js";
import { drawFloodlightGlows } from "./c2d/lights.js";
import { drawFloodedStreets, drawRoadSplashes } from "./c2d/downpour.js";
import { drawTornado } from "./c2d/tornado.js";
import { paintClouds } from "./c2d/clouds.js";
import { paintSkyCover, skyMask } from "./c2d/skycover.js";
import { lightLevel, lightning, nightLevel, stormForce, stormLevel, wetLevel } from "../game/daynight.js";
import { moonGlow } from "../game/sky.js";
import { drawBarriers, drawSigns } from "./c2d/streets.js";
import { drawBridge, drawFerries, drawPiers } from "./c2d/structures.js";
import { drawChannel, drawEstero } from "./c2d/estero.js";
import { drawLandmark, drawLote, drawParcels } from "./c2d/landmarks.js";
import { showOnStage, stageClearing, beachShowS } from "../game/nativityShow.js";
import { beachCrowd } from "../game/newYear.js";
import { drawAttractions, drawFeriaNightEffects } from "./c2d/attractions.js";
import { drawPuntaGates, drawPuntaNight } from "./c2d/punta.js";
import { drawDrummer } from "./c2d/villa.js";
import { drawSeasonFixtures, isSeasonArch, seasonArchTouchesCrown } from "./c2d/seasons.js";
import { seasonFixtures } from "../content/seasons.js";
import { drawCentroStructures } from "./c2d/centro.js";
import { drawMunicipalTunnel, drawTunnelUnderside } from "./c2d/municipalTunnel.js";
import { sink3d, sinkAt, claimed3d, isMixedFrame } from "./sink3d.js";
import { closeShadows, openShadows, shadowGroup } from "./c2d/shadows.js";
import { beginFloraBatch, endFloraBatch, paintTreeCrowns } from "./c2d/flora.js";
import { flushOverBodies } from "./c2d/bodies.js";
import { beginAvatarSprites } from "./c2d/avatar2d.js";
import {
  drawAnimal, drawArcadeCoin, drawBeachBall, drawMatch, drawBoat, drawCar, drawPed, drawSchool,
  drawPlayer, drawParkWalk, drawShowGuest, drawShootoutPlayer, drawPlayerCarrying, drawTargetCustomer, drawTrain, drawVendor,
  paintVehicle, paintVehicleModel, vehicleModelBounds,
} from "./c2d/entities.js";
import {
  drawCompass, drivingHudAlpha, drawCrossingHud, drawDebugGrid, drawMinimap,
  drawNightVignette, drawPoiNames, drawPoiTags, drawRain, drawRainSplash,
} from "./c2d/hud.js";
import { drawEditorWorld } from "./c2d/editorWorld.js";
import HUD from "../assets/hud.json" with { type: "json" };
import { alphaColor, upright } from "./c2d/primitives.js";
import { paintSpeedLines } from "./c2d/systemShapes.js";
import { beginCameraFrame, cameraAffine, mapEye, worldToScreen } from "./camera.js";

// ---- Main render ----------------------------------------------------------
// Overlay mode (legacy full-hybrid experiment): Pixi draws the world +
// entities below this canvas. Kept for testing; the shipped balance is
// canvas2d world + a Pixi LANDMARKS layer above (see setPixiLandmarks).
let OVERLAY = false;
function setOverlayMode(v) { OVERLAY = !!v; }
// When true, the Pixi layer above draws landmark STRUCTURES (stadium
// gradas + tunnel roof); canvas2d then only paints their ground (césped).
let PIXI_LANDMARKS = false;
function setPixiLandmarks(v) { PIXI_LANDMARKS = !!v; }
// Landmark types the Pixi layer now owns (kept in sync with scene.js
// _MIGRATED) — canvas skips these when the Pixi layer is active. Empty for
// now: the church→Pixi pilot wasn't visible, so canvas draws all landmarks
// until the Pixi landmark path is verified.
const PIXI_MIGRATED = new Set();

// LAS GAVIOTAS, por encima de todo: antes, dónde se va a tirar cada una, marcado en el suelo.
function drawGulls(view, marks) {
  const seen = (b) => b.x > view.x0 - 60 && b.x < view.x1 + 60 && b.y > view.y0 - 60 && b.y < view.y1 + 60, raid = state.gullRaid?.birds || [];
  if (marks) for (const b of raid) drawDiveMark(b);
  for (const flock of [gulls, ...gullFlocks.map((f) => f.birds), raid]) for (const b of flock) if (seen(b)) drawGull(b);
}
function render(t, sharedCamera = null, opts = null) { // t en SEGUNDOS (ver src/game/index.js)
  if (!ctx) return;
  beginAvatarSprites(); // los sprites de Tsuru nuevos de este cuadro (`c2d/avatar2d.js`)
  // LA PASADA DE RECOLECCIÓN (`three/collector.js`): los mismos pintores con el sumidero 3D puesto y un
  // lienzo de un píxel; lo que se levanta se entrega en metros y lo plano no importa. Termina con el mundo:
  // ni gaviotas en pantalla, ni lluvia, ni noche, ni minimapa — eso es de la vista, no de la escena
  const COLLECT = !!opts?.collect;
  // …y LA PASADA DE PANTALLA, para cuando el mundo lo pinta three (`?render=full`): el lienzo queda transparente
  // encima de la escena y sólo lleva lo que es de la vista —gaviotas que cruzan, los textos que el juego dice, el
  // tornado, la noche con sus pozos de luz, la lluvia, el minimapa y la brújula—, con el mismo marco de cámara
  const SCREEN_ONLY = !!opts?.screenOnly;
  // …y LA PASADA DE ENCIMA del mundo mixto (`Renderer.js`): lo mismo que en 2D después del mundo —la noche con sus
  // pozos, la lluvia, el relámpago, el minimapa— en un lienzo propio sobre la capa 3D, que así queda bajo el tinte
  const OVER_ONLY = !!opts?.overOnly;
  const prof = window.__prof;
  let phaseT = prof ? performance.now() : 0;
  const phase = (key) => {
    if (!prof) return;
    const now = performance.now();
    prof[key] = (prof[key] || 0) + now - phaseT;
    phaseT = now;
    splitT = now;
  };
  // …y dentro de una fase, sus PARTES (`ePeds`, `eTraffic`, `eCentro`…) con su propio reloj, para que
  // la fase siga midiendo la sección entera. Así se encontró que la cola de cuerpos 3D era el 60 % del
  // render en el centro y la gente y el tráfico menos de medio milisegundo.
  let splitT = phaseT;
  const split = (key) => {
    if (!prof) return;
    const now = performance.now();
    prof[key] = (prof[key] || 0) + now - splitT;
    splitT = now;
  };
  // `lastT` alimenta `timeMs`, que es un contrato con nombre que los registros
  // de actores usan en MILISEGUNDOS (`rate` está afinado ahí). El arreglo no es
  // renombrar ese contrato: es que deje de haber un reloj SIN nombre. Uno de
  // los dos dice en qué unidad está.
  setLastT(t * 1000);
  const cw = canvas.width, ch = canvas.height;
  const fallbackVw = cw / dpr, fallbackVh = ch / dpr;
  // Renderer.js normally supplies this. The fallback keeps direct diagnostic
  // imports useful while still going through the same authority.
  const camera = sharedCamera || beginCameraFrame({
    viewportWidth: fallbackVw, viewportHeight: fallbackVh,
  });
  const vw = camera.viewportWidth, vh = camera.viewportHeight;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, vw, vh);

  const cam = camera;
  const rot = camera.rotation;
  const view = camera.view;

  // World transform (zoomed), resolved once for every backend by camera.js.
  ctx.setTransform(...cameraAffine(camera, dpr));
  world: {
  if (SCREEN_ONLY || OVER_ONLY) break world;
  if (!COLLECT) openShadows(ctx, isMixedFrame());   // todas las sombras del cuadro se funden en una (`shadows.js`)
  const fixtures = seasonFixtures(view);
  const arches = fixtures.filter(isSeasonArch);
  const deferredCrowns = {
    underRoof: [], overRoof: [], overArches: [],
    overlapsArch: arches.length ? (tree, radius) => arches.some((arch) => seasonArchTouchesCrown(arch, tree, radius)) : null,
  };
  // Los rótulos se contragiran para seguir siendo LEGIBLES: un nombre de calle
  // de lado no es un nombre de calle. Antes el ángulo viajaba de aquí en
  // `ctx.__worldRot`, y ese canal sólo sabía del giro de la CÁMARA: un rótulo
  // dentro de algo ya girado —la placa de un patrocinador sobre el ángulo de su
  // manzana— salía torcido igual. `upright` en `primitives.js` lo lee de la
  // MATRIZ, que sabe de los dos, así que no hace falta pasarle nada.

  if (!OVERLAY) {
    // Sky/water everywhere (drawn in world coords across viewport)
    const _pt0 = performance.now();
    if (!COLLECT) drawWaterAll(view, t);
    if (window.__prof) { window.__prof.water += performance.now() - _pt0; window.__prof.n++; }
    // Boats (behind land) — the Balneario boat is drawn LATER, above its
    // inner-water fill (which drawWorld2D paints), or it'd be hidden.
    for (const b of boats) {
      if (b.balneario || b.x < view.x0 - 80 || b.x > view.x1 + 80
        || b.y < view.y0 - 80 || b.y > view.y1 + 80) continue;
      drawBoat(b);
    }
    // LOS BANCOS DE ATÚN, with the land pass: a school works the surface out in
    // the gulf and the pangas that found it turn around its edge. They sit here
    // with the ambient boats because they are the same kind of thing — offshore
    // life on open water, behind the coastline.
    for (const sc of schools) {
      if (sc.x < view.x0 - 240 || sc.x > view.x1 + 240
        || sc.y < view.y0 - 240 || sc.y > view.y1 + 240) continue;
      drawSchool(sc, t);
    }
    // Painterly 2-D world from resident tiles: land silhouette + road strokes +
    // buildings + palms/trees (replaces the corridor's global-array drawers).
    drawWorld2D(view, t, deferredCrowns);
    drawEditorWorld(view, "districts");
    if (!COLLECT) drawPoiTags(view, ZOOM);   // real business names, small, over the ground
  }
  phase("world");
  // Hand-drawn set pieces the painterly pass doesn't cover: the Muelle de
  // Cruceros deck (its BRIDGE surface cells are drivable but not painted by
  // the vector road pass) and the Mata de Limón suspension bridge.
  // El manglar: ground, so it goes with the world pass — over the land
  // silhouette (it grows out of the bank, not behind it) and under the channel,
  // the boats and everything the crossing floats on top of them.
  drawMangroves(view, t);
  drawChannel(view, t); // la corriente + las boyas: the estero's navigable lane
  drawPiers(view);      // the muelles, each a polyline deck over the water
  drawBridge(view);
  drawFerries(view);   // the two ferries + their berths, over the water
  drawEstero(view, t); // pangas, cardúmenes, gaviotas y raíces — sólo en travesía
  drawMunicipalTunnel(view, false);
  drawBarriers(view);
  drawSigns(view);      // ALTO, semáforos, paradas, zebras, topes
  drawEditorWorld(view, "elements");
  beginFloraBatch();   // los árboles de las escenas (patios, parques): sombras primero, copas después
  drawParcels(view);   // church + sponsor slots (their ground is in the acera pass)
  phase("setpieces");
  // EL AGUACERO SOBRE EL SUELO, antes de que se dibuje nada que ande encima:
  // el agua está en la calle, no sobre los carros ni sobre la gente.
  const stormNow = stormLevel();
  if (stormNow > 0) {
    drawFloodedStreets(view, stormForce(), wetLevel());
    drawRoadSplashes(view, t, stormForce());
  }

  // La feria del malecón — the rides and DJ Urtech, with the landmarks because
  // that is what they are: things standing on ground somebody else painted.
  drawAttractions(view, t);
  drawPuntaGates(view, t);   // el arco del Muelle de Cruceros, por encima de calle y muelle
  // Landmarks (the bridge has its own drawer)
  for (const lm of W.LANDMARKS) {
    // Area landmarks can span well beyond their anchor (Parque Marino's exact
    // residual is multi-component). Cull their emitted extent, not only the
    // label point, or a valid pool disappears while its lawn is still visible.
    const lhw = (lm.w || 0) / 2, lhh = (lm.h || 0) / 2;
    if (lm.x + lhw < view.x0 - 60 || lm.x - lhw > view.x1 + 60) continue;
    if (lm.y + lhh < view.y0 - 160 || lm.y - lhh > view.y1 + 160) continue;
    if (lm.type === "bridge") continue; // the Mata bridge has its own drawer (drawBridge)
    if (PIXI_LANDMARKS && PIXI_MIGRATED.has(lm.type)) continue; // Pixi draws these now
    drawLandmark(lm);
  }
  // Sponsored lotes from the remote content (billboards / storefronts).
  // A lote that claims a PARCEL has no coordinates of its own — drawParcels
  // paints it inside that parcel's slot, so it must not also be drawn here.
  for (const lo of content.lotes) {
    if (lo.parcel) continue;
    if (lo.x < view.x0 - 60 || lo.x > view.x1 + 60 || lo.y < view.y0 - 60 || lo.y > view.y1 + 60) continue;
    drawLote(lo);
  }
  endFloraBatch();
  phase("landmarks");
  // Pedestrians, traffic (Pixi's in hybrid mode)
  if (!OVERLAY) {
    // Balneario boat: above the inlet water, below the swimmers.
    for (const b of boats) {
      if (!b.balneario || b.x < view.x0 - 80 || b.x > view.x1 + 80
        || b.y < view.y0 - 80 || b.y > view.y1 + 80) continue;
      drawBoat(b);
    }
    if (prof) prof.pedCandidates = (prof.pedCandidates || 0) + pedestrians.length;
    const stage = stageClearing();
    for (const pe of pedestrians) {
      if (stage && (pe.x - stage.x) ** 2 + (pe.y - stage.y) ** 2 < stage.r ** 2) continue;
      if (pe.x < view.x0 - 20 || pe.x > view.x1 + 20) continue;
      if (prof) {
        prof.pedXPass = (prof.pedXPass || 0) + 1;
        if (pe.y < view.y0 - 20 || pe.y > view.y1 + 20)
          prof.pedYCulled = (prof.pedYCulled || 0) + 1;
      }
      if (pe.y < view.y0 - 20 || pe.y > view.y1 + 20) continue;
      drawPed(pe);
    }
    for (const pe of beachCrowd(view, beachShowS())) drawPed(pe);   // la fiesta de Año Nuevo, en la playa del Faro
    split("ePeds");
    // …and the ball each mejenga is played with, among its players
    for (const G of beachGames) {
      if (G.ball.x < view.x0 - 20 || G.ball.x > view.x1 + 20) continue;
      drawBeachBall(G);
    }
    for (const g of activeGrounds()) drawMatch(g, view);
    // los carros, en dos pasadas: primero todas las sombras y después las carrocerías (`drawCar`)
    const parkedIn = parked.filter((pk) => !(pk.x < view.x0 - 20 || pk.x > view.x1 + 20 || pk.y < view.y0 - 20 || pk.y > view.y1 + 20));
    shadowGroup(() => { for (const pk of parkedIn) drawCar(pk, "shadow"); });
    for (const pk of parkedIn) drawCar(pk, "body");
    for (const vn of vendors) {
      if (vn.x < view.x0 - 20 || vn.x > view.x1 + 20 || vn.y < view.y0 - 20 || vn.y > view.y1 + 20) continue;
      drawVendor(vn, t);
    }
    for (const an of animals) {
      if (an.x < view.x0 - 20 || an.x > view.x1 + 20 || an.y < view.y0 - 20 || an.y > view.y1 + 20) continue;
      drawAnimal(an);
    }
    if (prof) prof.trafficCandidates = (prof.trafficCandidates || 0) + traffic.length;
    const carsIn = [];
    for (const car of traffic) {
      if (car.x < view.x0 - 20 || car.x > view.x1 + 20) continue;
      if (prof) {
        prof.trafficXPass = (prof.trafficXPass || 0) + 1;
        if (car.y < view.y0 - 20 || car.y > view.y1 + 20)
          prof.trafficYCulled = (prof.trafficYCulled || 0) + 1;
      }
      if (car.y < view.y0 - 20 || car.y > view.y1 + 20) continue;
      carsIn.push(car);
    }
    shadowGroup(() => { for (const car of carsIn) drawCar(car, "shadow"); });
    for (const car of carsIn) drawCar(car, "body");
    split("eTraffic");
    for (const tr of trains) {
      if (tr.x < view.x0 - 140 || tr.x > view.x1 + 140 || tr.y < view.y0 - 140 || tr.y > view.y1 + 140) continue;
      drawTrain(tr, t);
    }
  }
  // EL CENTRO CÍVICO, DESPUÉS DE LA GENTE Y DEL TRÁFICO. Sus edificios se levantan: la tapa y las
  // paredes se corren hacia afuera del centro de la pantalla y pisan el suelo que queda DETRÁS. Lo
  // que camina por ahí está tapado de verdad; pintado después, un peatón salía parado en el techo.
  // Nunca tapa lo que está delante, porque un cuerpo sólo se corre alejándose de la cámara.
  drawCentroStructures(view, deferredCrowns.underRoof);
  paintTreeCrowns(deferredCrowns.overRoof);
  drawSeasonFixtures(fixtures);
  drawDrummer(view);
  split("eCentro");
  // EL TÚNEL BAJO LA MUNICIPALIDAD, por el velo: sólo con el carro DEBAJO del edificio, sólo dentro de su
  // huella y antes del carro; el edificio traslúcido y su oficina van encima (`flushOverBodies`)
  drawTunnelUnderside(view);
  // Arcade collectable coins on the streets (en la pasada de recolección no: se hornearían en el suelo)
  if (!COLLECT && !state.attract && state.arcadeCoins && state.arcadeCoins.length) {
    for (const c of state.arcadeCoins) {
      if (c.x < view.x0 - 20 || c.x > view.x1 + 20 || c.y < view.y0 - 20 || c.y > view.y1 + 20) continue;
      drawArcadeCoin(c, t);
    }
  }
  // Particles
  if (!COLLECT) for (const pt of state.particles) {
    ctx.globalAlpha = Math.max(0, pt.life);
    ctx.fillStyle = pt.c;
    ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  // El vehículo estacionado y el peatón conservan sus posiciones independientes. NADA de esto va en el SUELO DE
  // CERCA (`three/ground.js`, sumidero con `ground`): su textura se pinta una vez por trozo y lo que pasa por ahí
  // —el aro de la clienta, la carga, los faros— quedaba horneado donde estaba ese cuadro
  if (showOnStage()) drawShowGuest();
  if (!state.attract && !showOnStage() && !sinkAt(state.p.x, state.p.y, "player")?.ground) {
    if (state.shootout) drawShootoutPlayer(state.shootout, state.p, state.veh);
    else if (state.parkWalk) drawParkWalk(state.parkWalk, state.p, state.veh);
    else {
      drawTargetCustomer(t);
      // tu vehículo, en el mundo mixto, también va en 3D (`claimed3d("player")`)
      claimed3d("player", () => {
        const SK = sink3d();
        if (SK) SK.mark("player");
        if (OVERLAY) drawPlayerCarrying(state.p, state.veh);
        else drawPlayer(state.p, state.veh);
        if (SK) SK.mark(null);
      });
    }
  }
  // …sin nube encima cuando la cámara va a pie, que ahí las nubes del mapa no salen
  closeShadows(COLLECT || state.parkWalk ? null : skyMask(ctx, view, t));
  split("ePlayer");
  // los toldos de los quioscos: el carro entra DEBAJO a recoger (`bodies.js → flushOverBodies`)
  flushOverBodies();
  paintTreeCrowns(deferredCrowns.overArches);
  split("eOverBodies");
  // True over-player layer. Covered lanes and stadium roofs live here while
  // physics independently decides whether the vehicle may drive below them.
  drawEditorWorld(view, "roofs");
  if (!OVERLAY) drawGulls(view, !COLLECT);
  }
  if (COLLECT) return;
  if (opts?.worldOnly) {
    // el mundo mixto: la luz multiplica el lienzo del mundo aquí, bajo la escena 3D
    paintFrameLight(camera, view, vw, vh, weatherColors().tint, lightLevel());
    return;
  }
  // Floats — `+ CHURCHILL`, `+₡250`, `¡SE DERRITIÓ!`, lo que dice el cliente.
  // Se paran contra el mundo: son lo que el juego te está DICIENDO, y en El
  // Cocal —la única etapa de canto— salían todos de lado.
  if (state.floats.length) {
    ctx.font = "bold 12px 'Space Grotesk', sans-serif";
    ctx.textAlign = "center";
    for (const f of state.floats) {
      ctx.globalAlpha = Math.max(0, 1 - f.t / f.ttl);
      ctx.fillStyle = f.color;
      // la subida va DESPUÉS de enderezar: es de pantalla, no del mundo
      const stood = upright(ctx, f.x, f.y, rot);
      ctx.fillText(f.text, stood ? 0 : f.x, (stood ? 0 : f.y) - (f.rise || 0));
      if (stood) ctx.restore();
      ctx.globalAlpha = 1;
    }
  }

  // EL TORNADO, sobre el mundo y bajo la interfaz: es una cosa del mundo, con
  // posición propia, y hay que poder verlo llegar por encima de la calle.
  // (en el mundo mixto el embudo es 3D: `three/storm3d.js`)
  if (!OVER_ONLY && !SCREEN_ONLY) drawTornado(view);

  // Debug coordinate grid (topmost world-space layer)
  if (state.debug) { drawDebugGrid(view, ZOOM); drawPoiNames(view, ZOOM); }
  phase("entities");

  // LA SOMBRA DE LAS NUBES (`c2d/skycover.js`): la silueta de cada nube corrida por el sol, en el marco del mundo y
  // ENCIMA de todo lo del mundo —el suelo, los techos, el tráfico, tu vehículo y, en el mundo mixto, la escena 3D de
  // abajo—, así la nube pasa sobre el puerto entero. Antes de la noche: de noche no hay sol que la tire
  // Durante el cambio de cámara, las nubes y su sombra se desvanecen junto
  // al minimapa. Cortarlas al bajarse hacía parpadear la cuadra entera.
  const mapSky = !state.parkWalk || SCREEN_ONLY;
  if (mapSky) paintSkyCover(ctx, view, t);
  // Overlays
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const C = weatherColors();
  // LOS POZOS DE LUZ SON DE LA NOCHE **Y DE LA TORMENTA**. Un cielo cerrado a
  // mediodía prende el alumbrado, y si el compositor sólo mirara el nombre del
  // clima esas lámparas se dibujarían sin abrir su pozo — el mismo error que
  // tenía la noche, otra vez.
  const lit = lightLevel();
  // LA LUZ DEL CUADRO (`c2d/nightlights.js`, `render/lightModel.js`): el cielo y las lámparas en un mapa de luz que
  // multiplica lo pintado. En el mundo mixto ya la puso la pasada del mundo, sólo sobre el lienzo (lo 3D lo alumbran
  // sus propias luces), así que la de encima no la repite
  if (!SCREEN_ONLY && !OVER_ONLY) paintFrameLight(camera, view, vw, vh, C.tint, lit);
  if (lit > 0.001) {
    const toScreen = (wx, wy) => worldToScreen(camera, wx, wy);
    // CON LA CÁMARA BAJANDO, estos brillos siguen en el plano del mapa mientras la escena ya se mira de otro lado: se veían luces
    // sueltas prendiéndose y apagándose. Se van apenas arranca (`glow`), y de ahí las pone la escena.
    const glow = SCREEN_ONLY ? opts.glow ?? 0 : 1;
    if (glow > 0) {
      ctx.save(); ctx.globalAlpha = glow; drawFloodlightGlows(toScreen, camera); ctx.restore();
      drawStreetHalos(view, toScreen, camera.zoom, lit * glow, isMixedFrame() || SCREEN_ONLY ? mapEye().h : 0);
      if (!SCREEN_ONLY) drawFeriaNightEffects(view, t, toScreen, camera.zoom);
      drawPuntaNight(camera, t, toScreen, nightLevel() * glow);   // el haz del Faro
    }
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  // LAS NUBES, entre la cámara y el puerto (`c2d/clouds.js`): después de la noche —tienen su propia paleta— y antes
  // de la lluvia, que cae entre ellas y uno. Tu vehículo se sigue viendo a través
  if (mapSky) paintClouds(ctx, camera, (wx, wy) => worldToScreen(camera, wx, wy), t, state.attract ? null : state.p);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  // LA LLUVIA ENTRA CON LA RAMPA, no con el nombre: primero el cielo plomizo,
  // después el agua. Antes caía a plomo en el mismo cuadro en que el clima
  // cambiaba, que es lo que hacía que una tormenta se sintiera un interruptor.
  const storm = stormLevel();
  if (storm > 0) {
    // la lluvia en 3D cae en la escena (`three/storm3d.js`); la del lienzo, sólo sin 3D debajo
    if (!SCREEN_ONLY) drawRain(vw, vh, t, stormForce());
    // …y lo que revienta en el vidrio. Va DESPUÉS de las rayas porque está más
    // cerca: una gota en el parabrisas tapa la lluvia del fondo, no al revés.
    drawRainSplash(vw, vh, t, stormForce());
  }
  const night = nightLevel();
  if (night > 0.001) {
    // Esta capa se desvanece al bajar la cámara. En el mapa, dejar que la
    // claridad de la luna alcance las calles de los extremos de la pantalla.
    ctx.save(); ctx.globalAlpha = night * (0.60 - 0.30 * moonGlow());
    drawNightVignette(vw, vh);
    ctx.restore();
  }
  // EL RELÁMPAGO va encima de TODO —del tinte, de la lluvia, del viñeteado—
  // porque un relámpago ilumina la escena entera y no una capa de ella. Dura
  // fracciones de segundo, así que es lo único de la tormenta que se dibuja como
  // un destello y no como un estado.
  const bolt = SCREEN_ONLY ? 0 : lightning();
  if (bolt > 0) {
    const flash = HUD.weather.lightning;
    ctx.fillStyle = alphaColor(flash.rgb, bolt * flash.alphaMax);
    ctx.fillRect(0, 0, vw, vh);
  }

  if (!state.attract) {
    // Performance harness escape hatch. The normal game never defines this;
    // smoke-perf interleaves the same scene with/without the map so its cost is
    // measured instead of guessed. Keep the direct section timer as the second
    // witness beside whole-frame time.
    const driving = drivingHudAlpha(t);
    ctx.save();
    ctx.globalAlpha = driving;
    if (driving && window.__perfFlags?.minimap !== false) {
      const _miniT0 = window.__prof ? performance.now() : 0;
      drawMinimap(vw, vh, t);
      if (window.__prof) window.__prof.minimap = (window.__prof.minimap || 0)
        + performance.now() - _miniT0;
    }
    if (driving && window.__perfFlags?.compass !== false) drawCompass(vw, vh, camera);
    ctx.restore();
    drawCrossingHud(vw, vh);
  }
  phase("overlays");

  // EL VIENTO DE VELOCIDAD. The one vehicle effect drawn in SCREEN space, which
  // is why it lives up here in the overlay pass with the minimap and the rain
  // rather than in `drawPlayer` with the wake and the swirls — and why it sat
  // at the bottom of this function for a year with no name on it. It is a
  // selectable effect now (`src/assets/effects.json` -> `speedLines`); a
  // vehicle that does not list it simply does not draw it.
  if (!state.attract) {
    for (const { id, effect, cfg } of vehicleEffects(state.vehicleKey)) {
      if (id !== "speedLines" || effect.layer !== "screen") continue;
      paintSpeedLines(ctx, vw, vh, cfg, state.p.speed);
    }
  }
}

export { setupCanvas, render, paintVehicle, paintVehicleModel, vehicleModelBounds, setOverlayMode, setPixiLandmarks };

// LA LUZ SOBRE LO PINTADO: el cielo y las lámparas en vista (`drawNightLights`), con el zoom de la cámara porque el
// pozo de una lámpara es una distancia del mundo
function paintFrameLight(camera, view, vw, vh, tint, lit) {
  setLightZoom(ZOOM);
  drawNightLights(vw, vh, view, tint, (wx, wy) => worldToScreen(camera, wx, wy), lit);
}
