import React, { useEffect, useState } from "react";
import { useT } from "../../i18n/index.js";
import { UI_SCREEN } from "../../domain/vocabulary.generated.js";
import { Game } from "../../game/index.js";
import { PLACES } from "../../app/launch.js";
import { economy } from "../../game/economy.js";
import { rideIds } from "../../game/feriaVisit.js";
import Icon from "../Icon.jsx";
import RewardNotice from "../RewardNotice.jsx";
import Slots from "../Slots.jsx";

// LA INVITACIÓN: lo que se ve mientras un enlace (`app/launch.js`) abre su lugar. Entra sola apenas el mundo está
// listo; si no se pudo, lo dice y ofrece volver a intentar o ir a la portada. Un código que no lleva a un lugar del mundo
// (`launch.js → PLACES`) se canjea aquí mismo y dice lo que trajo.
const READ_MS = 1600;   // con todo ya cargado pasaría en un parpadeo: lo que se tarda en leerla

export default function LaunchScreen({ link, onEnter, onGo, onTitle }) {
  const t = useT();
  const place = PLACES.includes(link.to);
  const [failed, setFailed] = useState(false);
  const [reward, setReward] = useState(null);
  // los pases se dan una sola vez: a quien ya los reclamó se le dice, y entra igual
  const [claimed] = useState(() => !link.redeemed && !!Game.state.progress?.gifts?.includes(link.id));
  const enter = async () => {
    setFailed(false);
    let ready = false;
    await new Promise((done) => setTimeout(done, READ_MS));
    try {
      if (place) ready = await onEnter();
      else { setReward({ received: await economy.claimLaunch(link.id, link.gift, rideIds()) }); ready = true; }
    } catch (e) { console.warn("launch:", e); }
    if (!ready) setFailed(true);
  };
  useEffect(() => { void enter(); }, []);

  const SLOTS = {
    invite: () => <>
      <Icon name="wheel" size={44} />
      <h2 className="title-main">{t(`launch.${link.id}.title`)}</h2>
      <div className="title-sub">{t(`launch.${link.id}.${claimed ? "again" : "body"}`)}</div>
    </>,
    status: () => <div role="status" className="launch-status"><span aria-hidden="true" />{t(place ? `realm.${link.to}.loading` : "redeem.working")}</div>,
    error: () => <>
      <p role="alert">{t(place ? `realm.${link.to}.error` : "redeem.offline")}</p>
      <div className="btn-row">
        <button type="button" className="btn gold" onClick={enter}>{t("launch.retry")}</button>
        <button type="button" className="btn secondary" onClick={onTitle}>{t("launch.menu")}</button>
      </div>
    </>,
    reward: () => <RewardNotice link={link} received={reward.received} onGo={onGo} onMenu={onTitle} />,
  };
  const ctx = { always: true, loading: !failed && !reward, failed, rewarded: !!reward };
  const slot = (region) => <Slots screen={UI_SCREEN.LAUNCH} region={region} ctx={ctx} slots={SLOTS} />;
  return <div className="page-card launch-card"><div className="page-body">{slot("main")}{slot("footer")}</div></div>;
}
