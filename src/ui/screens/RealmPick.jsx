import React, { useState } from "react";
import { villa } from "../../content/seasons.js";
import { useMenuNav } from "../useMenuNav.js";
import { MAX_PER_ROW, menuRows } from "../menuRows.js";
import { sfx } from "../../game/audio.js";
import { useT } from "../../i18n/index.js";
import Icon from "../Icon.jsx";
import Slots from "../Slots.jsx";
import { EXPLORE_REALM, UI_SCREEN } from "../../domain/vocabulary.generated.js";

const REALMS = [
  { id: EXPLORE_REALM.CIUDAD, icon: "pin",  swatch: "var(--mint)" },
  { id: EXPLORE_REALM.ESTERO, icon: "boat", swatch: "var(--sky)" },
];
// Los penales y la villa no son una Puntarenas: se entra de una vez, sin pasar por la selección de vehículos.
const DIRECT = { penalties: "penalties.nogl", villa: "realm.villa.error" };

export default function RealmPick({ onPick, onBack, onPenalties, onVilla }) {
  const t = useT();
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState(null);
  const options = [...REALMS, { id: "penalties", icon: "target", swatch: "var(--hot)" }, ...(villa() ? [{ id: "villa", icon: "fir", swatch: "var(--gold)" }] : [])];
  // las filas salen de cuántas opciones haya (`menuRows.js`); en la retícula de seis, una de tres ocupa 2 y una de dos, 3
  const rows = menuRows(options.length), spans = rows.flatMap((n) => Array(n).fill(6 / n));
  async function pick(id) {
    if (!id || busy) return;
    sfx.play("menu_select");
    if (!DIRECT[id]) return onPick(id);
    setBusy(id);
    setError(null);
    try {
      if (!await (id === "villa" ? onVilla : onPenalties)()) setError(DIRECT[id]);
    } catch {
      setError(DIRECT[id]);
    } finally {
      setBusy(null);
    }
  }
  const [idx, setIdx] = useMenuNav({
    count: options.length, rows,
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
      <div className="modes" style={{ gridTemplateColumns: "repeat(6, minmax(0, 1fr))", maxWidth: rows[0] === MAX_PER_ROW ? 840 : 640, margin: "16px auto" }}>
        {options.map((r, i) => (
          <button key={r.id} data-realm={r.id} disabled={!!busy} style={{ gridColumn: `span ${spans[i]}` }}
            className={"mode" + (idx === i ? " focused" : "")}
            onMouseEnter={() => setIdx(i)} onClick={() => pick(r.id)}>
            <div className="mt">
              <span className="sw" style={{ background: r.swatch }}></span>
              <Icon name={r.icon} size={14} /> {t(`realm.${r.id}`)}
            </div>
            <div className="ms">{busy === r.id ? t(`realm.${r.id}.loading`) : t(`realm.${r.id}.tag`)}</div>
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
        {error && <p role="alert">{t(error)}</p>}
        {slot("footer")}
      </div>
    </div>
  );
}
