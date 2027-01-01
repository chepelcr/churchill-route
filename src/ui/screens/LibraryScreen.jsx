import React, { useEffect, useState } from "react";
import { useT } from "../../i18n/index.js";
import { UI_SCREEN } from "../../domain/vocabulary.generated.js";
import { economy } from "../../game/economy.js";
import { products } from "../../avatar/holiday.js";
import { listPhotos, removePhoto } from "../../game/photos.js";
import { sfx } from "../../game/audio.js";
import LanternWorkshop from "../LanternWorkshop.jsx";
import { usePhotoUrl } from "../usePhotoUrl.js";
import { BookSheet } from "../Port.jsx";
import Slots from "../Slots.jsx";
import { flipPage } from "../pageFlip.js";

const TABS = ["photos", "objects"];
const caption = (t, photo) => `${t(photo.stamp ? "port." + photo.stamp : { feria: "library.feria", faro: "library.faro" }[photo.place] || "holiday.place")} · ${new Date(photo.date).toLocaleString()}`;

function Tile({ photo, onOpen }) {
  const t = useT(), url = usePhotoUrl(photo);
  return <button type="button" className="library-tile" aria-label={caption(t, photo)} onClick={onOpen}>
    <img alt="" loading="lazy" src={url || undefined} />
  </button>;
}
function Viewer({ photo, onClose, onRemove }) {
  const t = useT(), url = usePhotoUrl(photo);
  return <figure className="library-viewer">
    <img alt={caption(t, photo)} src={url || undefined} />
    <figcaption>
      <small>{caption(t, photo)}</small>
      <div className="btn-row">
        <button className="btn secondary" onClick={onClose}>{t("library.all")}</button>
        <a className="btn gold" download={"Puerto-" + photo.date + ".jpg"} href={url || undefined}>{t("holiday.download")}</a>
        <button className="btn secondary" onClick={() => window.confirm(t("holiday.confirm")) && onRemove(photo.date)}>{t("holiday.delete")}</button>
      </div>
    </figcaption>
  </figure>;
}

// LA BIBLIOTECA — tus fotos en una cuadrícula y lo que tenés de la temporada. Se abre desde tu perfil y desde la
// pausa, y vuelve a donde se abrió.
export default function LibraryScreen({ onBack }) {
  const t = useT();
  const [tab, setTab] = useState("photos");
  const [photos, setPhotos] = useState(null);   // null: todavía se están leyendo
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState(null);
  const [crafting, setCrafting] = useState(false);
  const [, refresh] = useState(0);
  useEffect(() => economy.onChange(() => refresh((n) => n + 1)), []);
  useEffect(() => { listPhotos().then((rows) => setPhotos(rows.reverse()), () => setFailed(true)); }, []);
  useEffect(() => {
    if (crafting) return undefined;
    const onKey = (e) => { if (e.key === "Escape") { if (open) closePhoto(); else onBack(); } };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });
  const closePhoto = () => flipPage(-1, () => setOpen(null));
  const openTab = (next) => {
    if (next === tab && !open) return;
    flipPage(next === "objects" ? 1 : -1, () => { setOpen(null); setTab(next); });
  };
  const remove = (date) => removePhoto(date).then(() => {
    setPhotos((rows) => rows.filter((p) => p.date !== date));
    setOpen(null);
  }, () => setFailed(true));

  const SLOTS = {
    failed: () => <p role="alert">{t("holiday.failed")}</p>,
    empty: () => <p>{t("holiday.empty")}</p>,
    photos: () => (open
      ? <Viewer photo={open} onClose={closePhoto} onRemove={remove} />
      : <div className="library-grid">{photos.map((photo) => <Tile key={photo.date} photo={photo} onOpen={() => flipPage(1, () => setOpen(photo))} />)}</div>),
    objects: () => <div className="library-objects">
      <div className="holiday-choices">{Object.keys(products).filter((id) => economy.hasHoliday(id)).map((id) =>
        <span key={id}>{t("holiday." + id)}</span>)}</div>
      <p>{t("holiday.gear")}</p>
      <p>{t("holiday.hands")}</p>
      <button className="btn gold" onClick={() => setCrafting(true)}>{t("holiday.workshop")}</button>
    </div>,
    local: () => <p className="profile-note">{t("holiday.local")}</p>,
  };
  const ctx = {
    failed: failed && tab === "photos",
    noPhotos: tab === "photos" && !failed && photos?.length === 0,
    hasPhotos: tab === "photos" && photos?.length > 0,
    showObjects: tab === "objects",
    browsing: !open,
  };
  return (
    <BookSheet className="library-page">
      <div className="page-head">
        <button className="btn secondary" onClick={() => { sfx.play("menu_move"); onBack(); }}>{t("settings.back")}</button>
        <h1 className="title-main page-title">{t("holiday.library")}</h1>
        <div className="title-tools" role="group">{TABS.map((key) =>
          <button key={key} className={"btn " + (key === tab ? "gold" : "secondary")} aria-pressed={key === tab}
            onClick={() => openTab(key)}>{t("holiday." + key)}</button>)}
        </div>
      </div>
      <div className="page-body scrolly"><div className="center-stack">
        <Slots screen={UI_SCREEN.LIBRARY} region="main" ctx={ctx} slots={SLOTS} />
      </div></div>
      {crafting && <LanternWorkshop onClose={() => setCrafting(false)} />}
    </BookSheet>
  );
}
