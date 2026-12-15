import React, { useState } from "react";
import { villa } from "../../content/seasons.js";
import { useMenuNav } from "../useMenuNav.js";
import { sfx } from "../../game/audio.js";
import { useT } from "../../i18n/index.js";
import Icon from "../Icon.jsx";
import Slots from "../Slots.jsx";
import { EXPLORE_REALM, UI_SCREEN } from "../../domain/vocabulary.generated.js";

// La villa entra a pie sin pasar por la selección de vehículos.
const REALMS = [
  { id: EXPLORE_REALM.CIUDAD, icon: "pin",  swatch: "var(--mint)" },
  { id: EXPLORE_REALM.ESTERO, icon: "boat", swatch: "var(--sky)" },
];

export default function RealmPick({ onPick, onBack, onVilla }) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const options = villa() ? [...REALMS, { id: "villa", icon: "fir", swatch: "var(--gold)" }] : REALMS;
  async function pick(id) {
    if (!id || busy) return;
    sfx.play("menu_select");
    if (id !== "villa") return onPick(id);
    setBusy(true);
    setError(false);
    try {
      if (!await onVilla()) setError(true);
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }
  const [idx, setIdx] = useMenuNav({
    count: options.length, cols: options.length,
    onSelect: i => pick(options[i]?.id),
    onBack,
  });

  // Los bloques que esta pantalla PUEDE mostrar; `src/ui/screens.json` decide
  // cuáles salen y en qué orden.
  const SLOTS = {
    heading: () => <>
      <h2 className="title-main">{t("realm.title")}</h2>
      <div className="title-sub">{t("realm.sub")}</div>
    </>,
    realms: () => (
      <div className="modes" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))`, maxWidth: options.length === 3 ? 840 : 640, margin: "16px auto" }}>
        {options.map((r, i) => (
          <button key={r.id} data-realm={r.id} disabled={busy}
            className={"mode" + (idx === i ? " focused" : "")}
            onMouseEnter={() => setIdx(i)} onClick={() => pick(r.id)}>
            <div className="mt">
              <span className="sw" style={{ background: r.swatch }}></span>
              <Icon name={r.icon} size={14} /> {t(`realm.${r.id}`)}
            </div>
            <div className="ms">{busy && r.id === "villa" ? t("realm.villa.loading") : t(`realm.${r.id}.tag`)}</div>
          </button>
        ))}
      </div>
    ),
    esteroNote: () => (
      <p style={{ opacity: 0.7, fontSize: 12, textAlign: "center" }}>{t("realm.estero.note")}</p>
    ),
  };
  const ctx = { always: true };
  const slot = (region) => <Slots screen={UI_SCREEN.REALMPICK} region={region} ctx={ctx} slots={SLOTS} />;

  return (
    <div className="page-card">
      <div className="page-head">
        <button className="btn secondary" onClick={onBack}>{t("select.back")}</button>
      </div>
      <div className="page-body">
        {slot("main")}
        {error && <p role="alert">{t("realm.villa.error")}</p>}
        {slot("footer")}
      </div>
    </div>
  );
}
