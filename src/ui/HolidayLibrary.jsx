import { designs } from "../domain/villaLights.js";
import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { economy } from "../game/economy.js";
import { products } from "../avatar/holiday.js";
import { listPhotos, removePhoto } from "../game/photos.js";
import { useT } from "../i18n/index.js";

function designOf(kit) {
  const { shape = "hex", color = "#cf3041", trim = "#ffc953", motif = "star", name = "",
    power = 1, pulse = false, glow = "#ffe791" } = kit;
  return { shape, color, trim, motif, name, power, pulse, glow };
}

function Kit({ kit, onEquip }) {
  const t = useT();
  const [design, set] = useState(() => designOf(kit.draft || kit));
  const [history, remember] = useState([]);
  const [saved, confirm] = useState(false);
  const equipped = economy.holiday.active === kit.id;
  const others = economy.holiday.lanterns.filter(l => l.id !== kit.id && l.ready);
  const change = (fields, undo = false) => {
    const next = { ...design, ...fields };
    remember(undo ? history.slice(0,-1) : [...history.slice(-19), design]);
    set(next);
    confirm(false);
    economy.draftLantern(kit.id, next);
  };
  const save = equip => {
    if (!economy.saveLantern({ ...design, id: kit.id }, equip)) return;
    remember([]);
    confirm(true);
    if (equip) onEquip?.();
  };
  const status = kit.draft ? "draft" : equipped ? "active" : !kit.ready ? "pending" : saved ? "savedKit" : null;
  return <section className="villa-kit">
    <div className="villa-preview">
      <div className={"villa-paper " + design.shape + (design.pulse ? " pulse" : "")} style={{
        background: design.color, color: design.trim, filter: `drop-shadow(0 0 ${design.power*8}px ${design.glow})`,
      }}>{({ star: "★", snow: "❄", heart: "♥", wave: "≈" })[design.motif]}</div>
      <b>{design.name || t("holiday.light")} #{kit.id}</b>
      {status && <small>{t("holiday." + status)}</small>}
    </div>
    <div className="villa-fields">
      <input aria-label={t("holiday.naming")} placeholder={t("holiday.naming")} maxLength={32}
        value={design.name} onKeyDown={e => { if (e.key !== "Escape") e.stopPropagation(); }} onChange={e => change({ name: e.target.value })} />
      <div className="villa-bases">
        {designs.map(({ name, ...base }) => <button className="btn secondary" key={name}
          onClick={() => change(base)}><i style={{ background: base.color }} />{t("villa." + name)}</button>)}
        {others.length > 0 && <select aria-label={t("holiday.copy")} value="" onChange={e => {
          const other = others.find(l => l.id === Number(e.target.value));
          if (other) change({ ...designOf(other), name: design.name });
        }}>
          <option value="">{t("holiday.copy")}</option>
          {others.map(l => <option value={l.id} key={l.id}>{l.name || t("holiday.light")} #{l.id}</option>)}
        </select>}
      </div>
      {["shape", "motif"].map(key => <label key={key}>{t("holiday." + key)}
        <select value={design[key]} onChange={e => change({ [key]: e.target.value })}>
          {(key === "shape" ? ["hex", "round", "box"] : ["star", "snow", "heart", "wave"]).map(id =>
            <option key={id} value={id}>{t("holiday." + id)}</option>)}
        </select>
      </label>)}
      {["color", "trim", "glow"].map(key => <label key={key}>{t("holiday." + key)}
        <input type="color" value={design[key]} onChange={e => change({ [key]: e.target.value })} />
      </label>)}
      <label>{t("holiday.power")}<input type="range" min="0.4" max="1.6" step="0.1" value={design.power}
        onChange={e => change({ power: Number(e.target.value) })} /></label>
      <label>{t("holiday.pulse")}<input type="checkbox" checked={design.pulse} onChange={e => change({ pulse: e.target.checked })} /></label>
    </div>
    <div className="villa-bases">
      {history.length > 0 && <button className="btn secondary" onClick={() => change(history.at(-1),true)}>{t("holiday.undo")}</button>}
      {kit.draft && <button className="btn secondary" onClick={() => {
        economy.draftLantern(kit.id, null); set(designOf(kit)); remember([]); confirm(false);
      }}>{t("holiday.discard")}</button>}
      <button className="btn secondary" onClick={() => save(false)}>{t("holiday.saveOnly")}</button>
      <button className="btn gold" onClick={() => save(true)}>{t("holiday.equip")}</button>
      {equipped && <button className="btn secondary" onClick={() => economy.saveLantern(null)}>{t("holiday.off")}</button>}
    </div>
  </section>;
}

function Photo({ photo, onRemove }) {
  const t = useT();
  const [url, set] = useState(null);
  const [expanded, expand] = useState(false);
  useEffect(() => {
    const src = URL.createObjectURL(photo.blob);
    set(src);
    return () => URL.revokeObjectURL(src);
  }, [photo]);
  return <figure>
    <button className="villa-print" aria-expanded={expanded} onClick={() => expand(!expanded)}>
      <img loading="lazy" alt={new Date(photo.date).toLocaleString()} src={url || undefined} />
    </button>
    <figcaption>
      <small>{t("holiday.place")} · {new Date(photo.date).toLocaleString()}</small>
      <a className="btn secondary" download={"Puerto-" + photo.date + ".jpg"} href={url}>{t("holiday.download")}</a>
      <button className="btn secondary" onClick={() => window.confirm(t("holiday.confirm")) && onRemove(photo.date)}>{t("holiday.delete")}</button>
    </figcaption>
  </figure>;
}

export default function HolidayLibrary({ onClose, workshop = false, onEquip }) {
  const t = useT();
  const [, refresh] = useState(0);
  const [photos, setPhotos] = useState([]);
  const [failed, setFailed] = useState(false);
  const [tab, setTab] = useState(workshop ? "objects" : "photos");
  const { lanterns } = economy.holiday;
  useEffect(() => economy.onChange(() => refresh(n => n + 1)), []);
  useEffect(() => {
    if (tab === "photos") listPhotos().then(rows => setPhotos(rows.reverse()), () => setFailed(true));
  }, [tab]);
  return createPortal(<div className="villa-overlay" role="dialog" aria-modal="true" aria-label={t("holiday.library")}>
    <section className="villa-library">
      <header>
        <button className="btn secondary" onClick={onClose}>{t("settings.back")}</button>
        <b>{t("holiday.library")}</b>
        {["photos", "objects"].map(key => <button key={key} className={"btn " + (key === tab ? "gold" : "secondary")}
          onClick={() => setTab(key)}>{t("holiday." + key)}</button>)}
      </header>
      <p>{t("holiday.local")}</p>
      {tab === "objects" ? <>
        <div className="holiday-choices">{Object.keys(products).filter(id => economy.hasHoliday(id)).map(id =>
          <span key={id}>{t("holiday." + id)}</span>)}</div>
        <p>{t("holiday.gear")}</p>
        <p>{t("holiday.hands")}</p>
        {workshop && <button className="btn gold" disabled={!economy.canAfford(products.lantern)}
          onClick={() => economy.buyHoliday("lantern")}>{t("holiday.buyKit", { n: products.lantern })}</button>}
        {lanterns.map(kit => <Kit key={kit.id} kit={kit} onEquip={workshop ? onEquip : undefined} />)}
      </> : <>
        {failed && <p role="alert">{t("holiday.failed")}</p>}
        {!photos.length && !failed && <p>{t("holiday.empty")}</p>}
        {photos.map(photo => <Photo key={photo.date} photo={photo} onRemove={date =>
          removePhoto(date).then(() => setPhotos(rows => rows.filter(p => p.date !== date)), () => setFailed(true))} />)}
      </>}
    </section>
  </div>, document.body);
}
