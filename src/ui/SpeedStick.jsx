import React, { useLayoutEffect, useRef } from "react";
import { Game } from "../game/index.js";
import { bindPointer } from "../game/input.js";
import { STICK_MAX } from "../game/parkWalk.js";
import SIM from "../content/simulation.json";
import { useT } from "../i18n/index.js";
import Icon from "./Icon.jsx";

const S = SIM.speedStick;
const rings = { "--slow": `${100 * S.slow}%`, "--outer": `${100 * S.outer}%` };

// A pie, el simulador mide el trote en un radio y la carrera en STICK_MAX.
// Conservamos esa curva y la de la silla dentro del recorrido del tercer aro.
function walk(x, y, extended) {
  const d = Math.hypot(x, y);
  const travel = extended
    ? 1 + (STICK_MAX - 1) * (Math.max(d, S.extend) - 1) / (S.outer - 1)
    : Math.min(1, d);
  const k = d ? travel / d : 0;
  Game.setParkWalkStick(x * k, y * k);
}

export default function SpeedStick({ walking = false }) {
  const t = useT();
  const pad = useRef(null), face = useRef(null), knob = useRef(null);
  useLayoutEffect(() => {
    const el = pad.current, base = face.current, thumb = knob.current;
    const send = walking ? walk : Game.setDriveStick;
    let extended = false;
    return bindPointer(el, (e) => {
      // El área táctil nunca se mueve. Sólo se desplaza el dibujo, de modo
      // que la animación no cambie el ángulo ni vuelva a apagar el turbo.
      const rect = el.getBoundingClientRect(), radius = rect.width / 2;
      const dx = (e.clientX - rect.left) / radius - 1, dy = (e.clientY - rect.top) / radius - 1;
      const d = Math.hypot(dx, dy);
      const extra = d >= (extended ? S.retract : S.extend);
      if (extended !== extra) {
        extended = extra;
        el.toggleAttribute("data-extended", extra);
        if (walking && extra) navigator.vibrate?.(12);
      }
      const k = Math.min(1, S.outer / (d || 1)), x = dx * k, y = dy * k;
      // Ganar espacio al empujar hacia los bordes izquierdo e inferior.
      const shift = extended ? radius * 0.22 / d : 0;
      base.style.transform = `translate(${Math.max(0, -dx) * shift}px, ${-Math.max(0, dy) * shift}px)`;
      thumb.style.transform = `translate(${x * radius}px, ${y * radius}px)`;
      if (walking) el.dataset.level = d <= SIM.onFoot.stickDeadzone ? "0" : extra ? "3" : d <= S.slow ? "1" : "2";
      send(x, y, extended);
    }, () => {
      extended = false;
      el.removeAttribute("data-extended");
      if (walking) el.dataset.level = "0";
      base.style.transform = thumb.style.transform = "";
      send(0, 0, false);
    });
  }, [walking]);
  const level = walking ? undefined : Game.driveStickLevel;
  return (
    <div ref={pad} className={walking ? "park-stick speed-stick" : "drive-stick speed-stick"}
      role="group" aria-label={t(walking ? "park.runStick" : "drive.joystick")} data-level={level} style={rings}>
      <div ref={face} className="stick-face">
        <span className="stick-outer" />
        {walking && <span className="stick-run" aria-hidden="true">»</span>}
        {level === 3 && <span className="drive-turbo"><Icon name="bolt" size={22} /></span>}
        <span className="stick-knob" ref={knob} />
      </div>
    </div>
  );
}
