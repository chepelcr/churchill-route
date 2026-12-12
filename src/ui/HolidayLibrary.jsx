import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { economy } from "../game/economy.js";
import { products } from "../avatar/holiday.js";
import { listPhotos, removePhoto } from "../game/photos.js";
import { useT } from "../i18n/index.js";

function Kit({ kit }) {
  const t = useT();
  const [design, set] = useState({ shape: "hex", color: "#cf3041", trim: "#ffc953", motif: "star", ...kit });
  const change = (field, value) => set({ ...design, [field]: value });
  const equipped = economy.holiday.active === kit.id;
  return <div className="villa-kit">
    <div className={"villa-paper " + design.shape} style={{ background: design.color, color: design.trim }}>
      {design.motif === "star" ? "★" : design.motif === "snow" ? "❄" : "♥"}
    </div>
    <b>{t("holiday.light")} #{kit.id}</b>
    {["shape", "motif"].map(key => <label key={key}>{t("holiday." + key)}
      <select value={design[key]} onChange={e => change(key, e.target.value)}>
        {(key === "shape" ? ["hex", "round", "box"] : ["star", "snow", "heart"]).map(id =>
          <option key={id} value={id}>{t("holiday." + id)}</option>)}
      </select>
    </label>)}
    {["color", "trim"].map(key => <label key={key}>{t("holiday." + key)}
      <input type="color" value={design[key]} onChange={e => change(key, e.target.value)} />
    </label>)}
    <button className="btn gold" onClick={() => economy.saveLantern(design)}>{t("holiday.equip")}</button>
    {equipped && <button className="btn secondary" onClick={() => economy.saveLantern(null)}>{t("holiday.off")}</button>}
  </div>;
}

function Photo({ photo, onRemove }) {
  const t = useT();
  const [url, set] = useState(null);
  useEffect(() => {
    const src = URL.createObjectURL(photo.blob);
    set(src);
    return () => URL.revokeObjectURL(src);
  }, [photo]);
  return <figure>
    <img alt={new Date(photo.date).toLocaleString()} src={url || undefined} />
    <figcaption>
      <a className="btn secondary" download={"Puerto-" + photo.date + ".jpg"} href={url}>{t("holiday.download")}</a>
      <button className="btn secondary" onClick={() => window.confirm(t("holiday.confirm")) && onRemove(photo.date)}>{t("holiday.delete")}</button>
    </figcaption>
  </figure>;
}

export default function HolidayLibrary({ onClose, workshop = false }) {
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
        {lanterns.map(kit => <Kit key={kit.id} kit={kit} />)}
      </> : <>
        {failed && <p role="alert">{t("holiday.failed")}</p>}
        {!photos.length && !failed && <p>{t("holiday.empty")}</p>}
        {photos.map(photo => <Photo key={photo.date} photo={photo} onRemove={date =>
          removePhoto(date).then(() => setPhotos(rows => rows.filter(p => p.date !== date)), () => setFailed(true))} />)}
      </>}
    </section>
  </div>, document.body);
}
