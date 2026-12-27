import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { modelNow } from "../../avatar/index.js";

// El visor comparte los modelos de la partida. El perfil puede cambiar mientras
// se descarga Three, por ejemplo al editar la ropa con una conexión lenta.
export default function Avatar3D({ profile, walking, direction, label, held = null, still = false, fill = false, yaw, onFail }) {
  const canvas = useRef(null);
  const view = useRef(null);
  const latest = useRef(null);
  const [failed, setFailed] = useState(false);
  useLayoutEffect(() => {
    latest.current = { profile, walking, direction, held, still, fill, yaw };
    try {
      if (profile) modelNow(profile);
      view.current?.update(latest.current);
    } catch {
      setFailed(true);
      onFail?.();
    }
  }, [profile, walking, direction, held, still, fill, yaw]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (failed) return;
    let gone = false;
    import("../../render/three/turntable.js")
      .then(({ mountTurntable }) => {
        if (!gone && canvas.current) view.current = mountTurntable(canvas.current, latest.current);
      })
      .catch(() => { if (!gone) { setFailed(true); onFail?.(); } });
    return () => { gone = true; view.current?.dispose(); view.current = null; };
  }, [failed]); // eslint-disable-line react-hooks/exhaustive-deps
  if (failed) return null;
  return <canvas ref={canvas} className="avatar-3d" role="img" aria-label={label} />;
}
