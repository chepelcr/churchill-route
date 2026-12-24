import React, { useState } from "react";
import { useT } from "../i18n/index.js";
import { findLink } from "../app/launch.js";
import { economy } from "../game/economy.js";
import { rideIds } from "../game/feriaVisit.js";
import { sfx } from "../game/audio.js";
import RewardNotice from "./RewardNotice.jsx";

// CANJEAR A MANO EL CÓDIGO DE UN QR: el mismo regalo que al escanearlo (`progression.json → launch.links`), una sola
// vez. Lo recibido y a dónde se puede ir lo dice `RewardNotice`.
export default function RedeemCode({ onGo, onMenu }) {
  const t = useT();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState(null);
  const [reward, setReward] = useState(null);   // { link, received }
  async function redeem(event) {
    event.preventDefault();
    if (busy || !code.trim()) return;
    const link = findLink(code);
    if (!link) { sfx.play("menu_move"); setProblem("redeem.unknown"); return; }
    setBusy(true);
    try {
      const received = await economy.claimLaunch(link.id, link.gift, rideIds());
      sfx.play("menu_select");
      setCode("");
      setReward({ link, received });
    } catch { setProblem("redeem.offline"); }
    setBusy(false);
  }
  return <form className="redeem" onSubmit={redeem}>
    <label htmlFor="redeem-code">{t("redeem.title")}</label>
    <div className="redeem-row">
      <input id="redeem-code" className="profile-name-input" value={code} placeholder={t("redeem.placeholder")} disabled={busy}
        autoComplete="off" autoCapitalize="characters" spellCheck={false} enterKeyHint="done" maxLength={120}
        onChange={(e) => { setCode(e.target.value); setProblem(null); }} />
      <button type="submit" className="btn gold" disabled={busy || !code.trim()}>{t("redeem.action")}</button>
    </div>
    {problem && <p className="profile-note warn" role="status">{t(problem)}</p>}
    {reward && <RewardNotice {...reward} onGo={onGo} onMenu={onMenu} onClose={() => setReward(null)} />}
  </form>;
}
