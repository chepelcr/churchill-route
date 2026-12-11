import React, { useEffect, useRef, useState } from "react";

// «VER EN 3D» — el visor del editor. Three.js se carga aquí, al pedirlo (`import()`): quien nunca toca el
// botón no lo descarga. Mientras llega, el lienzo queda vacío sobre el mismo piso del escenario.
export default function Avatar3D({ profile, walking, direction, label }) {
  const canvas = useRef(null);
  const view = useRef(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let gone = false;
    import("../../render/three/turntable.js")
      .then(({ mountTurntable }) => {
        if (gone || !canvas.current) return;
        view.current = mountTurntable(canvas.current, { profile, walking, direction });
      })
      .catch(() => setFailed(true));
    return () => { gone = true; view.current?.dispose(); view.current = null; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { view.current?.update({ profile, walking, direction }); }, [profile, walking, direction]);
  if (failed) return null;
  return <canvas ref={canvas} className="avatar-3d" role="img" aria-label={label} />;
}
