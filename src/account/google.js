// CONTINUAR CON GOOGLE. En el APK, el selector de cuentas del propio Android, encima del juego y sin abrir el navegador
// (`AccountPlugin.java`); en la web, el botón oficial. Los dos entregan un comprobante firmado; el servidor de Tsuru lo revisa y da
// un pase de un minuto con el que se abre la sesión de siempre.
import { Capacitor, registerPlugin } from "@capacitor/core";
import { isNative } from "../app/native.js";
import { AccountError } from "./cognito.js";

const SCRIPT = "https://accounts.google.com/gsi/client";
const phone = isNative() && Capacitor.isPluginAvailable("TsuruAccount") ? registerPlugin("TsuruAccount") : null;
let loading = null;
function load() {
  return loading ??= new Promise((done, fail) => {
    const tag = Object.assign(document.createElement("script"), { src: SCRIPT, async: true, onload: () => done(window.google.accounts.id), onerror: () => { loading = null; tag.remove(); fail(new AccountError("offline")); } });
    document.head.append(tag);
  });
}

/** El sitio del correo: el enlace del APK vuelve al sitio publicado de su rama, y Android abre la app con él. */
export const nativeGoogle = !!phone;
/** ¿Este teléfono tiene los servicios de Google? En la web, siempre. */
export async function googleAvailable(clientId) {
  if (!clientId) return false;
  if (!isNative()) return true;
  return !!phone && !!(await phone.available().catch(() => null))?.available;
}
/** `null` si la persona cerró el selector sin escoger. */
export async function pickGoogle(clientId, nonce) {
  try { return (await phone.pick({ clientId, nonce })).credential; } catch (error) { if (error.code === "CANCELED") return null; throw new AccountError("google"); }
}
export const forgetGoogle = () => phone?.forget().catch(() => {});
/** Pone el botón oficial en `el`; `onCredential(comprobante)` cuando la persona escoge. */
export async function googleButton(el, { clientId, nonce, locale, onCredential }) {
  const google = await load();
  google.initialize({ client_id: clientId, nonce, callback: ({ credential }) => onCredential(credential), ux_mode: "popup", auto_select: false });
  el.replaceChildren();
  google.renderButton(el, { theme: "filled_blue", size: "large", shape: "pill", text: "continue_with", width: Math.min(320, el.clientWidth || 320), locale });
}
