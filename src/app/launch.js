// DE DÓNDE VIENE QUIEN ABRE EL JUEGO — un código QR o un enlace puede llevar a un lugar y traer un regalo.
//
// `churchill.jcampos.dev/?qr=<id>`: el id nombra una fila de `progression.json → launch.links`, que dice a dónde se
// entra (`to`, uno de `DESTINATIONS`) y qué se regala (`gift`). Un id que no está en el registro no hace nada: la
// dirección la escribe cualquiera, así que de ella sólo se lee QUÉ fila, nunca el regalo. Quien todavía no tiene
// perfil lo crea primero; el enlace sigue en la barra hasta que se usa, así que recargar a medio camino no lo pierde.
import PROGRESSION from "../content/progression.json" with { type: "json" };

const L = PROGRESSION.launch;
export const LINKS = L.links;
/** A dónde sabe llevar el juego; cada uno lo implementa `App.jsx`. */
export const DESTINATIONS = ["feria", "villa"];

/** El enlace de una dirección: { id, to, gift, … }, o null si no trae uno conocido. */
export function readLaunch(search = globalThis.location?.search || "") {
  const id = new URLSearchParams(search).get(L.param)?.trim().toLowerCase();
  const link = id && Object.hasOwn(L.links, id) ? L.links[id] : null;
  return link && DESTINATIONS.includes(link.to) ? { id, ...link } : null;
}

/** Ya se usó: se quita de la barra, para que recargar abra la portada como siempre. */
export function clearLaunch() {
  try {
    const url = new URL(window.location.href);
    url.searchParams.delete(L.param);
    window.history.replaceState(window.history.state, "", url);
  } catch { /* una página sin historial: queda como estaba */ }
}
