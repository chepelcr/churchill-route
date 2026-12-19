// EL TALLER DE FAROLES, con el armazón de la tienda y el garaje (`Workshop`): el farol en 3D a la izquierda —el
// mismo que se lleva en la mano (`avatar/lantern3d.js`)— con flechas para pasar entre los tuyos, y a la derecha las
// pestañas de lo que se personaliza (forma, sello, colores, luz, nombre) con sus opciones debajo. Cada farol es el
// regalo de un rey del pesebre: su forma, su sello y sus tintas salen de `domain/villaLights.js`.
import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { economy } from "../game/economy.js";
import { products } from "../avatar/holiday.js";
import { sfx } from "../game/audio.js";
import { useT } from "../i18n/index.js";
import {
  lanternDesign, kingPalette, LANTERN_FORMS, LANTERN_SEALS, LANTERN_KINGS, MOTIF_GLYPH, SEAL_OF_FORM,
} from "../domain/villaLights.js";
import { Workshop } from "./Workshop.jsx";
import CategoryBar from "./CategoryBar.jsx";
import CoinIcon from "./CoinIcon.jsx";

const TABS = ["form", "seal", "colors", "light", "name"];

/** El farol girando en 3D; sin WebGL, su forma y su sello en el color del rey. */
function LanternStage({ design, label }) {
  const ref = useRef(null), view = useRef(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let alive = true;
    import("../render/three/lanternTurntable.js").then(({ mountLantern }) => {
      if (!alive || !ref.current) return;
      view.current ??= mountLantern(ref.current);
      view.current.update(design);
    }).catch(() => alive && setFailed(true));
    return () => { alive = false; };
  }, [design]);
  useEffect(() => () => { view.current?.dispose(); view.current = null; }, []);
  return (
    <div className="vehicle-stage lantern-stage">
      {failed
        ? <span className="lantern-flat" style={{ background: design.color, color: design.trim }}>{MOTIF_GLYPH[design.motif]}</span>
        : <canvas ref={ref} className="lantern-canvas" role="img" aria-label={label} />}
    </div>
  );
}

/** Un cuadrito de opción, como los vehículos de la tienda. */
function Tile({ on, onPick, children, label }) {
  return (
    <button type="button" className={"shop-tile lantern-tile" + (on ? " on" : "")} aria-pressed={on} onClick={onPick}>
      {children}
      <b>{label}</b>
    </button>
  );
}

export default function LanternWorkshop({ onClose, onEquip }) {
  const t = useT();
  const [, refresh] = useState(0);
  useEffect(() => economy.onChange(() => refresh((n) => n + 1)), []);
  const lanterns = economy.holiday.lanterns;
  const [index, setIndex] = useState(() => Math.max(0, lanterns.findIndex((l) => l.id === economy.holiday.active)));
  const [tab, setTab] = useState("form");
  const [history, remember] = useState([]);
  const kit = lanterns[Math.min(index, lanterns.length - 1)];
  const design = kit ? lanternDesign(kit.draft || kit) : null;
  useEffect(() => {
    const key = (e) => { if (e.key === "Escape") { e.preventDefault(); onClose(); } };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [onClose]);

  const change = (fields, undo = false) => {
    const next = { ...design, ...fields };
    remember(undo ? history.slice(0, -1) : [...history.slice(-19), design]);
    economy.draftLantern(kit.id, next);
    sfx.play("menu_move");
  };
  const save = (equip) => {
    if (!economy.saveLantern({ ...design, id: kit.id }, equip)) return;
    remember([]);
    sfx.play("delivery");
    if (equip) onEquip?.();
  };
  const cycle = (d) => { setIndex((i) => (i + d + lanterns.length) % lanterns.length); remember([]); sfx.play("menu_move"); };
  const buy = () => { if (economy.buyHoliday("lantern")) { setIndex(economy.holiday.lanterns.length - 1); sfx.play("delivery"); } };
  const equipped = kit && economy.holiday.active === kit.id;
  const status = !kit ? null : kit.draft ? "draft" : equipped ? "active" : !kit.ready ? "pending" : null;

  const panes = {
    form: () => (
      <div className="shop-tiles">
        {LANTERN_FORMS.map((form, i) => (
          <Tile key={form} on={design.shape === form} label={t("lantern.form." + form)}
            onPick={() => change({ shape: form, motif: SEAL_OF_FORM[form], king: LANTERN_KINGS[i] })}>
            <span className={"lantern-icon " + form} style={{ background: kingPalette(LANTERN_KINGS[i]).color, color: kingPalette(LANTERN_KINGS[i]).trim }}>
              {MOTIF_GLYPH[SEAL_OF_FORM[form]]}
            </span>
          </Tile>
        ))}
      </div>
    ),
    seal: () => (
      <div className="shop-tiles">
        {LANTERN_SEALS.map((seal) => (
          <Tile key={seal} on={design.motif === seal} label={t("lantern.seal." + seal)} onPick={() => change({ motif: seal })}>
            <span className="lantern-glyph" style={{ color: design.trim, background: design.enamel }}>{MOTIF_GLYPH[seal]}</span>
          </Tile>
        ))}
      </div>
    ),
    colors: () => (
      <div className="shop-tiles">
        {LANTERN_KINGS.map((king) => {
          const p = kingPalette(king);
          return (
            <Tile key={king} on={design.king === king} label={t("lantern.king." + king)} onPick={() => change({ king })}>
              <span className="lantern-palette">
                {[p.color, p.trim, p.accent, p.enamel, p.glow].map((c, i) => <i key={i} style={{ background: c }} />)}
              </span>
            </Tile>
          );
        })}
      </div>
    ),
    light: () => (
      <div className="lantern-fields">
        <label>{t("holiday.power")}
          <input type="range" min="0.4" max="1.6" step="0.1" value={design.power}
            onChange={(e) => change({ power: Number(e.target.value) })} />
        </label>
        <label className="lantern-check">
          <input type="checkbox" checked={design.pulse} onChange={(e) => change({ pulse: e.target.checked })} />
          {t("holiday.pulse")}
        </label>
      </div>
    ),
    name: () => (
      <div className="lantern-fields">
        <label>{t("holiday.naming")}
          <input maxLength={32} value={design.name} placeholder={t("holiday.naming")}
            onKeyDown={(e) => { if (e.key !== "Escape") e.stopPropagation(); }}
            onChange={(e) => change({ name: e.target.value })} />
        </label>
        <div className="lantern-row">
          {history.length > 0 && <button className="btn secondary" onClick={() => change(history.at(-1), true)}>{t("holiday.undo")}</button>}
          {kit.draft && <button className="btn secondary" onClick={() => { economy.draftLantern(kit.id, null); remember([]); }}>{t("holiday.discard")}</button>}
          {equipped && <button className="btn secondary" onClick={() => economy.saveLantern(null)}>{t("holiday.off")}</button>}
        </div>
      </div>
    ),
  };

  const page = (
    <div className="lantern-overlay" role="dialog" aria-modal="true" aria-label={t("holiday.workshop")}>
      <Workshop className="store-page lantern-workshop" title={t("holiday.workshop")} back={t("settings.back")} onBack={onClose}
        balance={<span className="coin-pill"><CoinIcon size={19} /> {economy.coins.toLocaleString()}</span>}
        preview={kit ? <>
          <LanternStage design={design} label={design.name || t("holiday.light")} />
          <b className="veh-name">{design.name || t("holiday.light")} #{kit.id}</b>
          {status && <small className="lantern-status">{t("holiday." + status)}</small>}
        </> : <p className="lantern-none">{t("lantern.none")}</p>}
        action={<>
          {lanterns.length > 1 && <>
            <button className="btn secondary" onClick={() => cycle(-1)} aria-label={t("lantern.prev")}>‹</button>
            <span className="shop-cycle">{index + 1}/{lanterns.length}</span>
            <button className="btn secondary" onClick={() => cycle(1)} aria-label={t("lantern.next")}>›</button>
          </>}
          {kit && <button className="btn secondary" onClick={() => save(false)}>{t("holiday.saveOnly")}</button>}
          {kit && <button className="btn gold" onClick={() => save(true)}>{t("holiday.equip")}</button>}
          <button className="btn secondary" disabled={!economy.canAfford(products.lantern)} onClick={buy}>
            {t("lantern.buy")} · <CoinIcon size={14} /> {products.lantern}
          </button>
        </>}>
        <CategoryBar prefix="lantern" label={t("holiday.workshop")} active={tab} onChange={setTab}
          tabs={TABS.map((id) => ({ id, label: t("lantern.tab." + id) }))} />
        <div key={tab} className="workshop-scroll store-body" id="lantern-panel" role="tabpanel" aria-labelledby={"lantern-tab-" + tab}>
          {design ? panes[tab]() : <p className="lantern-none">{t("lantern.none")}</p>}
        </div>
      </Workshop>
    </div>
  );
  return createPortal(page, document.body);
}
