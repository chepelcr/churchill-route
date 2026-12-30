import React, { useRef, useLayoutEffect } from "react";
import { Game } from "../game/index.js";
import { useT } from "../i18n/index.js";
import SpeedStick from "./SpeedStick.jsx";
import Icon from "./Icon.jsx";

export default function TouchControls() {
  const t = useT();
  const brakeRef = useRef(null);
  const control = Game.driveControl(Game.state.veh);
  useLayoutEffect(() => Game.attachTouch(brakeRef.current, control === "stick"), [control]);
  if (control === "keys") return null;
  return (
    <div className="touch-controls">
      {control === "stick" && <SpeedStick />}
      <button type="button" ref={brakeRef} aria-label={t("drive.brake")} className="pedal brake"><Icon name="hand" size={30} /></button>
    </div>
  );
}
