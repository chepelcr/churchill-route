import React, { useState } from "react";
import { useT } from "../i18n/index.js";
import { tuning } from "../game/tuning.js";

// Los dos lugares comparten límites, pasos, etiquetas y persistencia.
function DriveRange({ label, initial, min, max, step, onChange }) {
  const [value, setValue] = useState(Math.round(initial * 100));
  return <label className="set-row">
    <span className="set-lbl">{label}</span>
    <span className="vol-wrap">
      <input type="range" aria-label={label} min={min} max={max} step={step} value={value}
        onChange={e => { const percent = +e.target.value; setValue(percent); onChange(percent / 100); }}/>
      <span className="vol-pct">{value}%</span>
    </span>
  </label>;
}

export function SpeedControl() {
  const t = useT();
  return <DriveRange label={t("settings.speed")} initial={tuning.speed} min={70} max={120} step={5}
    onChange={v => tuning.setSpeed(v)}/>;
}

export function ZoomControl() {
  const t = useT();
  return <DriveRange label={t("settings.zoom")} initial={tuning.zoom} min={60} max={140} step={10}
    onChange={v => tuning.setZoom(v)}/>;
}
