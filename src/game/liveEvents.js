// LOS AVISOS EN VIVO DE LA CUENTA: un canal por persona (`/churchill/<sub>`) en AppSync Events, por WebSocket directo para no cargar
// Amplify entero. El aviso no trae datos, sólo QUÉ cambió ({ wallet: versión, avatar: versión }); quien lo oye pide lo nuevo. Lo que
// pasó mientras no había conexión no se guarda allá: por eso `onOpen` corre cada vez que se conecta, para consultar una vez.

const BACK_S = [1, 3, 10, 30, 60];
const b64 = (o) => btoa(JSON.stringify(o)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

/**
 * `endpoint`: "https://…/event" (público). `token()`: promesa con el token de identidad vigente; si falla, se vuelve a intentar.
 * Devuelve { close, again }: `again()` reconecta ya (se renovó la sesión, se volvió a la app).
 */
export function liveEvents({ endpoint, owner, token, onChange, onOpen = () => {}, Socket = globalThis.WebSocket, later = setTimeout, stop = clearTimeout }) {
  const host = new URL(endpoint).host, url = endpoint.replace(/^http/, "ws").replace(/\/$/, "") + "/realtime";
  let socket = null, open = true, tries = 0, retry = null, watch = null, turn = 0;
  const drop = () => { stop(watch); const old = socket; socket = null; if (old) { old.onopen = old.onmessage = old.onclose = old.onerror = null; try { old.close(); } catch { /* ya estaba cerrado */ } } };
  const again = (seconds = 0) => { drop(); stop(retry); if (open) retry = later(connect, seconds * 1000); };
  const lost = () => again(BACK_S[Math.min(tries++, BACK_S.length - 1)]);
  async function connect() {
    const mine = ++turn;
    let auth;
    try { auth = { host, Authorization: await token() }; } catch { if (mine === turn) lost(); return; }
    if (!open || mine !== turn) return;
    // si el servidor deja de dar señales, la conexión está muerta aunque el teléfono no lo sepa
    let quietMs = 300000;
    const alive = () => { stop(watch); watch = later(lost, quietMs); };
    socket = new Socket(url, ["aws-appsync-event-ws", "header-" + b64(auth)]);
    socket.onopen = () => socket.send(JSON.stringify({ type: "connection_init" }));
    socket.onclose = socket.onerror = lost;
    socket.onmessage = ({ data }) => {
      let m; try { m = JSON.parse(data); } catch { return; }
      alive();
      if (m.type === "connection_ack") {
        quietMs = m.connectionTimeoutMs || quietMs; alive();
        socket.send(JSON.stringify({ type: "subscribe", id: "account", channel: "/churchill/" + owner, authorization: auth }));
      } else if (m.type === "subscribe_success") { tries = 0; onOpen(); }
      else if (m.type === "subscribe_error" || m.type === "connection_error") lost();
      else if (m.type === "data") for (const e of [].concat(m.event)) { let changed; try { changed = JSON.parse(e).changed; } catch { continue; } if (changed) onChange(changed); }
    };
    alive();
  }
  connect();
  return { again: () => { tries = 0; again(); }, close() { open = false; turn++; stop(retry); drop(); } };
}
