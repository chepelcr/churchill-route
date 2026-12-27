// LA CUENTA EN LA INTERFAZ: quién está adentro, y los pasos para entrar, crear, juntar la partida del aparato y salir. Lo que habla
// con los servidores está en `src/account/`; las pantallas, en `screens/AccountScreen.jsx`.
import { useEffect, useMemo, useRef, useState } from "react";
import { ACCOUNT, accountsEnabled } from "../account/config.js";
import { AccountError, cognito } from "../account/cognito.js";
import { accountPlayer, services, worthBringing } from "../account/player.js";
import { forgetGoogle } from "../account/google.js";
import { linkSite, onMailLink } from "../account/links.js";
import { normalizeAvatar } from "../avatar/index.js";
import { applyCatalog, economy } from "../game/economy.js";
import { loadPlayer, setAccountPlayer } from "../game/profile.js";
import { guestProgress, saveProgress, useProgressOf } from "../game/progress.js";
import { state } from "../game/state.js";
import { FREE_VEHICLES } from "../game/vehicles.js";
import { getLang } from "../i18n/index.js";

const ENTRY_KEY = "churchill_entry_v1", WORN = "worn-accessories";
const auth = accountsEnabled ? cognito(ACCOUNT) : null;
const net = auth && services({ auth, ...ACCOUNT });
const busy = () => !!state.running && !state.over;
export { accountsEnabled };

/** ¿Sale la pantalla de entrada al abrir? Sólo mientras nadie haya entrado ni escogido jugar anónimamente en este aparato. */
export function entryPending() {
  if (!accountsEnabled || auth.session) return false;
  try { return localStorage.getItem(ENTRY_KEY) !== "1"; } catch { return true; }
}
export function entrySeen() { try { localStorage.setItem(ENTRY_KEY, "1"); } catch { /* modo privado: vuelve a salir */ } }

export default function useAccount({ onLink }) {
  const live = useRef(null), ticket = useRef(null), linked = useRef(onLink);
  linked.current = onLink;
  const [me, setMe] = useState(null);        // { sub, email, name, age, avatar }
  const [, redraw] = useState(0);
  const [news, setNews] = useState([]);
  const touch = () => redraw((n) => n + 1);

  function show(profile) {
    const { session } = live.current, next = { sub: session.sub, email: session.email, name: profile.name, age: profile.age, avatar: profile.avatar || loadPlayer()?.avatar || normalizeAvatar(null) };
    setAccountPlayer(next); setMe(next);
  }
  function open(session) {
    useProgressOf(session.sub);
    live.current = accountPlayer({
      session, net, token: auth.token, events: ACCOUNT.events, progress: () => state.progress, busy, clean: normalizeAvatar, onCatalog: applyCatalog,
      onProfile: (p) => { if (live.current?.session === session) show(p); }, onProgress: () => { saveProgress(); economy.refresh(); }, onState: touch, onNews: setNews,
    });
    economy.linkWallet(live.current.wallet);
    show(live.current.profile());
    live.current.listen();
  }
  function leave() {
    live.current?.close(); live.current = null;
    economy.linkWallet(null); useProgressOf(null); economy.refresh();
    setAccountPlayer(null); setMe(null); setNews([]);
  }

  useEffect(() => {
    if (!auth) return undefined;
    if (auth.session) { open(auth.session); live.current.quietly(); }
    const back = () => { if (!document.hidden) live.current?.reconnect(); };
    document.addEventListener("visibilitychange", back); window.addEventListener("online", back);
    const off = onMailLink((link) => linked.current(link));
    return () => { off(); document.removeEventListener("visibilitychange", back); window.removeEventListener("online", back); if (live.current) leave(); };
  }, []);

  /** Ya hay sesión: abre la cuenta y dice qué falta. `{ bring: partida del aparato | null, fresh: falta su nombre o su personaje }` */
  async function settleIn(session) {
    entrySeen();
    if (live.current && live.current.session.sub !== session.sub) leave();
    if (!live.current) open(session);
    if (ticket.current) {
      const link_ticket = ticket.current; ticket.current = null;
      await net.api("POST", "/api/customer/me/google", { link_ticket }).catch((error) => console.warn("google:", error.message));
    }
    await live.current.sync();
    const guest = loadPlayer(), patch = {};
    if (live.current.isNew && guest?.name) Object.assign(patch, { name: guest.name, age: guest.age });
    if (!live.current.avatarVersion && guest?.avatar) patch.avatar = guest.avatar;
    if (Object.keys(patch).length) live.current.edit(patch);
    return ahead();
  }
  const canBring = () => { const p = accountsEnabled && live.current && guestProgress(); return p && worthBringing(p, FREE_VEHICLES) && !live.current.asked(p.saveId) ? p : null; };
  const ahead = () => ({ bring: canBring(), fresh: live.current.isNew || !live.current.profile().avatar });
  /** Un accesorio que el personaje ya llevaba puesto desde Tsuru Account sigue siendo suyo: se anota una sola vez. */
  async function keepWorn() {
    const player = live.current;
    if (player.asked(WORN)) return;
    const worn = (player.profile().avatar?.accessories || []).map((a) => a.id).filter((id) => !economy.ownsAccessory(id));
    if (worn.length) await player.wallet.bring({ coins: 0, ownedItems: worn.map((id) => "acc-" + id) }, WORN);
    player.answered(WORN);
  }

  const actions = useMemo(() => auth && {
    link: (l) => auth.link(l.username, l.token).then(settleIn),
    password: (email, password) => auth.password(email, password).then(settleIn),
    askCode: auth.askCode, code: (asked, digits) => auth.code(asked, digits).then(settleIn),
    askLink: (email) => auth.askLink(email, linkSite()),
    signUp: (who) => auth.signUp({ ...who, locale: getLang() }), resend: auth.resend,
    confirm: async (email, digits) => { const s = await auth.confirm(email, digits); return s && settleIn(s); },
    forgot: auth.forgot, reset: async (email, digits, password) => { await auth.reset(email, digits, password); return settleIn(await auth.password(email, password)); },
    nonce: async () => (await net.open("/api/customer/google/challenge", {})).nonce,
    async google(credential) {
      try {
        const got = await net.open("/api/customer/google/session", { credential, app: "churchill", locale: getLang() });
        return settleIn(await auth.link(got.username, got.pass));
      } catch (error) {
        if (error.data?.code !== "account_exists") throw error.data?.code ? new AccountError(error.status === 429 ? "limit" : "google") : error;
        ticket.current = error.data.link_ticket;
        throw Object.assign(new AccountError("googleExists"), { email: error.data.email });
      }
    },
    sync: () => live.current.sync(),
    /** Lleva la partida del aparato, o no, y no vuelve a preguntar por ella. La del aparato queda como estaba. */
    async bring(yes) {
      const guest = guestProgress(), player = live.current;
      if (yes) await player.bring(guest, guest.saveId);
      player.answered(guest.saveId);
      await keepWorn().catch(() => {});
      return ahead();
    },
    keepWorn: () => keepWorn().catch(() => {}),
    edit: (patch) => { live.current.edit(patch); return true; },
    settle: () => live.current?.settle(),
    seen: () => setNews([]),
    async signOut() { leave(); forgetGoogle(); await auth.signOut(); },
  }, []);

  // sin cuentas en este despliegue no hay acciones, pero terminar una partida las llama igual
  return { enabled: accountsEnabled, me, news, settle() {}, ...actions, ahead: () => ahead(),
    get pending() { return live.current?.pending || 0; }, get owed() { return economy.owed; },
    get cleared() { return state.progress.clearedStages || []; },
    get expired() { return live.current?.problem?.code === "signedOut"; }, get offline() { return !!live.current?.problem && live.current.problem.code !== "signedOut"; } };
}
