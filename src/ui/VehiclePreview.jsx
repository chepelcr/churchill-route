import React, { useRef, useEffect, useState, useMemo } from "react";
import { paintVehicleModel, vehicleModelBounds } from "../render/Renderer.js";
import { VEHICLE_KIND, VEHICLE_MEDIUM } from "../domain/vocabulary.generated.js";
import { traceVehicleSilhouette } from "../render/vehicleShapes.js";
import { economy } from "../game/economy.js";
import { VEHICLES, paintedVehicle } from "../game/vehicles.js";
import { useT } from "../i18n/index.js";
import Icon from "./Icon.jsx";

// THE BARS ARE NORMALISED WITHIN A MEDIUM, not across the whole roster. A bar
// answers "how does this compare to the others I could pick for this run", and
// nobody ever chooses between a bicycle and a speedboat. Ranging them together
// also flattens the cars: the deslizador's 340 top is nearly the turbo's, but
// the panga's 190 would drag the floor down and squash every car's bar toward
// full. Computed per medium, memoised once — VEHICLES is mutated at boot by the
// world editor, so this reads it lazily rather than at module scope.
const _ranges = new Map();
function statRange(medium) {
  if (!_ranges.has(medium)) {
    const vs = Object.values(VEHICLES).filter((v) => (v.medium || VEHICLE_MEDIUM.LAND) === medium);
    const pool = vs.length ? vs : Object.values(VEHICLES);
    const r = (f) => [Math.min(...pool.map(f)), Math.max(...pool.map(f))];
    _ranges.set(medium, { top: r(v => v.top), accel: r(v => v.accel), grip: r(v => v.grip) });
  }
  return _ranges.get(medium);
}
const norm = ([lo, hi], v) => 0.15 + 0.85 * ((v - lo) / (hi - lo || 1));

/**
 * EL DIBUJITO DE ARRIBA: el vehículo como se ve en el juego, con el mismo pintor 2D del mundo, en un lienzo chico.
 * La tienda lo usa en los cuadritos de vehículos y lanchas; el modelo 3D se queda en el recuadro grande.
 */
export function VehicleSprite({ vehKey, paint = economy.equippedColor(vehKey), size = 72 }) {
  const ref = useRef(null);
  const veh = useMemo(() => paintedVehicle(vehKey, paint), [vehKey, paint]);
  useEffect(() => {
    const c = ref.current;
    if (!c || !veh) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2), w = size, h = size;
    c.width = w * dpr; c.height = h * dpr;
    const g = c.getContext("2d");
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);
    const B = vehicleModelBounds(veh);
    // mirando hacia arriba, como el carro del jugador cuando arranca
    const scale = Math.min((w * 0.82) / B.h, (h * 0.86) / B.w);
    g.save();
    g.translate(w / 2, h / 2);
    g.rotate(-Math.PI / 2);
    g.translate(-B.cx * scale, -B.cy * scale);
    g.save(); g.translate(2 * (scale / 5), 3 * (scale / 5)); g.scale(scale, scale);
    g.fillStyle = "rgba(0,0,0,0.28)"; traceVehicleSilhouette(g, vehKey, veh); g.fill();
    g.restore();
    g.scale(scale, scale);
    paintVehicleModel(g, vehKey, veh);
    g.restore();
  }, [vehKey, veh, size]);
  return <canvas ref={ref} className="veh-sprite" style={{ width: size, height: size }} aria-hidden="true" />;
}

export default function VehiclePreview({ vehKey, paint = economy.equippedColor(vehKey), compact = false }) {
  const t = useT();
  const ref = useRef(null), view = useRef(null);
  const [fallback, setFallback] = useState(false);
  const veh = useMemo(() => paintedVehicle(vehKey, paint), [vehKey, paint]);
  // el farol colgado (`economy.hangOnVehicle`) también va en el modelo: si cambia, se vuelve a armar
  const hung = economy.vehicleLantern?.();
  const lanternKey = hung ? JSON.stringify(hung) : "";
  useEffect(() => {
    if (fallback) return;
    let active = true;
    import("../render/three/vehicleTurntable.js").then(({ mountVehicle }) => {
      if (!active || !ref.current) return;
      view.current ??= mountVehicle(ref.current);
      view.current.update(vehKey, veh);
    }).catch(() => { if (active) setFallback(true); });
    return () => { active = false; };
  }, [vehKey, veh, fallback, lanternKey]);
  useEffect(() => () => { view.current?.dispose(); view.current = null; }, [fallback]);

  useEffect(() => {
    const c = ref.current;
    if (!fallback || !c || !veh) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = c.clientWidth, h = c.clientHeight;
    c.width = w * dpr; c.height = h * dpr;
    const g = c.getContext("2d");
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);
    // asphalt pad with a center dash, like the streets
    g.fillStyle = "#3c3a44";
    g.beginPath(); g.roundRect(0, h * 0.18, w, h * 0.64, 12); g.fill();
    g.strokeStyle = "rgba(255,255,255,0.35)"; g.lineWidth = 2.5;
    g.setLineDash([10, 12]);
    g.beginPath(); g.moveTo(8, h / 2); g.lineTo(w - 8, h / 2); g.stroke();
    g.setLineDash([]);
    // the model, scaled to fill (~4-5x its in-game size), facing right. It stands up toward the
    // top-right, so it is framed by what it OCCUPIES (`vehicleModelBounds`), not by its footprint.
    const B = vehicleModelBounds(veh);
    const scale = Math.min((w * 0.66) / B.w, (h * 0.74) / B.h) * (veh.kind === VEHICLE_KIND.BIKE ? 0.82 : 1);
    const ox = w / 2 - B.cx * scale, oy = h / 2 - B.cy * scale;
    g.save();
    g.translate(ox + 3 * (scale / 5), oy + 4 * (scale / 5));
    g.scale(scale, scale);
    g.fillStyle = "rgba(0,0,0,0.35)"; traceVehicleSilhouette(g, vehKey, veh); g.fill();
    g.restore();
    g.save();
    g.translate(ox, oy);
    g.scale(scale, scale);
    paintVehicleModel(g, vehKey, veh);
    g.restore();
  }, [vehKey, veh, fallback]);

  if (!veh) return null;
  const range = statRange(veh.medium || VEHICLE_MEDIUM.LAND);
  const launch = economy.upgradeEffect("launch", vehKey);
  const bars = [
    [t("veh.speed"), Math.min(1, norm(range.top, veh.top * economy.partEffect("motor", vehKey))), "var(--gold)"],
    [t("veh.accel"), Math.min(1, norm(range.accel, veh.accel * launch)), "var(--coral)"],
    [t("veh.grip"), Math.min(1, norm(range.grip, veh.grip * economy.partEffect("traccion", vehKey))), "var(--teal)"],
  ];
  return (
    <div className="veh-preview">
      <div className="vehicle-stage">
        <canvas key={String(fallback)} ref={ref} className="veh-canvas" data-view={fallback ? "2d" : "3d"}
          role="img" aria-label={veh.name} title={fallback ? veh.name : t("garage.rotate")} />
      </div>
      {!compact && <div className="veh-name">{veh.name}</div>}
      {!compact && <div className="veh-stats">
        {bars.map(([label, pct, color]) => (
          <div className="veh-stat" key={label}>
            <span className="lbl">{label}</span>
            <span className="bar"><span className="fill" style={{ width: `${pct * 100}%`, background: color }}></span></span>
          </div>
        ))}
        <div className="veh-stat">
          <span className="lbl">{t("veh.ice")}</span>
          <span className="ice">{Array.from({ length: veh.melt <= 0.6 ? 3 : veh.melt <= 0.9 ? 2 : 1 },
            (_, i) => <Icon key={i} name="snow" size={13} />)}</span>
        </div>
      </div>}
    </div>
  );
}
