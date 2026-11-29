// LA CÁMARA BAJA — `?camaraBaja=<metros>`: una herramienta de revisión, no un modo de juego.
//
// El 2.5D del juego es un pinhole que mira A PLOMO (`c2d/depth.js`): cada cosa que sube se corre hacia afuera
// `excentricidad · altura / alturaDeCámara`. La cámara de siempre va a 60 m y el corrimiento se topa en
// `maxOffsetPx`, así que una fachada se ve apenas de canto. Bajándola —y quitando el tope— el MISMO pintor, con
// el mismo arte, las mismas tintas y los mismos estampados, abre las fachadas: es como se revisa que un
// edificio calcado (la Municipalidad, la Clínica San Rafael) tenga sus vanos, sus rejillas y su rótulo donde la
// foto los pone, antes de volver a la vista del juego. No es una primera persona: para eso hace falta una
// proyección en perspectiva que mire al horizonte, y este renderer no la tiene.
//
// Tiene que correr ANTES que cualquier pintor: `rig3d.js`, `flora.js`, `people3d.js`… copian la altura de la
// cámara al cargarse. Por eso es el primer import de `main.jsx`, y cambia el registro EN SU LUGAR (el objeto
// JSON es uno solo para todos los que lo importan). Sin el parámetro no toca nada.
import EFFECTS from "../assets/effects.json" with { type: "json" };

const q = typeof location !== "undefined" ? new URLSearchParams(location.search).get("camaraBaja") : null;
const h = q != null ? Number(q) : NaN;
if (h > 0 && EFFECTS.parallax) {
  // nunca por debajo de lo más alto que se dibuja cerca, o la tapa cae detrás de la cámara (la cuenta explota)
  EFFECTS.parallax.cameraHeightM = Math.max(16, h);
  EFFECTS.parallax.maxOffsetPx = 0;
  if (typeof window !== "undefined") window.__lowCamera = EFFECTS.parallax.cameraHeightM;
}
