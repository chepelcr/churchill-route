import React, { useMemo } from "react";
import { DEFAULT_AVATAR, composeAvatar, cropSprite, wearKit } from "../avatar/index.js";
import { dressForVilla, heldFor } from "../avatar/holiday.js";
import { economy } from "../game/economy.js";
import { currentPlayer } from "../game/profile.js";
import { useT } from "../i18n/index.js";
import FOOTBALL from "../content/football.json";
import CoinIcon from "./CoinIcon.jsx";
import Icon from "./Icon.jsx";
import Avatar3D from "./avatar/Avatar3D.jsx";
import { AvatarStage, PixelCells, Thumb } from "./avatar/PixelAvatar.jsx";

// LA ROPA DE FÚTBOL en la tienda y en el editor: los mismos diseños de `football.json`, dibujados con las mismas
// capas que se ponen. Los nombres de la tienda son de colores, nunca de un club.
const DESIGNS = FOOTBALL.shop.designs;
const arts = new Map();
/** La prenda sola, recortada. */
export function kitSprite(piece, kit) {
  const key = piece + kit;
  if (!arts.has(key)) {
    const wearing = wearKit({ ...DEFAULT_AVATAR, accessories: [] }, { [piece]: kit });
    arts.set(key, cropSprite(composeAvatar(wearing, { layers: [piece === "shirt" ? "top" : "bottom"] })));
  }
  return arts.get(key);
}

/** El equipo con una prenda puesta (o quitada, `kit` null). El uniforme de banda la taparía, así que se lo quita. */
export function sportGear(gear, piece, kit) {
  return { ...gear, ...(kit ? { suit: false, ...(piece === "shirt" ? { sleeveless: false } : null) } : null), [piece === "shirt" ? "jersey" : "shorts"]: kit };
}

/** Lo elegido, sobre tu personaje y con lo que ya llevás. */
export function SportStage({ piece, kit, label }) {
  const avatar = currentPlayer().avatar, gear = sportGear(economy.holiday.gear, piece, kit), key = JSON.stringify(gear);
  const profile = useMemo(() => dressForVilla(avatar, gear), [avatar, key]); // eslint-disable-line react-hooks/exhaustive-deps
  const held = useMemo(() => heldFor(gear, economy.holiday), [key]);          // eslint-disable-line react-hooks/exhaustive-deps
  const [flat, setFlat] = React.useState(false);
  return (
    <div className="vehicle-stage shop-npc">
      {flat ? <AvatarStage profile={profile} held={held} label={label} />
        : <div className="avatar-stage"><Avatar3D profile={profile} held={held} walking={false} yaw={0.35} still fill label={label} onFail={() => setFlat(true)} /></div>}
    </div>
  );
}

/** La pestaña «Deportiva»: las camisetas y las pantalonetas, un cuadrito por diseño. */
export function SportShelf({ picked, onPick }) {
  const t = useT();
  return ["shirt", "shorts"].map((piece) => (
    <section key={piece} className="sport-shelf">
      <h3 className="paint-label">{t("sport." + piece)}</h3>
      <div className="shop-tiles">
        {DESIGNS.map((kit) => {
          const owned = economy.ownsSport(piece, kit), on = picked.piece === piece && picked.kit === kit;
          const art = kitSprite(piece, kit);
          return (
            <button type="button" key={kit} className={"shop-tile" + (on ? " on" : "") + (owned ? " owned" : "")}
              aria-pressed={on} data-kit={`${piece}-${kit}`} onClick={() => onPick(piece, kit)}>
              <PixelCells sprite={art} scale={Math.max(1, Math.floor(Math.min(72 / art.width, 46 / art.height)))} />
              <b>{t("sport.kit." + kit)}</b>
              <span className="shop-pick-state">{owned ? <span className="shop-state ok">{t("shop.owned")}</span>
                : <span className="coin-price"><CoinIcon size={14} /> {economy.sportPrice(piece, kit)}</span>}</span>
            </button>
          );
        })}
      </div>
    </section>
  ));
}

/** En el editor del personaje: los diseños que ya son tuyos, al pie de la prenda; lo demás se compra en la tienda. */
export function SportTiles({ piece, worn, onPick }) {
  const t = useT(), mine = DESIGNS.filter((kit) => economy.ownsSport(piece, kit));
  return (
    <>
      <div className="avatar-group">{t("sport." + piece)}{worn ? <span className="avatar-chosen"> · {t("sport.kit." + worn)}</span> : null}</div>
      {!mine.length && <p className="avatar-note"><Icon name="lock" size={13} /> {t("sport.inShop")}</p>}
      {mine.length > 0 && (
        <div className="avatar-tiles" role="radiogroup" aria-label={t("sport." + piece)}>
          {[null, ...mine].map((kit) => {
            const text = kit ? t("sport.kit." + kit) : t("sport.none");
            return (
              <button key={kit || "none"} type="button" role="radio" aria-checked={(worn || null) === kit} aria-label={text} title={text}
                className={"avatar-tile" + ((worn || null) === kit ? " on" : "")} onClick={() => onPick(kit)}>
                {kit ? <Thumb sprite={kitSprite(piece, kit)} /> : <span className="avatar-none" aria-hidden="true">∅</span>}
              </button>
            );
          })}
        </div>
      )}
    </>
  );
}
