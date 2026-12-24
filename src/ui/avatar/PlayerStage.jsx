import React, { useMemo, useState } from "react";
import { useT } from "../../i18n/index.js";
import { sfx } from "../../game/audio.js";
import { economy } from "../../game/economy.js";
import { dressForVilla, heldFor } from "../../avatar/holiday.js";
import Icon from "../Icon.jsx";
import { AvatarStage } from "./PixelAvatar.jsx";
import TurnRow from "./TurnRow.jsx";
import Avatar3D from "./Avatar3D.jsx";

const LOOKS = ["front", "right", "back", "left"];

// TU PERSONAJE, A LA IZQUIERDA DE LA PÁGINA — el mismo en tu perfil y en la pausa: se mira girando, en 3D de entrada
// (como se ve en el puerto; sin WebGL queda el dibujo plano), y «Editar» abre el editor. `onEdit` null: sólo se mira.
export default function PlayerStage({ player, onEdit = null, tools = true }) {
  const t = useT();
  const [direction, setDirection] = useState("front");
  const [view3d, setView3d] = useState(true);
  const worn = dressForVilla(player.avatar, economy.holiday.gear);
  const held = useMemo(() => heldFor(economy.holiday.gear, economy.holiday), [economy.holiday.gear, economy.holiday.active]); // eslint-disable-line react-hooks/exhaustive-deps
  const turnTo = (step) => {
    sfx.play("menu_move");
    setDirection((d) => LOOKS[(LOOKS.indexOf(d) + step + LOOKS.length) % LOOKS.length]);
  };
  return <>
    <div className="profile-avatar">
      {view3d
        ? <div className="avatar-stage"><Avatar3D profile={worn} held={held} walking={false} direction={direction} label={player.name} onFail={() => setView3d(false)} /></div>
        : <AvatarStage profile={worn} held={held} direction={direction} maxScale={7} />}
    </div>
    {tools && <TurnRow t={t} onTurn={turnTo} view3d={view3d} onToggle3d={() => { sfx.play("menu_move"); setView3d((v) => !v); }} />}
    {onEdit && <button className="btn gold profile-edit-avatar" onClick={() => { sfx.play("menu_select"); onEdit(); }}
      title={t("profile.editAvatar")}><Icon name="edit" size={15} /> {t("profile.edit")}</button>}
  </>;
}
