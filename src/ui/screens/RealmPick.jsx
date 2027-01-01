import React, { useEffect, useState } from "react";
import { Game } from "../../game/index.js";
import { villa } from "../../content/seasons.js";
import { newYearOn } from "../../content/newYear.js";
import { waterOpen } from "../../content/water.js";
import { useMenuNav } from "../useMenuNav.js";
import { menuRows } from "../menuRows.js";
import MenuGrid from "../MenuGrid.jsx";
import { sfx } from "../../game/audio.js";
import { useT } from "../../i18n/index.js";
import Icon from "../Icon.jsx";
import Slots from "../Slots.jsx";
import { EXPLORE_REALM, UI_SCREEN } from "../../domain/vocabulary.generated.js";

const REALMS = [
  { id: EXPLORE_REALM.CIUDAD, icon: "pin",  swatch: "var(--mint)" },
  ...(waterOpen ? [{ id: EXPLORE_REALM.ESTERO, icon: "boat", swatch: "var(--sky)" }] : []),
];
// Los penales, la feria y la villa no son una Puntarenas: se entra de una vez, sin pasar por la selección de vehículos.
const DIRECT = { penalties: "penalties.nogl", feria: "realm.feria.error", villa: "realm.villa.error", faro: "realm.faro.error" };

export default function RealmPick({ onPick, onBack, onDirect }) {
  useEffect(() => Game.preloadPlaces(true), []);   // la feria y la villa se van adelantando mientras se escoge
  const t = useT();
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState(null);
  const options = [...REALMS, { id: "penalties", icon: "target", swatch: "var(--hot)" }, { id: "feria", icon: "wheel", swatch: "var(--ember)" }, ...(newYearOn() ? [{ id: "faro", icon: "rocket", swatch: "var(--sky)" }] : []), ...(villa() ? [{ id: "villa", icon: "fir", swatch: "var(--gold)" }] : [])];
  async function pick(id) {
    if (!id || busy) return;
    sfx.play("menu_select");
    if (!DIRECT[id]) return onPick(id);
    setBusy(id);
    setError(null);
    try {
      if (!await onDirect(id)) setError(DIRECT[id]);
    } catch {
      setError(DIRECT[id]);
    } finally {
      setBusy(null);
    }
  }
  const [idx, setIdx] = useMenuNav({
    count: options.length, rows: menuRows(options.length),
    onSelect: i => pick(options[i]?.id),
    onBack: () => { if (!busy) onBack(); },
  });

  // Los bloques que esta pantalla PUEDE mostrar; `src/ui/screens.json` decide
  // cuáles salen y en qué orden.
  const SLOTS = {
    heading: () => <>
      <h2 className="title-main">{t("realm.title")}</h2>
      <div className="title-sub">{t("realm.sub")}</div>
    </>,
    realms: () => (
      <MenuGrid items={options} render={(r, i, style) => (
        <button key={r.id} data-realm={r.id} disabled={!!busy} style={style}
          className={"mode" + (idx === i ? " focused" : "")}
          onMouseEnter={() => setIdx(i)} onClick={() => pick(r.id)}>
          <div className="mt">
            <span className="sw" style={{ background: r.swatch }}></span>
            <Icon name={r.icon} size={14} /> {t(`realm.${r.id}`)}
          </div>
          <div className="ms">{busy === r.id ? t(`realm.${r.id}.loading`) : t(`realm.${r.id}.tag`)}</div>
        </button>
      )} />
    ),
    esteroNote: () => (
      <p style={{ opacity: 0.7, fontSize: 12, textAlign: "center" }}>{t("realm.estero.note")}</p>
    ),
  };
  const ctx = { always: true, waterOpen: waterOpen };
  const slot = (region) => <Slots screen={UI_SCREEN.REALMPICK} region={region} ctx={ctx} slots={SLOTS} />;

  return (
    <div className="page-card">
      <div className="page-head">
        <button className="btn secondary" onClick={onBack}>{t("select.back")}</button>
      </div>
      <div className="page-body">
        {slot("main")}
        {error && <p role="alert">{t(error)}</p>}
        {slot("footer")}
      </div>
    </div>
  );
}
