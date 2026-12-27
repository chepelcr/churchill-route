// EL ENLACE DEL CORREO vuelve a `/auth/magic#u=…&t=…`. En la web, esa página manda al juego con el mismo pase; en el APK, Android abre
// la app y la dirección llega por `@capacitor/app`. El pase sale de la barra en cuanto se lee.
import { isNative } from "../app/native.js";
import SERVICES from "../content/services.json" with { type: "json" };
import { readLink } from "./cognito.js";

const CHANNEL = typeof __RELEASE_CHANNEL__ !== "undefined" ? __RELEASE_CHANNEL__ : null;
/** A qué sitio vuelve el enlace que se pide desde aquí. */
export const linkSite = () => (isNative() ? SERVICES.updates.sites[CHANNEL] || SERVICES.updates.sites.main : location.origin);

/** Avisa cada vez que se abre el juego con un enlace del correo. */
export function onMailLink(open) {
  const here = readLink(location.hash);
  if (here) { history.replaceState(history.state, "", "/" + location.search); open(here); }
  if (!isNative()) {
    const later = () => { const link = readLink(location.hash); if (link) { history.replaceState(history.state, "", "/" + location.search); open(link); } };
    window.addEventListener("hashchange", later);
    return () => window.removeEventListener("hashchange", later);
  }
  let off = null, gone = false, last = "";
  const take = (url) => { const u = url && url !== last && new URL(url); if (u && u.pathname.startsWith("/auth/magic")) { last = url; const link = readLink(u.hash); if (link) open(link); } };
  import("@capacitor/app").then(async ({ App }) => {
    const heard = await App.addListener("appUrlOpen", ({ url }) => take(url));
    if (gone) heard.remove(); else off = heard;
    take((await App.getLaunchUrl())?.url);
  }).catch((error) => console.warn("enlace:", error.message));
  return () => { gone = true; off?.remove(); };
}
