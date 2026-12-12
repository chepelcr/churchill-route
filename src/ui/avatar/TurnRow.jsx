import React from "react";
import Icon from "../Icon.jsx";

// LA FILA DE GIRAR: girar a la izquierda, verlo en 3D, girar a la derecha. La misma en el editor del personaje y en
// tu perfil, para que el personaje se mire igual en los dos lados.
export default function TurnRow({ t, onTurn, view3d, onToggle3d }) {
  return (
    <div className="avatar-tool-row">
      <button className="tool-pill" onClick={() => onTurn(-1)} aria-label={t("avatar.turnLeft")} title={t("avatar.turnLeft")}><Icon name="turnL" /></button>
      <button className={"tool-pill" + (view3d ? " on" : "")} aria-pressed={view3d} onClick={onToggle3d}
        aria-label={t(view3d ? "avatar.view2d" : "avatar.view3d")} title={t(view3d ? "avatar.view2d" : "avatar.view3d")}><Icon name="cube" /></button>
      <button className="tool-pill" onClick={() => onTurn(1)} aria-label={t("avatar.turnRight")} title={t("avatar.turnRight")}><Icon name="turnR" /></button>
    </div>
  );
}
