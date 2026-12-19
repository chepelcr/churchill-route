import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { economy } from "../game/economy.js";
import { products } from "../avatar/holiday.js";
import { listPhotos, removePhoto } from "../game/photos.js";
import { useT } from "../i18n/index.js";
import LanternWorkshop from "./LanternWorkshop.jsx";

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
  // el taller de faroles tiene su propia pantalla, con el armazón de la tienda (`LanternWorkshop`)
  if (workshop) return <LanternWorkshop onClose={onClose} onEquip={onEquip} />;
  return <Library onClose={onClose} />;
}

function Library({ onClose }) {
  const t = useT();
  const [crafting, setCrafting] = useState(false);
  const [, refresh] = useState(0);
  const [photos, setPhotos] = useState([]);
  const [failed, setFailed] = useState(false);
  const [tab, setTab] = useState("photos");
  useEffect(() => economy.onChange(() => refresh(n => n + 1)), []);
  useEffect(() => {
    if (tab === "photos") listPhotos().then(rows => setPhotos(rows.reverse()), () => setFailed(true));
  }, [tab]);
  if (crafting) return <LanternWorkshop onClose={() => setCrafting(false)} />;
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
        <button className="btn gold" onClick={() => setCrafting(true)}>{t("holiday.workshop")}</button>
      </> : <>
        {failed && <p role="alert">{t("holiday.failed")}</p>}
        {!photos.length && !failed && <p>{t("holiday.empty")}</p>}
        {photos.map(photo => <Photo key={photo.date} photo={photo} onRemove={date =>
          removePhoto(date).then(() => setPhotos(rows => rows.filter(p => p.date !== date)), () => setFailed(true))} />)}
      </>}
    </section>
  </div>, document.body);
}
