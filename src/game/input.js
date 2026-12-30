// Keyboard, gamepad and touch share the axes read by physics. Touch has two
// mutually exclusive origins: the fixed joystick or the vehicle on screen.
import { VEHICLE_MEDIUM } from "../domain/vocabulary.generated.js";
import { tuning } from "./tuning.js";
import SIM from "../content/simulation.json" with { type: "json" };

const STICK = SIM.speedStick;
const coarse = typeof window !== "undefined" && window.matchMedia?.("(pointer: coarse)");

// El control de la vista superior es independiente de la calidad gráfica.
// Las lanchas conservan el control por destino. Los karts usan parkWalk.
export function driveControl(veh) {
  if (!coarse?.matches) return "keys";
  return veh?.medium === VEHICLE_MEDIUM.WATER || tuning.touchDrive === "point" ? "touch" : "stick";
}

export const keys = {};
// snapT: brief "go THERE now" window opened when the drive finger is lifted and
// placed again — tighter steering + extra turn authority (physics reads it).
// While the finger is merely held, the base drift feel is untouched.
export const input = { up: 0, down: 0, left: 0, right: 0, brake: 0, boost: 0, snapT: 0, stickLevel: 0 };
//: LO QUE EL PASEO A PIE LEE DEL CONTROL y manejar no usa: el stick derecho gira la cámara, el gatillo derecho
//: o el clic del stick izquierdo corren, y los bumpers acercan (RB) y alejan (LB). Se llena en `pollGamepad`.
export const pad = { lookX: 0, lookY: 0, run: 0, zoomIn: 0, zoomOut: 0 };

// drive finger (canvas) — distance mapping in css px
const THR_DEAD = 30;    // closer than this = coast
const THR_FULL = 170;   // this far = full throttle
const THR_TURBO = 235;  // beyond this = turbo

const aim = { active: false, id: null, x: 0, y: 0 };          // drive finger
let stick = null; // mientras esté montado, ni siquiera el centro en reposo acepta órdenes del mapa
let touchBrake = false;

if (typeof window !== "undefined") {
  window.addEventListener("keydown", (e) => {
    keys[e.key.toLowerCase()] = true;
    if ([" ", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.key)) e.preventDefault();
  });
  window.addEventListener("keyup", (e) => { keys[e.key.toLowerCase()] = false; });
}

export function readInput() {
  input.stickLevel = 0;
  input.up    = (keys.w || keys.arrowup) ? 1 : 0;
  input.down  = (keys.s || keys.arrowdown) ? 1 : 0;
  input.left  = (keys.a || keys.arrowleft) ? 1 : 0;
  input.right = (keys.d || keys.arrowright) ? 1 : 0;
  input.brake = (keys[" "] || keys.shift) ? 1 : 0;
  input.boost = (keys.x) ? 1 : 0;
  if (touchBrake) input.brake = 1;
}

// La velocidad es continua entre aros. En el primero se puede acercar al
// kiosco sin llegar al máximo aunque se sostenga la palanca mucho tiempo.
function stickPower(d) {
  const { dead, slow, slowPower, full } = STICK;
  if (d <= dead) return 0;
  if (d <= slow) return slowPower * (d - dead) / (slow - dead);
  return slowPower + (1 - slowPower) * Math.min(1, (d - slow) / (full - slow));
}

// El rumbo del joystick es absoluto en pantalla, incluso en El Cocal. La Y
// positiva pide ir hacia abajo en el mapa, nunca poner la marcha atrás.
function steerToward(angle, cam, p, sensitivity) {
  const delta = angle - (cam.rot || 0) - p.a;
  const e = Math.atan2(Math.sin(delta), Math.cos(delta));
  const steer = Math.max(-1, Math.min(1, e / sensitivity));
  if (steer > 0) input.right = Math.max(input.right, steer);
  else input.left = Math.max(input.left, -steer);
  return e;
}

// Después del teclado y el mando. Sólo la palanca en movimiento pide a la
// física un límite de velocidad y ayuda para girar, además de los ejes.
export function applyTouch(cam, p, veh) {
  if (stick) {
    if (!stick.power || veh.medium !== VEHICLE_MEDIUM.LAND) return;
    const e = steerToward(stick.angle, cam, p, 0.32);
    const forward = Math.max(0, Math.cos(e));
    if (!input.brake) {
      input.up = Math.max(input.up, (0.2 + 0.8 * stick.power) * forward);
      if (stick.turbo && forward > 0.7) input.boost = 1;
      input.stickLevel = input.boost ? 3 : stick.power > STICK.slowPower ? 2 : 1;
    }
    return { power: stick.power, forward };
  }
  if (!aim.active) return;
  const zoom = cam.zoom || 5.5;
  const vw = cam.vw || window.innerWidth, vh = cam.vh || window.innerHeight;
  // Dónde está el carro EN PANTALLA: la misma proyección que `worldToScreen`
  // (render/camera.js), escrita aquí porque el modelo no importa al renderer.
  // Sin el giro, con la cámara adelantada al carro el punto caía fuera de él a
  // 90° y torcía tanto el rumbo como la distancia del acelerador.
  const rc = Math.cos(cam.rot || 0), rs = Math.sin(cam.rot || 0);
  const ox = p.x - cam.x, oy = p.y - cam.y;
  const sx = vw / 2 + zoom * (rc * ox - rs * oy);
  const sy = vh / 2 + zoom * (rs * ox + rc * oy);
  const dx = aim.x - sx, dy = aim.y - sy;
  const d = Math.hypot(dx, dy);
  if (d < THR_DEAD) return;                            // dead zone: coast
  const snap = input.snapT > 0;
  const e = steerToward(Math.atan2(dy, dx), cam, p, snap ? 0.28 : 0.35);
  if (snap && Math.abs(e) < 0.2) input.snapT = 0;      // facing the finger: snap done
  let thr = Math.min(1, (d - THR_DEAD) / (THR_FULL - THR_DEAD));
  thr *= snap ? 0.55 + 0.45 * Math.max(0, Math.cos(e))  // snap: keep pace through the pivot
              : 0.35 + 0.65 * Math.max(0, Math.cos(e)); // held: behind = slow U-turn (drift feel)
  input.up = Math.max(input.up, thr);
  if (d > THR_TURBO && Math.cos(e) > 0.3) input.boost = 1; // far & ahead = turbo
}

export function pollGamepad() {
  const pads = navigator.getGamepads ? navigator.getGamepads() : [];
  pad.lookX = pad.lookY = pad.run = pad.zoomIn = pad.zoomOut = 0;
  for (const p of pads) {
    if (!p) continue;
    const rx = p.axes[2] || 0, ry = p.axes[3] || 0;
    pad.lookX = Math.abs(rx) > 0.15 ? rx : 0;
    pad.lookY = Math.abs(ry) > 0.15 ? ry : 0;
    pad.run = ((p.buttons[7] && p.buttons[7].value > 0.5) || (p.buttons[10] && p.buttons[10].pressed)) ? 1 : 0;
    pad.zoomIn = p.buttons[5] && p.buttons[5].pressed ? 1 : 0;
    pad.zoomOut = p.buttons[4] && p.buttons[4].pressed ? 1 : 0;
    const lx = p.axes[0] || 0, ly = p.axes[1] || 0;
    if (Math.abs(lx) > 0.15) { if (lx > 0) input.right = Math.max(input.right, lx); else input.left = Math.max(input.left, -lx); }
    if (Math.abs(ly) > 0.15) { if (ly < 0) input.up = Math.max(input.up, -ly); else input.down = Math.max(input.down, ly); }
    if (p.buttons[0] && p.buttons[0].pressed) input.up = 1;
    if (p.buttons[2] && p.buttons[2].pressed) input.brake = 1;
    if (p.buttons[7] && p.buttons[7].value) input.up = Math.max(input.up, p.buttons[7].value);
    if (p.buttons[5] && p.buttons[5].pressed) input.boost = 1;
    break;
  }
}

// The drive finger lives on the play canvas (below all UI), so HUD buttons
// and the brake pedal never fight it.
export function attachThrottle(canvasEl) {
  if (!canvasEl) return;
  canvasEl.addEventListener("touchstart", (e) => {
    e.preventDefault();
    if (stick) return;
    // Stale claim? A finger that slid OFF the screen edge never fires
    // touchend on the canvas, leaving aim.id pointing at a dead touch and
    // ignoring every new finger ("car won't move anymore"). If the claimed
    // id is no longer among the active touches, release it first.
    if (aim.id !== null) {
      let alive = false;
      for (const t of e.touches) if (t.identifier === aim.id) alive = true;
      if (!alive) { aim.id = null; aim.active = false; }
    }
    if (aim.id === null && e.changedTouches.length) {
      const t = e.changedTouches[0];
      aim.id = t.identifier; aim.active = true;
      aim.x = t.clientX; aim.y = t.clientY;
      input.snapT = 0.6; // fresh finger = snap-turn window
    }
  }, { passive: false });
  const track = (e) => {
    for (const t of e.changedTouches) {
      if (t.identifier === aim.id) { aim.x = t.clientX; aim.y = t.clientY; }
    }
  };
  const release = (e) => {
    for (const t of e.changedTouches) {
      if (t.identifier === aim.id) { aim.id = null; aim.active = false; }
    }
  };
  canvasEl.addEventListener("touchmove", track, { passive: true });
  canvasEl.addEventListener("touchend", release);
  canvasEl.addEventListener("touchcancel", release);
  // release also at the window level: end/cancel for a finger that left the
  // viewport lands here, not on the canvas
  window.addEventListener("touchend", release);
  window.addEventListener("touchcancel", release);
}

export function setDriveStick(x, y, turbo) {
  if (!stick) return;
  stick.angle = Math.atan2(y, x);
  stick.power = stickPower(Math.hypot(x, y));
  stick.turbo = turbo;
  if (!stick.power) input.stickLevel = 0;
}

// Un dedo por control. La captura deja seguir arrastrando fuera del aro y
// frenar con la otra mano sin cambiar el rumbo.
export function bindPointer(el, onMove, onRelease) {
  const listeners = new AbortController(), { signal } = listeners;
  let id = null;
  const release = (e) => {
    if (id === null || (e && e.pointerId !== id)) return;
    id = null;
    onRelease();
  };
  el.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    if (id !== null || e.button !== 0) return;
    el.setPointerCapture(e.pointerId);
    id = e.pointerId;
    onMove(e);
  }, { signal });
  el.addEventListener("pointermove", (e) => { if (e.pointerId === id) onMove(e); }, { signal });
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) {
    el.addEventListener(type, release, { signal });
  }
  el.addEventListener("contextmenu", (e) => e.preventDefault(), { signal });
  const reset = () => release();
  window.addEventListener("blur", reset, { signal });
  document.addEventListener("visibilitychange", reset, { signal });
  return () => { reset(); listeners.abort(); };
}

export function attachTouch(brakeEl, useStick) {
  if (!brakeEl) return;
  stick = useStick ? { power: 0, angle: 0, turbo: false } : null;
  const brakeOff = bindPointer(brakeEl, () => { touchBrake = true; }, () => { touchBrake = false; });
  const reset = () => {
    aim.active = false;
    aim.id = null;
    input.snapT = 0;
    input.stickLevel = 0;
  };
  reset();
  window.addEventListener("blur", reset);
  document.addEventListener("visibilitychange", reset);
  return () => {
    reset(); brakeOff(); stick = null;
    window.removeEventListener("blur", reset);
    document.removeEventListener("visibilitychange", reset);
  };
}
