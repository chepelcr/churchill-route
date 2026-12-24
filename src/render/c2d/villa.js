import LIGHTS from "../../assets/lights.json" with { type: "json" };
import { emitLight } from "./nightlights.js";
import { hexRgb } from "../lightModel.js";
import { mailSlot, postcardAt, postcardShown, handoffAt } from "../../domain/villaDelivery.js";
import { band, dressForVilla, handItems } from "../../avatar/holiday.js";
import { lookFor } from "../../avatar/people.js";
import { DEFAULT_AVATAR } from "../../avatar/index.js";
import { state } from "../../game/state.js";
import { passengerGate, guestAt } from "../../game/villaGuests.js";
import { dockEdge } from "../../domain/carousel.js";
import { glowStepM, rampEnd } from "../../domain/villaAccess.js";
import { lanternDesign, sealPoints, GIFT_LEVELS, SEAL_Y, SEAL_R } from "../../domain/villaLights.js";
import { activeNativity } from "../../content/seasons.js";
import { rail } from "./nativity.js";
import { parade, paths, accessRails, ridePhase, deckHeight } from "../../game/villa.js";
import { PX_PER_M } from "../../domain/units.js";
import { sink3d } from "../sink3d.js";
import { makeRig } from "./rig3d.js";
import { queueOverLike } from "./bodies.js";
import { ctx } from "./gfx.js";
import { paintAvatarSprite } from "./avatar2d.js";
import { christmasFrame } from "./christmasCarousel.js";
import MATERIALS from "../../assets/materials.json" with { type: "json" };
import VEHICLE_REG from "../../assets/vehicles.json" with { type: "json" };
import { VEHICLE_MEDIUM } from "../../domain/vocabulary.generated.js";

const V = MATERIALS.seasons.villa;
const gold = V.gold, cream = V.cream, red = V.red, pine = V.pine;

// Una tabla curva por cada franja del muelle hasta el anillo de embarque.
function dock(R,radius,left,right,outer,sign) {
  const point = u=>[u, sign*dockEdge(radius,u), 0.81];
  const arc = Array.from({length:25},(_,i)=>point(left+(right-left)*i/24));
  for(let i=1;i<arc.length;i++) {
    const a=arc[i-1], b=arc[i];
    R.poly([a,b,[b[0],outer,0.81],[a[0],outer,0.81]],V.planks);
  }
  R.line(arc,0.04,gold);
}

function deck(R, item) {
  handrails(R, item);
  R.at(0.07, () => {
    for (const [x, a, b, width, axis] of paths(item)) {
      // LA ENTRADA ES UNA RAMPA LUMINOSA DE ANCHO COMPLETO, para todos: tablas, una tira de luz cruzada cada
      // `glowStepM`, dos que corren por los bordes, los costados cerrados y el muelle hasta el anillo de embarque.
      if (a < 0 && axis !== "u") {
        const end = rampEnd(item.widthM / 2), half = width / 2, left = x - half, right = x + half;
        const z = v => deckHeight(item,x,a,b,v,axis), bottom = z(a), top = z(end);
        const wood = activeNativity()?.foliage || [V.wood, V.deck, V.planks];
        const count = Math.ceil((end - a) / 0.32);
        for (let i = 0; i < count; i++) {
          const v0 = a + (end - a) * i / count, v1 = a + (end - a) * (i + 1) / count;
          R.poly([[left,v0,z(v0)],[right,v0,z(v0)],[right,v1,z(v1)],[left,v1,z(v1)]], wood[i % 3 ? 2 : 1]);
          R.line([[left,v0,z(v0)],[right,v0,z(v0)]],0.014,V.joint);
        }
        for (const side of [left, right]) R.poly([[side,a,bottom - 0.04],[side,end,bottom - 0.04],[side,end,top]], V.wood);
        const lift = v => z(v) + 0.023;
        for (let v = a + glowStepM / 2; v < end - 0.1; v += glowStepM) {
          R.glowLine([[left + 0.16, v, lift(v)], [right - 0.16, v, lift(v)]], 0.045, V.light);
        }
        for (const side of [left + 0.075, right - 0.075]) R.glowLine([[side,a,lift(a)],[side,end,lift(end)]],0.045,V.light);
        R.glowLine([[left + 0.075,end,top + 0.023],[right - 0.075,end,top + 0.023]],0.045,V.light);
        // Y ALUMBRA: una luz del color de su tira al medio de la rampa (`lights.json → light.ramp`)
        if (!R.shadow && R.ground) {
          const mid = (a + end) / 2, at = R.ground(x, mid), L = LIGHTS.light.ramp;
          emitLight(`rampa:${item.id}:${x.toFixed(2)}:${a.toFixed(2)}`, { x: at[0], y: at[1], rgb: hexRgb(V.light) || undefined,
            intensity: L.intensity, r: (end - a) * L.rK * PX_PER_M, heightM: z(mid) + 0.3, point: true });
        }
        dock(R,item.widthM/2,left,right,end,-1);
        continue;
      }
      // Dividir justo en los cambios de pendiente. Cada esquina es un
      // descanso completo, sin vigas ni remates que atraviesen la calzada.
      const across = axis === "u", half = width/2;
      const exit = item.kind === "carousel" && !across && x>0;
      const start = exit ? item.widthM/2-0.13 : a;
      if (exit) dock(R,item.widthM/2,x-half,x+half,start,1);
      const cuts = [start,b];
      if (!across && item.kind !== "carousel") cuts.push(1.42);
      if (!across && item.kind === "carousel" && paths(item).length === 4) {
        if (x > 0) cuts.push(b-width);
        else cuts.push(a+width);
      }
      cuts.sort((u,v)=>u-v);
      const wood = activeNativity()?.foliage || [V.wood, V.deck, V.planks];
      const row = along => {
        const h = deckHeight(item,x,a,b,along,axis);
        return [-half,half].map(d=>across ? [along,x+d,h] : [x+d,along,h]);
      };
      let board = 0;
      for (let j=1; j<cuts.length; j++) {
        const from = cuts[j-1], length = cuts[j]-from;
        const count = Math.ceil(length/0.32);
        for (let i=0; i<count; i++) {
          const [l,r] = row(from+length*i/count), [u,v] = row(from+length*(i+1)/count);
          R.poly([l,r,v,u], wood[++board%3 ? 2 : 1]);
          R.line([l,r],0.014,V.joint);
        }
      }
    }
  });
}

function handrails(R, item) {
  const palette = { trim: item.trim, foliage: [V.wood, V.pine], lights: item.lights };
  R.at(1.85, () => {
    for (const { from, to, path: [x,a,b,,axis] } of accessRails(item)) {
      const height = (v,t) => {
        const u = from[0] + t * (to[0] - from[0]);
        return deckHeight(item,x,a,b,axis === "u" ? u : v,axis);
      };
      const n = Math.ceil(Math.hypot(to[0]-from[0],to[1]-from[1]) / 1.32);
      // Bordes cerrados al exterior. El canto termina debajo del pasamanos.
      const base = t => {
        const v = from[1]+(to[1]-from[1])*t;
        return [from[0]+(to[0]-from[0])*t,v,height(v,t)];
      };
      const lower = ([u,v,z]) => [u,v,z-0.18];
      for (let i=0; i<n*2; i++) {
        const p=base(i/(2*n)), q=base((i+1)/(2*n));
        R.poly([p,q,lower(q),lower(p)],V.wood);
        R.line([p,q],0.045,V.edge);
      }
      rail(R, from, to, palette, n, height);
    }
  });
}

// EL PABELLÓN: las pasarelas y la base, fijas. En 3D lo que gira lo arma `three/holidayRide.js`; en el lienzo el
// techo se pinta girado con la fase del plato.
export function pavilion(R, item) {
  deck(R, item);
  christmasFrame(R, item, !sink3d(), sink3d() ? { part: "base" } : { spin: ridePhase(item) });
}
// La identidad permanece entre refrescos del catálogo. Los anfitriones se quedan fuera del paso.
const staff = { operator: {}, artisan: {} };
function host(R, item, role, u, v) {
  if (R.shadow) return;
  const [x, y] = R.ground(u, v);
  const profile = lookFor("puerto", role);
  const player = state.parkWalk?.actor;
  const near = player && Math.hypot(player.x - x, player.y - y) < 6 * PX_PER_M;
  const ph = state.villaClock || 0;
  const artisan = role === "artisan";
  const facing = near ? Math.atan2(player.y - y, player.x - x) : item.angle + (artisan ? 1 : -1) * Math.PI / 2;
  const person = { x, y, facing, ph, heightM: 2.24, arms: near ? "wave" : null };
  const trip = state.parkWalk?.visit;
  if (artisan && trip?.gift && trip.id === item.id) {
    const { artisan: hand, v: depth, h, ignite, flash } = handoffAt(trip.elapsed);
    person.facing = item.angle + Math.PI/2;
    person.arms = null;
    person.reach = { R: hand };
    const light = handItems(state.progress?.holiday).light;
    if (light && trip.elapsed < 3.1) R.at(h, () => {
      lantern(R, {...light, power:(light.power ?? 1)*ignite}, .04, depth, h);
      if (flash > 0) R.glow([.04, depth+.21, h-.4], .19*flash, light.glow || cream);
    });
  } else if (artisan && near && !handItems(state.progress?.holiday).light) {
    const h = 1.66 + 0.17 * Math.sin(ph * 2);
    const a = facing - item.angle;
    person.reach = { R: [0.49, h, 0.32] };
    const light = handItems(state.progress?.holiday).light || { shape: "hex", color: V.teal, trim: gold, motif: "wave" };
    R.at(h, () => lantern(R, light, u + 0.49*Math.cos(a) - 0.32*Math.sin(a), v + 0.49*Math.sin(a) + 0.32*Math.cos(a), h, 0.86));
  }
  if (sink3d()) sink3d().avatar?.(staff[role], profile, person);
  else paintAvatarSprite(ctx, profile, { ...person, floorZ: 0, ppm: PX_PER_M, moving: false, force: true, lean: h => { const q = R.P(u,v,h); return [q[0]-x,q[1]-y]; } });
}

export function ride(R, item) {
  host(R, item, "operator", -3.47, -6.37);
  const sink = sink3d();
  if (!sink?.fixedRig) return pavilion(R, item);
  const trip = state.parkWalk?.visit;
  const rider = passengerGate() || trip;
  const chair = rider === trip && trip?.ride && state.player?.avatar?.wheelchair?.enabled;
  sink.holidayRide(item, ridePhase(item), rider?.slot, rider?.gate || 0, chair);
}

export function mailbox(R, item) {
  deck(R, item);
  const trip = state.parkWalk?.visit;
  const guest = guestAt(item);
  const t = trip?.id === item.id ? trip.elapsed : guest ? 4 - guest.wait : 0;
  const seal = state.parkWalk?.postcard?.color || gold;
  const card = postcardAt(t), tilt = card.flap;
  R.at(1.6, () => {
    R.box(0, 0, 0, 0.18, 1, 0.81, pine);
    R.box(0, 0, 0.18, 1.26, 0.88, 0.65, red);
    // La ranura: un hueco poco hondo, forrado de oscuro (piso, techo y costados), con un marco de metal delgado en
    // la cara. Con el piso rojo y hondo se veía un borde ancho, y la carta parecía hundirse en él.
    const { back: slotBack, floor, top: lintel } = mailSlot, lining = 0.325 - slotBack, mid = (0.325 + slotBack) / 2;
    R.box(0, (slotBack - 0.325) / 2, 1.26, 1.53, 0.88, slotBack + 0.325, V.slot);
    R.box(0, mid, 1.26, floor, 0.682, lining, V.slot);
    R.box(0, mid, lintel, 1.53, 0.682, lining, V.slot);
    for (const side of [-1, 1]) {
      R.box(0.391 * side, 0, 1.26, 1.54, 0.1, 0.65, red);
      R.box(0.338 * side, mid, 1.26, 1.53, 0.006, lining, V.slot);
      R.box(0.356 * side, 0.333, 1.238, 1.552, 0.032, 0.024, V.brass);
    }
    R.box(0, 0.333, 1.238, 1.266, 0.744, 0.024, V.brass);
    R.box(0, 0.333, 1.524, 1.552, 0.744, 0.024, V.brass);
    R.box(0, 0, 1.53, 1.68, 0.93, 0.7, red);
    R.box(0, 0, 1.68, 1.76, 1, 0.78, gold);
    R.box(0, 0, 1.76, 1.91, 1.05, 0.8, pine);
    R.poly(R.circle([0, 0.329, 0.85], [1, 0, 0], [0, 0, 1], 0.195, 16), seal);
    R.line([[-0.15, 0.36, 0.85], [0, 0.36, 0.73], [0.15, 0.36, 0.85]], 0.028, cream);
    if (card.received > 0) R.glow([0, .37, .86], .26*card.received, cream);
    const z = 1.53 - 0.24 * Math.cos(tilt), v = 0.332 - 0.24 * Math.sin(tilt);
    R.poly([[-0.34, 0.332, 1.53], [0.34, 0.332, 1.53], [0.34, v, z], [-0.34, v, z]], gold);
    if (t > .4 && postcardShown(card) > 0) drawPostcard(R, card, seal);
  });
}

// La orilla del papel y las tintas se esconden juntas al entrar al buzón (`postcardShown`).
function drawPostcard(R, card, seal) {
  const {v,h,tilt} = card, c = Math.cos(tilt), s = Math.sin(tilt), limit = postcardShown(card);
  const p = (x,y,d=0) => [x, v-y*c+d*s, h+y*s+d*c];
  const rect = (x,y,w,b,color,d) => {
    if (y >= limit) return;
    const top = Math.min(y+b,limit);
    R.poly([p(x,y,d),p(x+w,y,d),p(x+w,top,d),p(x,top,d)], color);
  };
  rect(-.25,0,.5,.31,cream,0);
  rect(-.23,.027,.214,.256,V.teal,.003);
  rect(-.23,.027,.214,.065,pine,.004);
  for (let i=0;i<4;i++) rect(-.163,.09+.035*i,.064,.035,i%2 ? cream : red,.006);
  rect(-.173,.23,.084,.024,gold,.008);
  rect(.131,.178,.093,.11,seal,.004);
  rect(.168,.192,.018,.082,cream,.006);
  rect(.145,.224,.065,.018,cream,.006);
  // Las líneas de la dirección son tinta sobre el papel: tiras planas, no trazos con grosor (en 3D un trazo tiene
  // al menos 5 cm y las tres salían como un ladrillo rojo encima de la postal).
  for (const y of [.054,.098,.142]) {
    if (limit < y+.007) continue;
    const at = i => [.017+.018*i, y+.005*Math.sin(i*1.4)];
    for (let i = 0; i < 11; i++) {
      const [x0,y0] = at(i), [x1,y1] = at(i+1);
      R.poly([p(x0,y0-.005,.005),p(x1,y1-.005,.005),p(x1,y1+.005,.005),p(x0,y0+.005,.005)], red);
    }
  }
}

const profile = dressForVilla(DEFAULT_AVATAR, band, true);
// EL TAMBOR Y SU CORREA se miden para una persona de `DRUM_BODY_M` de coronilla, con el torso del uniforme de la
// banda (`avatar/holiday.js`): el pecho a 0,24 m adelante del eje, la espalda a 0,18 atrás y los hombros a 1,435 m.
// Quien lo toca más alto o más bajo lo lleva a su escala (`scaled`), así la correa sigue su cuerpo y no lo atraviesa.
const DRUM_BODY_M = 2.45;
const torso = { front: 0.239, back: -0.179, shoulder: 1.435 };
function scaled(R, k, lift = 0) {
  const up = ([x, y, h]) => [x * k, y * k, h * k + lift];
  return { ...R,
    line: (p, w, ink) => R.line(p.map(up), w * k, ink),
    poly: (p, ink) => R.poly(p.map(up), ink),
    dot: (p, r, ink) => R.dot(up(p), r * k, ink),
    obox: (p, a, b, d, ink) => R.obox(up(p), ...[a,b,d].map(axis => axis.map(v => v*k)), ink),
    box: (u, v, z0, z1, w, d, ink, a) => R.box(u * k, v * k, z0 * k + lift, z1 * k + lift, w * k, d * k, ink, a) };
}
// Inclinar la correa, el tambor y los puntos de agarre con la columna.
function bowDrum(R, angle) {
  const c = Math.cos(angle), s = Math.sin(angle);
  const tilt = ([x,y,h]) => [x*c + h*s, y, h*c - x*s];
  const point = ([x,y,h]) => {
    const [u,v,z] = tilt([x,y,h-.9]);
    return [u,v,z+.9];
  };
  return { ...R, point,
    poly: (p, ink) => R.poly(p.map(point), ink),
    line: (p, w, ink) => R.line(p.map(point), w, ink),
    dot: (p, r, ink) => R.dot(point(p), r, ink),
    box: (x,y,z0,z1,w,d,ink) => R.obox(point([x,y,(z0+z1)/2]),
      tilt([w/2,0,0]), [0,d/2,0], tilt([0,0,(z1-z0)/2]), ink) };
}
function playDrum(R, beat, k = 1, hideRightStick = false) {
  const reach = {}, sticks = [];
  for (const side of [-1, 1]) {
    if (side > 0 && hideRightStick) continue;
    const phase = (beat + (side > 0 ? 0 : 1)) * Math.PI;
    const raise = Math.pow(Math.abs(Math.sin(phase / 2)), 0.82);
    const hand = [0.32, side * 0.32, 1.37 + 0.18 * raise];
    const [forward, right, height] = R.point ? R.point(hand) : hand;
    reach[side > 0 ? "R" : "L"] = [forward * k, height * k, right * k];
    sticks.push([hand, [0.65 - 0.15 * raise, side * 0.105, 1.29 + 0.55 * raise]]);
  }
  R.at(1.35, () => {
    // LA CORREA es una tira plana que sigue el cuerpo en escuadra: sube por la espalda, pasa por encima del hombro
    // (bajo el ala de la cabeza), baja por el pecho y entra al aro de atrás del tambor. Antes iba recta del cuello
    // al aro y atravesaba los hombros.
    const t = 0.03, w = 0.07, attach = 1.24, rim = 0.59 - Math.sqrt(0.32 ** 2 - 0.21 ** 2);
    for (const side of [-1, 1]) {
      const y = side * 0.21, { front, back, shoulder } = torso;
      R.box(back - t / 2, y, 1.1, shoulder + t, t, w, gold);
      R.box((front + back) / 2, y, shoulder, shoulder + t, front - back + 2 * t, w, gold);
      R.box(front + t / 2, y, attach - t / 2, shoulder + t, t, w, gold);
      R.box((front + rim) / 2, y, attach - t / 2, attach + t / 2, rim - front, w, gold);
    }
    // El casco redondo: 48 caras, de a tres por paño (dieciséis paños rojos y blancos), y la cuerda en zigzag
    // tensada por fuera, de borde a borde de cada paño.
    const sides = 48, panels = 16, per = sides / panels;
    const ring = (h, r = 0.32) => R.circle([0.59, 0, h], [1, 0, 0], [0, 1, 0], r, sides);
    const low = ring(0.9), high = ring(1.27), cordLow = ring(0.93, 0.335), cordHigh = ring(1.24, 0.335);
    for (let i = 0; i < sides; i++) {
      const j = (i + 1) % sides;
      R.poly([low[i], low[j], high[j], high[i]], Math.floor(i / per) % 2 ? red : V.drum);
    }
    for (let i = 0; i < panels; i++) {
      const a = i * per, b = ((i + 1) * per) % sides;
      R.line([i % 2 ? cordLow[a] : cordHigh[a], i % 2 ? cordHigh[b] : cordLow[b]], 0.019, cream);
    }
    R.poly(high, cream);
    for (const r of [low, high]) R.line([...r, r[0]], 0.046, gold);
    for (const stick of sticks) {
      R.line(stick, 0.036, V.stick);
      R.dot(stick[1], 0.039, cream);
    }
  });
  return reach;
}

export function walkEquipment(walk) {
  const gear = handItems(state.progress?.holiday, walk);
  const { light } = gear;
  if (!gear.drum && !gear.cane && !light) return;
  const { x, y, ang } = walk.actor;
  const R = makeRig(ctx, x, y, ang, PX_PER_M, state.cam, "cam", MATERIALS.seasons.shade, 2.8);
  const z = walk.footHeightM || 0;
  const rig = scaled(R, 1, z);
  let reach;
  if (gear.drum) {
    // el tambor a la escala de quien camina: su coronilla cambia con la cámara (`sink.personTopM`)
    const k = (sink3d()?.personTopM?.() ?? DRUM_BODY_M) / DRUM_BODY_M;
    const bow = walk.gaitState?.bow;
    const beat = walk.drumBeat ?? (parade.path.length ? parade.beat : (state.villaClock || performance.now() / 1000) * 2);
    const body = scaled(R, k, z);
    const drum = bow ? bowDrum(body, bow) : body;
    reach = playDrum(drum, gear.hideRightStick ? 1 : beat, k, gear.hideRightStick);
  }
  else if (gear.cane) {
    const { phase, speed } = walk.gaitState;
    const running = speed > 2.9, k = Math.min(1, speed);
    const swing = Math.max(0, -Math.sin(phase * Math.PI * 2)) * k;
    const end = 0.16 + 0.38 * Math.cos(phase * Math.PI * 2) * k;
    const base = running ? 0.32 + swing * 0.18 : swing * 0.23;
    // EL CAYADO DE JOSÉ: del piso, por la mano, hasta pasar la cabeza, y arriba el gancho hacia adelante. El de
    // caramelo va a franjas; el de madera, liso con dos nudos
    const TOP = 1.72, wood = gear.cane === "wood";
    const point = u => [end * (1 - u) + 0.24 * u, 0.46, base + u * 1.12];
    const ink = i => wood ? (i === 5 || i === 11 ? V.joint : V.wood) : i % 2 ? cream : red;
    reach = { R: [0.24, base + 1.11, 0.46] };
    const steps = 22, hookR = 0.13;
    const tip = point(TOP);
    const hook = i => [tip[0] + hookR - hookR * Math.cos(i * Math.PI / 8), 0.46, tip[2] + hookR * Math.sin(i * Math.PI / 8)];
    R.at(1, () => {
      for (let i = 0; i < steps; i++) rig.line([point(TOP * i / steps), point(TOP * (i + 1) / steps)], 0.072, ink(i));
      for (let i = 0; i < 9; i++) rig.line([hook(i), hook(i + 1)], 0.075, ink(i + 1));
    });
    // con el farol encendido, cuelga de la punta del gancho
    if (light && !(walk.visit?.gift && walk.visit.elapsed < 3.1)) {
      const end9 = hook(9);
      R.at(1.1, () => lantern(R, light, end9[0], 0.46, z + end9[2] - 0.08, 0.8));
      R.flush();
      return reach;
    }
  }
  if (light && !gear.drum && !(walk.visit?.gift && walk.visit.elapsed < 3.1)) {
    const x = walk.bellPull ? 0.56 : 0.33 + 0.09 * Math.sin(walk.gaitState.phase * Math.PI * 2);
    reach ??= {};
    reach.L = [x, 1.15, -0.55];
    R.at(1.1, () => lantern(R, light, x, -0.55, z + 1.15));
  }
  R.flush();
  return reach;
}

export function drawDrummer(view) {
  const { x, y, angle, beat, baseM } = parade;
  if (!parade.path.length || x < view.x0 - 35 || x > view.x1 + 35 || y < view.y0 - 35 || y > view.y1 + 35) return;
  queueOverLike({ x, y, paint() {
    const R = makeRig(ctx, x, y, angle, PX_PER_M, state.cam, "cam", MATERIALS.seasons.shade, 2.6);
    const heightM = 2.35, k = heightM / DRUM_BODY_M;
    const reach = playDrum(scaled(R, k, baseM), beat, k);
    const person = { x, y, facing: angle, baseM, heightM, reach };
    const sink = sink3d();
    if (sink) sink.avatar?.(parade, profile, person);
    else paintAvatarSprite(ctx, profile, { ...person, floorZ: 0, ppm: PX_PER_M, moving: true, ph: state.villaClock * 6,
      force: true, lean: h => { const p = R.P(0, 0, h); return [p[0] - x, p[1] - y]; } });
    R.flush();
  } });
}

// EL FAROL ES EL REGALO DE UN REY (`villaLights.js → lanternDesign`): el cofre, el vaso o el relicario del pesebre,
// por pisos con las tintas de su rey y el sello de 4, 6 u 8 puntas en dos caras, con su luz. Cuelga de (x, y, z).
// Los pisos son los del regalo (`villaLights.js → GIFT_LEVELS`), los mismos que talla `costumes.js → giftBody` en 3D.
function lantern(R, light, x, y, z, size = 1) {
  const d = lanternDesign(light);
  const ink = { body: d.color, metal: d.trim, dark: d.accent };
  const levels = GIFT_LEVELS[d.shape], n = d.shape === "chest" ? 4 : 8;
  const sway = 0.075 * Math.sin((state.villaClock || 0) * 2.1);
  const p = (u, v, h) => [x + size * (u + h * sway), y + size * v, z + size * h];
  // de la altura del regalo (-2.2 abajo, 2.85 arriba) a la del farol, colgado bajo su argolla
  const H = (lift) => -0.16 - (2.85 - lift) / 5.05 * 0.52, Rr = 0.24;
  const ring = (lift, k) => Array.from({ length: n }, (_, i) => {
    const a = (i + 0.5) * Math.PI * 2 / n;
    return p(Rr * k * Math.cos(a), Rr * k * Math.sin(a), H(lift));
  });
  // la argolla y su poste
  R.line([p(-0.07, 0, -0.07), p(0, 0, 0), p(0.07, 0, -0.07), p(0, 0, -0.14)], 0.024 * size, d.trim);
  R.line([p(0, 0, -0.1), p(0, 0, H(levels.at(-1)[0]))], 0.03 * size, d.trim);
  let prev = null;
  for (let l = 0; l < levels.length; l++) {
    const [lift, k] = levels[l], pts = ring(lift, k);
    if (prev) for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      R.poly([prev[i], prev[j], pts[j], pts[i]], ink[levels[l - 1][2]]);
    }
    if (l === 0 || l === levels.length - 1) R.poly(pts, ink[levels[l][2]]);
    prev = pts;
  }
  // el sello en las dos caras de los costados: herraje, esmalte y luz
  const mid = H(SEAL_Y[d.shape]), points = sealPoints(d.motif);
  const star = (cx, r, count, side, color) => {
    const m = count === 4 ? 4 : count * 2;
    R.poly(Array.from({ length: m }, (_, i) => {
      const a = i * Math.PI * 2 / m, rr = m > 4 && i % 2 ? r * 0.42 : r;
      return p(side * cx, rr * Math.sin(a), mid + rr * Math.cos(a));
    }), color);
  };
  const face = Rr * Math.cos(Math.PI / n) + 0.01;
  for (const side of [-1, 1]) {
    // el radio del herraje, de celdas del regalo a la escala del farol (5,05 celdas de alto en 0,52 m)
    const r = SEAL_R[d.shape] * 0.52 / 5.05;
    star(face, r, points, side, d.trim);
    star(face + 0.004, r * 0.65, 4, side, d.enamel);
  }
  const power = d.power * (d.pulse ? 0.86 + 0.14 * Math.sin((state.villaClock || 0) * 2) : 1);
  for (const side of [-1, 1]) R.glow(p(side * face, 0, mid), 0.06 * size * power, d.glow);
  R.glow(p(0, 0, mid), 0.08 * size * power, d.glow);
  // Y ALUMBRA (`render/lightModel.js`): una luz del color de su vidrio, con la fuerza y el pulso del farol, en el mismo
  // mapa de luz que los faroles de la calle y, cerca, como foco 3D
  if (!R.shadow && R.ground) {
    const c = p(0, 0, mid), at = R.ground(c[0], c[1]), L = LIGHTS.light.lantern;
    emitLight(light?.id ? `farol:${light.id}` : `farol:${Math.round(at[0])}:${Math.round(at[1])}`, {
      x: at[0], y: at[1], rgb: hexRgb(d.glow) || undefined, intensity: L.intensity * power * size,
      r: L.rM * PX_PER_M * size, heightM: c[2], point: true,
    });
  }
}

// EL FAROL DEL VEHÍCULO: el que se colgó en el garaje (`economy.hangOnVehicle`), de un gancho atrás —un poste que
// sube de la carrocería y un brazo hacia atrás con su ganchito—. Lo pinta el juego y lo arma la vista del garaje
// (`three/vehicleTurntable.js`), con el mismo aparejo. `length`/`width` son los medios largos del vehículo, en metros.
export function vehicleLanternDesign(holiday = state.progress?.holiday) {
  return holiday?.lanterns?.find((l) => l.ready && l.id === holiday.vehicleLantern) || null;
}
export function hangLantern(R, light, key, length, width, height, k = 1) {
  if (!light || !Number.isFinite(height) || VEHICLE_REG.vehicles?.[key]?.medium === VEHICLE_MEDIUM.WATER) return;
  const two = VEHICLE_REG.vehicles?.[key]?.kind === "bike";
  const roof = key === "cart" || key === "tuktuk";
  // `k`: el garaje agranda el vehículo para verlo de cerca (`gait.js → FREE_K`), y el gancho y el farol con él
  const x = -length * (roof ? 0.55 : 0.82), y = two ? 0 : width * 0.64;
  const base = height * (roof ? 0.94 : two ? 0.43 : 0.56);
  const top = height + (roof ? 0.84 : 0.68) * k, arm = 0.42 * k, hook = 0.07 * k;
  R.at(top, () => {
    R.line([[x, y, base], [x, y, top], [x - arm, y, top]], 0.052 * k, gold);
    // el ganchito: una vuelta corta en la punta del brazo
    R.line(Array.from({ length: 6 }, (_, i) => [x - arm - hook * Math.sin(i * Math.PI / 5), y, top - hook + hook * Math.cos(i * Math.PI / 5)]), 0.03 * k, gold);
    lantern(R, light, x - arm, y, top - 0.1 * k, 0.9 * k);
  });
}
export function vehicleLantern(R, length, width, height) {
  hangLantern(R, vehicleLanternDesign(), state.vehicleKey, length, width, height);
}

export function workshop(R, item) {
  deck(R, item);
  host(R, item, "artisan", 0, -0.92);
  const guest = guestAt(item);
  R.at(1.9, () => {
    if (guest && !state.parkWalk?.visit?.gift) {
      const lift = 0.16 * Math.sin(Math.PI * guest.wait / 4);
      lantern(R, { shape: "reliquary" }, 0.53, 0.45, 1.7 + lift, 0.82);
    }
    R.box(0, 0, 0, 1.01, 2.9, 1.03, pine);
    R.box(0, 0, 1.01, 1.14, 3.18, 1.18, V.planks);
    for (const z of [0.1, 0.92]) R.box(0,0.53,z,z+0.046,2.88,0.042,gold);
    for (const x of [-1.34, 0, 1.34]) {
      R.box(x,0.55,0.15,0.92,0.1,0.075,red);
      R.box(x,0.55,0.46,0.56,0.48,0.075,gold);
    }
    for (const side of [-1,1]) {
      const arc = Array.from({length: 13}, (_,i) => [side*(i*0.105+0.034),0.586,0.83-0.43*Math.sin(i*Math.PI/12)]);
      R.line(arc,0.106,V.garland);
      for (let j=1;j<arc.length;j+=2) R.glow(arc[j],0.068,j%4===1 ? V.light : red);
    }
    for (const x of [-1.39, 1.39]) {
      R.box(x, 0, 0.9, 3.13, 0.14, 0.14, V.wood);
      for (let i = 0; i < 7; i++) R.box(x, 0, 1.2 + 0.26 * i, 1.32 + 0.26 * i, 0.16, 0.16, gold);
    }
    for (let i = 0; i < 10; i++) {
      const x = i * 0.34 - 1.7;
      R.poly([[x,-0.85,3.35],[x+0.34,-0.85,3.35],[x+0.34,0.85,2.98],[x,0.85,2.98]], i % 2 ? red : cream);
      R.box(x + 0.17, 0.85, 2.78, 3, 0.34, 0.05, i % 2 ? red : cream);
      R.glow([x + 0.17, 0.91, 2.78], 0.05, V.light);
    }
    R.line([[-1.46,0,2.73],[1.46,0,2.73]], 0.075, gold);
    // los tres faroles del taller: los regalos de los tres reyes
    ["vessel", "chest", "reliquary"].forEach((shape, i) => lantern(R, { shape }, (i - 1) * 1.08, 0, 2.73, i === 1 ? 0.58 : 1.21));
  });
}

export function gifts(R) {
  R.at(1.1, () => {
    for (const [x, y, size, color, ribbon] of [[0, -0.4, 1.34, red, gold], [-0.95, 0.39, 0.95, V.teal, cream], [0.82, 0.61, 0.76, gold, red]]) {
      R.box(x, y, 0, size, size, size, color);
      R.box(x, y, size * 0.83, size, size + 0.07, size + 0.07, color);
      for (const side of [-1, 1]) {
        R.box(x, y, 0, size + 0.016, side > 0 ? 0.15 : size + 0.08, side > 0 ? size + 0.08 : 0.15, ribbon);
        R.line([[x,y,size],[x + side * 0.33,y,size + 0.23],[x + side * 0.35,y,size + 0.04],[x,y,size]], 0.09, ribbon);
      }
      R.glow([x, y, size + 0.13], 0.078, V.light);
    }
  });
}
