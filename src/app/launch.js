// DE DÓNDE VIENE QUIEN ABRE EL JUEGO — un código QR o un enlace puede llevar a un lugar y traer un regalo.
//
// `churchill.jcampos.dev/?qr=<id>`: el id nombra una fila de `progression.json → launch.links`, que dice a dónde se
// entra (`to`, uno de `DESTINATIONS`) y qué se regala (`gift`). Un id que no está en el registro no hace nada: la
// dirección la escribe cualquiera, así que de ella sólo se lee QUÉ fila, nunca el regalo. Quien todavía no tiene
// perfil lo crea primero; el enlace sigue en la barra hasta que se usa, así que recargar a medio camino no lo pierde.
import PROGRESSION from "../content/progression.json" with { type: "json" };

const L = PROGRESSION.launch;
export const LINKS = L.links;
/** Los lugares del mundo a los que se entra de una vez, y todo a lo que puede llevar un código; `App.jsx` implementa cada uno.
 *  Un código sin `to` sólo entrega su regalo. */
export const PLACES = ["feria", "villa", "faro"];
export const DESTINATIONS = [...PLACES, "shop", "avatar"];
/** Las clases de regalo: `ridePasses` (true), `carouselPass` (true: una vuelta en el de la villa), `coins` (cuántas), `accessories` (ids de la tienda). Cada una tiene su renglón en
 *  `ui/RewardNotice.jsx` y la entrega `economy.claimLaunch`. */
export const GIFTS = ["ridePasses", "carouselPass", "coins", "accessories"];

/** El enlace de una dirección: { id, to, gift, … }, o null si no trae uno conocido. */
export function readLaunch(search = globalThis.location?.search || "") {
  return byId(new URLSearchParams(search).get(L.param));
}

/** El de un código escrito a mano (`ui/RedeemCode.jsx`): su nombre, o la dirección entera pegada. */
export function findLink(code) {
  const query = code.indexOf("?");
  return query < 0 ? byId(code) : readLaunch(code.slice(query).trim());
}

function byId(raw) {
  // «Feliz Navidad», «FELIZ-NAVIDAD» y «feliznavidad» son el mismo código
  const plain = (s) => s.replace(/[\s-]+/g, "").toLowerCase(), asked = raw && plain(raw);
  const id = asked && Object.keys(L.links).find((key) => plain(key) === asked);
  const link = id ? L.links[id] : null;
  return link && (!link.to || DESTINATIONS.includes(link.to)) ? { id, ...link } : null;
}

/** Ya se usó: se quita de la barra, para que recargar abra la portada como siempre. */
export function clearLaunch() {
  try {
    const url = new URL(window.location.href);
    url.searchParams.delete(L.param);
    window.history.replaceState(window.history.state, "", url);
  } catch { /* una página sin historial: queda como estaba */ }
}
