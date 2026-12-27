// A QUÉ CUENTA SE CONECTA ESTE BUILD: direcciones e identificadores públicos que pone el despliegue (`services.json → accounts` dice
// cuáles). Sin ellos el juego es el de siempre, sin cuentas ni pantalla de entrada.
import SERVICES from "../content/services.json" with { type: "json" };

const E = import.meta.env || {};
const CHANNEL = typeof __RELEASE_CHANNEL__ !== "undefined" ? __RELEASE_CHANNEL__ : null;
const site = (s) => (s || "").replace(/\/+$/, "");
export const ACCOUNT = {
  api: site(E.VITE_ACCOUNT_API_URL), clientId: E.VITE_ACCOUNT_CLIENT_ID || "", region: E.VITE_ACCOUNT_REGION || "us-east-1",
  events: site(E.VITE_ACCOUNT_EVENTS_URL), google: E.VITE_GOOGLE_CLIENT_ID || "",
  game: site(E.VITE_PROFILE_BACKEND_URL), gameKey: E.VITE_PROFILE_PUBLISHABLE_KEY || "",
  page: SERVICES.accounts.pages[CHANNEL] || SERVICES.accounts.pages.development,
};
export const accountsEnabled = !!(ACCOUNT.api && ACCOUNT.clientId && ACCOUNT.game && ACCOUNT.gameKey);
