import React, { useMemo, useRef, useState } from "react";
import { useT } from "../../i18n/index.js";
import { sfx } from "../../game/audio.js";
import { economy } from "../../game/economy.js";
import { dressForVilla, heldFor } from "../../avatar/holiday.js";
import { AvatarHead, AvatarStage } from "./PixelAvatar.jsx";
import Avatar3D from "./Avatar3D.jsx";

const LOOKS = ["front", "right", "back", "left"];

// En el pasaporte gira la foto de identificación. El alta conserva el visor 3D.
export default function PlayerStage({ player, portrait = false }) {
  const t = useT();
  const [direction, setDirection] = useState("front");
  const [view3d, setView3d] = useState(!portrait);
  const worn = dressForVilla(player.avatar, economy.holiday.gear);
  const held = useMemo(() => heldFor(economy.holiday.gear, economy.holiday), [economy.holiday.gear, economy.holiday.active]); // eslint-disable-line react-hooks/exhaustive-deps
  // El visor 3D ya admite puntero y captura táctil. Al no haber WebGL
  // usamos el mismo gesto para recorrer las vistas del dibujo plano.
  const anchor = useRef(null);
  const turnTo = (step) => {
    sfx.play("menu_move");
    setDirection((d) => LOOKS[(LOOKS.indexOf(d) + step + LOOKS.length) % LOOKS.length]);
  };
  return <>
    <div className={portrait ? "profile-avatar port-photo" : "profile-avatar"} tabIndex={0} aria-label={t("port.spin")}
      onKeyDown={e => { if (["ArrowLeft", "ArrowRight"].includes(e.key)) { e.preventDefault(); turnTo(e.key === "ArrowLeft" ? -1 : 1); } }}
      onPointerDown={e => {
        if (view3d || !e.isPrimary) return;
        anchor.current = e.clientX;
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={e => {
        if (view3d || anchor.current == null || !e.isPrimary) return;
        const dx = e.clientX - anchor.current;
        if (Math.abs(dx) >= (portrait ? 19 : 32)) { turnTo(Math.sign(dx)); anchor.current = e.clientX; }
      }}
      onLostPointerCapture={() => { anchor.current = null; }}>
      {portrait ? <AvatarHead profile={worn} direction={direction} size={132} label={player.name}/> : view3d
        ? <div className="avatar-stage"><Avatar3D still profile={worn} held={held} walking={false} direction={direction} label={player.name} onFail={() => setView3d(false)} /></div>
        : <AvatarStage profile={worn} held={held} direction={direction} maxScale={7} />}
    </div>
  </>;
}
