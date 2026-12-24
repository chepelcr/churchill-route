import React, { useEffect, useState } from "react";
import { useT } from "../i18n/index.js";
import { listPhotos } from "../game/photos.js";
import { sfx } from "../game/audio.js";
import Icon from "./Icon.jsx";

const PREVIEWS = 4;   // las que caben en una fila de la tarjeta

/** La dirección de una foto guardada mientras el componente la muestra. */
export function usePhotoUrl(photo) {
  const [url, setUrl] = useState(null);
  useEffect(() => {
    const src = URL.createObjectURL(photo.blob);
    setUrl(src);
    return () => URL.revokeObjectURL(src);
  }, [photo]);
  return url;
}
function Preview({ photo }) {
  return <span className="library-preview"><img alt="" src={usePhotoUrl(photo) || undefined} /></span>;
}

// LA BIBLIOTECA, COMO TARJETA: tus últimas fotos y cuántas hay. La misma en tu perfil y en la pausa.
export default function LibraryCard({ onOpen }) {
  const t = useT();
  const [photos, setPhotos] = useState([]);
  useEffect(() => {
    let here = true;
    listPhotos().then((rows) => here && setPhotos(rows.reverse()), () => {});   // sin fotos que leer, la tarjeta igual abre
    return () => { here = false; };
  }, []);
  const latest = photos.slice(0, PREVIEWS);
  return <button type="button" className="library-card" onClick={() => { sfx.play("menu_select"); onOpen(); }}>
    <span className="library-card-head">
      <b>{t("holiday.library")}</b>
      {photos.length > 0 && <small>{t("library.count", { n: photos.length })}</small>}
      <Icon name="next" size={16} />
    </span>
    <span className="library-previews">
      {latest.map((photo) => <Preview key={photo.date} photo={photo} />)}
      {Array.from({ length: PREVIEWS - latest.length }, (_, i) =>
        <span key={i} className="library-preview empty"><Icon name="camera" size={22} /></span>)}
    </span>
  </button>;
}
