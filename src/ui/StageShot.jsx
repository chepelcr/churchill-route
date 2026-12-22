import React from "react";
import STAGE_SHOTS from "../content/stage-shots.json" with { type: "json" };

// LA FOTO DEL NIVEL: una vista 3D de costado (`content/stage-shots.json` → `tools/shot-stages.mjs`). La misma en el
// selector y en el garaje. Es más ancha que cualquiera de los dos marcos, así que llena el suyo sin cortarse arriba
// ni abajo: lo que cambia es cuánto se ve a los lados.
export default function StageShot({ id }) {
  if (!STAGE_SHOTS.shots[id]) return null;
  return (
    <div className="hero-shot" key={id}>
      <img src={`/stages/${id}.jpg`} alt="" onError={(e) => { e.currentTarget.parentElement.style.display = "none"; }} />
    </div>
  );
}
