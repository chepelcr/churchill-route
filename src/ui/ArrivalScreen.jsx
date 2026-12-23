import React from "react";
import { useT } from "../i18n/index.js";
import churchillLogo from "../assets/branding/churchill-boot.webp?inline";

// LA PANTALLA DE «CARGANDO» de los lugares a los que se entra de una vez (la feria, la villa, los penales): tapa el mundo
// mientras se arma (`game/index.js → settleArrival`) y se desvanece cuando la cámara empieza a bajar.
export default function ArrivalScreen({ id, out }) {
  const t = useT();
  return (
    <div className={"boot-screen load arrival" + (out ? " out" : "")} data-arrival={id}>
      <img className="boot-emblem" src={churchillLogo} width="224" height="224" alt="" />
      <h2 className="title-main">{t(`realm.${id}`)}</h2>
      <div role="status" className="launch-status"><span aria-hidden="true" />{t(`realm.${id}.loading`)}</div>
    </div>
  );
}
