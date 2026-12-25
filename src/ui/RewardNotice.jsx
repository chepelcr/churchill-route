import React, { useEffect, useRef } from "react";
import { useT } from "../i18n/index.js";
import CoinIcon from "./CoinIcon.jsx";
import Icon from "./Icon.jsx";
import { wearName } from "./WearShelf.jsx";

// LO QUE TRAJO UN CÓDIGO: qué recibiste, y el botón de su lugar o volver al menú. Lo recibido ya quedó guardado antes
// de mostrarse, así que cerrar sin ir no pierde nada. Sirve para cualquier código: cada clase de regalo
// (`app/launch.js → GIFTS`) tiene su renglón, y el botón sale del `to` del enlace; sin `to` no hay a dónde ir.
const LINES = {
  ridePasses: (t, n) => [{ icon: <Icon name="ticket" size={30} />, name: t("reward.ridePasses", { n }), note: t("reward.ridePasses.note") }],
  carouselPass: (t) => [{ icon: <Icon name="ticket" size={30} />, name: t("reward.carouselPass"), note: t("reward.carouselPass.note") }],
  coins: (t, n) => [{ icon: <CoinIcon size={30} />, name: t("reward.coins", { n }) }],
  accessories: (t, ids) => ids.map((id) => ({ icon: <Icon name="heart" size={26} />, name: wearName(t, id), note: t("reward.accessory.note") })),
};

/** `received`: lo que se entregó, por clase; null si este código ya se había canjeado. */
export default function RewardNotice({ link, received, onGo, onMenu, onClose = onMenu }) {
  const t = useT(), dialog = useRef(null);
  useEffect(() => { dialog.current.showModal(); }, []);
  const lines = Object.entries(received || {}).flatMap(([kind, what]) => LINES[kind](t, what));
  return <dialog ref={dialog} className="reward" aria-labelledby="reward-title" onCancel={(e) => { e.preventDefault(); onClose(); }}>
    <h2 id="reward-title">{t(received ? "reward.title" : "reward.used")}</h2>
    {received ? <p>{t("reward.received")}</p> : <p>{t("reward.used.note")}</p>}
    {lines.length > 0 && <ul>{lines.map((line) => <li key={line.name}>
      {line.icon}<span><b>{line.name}</b>{line.note && <small>{line.note}</small>}</span>
    </li>)}</ul>}
    <div className="reward-actions">
      {link.to && <button type="button" className="btn gold" onClick={() => onGo(link)}>{t(`reward.go.${link.to}`)}</button>}
      <button type="button" className={"btn " + (link.to ? "secondary" : "gold")} onClick={onMenu}>{t("reward.menu")}</button>
    </div>
  </dialog>;
}
