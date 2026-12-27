// LA BILLETERA DE QUIEN ENTRÓ CON SU CUENTA: guarda la cola de esa persona en el aparato, la manda a Tsuru y pone en el progreso lo
// que haya quedado. `send(método, ruta, cuerpo)` habla con la API de la cuenta y falla si no hay conexión o venció la sesión;
// mientras tanto se sigue jugando y comprando. La cola es de UNA persona (`owner`): nunca sale en la cuenta de otra.
import { walletQueue } from "./walletQueue.js";
import { applyEquipped, applyShown, equippedOf, importOf } from "./walletState.js";
import VERSION from "../content/shop-version.generated.json" with { type: "json" };

const KEY = "churchill_wallet_v1:", RETRY_S = [5, 15, 60, 300];
const PATH = "/api/customer/me/churchill/";
const mark = () => Array.from(crypto.getRandomValues(new Uint8Array(9)), (b) => (b % 36).toString(36)).join("");

/**
 * `progress()`: el progreso vivo; `onChange(lo que hay que contar)`: cambió algo desde afuera; `busy()`: hay una partida corriendo, y
 * lo que venga de otro lado espera a que termine; `onCatalog(artículos)`: hay precios más nuevos que los de esta versión del juego.
 */
export function accountWallet({ owner, send, progress, onChange = () => {}, onCatalog = () => {}, busy = () => false, storage = localStorage, later = setTimeout, stop = clearTimeout }) {
  const read = () => { try { return JSON.parse(storage.getItem(KEY + owner)); } catch { return null; } };
  const saved = read(), queue = walletQueue(saved, mark());
  let catalog = Math.max(VERSION.version, saved?.catalog || 0), items = saved?.items || null, timer = null, fails = 0, running = null, open = true, held = false;
  let look = saved?.look || null, lookSent = saved ? !saved.lookPending : true;
  if (items) onCatalog(items);
  const save = () => {
    queue.merge(read());
    try { storage.setItem(KEY + owner, JSON.stringify({ ...queue.save(), catalog, items, look, lookPending: !lookSent })); } catch { /* sin espacio: queda en memoria */ }
  };
  // lo que se ve: lo confirmado más la cola. A media partida no se cambia nada bajo los pies de quien juega
  const show = (news = [], now = false) => {
    if (busy() && !now) { held = true; return; }
    held = false;
    applyShown(progress(), queue.shown(), (id) => ({ id, ready: false, created: Date.now() }));
    if (lookSent && queue.wallet.equipped?.colors) applyEquipped(progress(), queue.wallet.equipped);
    onChange(news);
  };
  const plan = (seconds) => { stop(timer); if (open) timer = later(() => { sync().catch(() => {}); }, seconds * 1000); };
  async function once() {
    let news = [];
    do {
      const ops = queue.batch(); save();             // se guarda ANTES de mandar: si se corta, lo mismo vuelve a salir igual
      const answer = await send("POST", PATH + "sync", { ops });
      if (!open) return news;
      const left = queue.pending;
      news = news.concat(queue.settle(answer)); save();
      if (answer.catalog_version > catalog) await prices();
      if (queue.pending >= left) break;              // sólo queda lo que Tsuru todavía no conoce
    } while (queue.pending);
    if (!lookSent) {
      const sent = JSON.stringify(look);
      try { queue.settle({ wallet: await send("PUT", PATH + "equipped", look) }); } catch (error) {
        if (error.status !== 409 && error.status !== 422) throw error;   // algo que ya no es suyo: vale lo que diga la cuenta
        look = null;
      }
      lookSent = look === null || sent === JSON.stringify(look); save();
    }
    return news;
  }
  async function prices() {
    const shop = await send("GET", `${PATH}shop?catalog=${catalog}`);
    if (shop.catalog) { catalog = shop.catalog_version; items = shop.catalog.items; onCatalog(items); save(); }
  }
  /** Manda lo pendiente y trae lo que cambió en otro lado. Uno a la vez. */
  function sync() {
    if (!open) return Promise.resolve([]);
    return running ??= once().then((news) => { fails = 0; show(news); if (queue.pending) plan(RETRY_S.at(-1)); return news; },
      (error) => { plan(RETRY_S[Math.min(fails++, RETRY_S.length - 1)]); throw error; }).finally(() => { running = null; });
  }
  const note = (fn) => (...args) => { queue[fn](...args); save(); plan(fails ? RETRY_S[Math.min(fails, RETRY_S.length) - 1] : 2); };
  return {
    owner, sync, get catalog() { return catalog; }, get version() { return queue.wallet.version; }, get pending() { return queue.pending + (lookSent ? 0 : 1); }, get owed() { return queue.shown().owed; },
    earn: note("earn"), spend: note("spend"), buy: note("buy"), use: note("use"), gift: note("gift"),
    /** Cambió lo que lleva puesto: se manda una vez, lo último. */
    dressed() { const next = equippedOf(progress()); if (JSON.stringify(next) === JSON.stringify(look ?? equippedOf({ colors: queue.wallet.equipped?.colors, holiday: { gear: queue.wallet.equipped?.gear } }))) return; look = next; lookSent = false; save(); plan(2); },
    /** Terminó la partida: se pone lo que llegó mientras tanto. */
    settle() { if (held) show(); },
    /** Un código de regalo: pide conexión. Devuelve lo que entregó, o null si ya se había canjeado. */
    async redeem(gift) { await sync(); const out = await send("POST", PATH + "gifts", { gift }); queue.settle(out); save(); show(); return out.granted ? out.gift : null; },
    /** La partida de este navegador, una vez por partida guardada. */
    async bring(guest, id) { await sync(); const out = await send("POST", PATH + "import", importOf(guest, id)); queue.settle(out); save(); show(); return out.imported; },
    show, close() { open = false; stop(timer); save(); },
  };
}
