import { dressForVilla } from "../../avatar/holiday.js";
// LA GENTE EN 3D — el mismo lenguaje que el DJ de la feria: piernas, torso con la camisa de SU
// color, cabeza y pelo, levantados con la perspectiva de la casa y con su sombra al sol.
//
// Antes cada persona era una figura en ALZADO (de pie en la pantalla, la cabeza hacia -y), que en
// un mundo visto desde arriba y con perspectiva se lee como un recorte pegado al piso. Acá la
// persona es un cuerpo: lo que se ve desde arriba son los hombros y la cabeza, y al alejarse de
// la cámara asoma el costado. Es BARATO a propósito —hay cientos de peatones— y por eso no usa el
// aparejo de la feria: un corrimiento por persona (lineal en la altura, con el tope repartido
// sobre su estatura) y `paintSweep` para las paredes, que es lo mismo que usan los carros.
//
// Las medidas y las tintas son del registro (`actors.json → person3d`); el color de la camisa es
// el de siempre —el tono de la INSTANCIA y la saturación/brillo del PAPEL—, así que la multitud
// sigue siendo la misma gente, ahora con cuerpo.
import ACTORS from "../../assets/actors.json" with { type: "json" };
import EFFECTS from "../../assets/effects.json" with { type: "json" };
import { state } from "../../game/state.js";
import { PX_PER_M } from "../../domain/units.js";
import { ctx, hash01 } from "./gfx.js";
import { facingEdges, paintSweep, parallaxOffset } from "./depth.js";
import { sunShadow } from "./shadows.js";
import { sink3d, sinkAt } from "../sink3d.js";
import { avatarInks } from "../../avatar/people.js";
import AVATARS from "../../assets/avatars.json" with { type: "json" };
import { paintAvatarSprite, seatRowsOf } from "./avatar2d.js";
import { crownRows } from "../../avatar/index.js";

const PLAYER_RIDER = {}; // el dueño de tu chofer en la capa 3D: uno solo, vaya en el vehículo que vaya

/**
 * DÓNDE VAN LAS MANOS DEL CHOFER, en metros de su marco (adelante, arriba, a su derecha) desde sus pies: el
 * manubrio o el timón de `driver.hands` (`vehicles.json`), girado con el manubrio como el chofer de cajas. Su
 * derecha es el +v del vehículo.
 */
function gripsOf(d, u, v, feet, hwM, hhM, steer) {
  const [hu, hv, hz] = d.hands, out = {}, v0 = d.handsOnSeat ? v : 0; // el timón frente a su asiento (el tráfico)
  for (const [side, s] of [["R", 1], ["L", -1]]) {
    let hand = [hu * hwM, v0 + s * hv * hhM];
    if (steer) {
      const pu = steer.at * hwM, du = hand[0] - pu, c = Math.cos(steer.ang), sn = Math.sin(steer.ang);
      hand = [pu + du * c - hand[1] * sn, du * sn + hand[1] * c];
    }
    out[side] = [hand[0] - u, hz - feet, hand[1] - v];
  }
  return out;
}

const P3 = ACTORS.person3d;
const WALKER = ACTORS.actors.walker;
const PAR = EFFECTS.parallax || {};
const UNCAPPED = { ...PAR, maxOffsetPx: 0 };
const TAU = Math.PI * 2;

const hsl = (h, sl, k = 1) => `hsl(${Math.round(h)} ${sl[0]}% ${Math.round(sl[1] * k)}%)`;
// la misma camisa en hex: las caras del aparejo se sombrean con `mixColor`, que no lee `hsl()`
export function hslHex(h, [sp, lp]) {
  const s = sp / 100, l = lp / 100, f = (n) => { const k = (n + h / 30) % 12; return l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1)); };
  return "#" + [f(0), f(8), f(4)].map((x) => Math.round(x * 255).toString(16).padStart(2, "0")).join("");
}

/** Hacia dónde mira: su rumbo si lo tiene, si no hacia donde se movió, si no su normal. */
function facingOf(pe) {
  if (Number.isFinite(pe.ang)) return pe.ang;
  const lx = pe._fx, ly = pe._fy;
  pe._fx = pe.x; pe._fy = pe.y;
  if (lx != null) {
    const dx = pe.x - lx, dy = pe.y - ly;
    if (dx * dx + dy * dy > 1e-4) pe._fa = Math.atan2(dy, dx);
  }
  if (pe._fa != null) return pe._fa;
  if (pe.nx || pe.ny) return Math.atan2(pe.ny || 0, pe.nx || 0);
  // …y si nunca se movió, un rumbo QUIETO por su lugar y su color. Con `ph` adentro —que corre cada
  // cuadro— la persona giraba a un ángulo al azar en cada cuadro: temblaba.
  return hash01((pe.hue || 0) * 0.37 + Math.round(pe.x || 0) * 0.013 + Math.round(pe.y || 0) * 0.007) * TAU;
}

const CHAIR_SEAT = { zM: 0.62, reachM: 0.3, handZM: 0.7 };

/**
 * EL ASPECTO DE TSURU EN LA FIGURA DE CAJAS: con `look.avatar` (un perfil v2), la camisa, el pantalón o la falda,
 * la piel, el pelo o el sombrero y el bolso salen de su ropa (`avatar/people.js → avatarInks`), y mandan sobre
 * los del papel: la gente del puerto deja de ser toda la misma con otra camisa.
 */
function dressed(look) {
  const k = avatarInks(look.avatar);
  return {
    ...look, body: k.body, bodySide: k.bodySide, pants: k.pants, pantsSide: k.pantsSide, skin: k.skin, hair: k.hair,
    hat: k.hat ? { brim: k.hat.brim, crown: k.hat.crown } : look.hat, bag: k.bag || look.bag, chair: k.chair,
    riseK: k.riseK, girthK: k.girthK,
  };
}

/** Lo que la persona en 3D necesita saber de su papel: dónde, hacia dónde, y qué hace con los brazos. */
function motionOf(pe, look, facing) {
  return {
    x: pe.x, y: pe.y, facing, baseM: look.baseM || 0, scale: Number(pe.scale || 1),
    seated: !!look.seat || !!look.chair, chair: look.avatar.wheelchair.enabled ? look.avatar.wheelchair : null,
    arms: look.dance || (look.raised ? "raised" : look.wave ? "wave" : look.phone ? "phone" : look.carry ? "carry" : look.seat ? "type" : null),
    jump: look.jump || 0, ph: pe.ph || 0,
    rod: look.rod ? { ink: look.rod, toward: Math.atan2(pe.ny || 0, pe.nx || 1) } : null,
    carry: look.carry || null,
  };
}

/**
 * Una persona de pie en (pe.x, pe.y). `look`: lo que la hace SUYA —
 *   shirt [s, l] o body (color fijo), skin, raised (brazos arriba), wave (un brazo saluda),
 *   bag (bolso al costado), hat {brim, crown} (en vez del pelo), rod {ink} (caña hacia nx, ny),
 *   jump (cuánto brinca, en metros), hair (color fijo del pelo).
 * Y lo de ADENTRO de un edificio (`interior.js`, la oficina que se ve por el velo del túnel):
 *   baseM (el piso en que está, en metros), noShadow (bajo techo no hay sol), seat {zM, reachM, handZM}
 *   (sentada: sin piernas a la vista —van bajo el escritorio— y las manos al teclado, que golpean con `ph`),
 *   phone (una mano a la oreja), carry (la tinta de unos papeles que lleva enfrente, con las dos manos).
 * Sin nada de eso, la persona de siempre: ni un número cambia.
 */
export function paintPerson3d(pe, look = {}) {
  const SK = sinkAt(pe.x, pe.y, "people");
  if (look.avatar) look = dressed(look);
  if (SK) {
    // en el mundo mixto la sombra la sigue pintando el lienzo (`flatShadows`): la misma línea de los pies al sol
    if (SK.flatShadows && !look.noShadow) {
      const k = Number(pe.scale || 1), sh = sunShadow(P3.topM * k + (look.baseM || 0));
      if (sh.alpha > 0) {
        ctx.save(); ctx.globalAlpha = sh.alpha; ctx.strokeStyle = look.shadow || WALKER.shadow;
        ctx.lineWidth = Math.max(0.6, P3.shadowWM * k * PX_PER_M); ctx.lineCap = "round";
        ctx.beginPath(); ctx.moveTo(pe.x, pe.y); ctx.lineTo(pe.x + sh.dx, pe.y + sh.dy); ctx.stroke(); ctx.restore();
      }
    }
    // EN 3D, LA PERSONA DE TSURU (`three/avatars.js`); mientras su modelo se talla, la figura de siempre
    const facing = facingOf(pe);
    if (look.avatar && SK.avatar && SK.avatar(look.owner || pe, look.avatar, motionOf(pe, look, facing))) return;
    SK.person(pe, look, facing);
    return;
  }
  const ppm = PX_PER_M, S = P3, k = Number(pe.scale || 1);
  const x = pe.x, y = pe.y, a = facingOf(pe), ca = Math.cos(a), sa = Math.sin(a);
  const hue = Number.isFinite(pe.hue) ? pe.hue : 200;
  const skin = look.skin || WALKER.skin;
  const shirt = look.body || hsl(hue, look.shirt || WALKER.shirt);
  const shirtSide = look.bodySide || (look.body ? S.bodySide : hsl(hue, look.shirt || WALKER.shirt, S.sideK));
  const pants = look.pants || S.pants, pantsSide = look.pantsSide || S.pantsSide;
  const ph = pe.ph || 0;
  const jump = look.jump ? Math.abs(Math.sin(ph * S.jumpRate)) * look.jump : Math.abs(Math.sin(ph)) * S.bobM;
  // el tope de la perspectiva se reparte sobre la estatura: la persona entera se encoge igual
  // en silla de ruedas va sentada, sin piernas a la vista, y la silla se pinta abajo
  const floorZ = look.baseM || 0, seat = look.seat || (look.chair ? CHAIR_SEAT : null);
  // LA ESTATURA Y LA COMPLEXIÓN DE TSURU (`avatarInks → riseK/girthK`): una fila más en la canilla y otra en el
  // torso por paso de estatura, y una columna más a cada lado por paso de peso, como el sprite
  const rise = (look.riseK || 0) * S.topM * k, girth = 2 * (look.girthK || 0) * S.topM * k;
  const top = S.topM * k + 2 * rise + floorZ;
  const raw = parallaxOffset(state.cam, x, y, top, ppm, UNCAPPED);
  const len = Math.hypot(raw.dx, raw.dy), cap = PAR.maxOffsetPx || 0;
  const q = (cap > 0 && len > cap ? cap / len : 1) / top;
  const L = (z) => [raw.dx * q * z, raw.dy * q * z];
  // un rectángulo en planta: `d` a lo largo de la mirada, `w` de hombro a hombro, corrido (fu, fv)
  const rect = (w, d, fu = 0, fv = 0) => {
    const cx = x + (fu * ca - fv * sa) * ppm, cy = y + (fu * sa + fv * ca) * ppm;
    const hw = w / 2 * ppm, hd = d / 2 * ppm, out = [];
    for (const [u, v] of [[-hd, -hw], [hd, -hw], [hd, hw], [-hd, hw]]) out.push(cx + u * ca - v * sa, cy + u * sa + v * ca);
    return out;
  };
  const box = (pts, z0, z1, topInk, sideInk) => {
    const o0 = L(z0), o1 = L(z1), base = pts.map((p, i) => p + o0[i % 2]);
    const dx = o1[0] - o0[0], dy = o1[1] - o0[1];
    if (dx || dy) { ctx.fillStyle = sideInk; paintSweep(ctx, base, dx, dy, facingEdges(base, dx, dy)); }
    ctx.fillStyle = topInk; ctx.beginPath();
    for (let i = 0; i < base.length; i += 2) ctx.lineTo(base[i] + dx, base[i + 1] + dy);
    ctx.closePath(); ctx.fill();
  };
  const at = (fu, fv, z) => { const o = L(z); return [x + (fu * ca - fv * sa) * ppm + o[0], y + (fu * sa + fv * ca) * ppm + o[1]]; };
  const disc = (fu, fv, z, r, ink) => { const p = at(fu, fv, z); ctx.fillStyle = ink; ctx.beginPath(); ctx.arc(p[0], p[1], Math.max(0.6, r * ppm), 0, TAU); ctx.fill(); };
  const line = (p0, p1, wM, ink) => { ctx.strokeStyle = ink; ctx.lineWidth = Math.max(0.6, wM * ppm); ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(p0[0], p0[1]); ctx.lineTo(p1[0], p1[1]); ctx.stroke(); };

  const lw = S.legsM[0] * k + girth, ld = S.legsM[1] * k + girth / 2, lh = S.legsM[2] * k + rise;
  const tw = S.torsoM[0] * k + girth, td = S.torsoM[1] * k + girth, th = S.torsoM[2] * k + rise;
  const hr = S.headM * k, z1 = floorZ + (seat ? seat.zM * k : jump + lh), z2 = z1 + th, zh = z2 + hr * 0.9;

  // la sombra: de los pies hacia donde la tira el sol, del largo de su estatura
  const sh = look.noShadow ? null : sunShadow(top);
  if (sh && sh.alpha > 0) {
    ctx.save(); ctx.globalAlpha = sh.alpha;
    line([x, y], [x + sh.dx, y + sh.dy], S.shadowWM * k, look.shadow || WALKER.shadow);
    ctx.restore();
  }
  // LA PERSONA DE TSURU: su sprite, parado en sus pies con la profundidad del juego (`avatar2d.js`); mientras
  // su cuadro se compone, la figura de cajas de abajo. La caña del muellero es del juego y va encima
  // los brazos de su papel —en alto quien celebra, saludando la clienta, al teléfono, cargando, tecleando— y el
  // brinco de quien celebra, en el sprite igual que en 3D (`motionOf`)
  const arms = look.dance || (look.raised ? "raised" : look.wave ? "wave" : look.phone ? "phone" : look.carry ? "carry" : look.seat ? "type" : null);
  const hop = look.jump ? Math.abs(Math.sin(ph * S.jumpRate)) * look.jump : 0;
  if (look.avatar && paintAvatarSprite(ctx, look.avatar, {
    x, y, facing: a, lean: L, floorZ: floorZ + hop, heightM: S.topM * k, ppm, ph, arms,
    owner: look.owner || pe, moving: pe.stationary || look.dance || look.seat || look.raised ? false : undefined, seated: !!look.seat,
  })) {
    if (look.rod) {
      const base = at(0.2, 0.25, z1 + 0.2), out = Math.atan2(pe.ny || 0, pe.nx || 1);
      const tip = [base[0] + Math.cos(out) * S.rodM * ppm, base[1] + Math.sin(out) * S.rodM * ppm];
      const lt = L(z2 + 1.2);
      line(base, [tip[0] + lt[0], tip[1] + lt[1]], 0.06, look.rod);
    }
    return;
  }
  if (look.chair) {
    // LA SILLA DE RUEDAS: dos ruedas a los costados y el asiento, en la tinta de su silla
    const wheel = look.chair, rim = S.pantsSide;
    for (const side of [-1, 1]) box(rect(0.9 * k, 0.14 * k, 0, side * (tw / 2 + 0.12 * k)), floorZ, floorZ + 0.9 * k, wheel, rim);
    box(rect(tw * 0.9, td * 1.1), floorZ + 0.35 * k, floorZ + CHAIR_SEAT.zM * k, wheel, rim);
  }
  if (look.walk) {
    for (const side of [-1, 1]) {
      const step = look.walk.gait * look.walk.stride * side;
      line(at(0, side * lw * 0.23, z1), at(step * 0.32, side * lw * 0.27, floorZ + 0.12), lw * 0.44, pants);
    }
  } else if (!seat) box(rect(lw, ld), floorZ + jump, z1, pants, pantsSide);
  if (look.bag) box(rect(S.bagM[0] * k, S.bagM[1] * k, 0, (tw / 2 + S.bagM[0] / 2) * k), floorZ + jump + lh * 0.45, z1 + th * 0.2, look.bag, look.bag);
  box(rect(tw, td), z1, z2, shirt, shirtSide);
  const arm = (side, up) => {
    const sp = at(0, side * tw / 2, z2 - 0.05), hp = at(up ? 0.1 : 0.15, side * (tw / 2 + (up ? 0.25 : 0.05)), up ? z2 + S.raiseM : z1 + 0.1);
    line(sp, hp, S.armM * k, skin);
    ctx.fillStyle = skin; ctx.beginPath(); ctx.arc(hp[0], hp[1], Math.max(0.6, S.armM * k * 0.8 * ppm), 0, TAU); ctx.fill();
  };
  // una mano llevada a un punto (adelante `fu`, al costado `fv`, a la altura `z`) desde su hombro
  const reach = (side, fu, fv, z) => {
    const sp = at(0, side * tw / 2, z2 - 0.05), hp = at(fu, fv, z);
    line(sp, hp, S.armM * k, skin);
    ctx.fillStyle = skin; ctx.beginPath(); ctx.arc(hp[0], hp[1], Math.max(0.6, S.armM * k * 0.8 * ppm), 0, TAU); ctx.fill();
  };
  if (look.raised) { arm(-1, true); arm(1, true); }
  else if (look.wave) arm(1, Math.sin(ph * 3) > -0.2);
  if (seat) {
    // tecleando: las dos manos al teclado, una arriba cuando la otra abajo
    const tap = Math.sin(ph) * 0.06 * k, fu = seat.reachM * k, z = floorZ + seat.handZM * k;
    reach(-1, fu + tap, -tw * 0.22, z);
    reach(1, fu - tap, tw * 0.22, z);
  }
  if (look.carry) {
    // los papeles enfrente, a la altura del pecho, con las dos manos
    const fu = td / 2 + 0.28 * k, zc = z1 + th * 0.45;
    box(rect(0.5 * k, 0.62 * k, fu), zc, zc + 0.06 * k, look.carry, look.carry);
    reach(-1, fu - 0.05 * k, -0.24 * k, zc);
    reach(1, fu - 0.05 * k, 0.24 * k, zc);
  }
  if (look.phone) reach(1, 0.12 * k, hr * 0.95, zh);
  if (look.rod) {
    const base = at(0.2, 0.25, z1 + 0.2), out = Math.atan2(pe.ny || 0, pe.nx || 1);
    const tip = [base[0] + Math.cos(out) * S.rodM * ppm, base[1] + Math.sin(out) * S.rodM * ppm];
    const lt = L(z2 + 1.2);
    line(base, [tip[0] + lt[0], tip[1] + lt[1]], 0.06, look.rod);
  }
  disc(0, 0, zh, hr, skin);
  if (look.hat) { disc(0, 0, zh + 0.08, hr * 1.6, look.hat.brim); disc(0, 0, zh + 0.16, hr * 0.85, look.hat.crown); }
  else disc(-hr * 0.35, 0, zh + 0.06, hr * 0.78, look.hair || S.hair[Math.floor(hash01(hue * 0.13 + 3.1) * S.hair.length)]);
}

/**
 * UNA PERSONA VISTA DESDE ARRIBA, la misma en las dos capas: quien nada (`swim`: sumergida hasta el pecho, de
 * crol) y quien está acostada (`lying`: boca arriba). En 3D su avatar (`three/avatars.js`); en el lienzo su
 * horneado a plomo (`avatar2d.js`), girado con ella y corrido por el pinhole. `facing` manda sobre el suyo.
 * Devuelve false mientras su modelo se talla: quien llama dibuja otra cosa ese cuadro.
 */
export function paintPersonTop(pe, avatar, o = {}) {
  if (!avatar) return false;
  const SK = sink3d(), facing = o.facing ?? facingOf(pe), SW = AVATARS.swim;
  // quien nada va boca abajo con el agua a media altura del cuerpo; quien toma el sol, boca arriba
  const lying = o.swim ? "down" : o.lying ? "up" : false;
  if (SK) {
    if (!SK.avatar) return false;
    const lift = lying === "up" ? SW.lieLiftK * P3.topM : 0;
    return !!SK.avatar(pe, avatar, { x: pe.x, y: pe.y, facing, baseM: lift, lying, seated: !!o.seated, arms: o.swim ? "swim" : null, ph: pe.ph || 0, towel: o.towel || null });
  }
  const ppm = PX_PER_M, top = P3.topM * Number(pe.scale || 1);
  const raw = parallaxOffset(state.cam, pe.x, pe.y, top, ppm, UNCAPPED);
  const len = Math.hypot(raw.dx, raw.dy), cap = PAR.maxOffsetPx || 0, q = (cap > 0 && len > cap ? cap / len : 1) / top;
  return paintAvatarSprite(ctx, avatar, {
    x: pe.x, y: pe.y, facing, lean: (z) => [raw.dx * q * z, raw.dy * q * z], heightM: top, ppm, ph: pe.ph || 0,
    moving: false, view: "top", lying, seated: !!o.seated, arms: o.swim ? "swim" : null,
    cutM: o.swim ? AVATARS.gait.scale.hipK * top : undefined, midZ: o.swim ? 0 : o.lying ? 0.3 : undefined,
  });
}

/**
 * DÓNDE APOYA LOS PIES EL CHOFER (`driver.feet`, `vehicles.json`), en metros de su marco desde sus pies (adelante,
 * arriba): un piso (`at`: [u en fracción del medio largo, z en metros]) o una BIELA (`crank`: el eje en [u, z], `rM`
 * su largo), que gira con lo que avanzó el vehículo (`perM` vueltas por metro) — los pies van con los pedales, uno
 * arriba cuando el otro abajo. La biela con su pedal la arma aquí mismo el aparejo, en 3D.
 */
const cranks = new WeakMap();
function solesOf(R, F, u, feet, hwM, x, y, owner) {
  if (F.at) {
    // el piso: con `square` (lo de siempre) sólo su altura y la rodilla en escuadra; con `square: false`, el punto
    const p = [F.square === false ? F.at[0] * hwM - u : null, F.at[1] - feet];
    return { R: p, L: p };
  }
  const C = F.crank;
  if (!C) return null;
  // lo que avanzó, medido donde va el chofer (píxeles del mundo); un salto (un reinicio) no cuenta
  let st = cranks.get(owner);
  if (!st) cranks.set(owner, (st = { x, y, turn: 0 }));
  const moved = Math.hypot(x - st.x, y - st.y) / PX_PER_M;
  if (moved < 4) st.turn += moved * C.perM * TAU;
  st.x = x; st.y = y;
  const cu = C.at[0] * hwM, cz = C.at[1], out = {};
  for (const [side, s, a] of [["R", 1, st.turn], ["L", -1, st.turn + Math.PI]]) {
    const pu = cu + Math.cos(a) * C.rM, pz = cz + Math.sin(a) * C.rM, pv = s * C.vM;
    R.at(pz + 0.05, () => {
      R.line([[cu, s * C.vM * 0.8, cz], [pu, pv, pz]], C.armM, C.ink);
      R.box(pu, pv, pz - 0.02, pz + 0.02, C.pedalM[0], C.pedalM[1], C.ink);
    });
    out[side] = [pu - u, pz + 0.02 - feet];
  }
  return out;
}

/** La escala de quien va en un vehículo: metros por celda de su modelo y a qué altura quedan sus pies (`d.seatM`
 *  es el asiento; mide lo que medía el chofer de cajas del asiento a la coronilla, `D` y `d.scale`). */
export function riderScale(look, d, D) {
  const k = d.scale || 1, th = D.torsoM[2] * k, hr = D.headM * k, zl = d.standing ? D.legsM[2] * k : 0;
  const seatRows = d.standing ? 0 : seatRowsOf(look);
  const cellM = (zl + th + 2 * hr) / (crownRows() - seatRows);
  return { cellM, feet: d.seatM - seatRows * cellM };
}
/** Lo que la capa 3D necesita para sentarla: base, alto, manos al manubrio y pies a su apoyo (`R` arma la biela). */
export function riderPose(R, owner, look, d, D, hwM, hhM, steer, x, y) {
  const u = d.at[0] * hwM, v = d.at[1] * hhM, seated = !d.standing, { cellM, feet } = riderScale(look, d, D);
  // LAS MANOS EN EL MANUBRIO (o el timón): el mismo punto que el chofer de cajas, girado con el manubrio
  const reach = d.hands ? gripsOf(d, u, v, feet, hwM, hhM, steer) : null;
  const soles = seated && d.feet ? solesOf(R, d.feet, u, feet, hwM, x, y, owner) : null;
  const headroomM = d.roofM != null ? d.roofM - d.seatM : null;
  return { baseM: feet, seatM: seated ? d.seatM : null, heightM: cellM * crownRows(), headroomM, seated, reach, feet: soles };
}
/** Los pies del chofer con el vehículo agrandado `zk` (sus alturas y el largo de la biela; `u` es fracción). */
export function scaledFeet(F, zk) {
  if (F.at) return { at: [F.at[0], F.at[1] * zk] };
  const C = F.crank;
  return { crank: { ...C, at: [C.at[0], C.at[1] * zk], rM: C.rM * zk, vM: C.vM * zk, perM: C.perM / zk } };
}
/** El chofer de un vehículo agrandado `zk`: el asiento, las manos y los pies suben con él. */
export function scaledDriver(d, zk) {
  if (zk === 1) return d;
  const up = ([u, v, z]) => [u, v, z * zk];
  const legs = d.legs;
  return { ...d, seatM: d.seatM * zk, ...(d.roofM != null ? { roofM: d.roofM * zk } : {}),
    ...(d.hands ? { hands: up(d.hands) } : {}),
    ...(legs ? { legs: { knee: up(legs.knee), foot: up(legs.foot),
      ...(legs.pedal ? { pedal: [legs.pedal[0], legs.pedal[1] * zk] } : {}) } } : {}),
    ...(d.feet ? { feet: scaledFeet(d.feet, zk) } : {}) };
}

/**
 * UNA PERSONA DE TSURU SENTADA (o de pie) EN UN VEHÍCULO, en las dos capas: tu chofer y la gente que maneja el tráfico
 * (`owner` la distingue entre cuadros; `look` es su perfil). Mide lo que medía el chofer de cajas del asiento a la
 * coronilla (`D`, `d.scale`), lleva las manos al manubrio o al timón (`d.hands`) y los pies a su apoyo (`d.feet`).
 * En el lienzo, desde arriba, sólo si el vehículo es abierto (`open`): dentro de un carro no se ve. Devuelve false
 * mientras su modelo se talla (o si no hay a quién dibujar): quien llama pinta otra cosa ese cuadro.
 */
export function seatPerson(R, owner, look, d, D, ink, hwM, hhM, steer = null, open = true) {
  const k = d.scale || 1, u = d.at[0] * hwM, v = d.at[1] * hhM, z0 = d.seatM;
  const th = D.torsoM[2] * k, hr = D.headM * k, zl = d.standing ? D.legsM[2] * k : 0;
  const seated = !d.standing;
  const { cellM, feet } = riderScale(look, d, D);
  const helmet = d.helmet ? ink(d.helmet) : null, SK = sink3d();
  if (SK) {
    if (!SK.avatar || !R.ground) return false;
    const [x, y] = R.ground(u, v);
    const pose = riderPose(R, owner, look, d, D, hwM, hhM, steer, x, y);
    return !!SK.avatar(owner, look, { x, y, facing: R.rot, roll: R.roll, helmet, ...pose });
  }
  if (!R.g) return false;
  if (!open) return true;
  // EN EL LIENZO, DESDE ARRIBA COMO LO VE LA CÁMARA: el vehículo se ve desde arriba y quien lo maneja también,
  // con las manos en el manubrio. El giro del manubrio va de a 0,1 rad: cada giro distinto es un horneado
  const turn = steer ? { ...steer, ang: Math.round(steer.ang * 10) / 10 } : null;
  const reach = d.hands ? gripsOf(d, u, v, feet, hwM, hhM, turn) : null;
  R.at(zl + th + 2 * hr + z0, () => {
    const base = R.P(u, v, 0);
    const lean = (m) => { const p = R.P(u, v, m); return [p[0] - base[0], p[1] - base[1]]; };
    paintAvatarSprite(R.g, look, {
      x: base[0], y: base[1], facing: R.rot, lean, floorZ: feet, midZ: z0 + th * 0.6, cellM, ppm: R.ppm,
      moving: false, seated, helmet, force: true, view: "top", reach,
    });
  });
  return true;
}

/**
 * EL CHOFER, sobre el aparejo de `rig3d.js` (`R`, en el marco del vehículo, metros): la misma gente
 * que camina por el puerto, sentada en `d.at` con el asiento a `d.seatM` y las manos en `d.hands`.
 * `D` es el registro del chofer (`vehicles.json → driver3d`); `ink` resuelve `$color`/`$roof`.
 */
export function paintRider(R, d, D, ink, hwM, hhM, steer = null) {
  // Desde arriba el techo tapa al chofer. En 3D, mientras se talla el avatar,
  // tampoco debe asomar la cabeza provisional de cajas por encima del techo.
  if (d.roofM != null && !d.open && !sink3d()) return;
  // EL CHOFER ERES VOS: la camisa, el pantalón, la piel, el pelo y los zapatos de tu personaje (`state.player`)
  const gear = state.progress?.holiday?.gear;
  const me = dressForVilla(state.player?.avatar, d.helmet && gear?.hat ? { ...gear, hat: null } : gear, true), A = me ? avatarInks(me) : null;
  if (A) D = { ...D, shirt: A.body, pants: A.pants, skin: A.skin, hair: A.hair, shoe: A.shoe };
  const k = d.scale || 1, u = d.at[0] * hwM, v = d.at[1] * hhM, z0 = d.seatM;
  const [td, tw, th] = D.torsoM.map((x) => x * k), hr = D.headM * k;
  const zl = d.standing ? D.legsM[2] * k : 0;
  // …Y ES TU PERSONAJE ENTERO, la misma persona en las dos capas: en 3D tu avatar en vóxeles sentado (o de pie)
  // en el vehículo y acostado con él en la curva; en el lienzo tu sprite de Tsuru (`avatar2d.js`) en la pasada de
  // la cámara. Mide lo que medía el chofer de cajas del asiento a la coronilla, y lleva el casco del vehículo. La
  // sombra (la pasada del sol) sigue siendo la de las cajas, y mientras tu modelo se talla, en 3D también
  if (me && !R.shadow && seatPerson(R, PLAYER_RIDER, me, d, D, ink, hwM, hhM, steer)) return;
  if (d.roofM != null && sink3d()) return;
  if (d.standing) R.at(z0 + zl, () => R.box(u, v, z0, z0 + zl, D.legsM[0] * k, D.legsM[1] * k, D.pants));
  const zt = z0 + zl, zs = zt + th, zh = zs + hr * 0.9;
  // SENTADO EN UN VEHÍCULO ABIERTO SE LE VEN LAS PIERNAS (`legs`): del asiento a la rodilla, de la rodilla al pie, y
  // el zapato. En la bici (`pedal`) un pie va adelante y abajo, el otro atrás y arriba, como en los pedales
  if (d.legs && !d.standing) {
    const Lg = d.legs, lw = (D.legWM || 0.3) * k, [pdu, pdz] = Lg.pedal || [0, 0];
    R.at(zt + 0.02, () => {
      for (const s of [-1, 1]) {
        const off = Lg.pedal ? -s : 0;
        const hip = [u + td * 0.15, v + s * tw * 0.24, zt + lw * 0.5];
        const knee = [(Lg.knee[0] + off * pdu * 0.5) * hwM, s * Lg.knee[1] * hhM, Lg.knee[2] - off * pdz * 0.5];
        const foot = [(Lg.foot[0] + off * pdu) * hwM, s * Lg.foot[1] * hhM, Lg.foot[2] - off * pdz];
        R.line([hip, knee], lw, D.pants);
        R.line([knee, foot], lw * 0.9, D.pants);
        R.box(foot[0] + lw * 0.35, foot[1], foot[2] - lw * 0.25, foot[2] + lw * 0.3, lw * 1.6, lw * 0.95, D.shoe);
      }
    });
  }
  R.at(zs, () => R.box(u, v, zt, zs, td, tw, D.shirt));
  if (d.hands) {
    const [hu, hv, hz] = d.hands;
    R.at(zs + 0.01, () => {
      for (const s of [-1, 1]) {
        let hand = [hu * hwM, s * hv * hhM, hz];
        // con el manubrio girado (`steer`: { ang, at } — la pipa en `at` del medio largo) las manos van con él
        if (steer) {
          const pu = steer.at * hwM, du = hand[0] - pu, c = Math.cos(steer.ang), sn = Math.sin(steer.ang);
          hand = [pu + du * c - hand[1] * sn, du * sn + hand[1] * c, hz];
        }
        R.line([[u + td * 0.2, v + s * tw * 0.45, zs - 0.12], hand], D.armM * k, D.skin);
        R.dot(hand, D.armM * k * 0.8, D.skin);
      }
    });
  }
  R.at(zh + hr, () => {
    // la cabeza con su cara al frente, y el pelo o el casco como un casquete corrido atrás y arriba: bolas —discos en
    // el lienzo, esferas en 3D—. El casco era la bola entera y la cara quedaba adentro: se veía un casco sin nadie
    R.ball([u, v, zh], hr, D.skin, 14);
    R.ball([u - hr * 0.32, v, zh + hr * 0.24], hr * (d.helmet ? 0.98 : 0.84), d.helmet ? ink(d.helmet) : D.hair, 12);
    // LA CARA, sólo en 3D (desde arriba no se ve): los ojos y la boca de la gente del puerto (`person3d.face`)
    if (sink3d()) {
      const Fc = P3.face;
      for (const s of [-1, 1]) R.dot([u + hr * 0.9, v + s * hr * 0.34, zh + hr * 0.08], hr * Fc.eyeK, Fc.eye);
      R.dot([u + hr * 0.92, v, zh - hr * 0.34], hr * Fc.mouthK, Fc.mouth);
    }
  });
}

/**
 * UNA PERSONA BAILANDO sobre el aparejo (`R`, metros), parada en (u, v) a `z0` de alto — la gente de
 * la cubierta de pasajeros del ferry. Las mismas medidas y tintas que el peatón (`person3d`), con
 * los brazos arriba que se mecen y un brinco al compás: `o` = { t (s), ph, hue, scale, jumpM, rate,
 * shirt [s, l], ang }.
 */
export function paintDancer(R, u, v, z0, o) {
  const S = P3, k = o.scale || 1, a = o.ang || 0, ca = Math.cos(a), sa = Math.sin(a);
  const beat = o.t * o.rate + o.ph, z = z0 + Math.abs(Math.sin(beat)) * o.jumpM;
  const [lw, ld, lh] = S.legsM.map((x) => x * k), [tw, td, th] = S.torsoM.map((x) => x * k), hr = S.headM * k;
  const z1 = z + lh, z2 = z1 + th, zh = z2 + hr * 0.9;
  // LA MISMA PERSONA EN LAS DOS CAPAS: en 3D su avatar brincando con los brazos arriba; en el lienzo su sprite de
  // Tsuru bailando en su lugar (el caminado al compás). La sombra, la de las cajas
  if (o.avatar && !R.shadow) {
    const SK = sink3d();
    if (SK) {
      if (SK.avatar && R.ground && o.owner) {
        const [x, y] = R.ground(u, v);
        if (SK.avatar(o.owner, o.avatar, { x, y, facing: R.rot + a, baseM: z0, scale: k, arms: "raised", jump: o.jumpM, ph: beat / S.jumpRate })) return;
      }
    } else if (R.g) {
      R.at(zh + hr, () => {
        const base = R.P(u, v, 0), lean = (m) => { const p = R.P(u, v, m); return [p[0] - base[0], p[1] - base[1]]; };
        paintAvatarSprite(R.g, o.avatar, { x: base[0], y: base[1], facing: R.rot + a, lean, floorZ: z, heightM: S.topM * k, ppm: R.ppm, moving: true, ph: beat });
      });
      return;
    }
  }
  // con `o.avatar`, la ropa de su avatar de fiesta (`wardrobes.fiesta`); sin él, la camisa de su tono
  const A = o.avatar ? avatarInks(o.avatar) : null;
  const shirt = A ? A.body : hslHex(o.hue, o.shirt || WALKER.shirt), skin = A ? A.skin : WALKER.skin;
  const pants = A ? { top: A.pants, side: A.pantsSide } : { top: S.pants, side: S.pantsSide };
  const off = (fu, fv) => [u + fu * ca - fv * sa, v + fu * sa + fv * ca];
  R.at(z1, () => R.box(u, v, z, z1, ld, lw, pants, a));
  R.at(z2, () => R.box(u, v, z1, z2, td, tw, shirt, a));
  R.at(z2 + S.raiseM * k, () => {
    for (const s of [-1, 1]) {
      const sw = Math.sin(beat * 1.3 + s) * 0.35 * k;
      const sh = off(0, s * tw / 2), hd = off(sw, s * (tw / 2 + 0.3 * k));
      const hand = [hd[0], hd[1], z2 + S.raiseM * k * (0.75 + 0.25 * Math.sin(beat + s))];
      R.line([[sh[0], sh[1], z2 - 0.05], hand], S.armM * k, skin);
      R.dot(hand, S.armM * k * 0.8, skin);
    }
  });
  R.at(zh + hr, () => {
    R.poly(R.circle([u, v, zh], [1, 0, 0], [0, 1, 0], hr, 12), skin);
    const hp = off(-hr * 0.35, 0);
    R.poly(R.circle([hp[0], hp[1], zh + 0.06], [1, 0, 0], [0, 1, 0], hr * 0.78, 10), A ? A.hair : S.hair[Math.floor(hash01(o.hue * 0.13 + 3.1) * S.hair.length)]);
  });
}
