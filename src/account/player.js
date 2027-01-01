// QUIEN ENTRÓ CON SU CUENTA: junta en un solo lugar su nombre, su personaje, sus niveles y su billetera.
//
//   Tsuru (`api`)        el personaje, compartido con Tsuru Account, y la tienda (`accountWallet.js`)
//   Churchill (`game`)   el nombre de jugador, la edad y los niveles
//
// El aparato guarda una copia por cuenta, así que se abre y se juega sin conexión; lo que cambia queda marcado y sale al volver.
// Una edición de la persona nunca se bota: si otro aparato guardó antes, se vuelve a mandar sobre la versión nueva.
import { AccountError } from "./cognito.js";
import { addLevels, levelsOf } from "./levels.js";
import { accountWallet } from "../game/accountWallet.js";
import { liveEvents } from "../game/liveEvents.js";

const KEY = "churchill_account_v1:";
// el servidor no la acepta tal como está: insistir no la arregla, y trancaría todo lo demás
const refused = (error) => error.status === 400 || error.status === 422;

/** Las dos APIs con la sesión puesta. Fallan con `.status` (0 sin conexión). */
export function services({ auth, api, game, gameKey, fetch: ask = (...a) => fetch(...a) }) {
  async function send(url, method, body, headers = {}, signed = true) {
    const token = signed ? await auth.token() : null;
    let res;
    try {
      res = await ask(url, { method, cache: "no-store", body: body === undefined ? undefined : JSON.stringify(body),
        headers: { ...(token && { Authorization: "Bearer " + token }), ...(body !== undefined && { "Content-Type": "application/json" }), ...headers } });
    } catch { throw new AccountError("offline"); }
    const data = await res.json().catch(() => null);
    if (!res.ok) throw Object.assign(new AccountError(res.status === 401 ? "signedOut" : "unavailable", res.status), { data });
    return data;
  }
  return {
    api: (method, path, body) => send(api + path, method, body),
    open: (path, body) => send(api + path, "POST", body, {}, false),
    rpc: (fn, args = {}) => send(`${game}/rest/rpc/${fn}`, "POST", args, { apikey: gameKey }),
  };
}

/** ¿Esta partida del aparato tiene algo que valga la pena llevar? */
export const worthBringing = (p, free = []) => !!p && ((p.coins || 0) > 0 || (p.clearedStages || []).length > 0 || (p.best || 0) > 0 || (p.port?.xp || 0) > 0 || (p.ownedItems || []).length > 0
  || (p.owned || []).some((v) => !free.includes(v)) || Object.keys(p.paintByVehicle || {}).length > 0 || [p.boosts, p.vehicleUpgrades, p.upgrades].some((o) => Object.keys(o || {}).length > 0));

/**
 * `progress()`: el progreso vivo de esta cuenta. `onProfile(perfil)`: cambió el nombre o el personaje. `onProgress()`: cambiaron los
 * niveles. `onState()`: cambió lo que se dice de la sincronización. `clean(avatar)` lo deja en la versión que el juego entiende.
 */
export function accountPlayer({ session, net, token, events, progress, clean = (a) => a, onProfile = () => {}, onProgress = () => {}, onState = () => {}, onNews = () => {}, onCatalog, busy,
  storage = localStorage, later = setTimeout, stop = clearTimeout, live = liveEvents, wallet: makeWallet = accountWallet }) {
  const read = () => { try { return JSON.parse(storage.getItem(KEY + session.sub)); } catch { return null; } };
  let me = { name: "", age: null, avatar: null, revision: 0, avatarVersion: 0, known: false, sent: "", asked: [], editName: false, editAvatar: false, ...read() };
  let open = true, running = null, again = false, problem = null, timer = null, socket = null;
  const save = () => { try { storage.setItem(KEY + session.sub, JSON.stringify(me)); } catch { /* sin espacio: queda en memoria */ } };
  const profile = () => ({ name: me.name, age: me.age, avatar: me.avatar });
  const tell = (error) => { problem = error; onState(); };
  const wallet = makeWallet({ owner: session.sub, send: net.api, progress, busy, onCatalog, storage, later, stop, onChange: (news) => { onProgress(); if (news.length) onNews(news); onState(); } });

  function hear(game, account) {
    let changed = false;
    if (game?.player && !me.editName) { changed ||= me.name !== game.player.name || me.age !== game.player.age; Object.assign(me, { name: game.player.name || "", age: game.player.age ?? null }); }
    if (game) me.revision = game.player?.revision || 0;
    if (account) {
      if (!me.editAvatar && account.avatar_version >= me.avatarVersion) { const next = account.avatar_version ? clean(account.avatar) : me.avatar; changed ||= JSON.stringify(next) !== JSON.stringify(me.avatar); me.avatar = next; }
      me.avatarVersion = account.avatar_version;
    }
    if (game && account) me.known = true;
    if (addLevels(progress(), game?.progress)) onProgress();
    save();
    if (changed) onProfile(profile());
  }
  async function pushName() {
    for (let tries = 0; me.editName && tries < 3; tries++) {
      const sent = JSON.stringify([me.name, me.age]);
      let got;
      try { got = await net.rpc("save_player", { name: me.name, age: me.age, known: me.revision }); } catch (error) { if (!refused(error)) throw error; me.editName = false; save(); return; }
      me.revision = got.player?.revision || 0;
      if (got.saved && sent === JSON.stringify([me.name, me.age])) me.editName = false;
      save();
    }
  }
  async function pushAvatar() {
    for (let tries = 0; me.editAvatar && tries < 3; tries++) {
      const sent = JSON.stringify(me.avatar);
      try {
        me.avatarVersion = (await net.api("PUT", "/api/customer/me/avatar", { avatar: me.avatar, expected_avatar_version: me.avatarVersion })).avatar_version;
        if (sent === JSON.stringify(me.avatar)) me.editAvatar = false;
      } catch (error) {
        if (refused(error)) { me.editAvatar = false; save(); return; }
        if (error.status !== 409) throw error;
        me.avatarVersion = (await net.api("GET", "/api/customer/me")).avatar_version;
      }
      save();
    }
  }
  async function pushLevels() {
    const mine = levelsOf(progress()), text = JSON.stringify(mine);
    if (text === me.sent) return;
    const got = await net.rpc("save_progress", { run: mine });
    const same = JSON.stringify(levelsOf(progress())) === text;   // nadie ganó nada mientras iba y venía
    if (addLevels(progress(), got.progress)) onProgress();
    me.sent = same ? JSON.stringify(levelsOf(progress())) : text; save();
  }
  async function once() {
    do {
      again = false;
      const [game, account] = await Promise.all([net.rpc("my_game"), net.api("GET", "/api/customer/me")]);
      if (!open) return;
      hear(game, account);
      await pushName(); await pushAvatar(); await pushLevels(); await wallet.sync();
    } while (again && open);
  }
  /** Trae lo que cambió en otro lado y manda lo pendiente. Uno a la vez; si algo cambia mientras corre, da otra vuelta. */
  function sync() {
    if (!open) return Promise.resolve();
    if (running) { again = true; return running; }
    stop(timer);
    return running = once().then(() => tell(null), (error) => { if (open) { tell(error); if (error.code !== "signedOut") timer = later(() => { sync().catch(() => {}); }, 60000); } throw error; }).finally(() => { running = null; });
  }
  const quietly = () => sync().catch(() => {});
  return {
    session, wallet, profile, sync, quietly,
    /** Ya se leyó la cuenta alguna vez en este aparato. */
    get known() { return me.known; },
    get isNew() { return !me.name; },
    get avatarVersion() { return me.avatarVersion; },
    get problem() { return problem; },
    get pending() { return wallet.pending + (me.editName ? 1 : 0) + (me.editAvatar ? 1 : 0) + (JSON.stringify(levelsOf(progress())) === me.sent ? 0 : 1); },
    /** Cambió su nombre, su edad o su personaje: vale de una vez y sale en cuanto se pueda. */
    edit(patch) {
      if ("name" in patch || "age" in patch) me.editName = true;
      if (patch.avatar) me.editAvatar = true;
      for (const k of ["name", "age", "avatar"]) if (k in patch) me[k] = patch[k];
      save(); onProfile(profile()); quietly();
    },
    /** Las partidas del aparato por las que ya se le preguntó. */
    asked: (id) => me.asked.includes(id),
    answered(id) { me.asked.push(id); save(); },
    /** Terminó una partida, o volvió la conexión. */
    settle() { wallet.settle(); quietly(); },
    /** La partida de este aparato pasa a la cuenta: las monedas se suman una vez, los niveles se juntan. */
    async bring(guest, id) {
      const brought = await wallet.bring(guest, id);
      if (addLevels(progress(), levelsOf(guest))) onProgress();
      quietly();
      return brought;
    },
    listen() {
      if (!events || socket) return;
      socket = live({ endpoint: events, owner: session.sub, token, onOpen: quietly,
        onChange: (changed) => { if ((changed.wallet || 0) > wallet.version || (changed.avatar || 0) > me.avatarVersion) quietly(); } });
    },
    reconnect() { socket?.again(); if (!socket) quietly(); },
    close() { open = false; stop(timer); socket?.close(); wallet.close(); },
  };
}
