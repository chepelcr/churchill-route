import React, { useEffect, useState } from "react";
import { applyUpdate, onUpdate, startUpdateChecks } from "../app/updates.js";
import { useT } from "../i18n/index.js";

// EL AVISO DE VERSIÓN NUEVA (`app/updates.js`): una píldora arriba, en cualquier pantalla, con el botón que la
// instala. No interrumpe: se puede seguir jugando y actualizar cuando uno quiera, o cerrarla hasta la próxima.
export default function UpdateBanner() {
  const t = useT();
  const [update, setUpdate] = useState(null);
  const [busy, setBusy] = useState(false);
  const [hidden, setHidden] = useState(null);
  useEffect(() => { startUpdateChecks(); return onUpdate(setUpdate); }, []);
  if (!update || hidden === update.build) return null;
  return (
    <div className="update-banner" role="status">
      <span>{t(update.native ? "update.availableApp" : "update.available")}</span>
      <button type="button" className="btn gold" disabled={busy}
        onClick={() => { setBusy(true); applyUpdate().finally(() => setBusy(false)); }}>
        {t(busy ? "update.updating" : update.native ? "update.download" : "update.apply")}
      </button>
      <button type="button" className="tool-pill update-close" aria-label={t("update.later")} title={t("update.later")}
        onClick={() => setHidden(update.build)}>×</button>
    </div>
  );
}
