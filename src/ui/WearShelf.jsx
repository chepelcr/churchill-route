import React, { useMemo } from "react";
import { DEFAULT_AVATAR, WEAR, composeAvatar, cropSprite, toggleAccessory, toggleWear } from "../avatar/index.js";
import { dressForVilla, heldFor } from "../avatar/holiday.js";
import { ACCESSORIES, economy } from "../game/economy.js";
import { useT } from "../i18n/index.js";
import CoinIcon from "./CoinIcon.jsx";
import Icon from "./Icon.jsx";
import Avatar3D from "./avatar/Avatar3D.jsx";
import { AvatarStage, PixelCells, Thumb } from "./avatar/PixelAvatar.jsx";

// LOS ACCESORIOS en la tienda y en el editor: el atuendo de DJ Urtech (`avatars.json → wear`, va en el equipo) y los de siempre
// del editor (van en el perfil). Precios y cuáles vienen con el juego: `economy.json → accessories`.
const isWear = (id) => WEAR.includes(id);
export const wearName = (t, id) => t(isWear(id) ? "wear." + id : "avatar.item.accessory." + id);
export const SHELVES = [["urtech", Object.keys(ACCESSORIES.urtech)], ["classic", [...Object.keys(ACCESSORIES.classic), ...ACCESSORIES.free]]];

const arts = new Map();
/** La pieza sola, recortada. */
export function wearSprite(id) {
  if (!arts.has(id)) {
    const bare = { ...DEFAULT_AVATAR, accessories: [], bag: null };
    let sprite;
    if (id === "bracelet") {                                 // sola son dos celdas: va en su antebrazo
      const s = composeAvatar({ ...bare, wear: [id] }, { layers: ["body"], parts: true });
      sprite = { ...s, cells: s.cells.map((row, r) => row.map((hex, c) => (/^armL\.(lower|hand)/.test(s.parts.tags[r][c]) ? hex : null))) };
    } else if (id === "sleeveless") sprite = composeAvatar(dressForVilla(bare, { sleeveless: true }), { layers: ["top"] });
    else if (isWear(id)) sprite = composeAvatar({ ...bare, wear: [id] }, { layers: [] });
    else sprite = composeAvatar(toggleAccessory(bare, id, true), { layers: ["accessories"] });
    arts.set(id, cropSprite(sprite));
  }
  return arts.get(id);
}

/** ¿Lo lleva puesto? */
export const wearing = (avatar, id) => (isWear(id) ? !!economy.holiday.gear[id] : avatar.accessories.some((a) => a.id === id));

/** Se lo pone o se lo quita: el equipo se guarda con el progreso y los de siempre con el perfil. */
export async function putOn(player, saveProfile, id, on) {
  const gear = economy.holiday.gear;
  if (isWear(id)) return economy.saveGear(toggleWear(gear, id, on));
  const avatar = toggleAccessory(player.avatar, id, on);
  if (!avatar) return false;
  // los audífonos y el gorro de la villa guardan lo que haya en la cabeza: si te ponés un sombrero, se quitan
  if (on && ["hat", "cap", "headband"].includes(id) && (gear.headphones || gear.hat)) economy.saveGear({ ...gear, headphones: false, hat: null });
  if (on && ["necklace", "scarf"].includes(id) && gear.chain) economy.saveGear({ ...gear, chain: false });
  return saveProfile({ avatar });
}

/** Lo elegido, sobre tu personaje y con lo que ya llevás. */
export function WearStage({ player, id, label }) {
  let gear = economy.holiday.gear, avatar = player.avatar;
  if (isWear(id)) gear = toggleWear(gear, id, true);
  else {
    avatar = toggleAccessory(avatar, id, true) || toggleAccessory({ ...avatar, accessories: [] }, id, true);
    gear = { ...gear, headphones: false, hat: null, chain: false };
  }
  const key = JSON.stringify([gear, avatar]);
  const profile = useMemo(() => dressForVilla(avatar, gear), [key]);  // eslint-disable-line react-hooks/exhaustive-deps
  const held = useMemo(() => heldFor(gear, economy.holiday), [key]);  // eslint-disable-line react-hooks/exhaustive-deps
  const [flat, setFlat] = React.useState(false);
  return (
    <div className="vehicle-stage shop-npc">
      {flat ? <AvatarStage profile={profile} held={held} label={label} />
        : <div className="avatar-stage"><Avatar3D profile={profile} held={held} walking={false} yaw={0.35} still fill label={label} onFail={() => setFlat(true)} /></div>}
    </div>
  );
}

/** La pestaña «Accesorios»: un cuadrito por pieza, en sus dos repisas. */
export function WearShelf({ picked, onPick }) {
  const t = useT();
  return SHELVES.map(([shelf, ids]) => (
    <section key={shelf} className="sport-shelf">
      <h3 className="paint-label">{t("wear.shelf." + shelf)}</h3>
      <div className="shop-tiles">
        {ids.map((id) => {
          const owned = economy.ownsAccessory(id), on = picked === id, art = wearSprite(id);
          return (
            <button type="button" key={id} className={"shop-tile" + (on ? " on" : "") + (owned ? " owned" : "")}
              aria-pressed={on} data-wear={id} onClick={() => onPick(id)}>
              <PixelCells sprite={art} scale={Math.max(1, Math.min(5, Math.floor(Math.min(72 / art.width, 46 / art.height))))} />
              <b>{wearName(t, id)}</b>
              <span className="shop-pick-state">{owned ? <span className="shop-state ok">{t(ACCESSORIES.free.includes(id) ? "shop.free" : "shop.owned")}</span>
                : <span className="coin-price"><CoinIcon size={14} /> {economy.accessoryPrice(id)}</span>}</span>
            </button>
          );
        })}
      </div>
    </section>
  ));
}

/** En el editor del personaje: las piezas de Urtech que ya son tuyas; las demás, con candado y su precio. */
export function WearTiles({ gear, onPick }) {
  const t = useT(), box = 44;
  return (
    <div className="avatar-tiles" role="group" aria-label={t("wear.shelf.urtech")}>
      {WEAR.map((id) => <LockTile key={id} id={id} box={box} on={!!gear[id]} name={wearName(t, id)} onPick={() => onPick(id)}><Thumb sprite={wearSprite(id)} box={box} /></LockTile>)}
    </div>
  );
}

/** Un cuadrito del editor que, si la pieza no es tuya, sale apagado con su precio y no se puede elegir. */
export function LockTile({ id, name, on, onPick, children }) {
  const t = useT(), owned = economy.ownsAccessory(id), text = owned ? name : t("wear.locked", { name, n: economy.accessoryPrice(id) });
  return (
    <button type="button" role="checkbox" aria-checked={on} aria-disabled={!owned} aria-label={text} title={text} data-wear={id}
      className={"avatar-tile" + (on ? " on" : "") + (owned ? "" : " locked")} onClick={() => owned && onPick()}>
      {children}
      {!owned && <span className="tile-price" aria-hidden="true"><Icon name="lock" size={10} /> {economy.accessoryPrice(id)}</span>}
    </button>
  );
}
