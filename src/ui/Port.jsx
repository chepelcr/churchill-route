import React, { useEffect, useId, useRef, useState } from "react";
import { flipPage } from "./pageFlip.js";
import { getLang, useT } from "../i18n/index.js";
import { saveProgress } from "../game/progress.js";
import { state } from "../game/state.js";
import { getPhoto } from "../game/photos.js";
import { usePhotoUrl } from "./usePhotoUrl.js";
import { portBook } from "../game/port.js";
import { acceptNightfall, duskPose } from "../game/nativityShow.js";
import { achievements, askHint, earned, levelOf, levelSize, stamps } from "../domain/port.js";
import { AvatarHead } from "./avatar/PixelAvatar.jsx";
import CoinIcon from "./CoinIcon.jsx";
import "./port.css";

function Seal({ index }) {
  return <svg className="port-seal" viewBox="0 0 56 56" fill="none" aria-hidden="true" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="28" cy="28" r="25"/><circle cx="28" cy="28" r="21.5" strokeDasharray="1 4"/>
    {index === 0 && <path d="M20 38l3-15h10l3 15M22 29h12M21 22h14l-7-7-7 7m4 0v-5m6 5v-5m-14 2-4-2m4 6h-4m26-4 4-2m-4 6h4"/>}
    {index === 1 && <path d="M16 31a12 12 0 0 1 24 0L16 24m12-5v17M22 26l6-7 5 10M13 32q3-3 6 0t6 0m6 0q3-3 6 0t6 0"/>}
    {index === 4 && <path d="M20 23h16l-3 15H23zM21.5 30h13M20 23q0-4 4-4 0-5 4-5t4 5q4 0 4 4M32 15l4-6"/>}
    {(index === 2 || index === 3) && <path d={index === 2 ? "M17 37V23l11-8 11 8v14M24 37v-7a4 4 0 0 1 8 0v7M28 13v6m-3-4h6M18 25h20" : "M14 37V21l4-7 4 7v16m12 0V21l4-7 4 7v16M14 24h8l6-4 6 4h8m-17 13v-5a3 3 0 0 1 6 0v5"}/>}
    <path d="M14 38q4-3 7 0t7 0 7 0 7 0"/>
  </svg>;
}

function Reward({ item }) {
  const t = useT();
  return <span className="port-pay">+{item.reward.xp} XP{item.reward.coins > 0 &&
    <> · <CoinIcon size={16}/> +{item.reward.coins} {t("port.coins")}</>}</span>;
}

export function PassportIcon() {
  return <svg width="23" height="25" viewBox="0 0 24 26" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.7">
    <rect x="3" y="2" width="18" height="22" rx="3"/><path d="M6 2v22m4-4h7m-8-9h9"/>
    <circle cx="13.5" cy="11" r="4.5"/><ellipse cx="13.5" cy="11" rx="1.8" ry="4.5"/>
  </svg>;
}

export function Greeting({ onDrive, onClose }) {
  const t = useT(), walk = state.parkWalk;
  const driving = walk.greeting === "drive", dusk = walk.greeting === "dusk";
  const returned = earned(portBook(), "faro");
  const follow = () => {
    walk.greeting = null;
    walk.actor.ang = walk.cameraFacing;
  };
  if (dusk && duskPose(walk)) return null;   // primero se ve anochecer
  return <section className="port-talk" role="dialog" aria-labelledby="port-hello" data-step={walk.greeting}>
    <span className="port-speaker">{t("port.host")}</span>
    <div className="port-words">
      <h2 id="port-hello">{t(dusk ? "port.dusk" : driving ? (walk.partied ? "port.newyear" : "port.success") : "port.hello", { name: state.player?.name })}</h2>
      <p>{t(dusk ? "port.dusk.note" : driving ? (walk.partied ? "port.newyear.note" : "port.lesson") : walk.revisit ? "port.revisit" : returned ? "port.return" : "port.invite")}</p>
    </div>
    <div className="port-decide">
      <button className="btn gold" onClick={dusk ? () => acceptNightfall(walk) : driving ? onDrive : follow}>{t(dusk ? "port.dusk.go" : driving ? "port.drive" : returned && !walk.revisit ? "port.walk" : "port.start")}</button>
    </div>
    {!driving && !dusk && <button className="port-close" aria-label={t("port.home")} title={t("port.home")} onClick={onClose}>×</button>}
  </section>;
}

export function PortNotice() {
  const t = useT(), walk = state.parkWalk, prize = state.portPrize;
  if (walk?.photo || walk?.play || walk?.visit || walk?.library || walk?.lift ||
      prize?.item.type !== "achievement" || performance.now() >= prize.until) return null;
  return <aside className="port-notice" role="status">
    <strong>{t(prize.item.title)}</strong><Reward item={prize.item}/>
  </aside>;
}

// El mismo emblema náutico en la tapa y como marca de agua del papel.
export function Emblem() {
  return <svg viewBox="0 0 120 120" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" aria-hidden="true">
    <circle cx="60" cy="60" r="55"/><circle cx="60" cy="60" r="51" strokeDasharray="1 3"/>
    <path d="M60 13v11m0 72v11M13 60h11m72 0h11M27 27l8 8m50 50 8 8M27 93l8-8m50-50 8-8"/>
    <path d="M58 26v44m-24-5 20-33v33zm29-27 20 27H63ZM29 71h62l-12 9H41z"/>
    <path d="M31 85q7-5 14 0t14 0 14 0 14 0M37 91q7-5 14 0t14 0 14 0M71 32q6-2 9 4 2-8 11-8"/>
  </svg>;
}

export function Identity({ player, book, portrait, editAction }) {
  const t = useT();
  const name = player.name.toUpperCase().replace(/\s/g, "<");
  const xp = book?.xp ?? 0;
  return <>
    <div className="port-watermark port-boat" aria-hidden="true"><Emblem/></div>
    <div className="port-heading"><b>{t("port.country")}</b><span>{t("port.city")}</span></div>
    <div className="port-id">
      {portrait || <div className="port-photo"><AvatarHead profile={player.avatar} size={132}/></div>}
      <div className="port-owner">
        <small>{t("port.holder")}</small>
        <strong className="profile-name">{player.name}</strong>
        <span>{t("port.level", { n: levelOf(xp) })} · {xp} XP</span>
        <progress value={xp % levelSize} max={levelSize} aria-label="XP"/>
      </div>
    </div>
    <div className="port-signature"><em aria-hidden="true">{player.name}</em>{editAction}</div>
    <div className="port-mrz" aria-hidden="true">
      {("P<CRI" + name).padEnd(26, "<").slice(0, 26)}<br/>
      {("LRC<" + t("port.city").toUpperCase()).padEnd(26, "<")}
    </div>
  </>;
}

function Ink({ place, index, date, fresh }) {
  const t = useT(), arc = useId();
  const day = new Date(date).toLocaleDateString(getLang() === "es" ? "es-CR" : "en-GB",
    { day: "2-digit", month: "short", year: "2-digit", timeZone: "America/Costa_Rica" }).replace(/\./g, "");
  return <div className={"port-print ink-" + index + (fresh ? " fresh" : "")} role="img" aria-label={t(place.title) + " · " + day}>
    <svg viewBox="0 0 110 110" fill="none" stroke="currentColor" aria-hidden="true">
      <circle cx="55" cy="55" r="52" strokeWidth="2.8"/><circle cx="55" cy="55" r="48" strokeDasharray="2 1"/>
      <path id={arc} d="M14 57a41 41 0 0 1 82 0" stroke="none"/>
      <text fill="currentColor" stroke="none" textAnchor="middle" fontSize="10" fontWeight="bold">
        <textPath href={"#" + arc} startOffset="50%">{t(place.title).toUpperCase()}</textPath>
      </text>
      <path d="M16 68h78M26 85h58" strokeWidth="1.5"/>
      <text x="55" y="81" fill="currentColor" stroke="none" textAnchor="middle" fontSize="11" fontWeight="bold">{day.toUpperCase()}</text>
      <path d="m54 88 2 4 5 1-4 3 1 4-4-2-4 2 1-4-4-3 5-1Z" fill="currentColor" stroke="none"/>
    </svg>
    <Seal index={index}/>
  </div>;
}

function VisitPrint({ item, date, fresh }) {
  const t = useT();
  const [photo, setPhoto] = useState();
  const url = usePhotoUrl(photo);
  useEffect(() => {
    let active = true;
    // La recién tomada se enseña apenas existe; guardarla sigue por su lado.
    const snap = state.portPrize?.photo;
    const result = snap?.date === date && snap.shown ? snap.shown : getPhoto(date);
    result.catch(() => null).then(row => {
      if (!active) return;
      setPhoto(row?.stamp === item.id ? row : null);
    });
    return () => { active = false; };
  }, [item, date]);
  // Reservar el papel desde que se abre la libreta para que el sello caiga
  // en la esquina aunque la captura aún se esté guardando.
  return <div className="port-memory" data-fresh={fresh}>
    {(url || (fresh && photo !== null)) && <figure>
      {url && <img src={url} alt={t(item.title)}/>}
      <figcaption>{t(item.title)}</figcaption>
    </figure>}
    <Ink place={item} index={stamps.indexOf(item)} date={date} fresh={fresh}/>
  </div>;
}

// Cada visita ocupa un espacio al imprimirla. Nunca se dibujan destinos
// pendientes. Si llega un premio, abrir la hoja que va a recibirlo.
export function Collection({ book, stamp }) {
  const t = useT();
  const places = stamps.filter(place => earned(book, place.id))
    .sort((a, b) => book.entries[a.id].completedAt - book.entries[b.id].completedAt);
  const [page, setPage] = useState(() => stamp ? Math.max(0, places.indexOf(stamp)) : 0);
  const [fresh, setFresh] = useState(!!stamp);
  function turn(next) { flipPage(next - page, () => { setFresh(false); setPage(next); }); }
  const item = places[page];
  const many = places.length > 1;
  return <>
    <div className="port-watermark"><Emblem/></div>
    <div className="port-caption">
      <b>{t("port.stamps")}</b>
      <small>{places.length} / {stamps.length}</small>
    </div>
    <div className="port-stamps" key={page}>
      {item && <VisitPrint item={item} date={book.entries[item.id].completedAt} fresh={fresh && item === stamp}/>}
    </div>
    {!places.length && <p className="port-hint">{t("port.hint")}</p>}
    <Folio page={page} pages={many ? places.length : 1} turn={turn}/>
  </>;
}

function Folio({ page, pages, turn }) {
  const t = useT();
  return <div className="port-folio" aria-live="polite">
    {pages > 1 && <button disabled={!page} aria-label={t("port.prev")} onClick={() => turn(page - 1)}>‹</button>}
    {t("port.page", { n: page + 1 })}
    {pages > 1 && <button disabled={page + 1 >= pages} aria-label={t("port.next")} onClick={() => turn(page + 1)}>›</button>}
  </div>;
}

// LOS SECRETOS DEL PUERTO. Uno sin encontrar no dice ni su nombre ni dónde está: sólo que existe, y su pista si se pide.
const PER_PAGE = 4;
export function Secrets({ book }) {
  const t = useT(), [page, setPage] = useState(0), [, redraw] = useState(0);
  const ask = (id) => { askHint(book, id); saveProgress(); redraw((n) => n + 1); };
  const turn = (next) => flipPage(next - page, () => setPage(next));
  return <>
    <div className="port-watermark"><Emblem/></div>
    <div className="port-caption">
      <b>{t("port.secrets")}</b>
      <small>{achievements.filter((a) => earned(book, a.id)).length} / {achievements.length}</small>
    </div>
    <ol className="port-secrets" key={page} start={page * PER_PAGE + 1}>
      {achievements.slice(page * PER_PAGE, (page + 1) * PER_PAGE).map((item, i) => {
        const found = earned(book, item.id), n = page * PER_PAGE + i + 1;
        return <li key={item.id} data-found={found}>
          <div><b>{found ? "★ " + t(item.title) : t("port.secret", { n })}</b>
            {(found || book.hints?.includes(item.id)) && <em>{t("secret." + item.id)}</em>}</div>
          {found ? <small>+{item.reward.xp} XP</small>
            : !book.hints?.includes(item.id) && <button className="port-ask" aria-label={t("port.secret", { n }) + ": " + t("port.ask")} onClick={() => ask(item.id)}>{t("port.ask")}</button>}
        </li>;
      })}
    </ol>
    <Folio page={page} pages={Math.ceil(achievements.length / PER_PAGE)} turn={turn}/>
  </>;
}

export function Spread({ left, children, opening = true }) {
  const t = useT();
  return <div className="port-scene">
    <div className={"port-spread" + (opening ? "" : " already-open")}>
      <div className="port-paper port-right">{children}</div>
      <div className="port-leaf">
        <div className="port-cover" aria-hidden="true">
          <strong>{t("port.country")}</strong><Emblem/><b>{t("port.book")}</b><small>{t("port.city")}</small>
        </div>
        <div className="port-paper port-left">{left}</div>
      </div>
    </div>
  </div>;
}

// En las hojas interiores, Esc vuelve una página sin reanudar la partida.
// El diálogo de un premio o del taller conserva su propia tecla de cierre.
export function useBookBack(onBack) {
  useEffect(() => {
    if (!onBack) return;
    function back(e) {
      if (e.key !== "Escape" || e.target.closest?.("dialog") || e.repeat) return;
      e.preventDefault();
      e.stopPropagation();
      onBack();
    }
    window.addEventListener("keydown", back, true);
    return () => window.removeEventListener("keydown", back, true);
  }, [onBack]);
}

export function BookSheet({ className, children }) {
  return <div className="port-desk">
    <div className="port-scene">
      <div className={"page-card port-paper port-wide " + className}>{children}</div>
    </div>
  </div>;
}

export function Passport({ player, stamp, onClose, onWelcome, onDrive }) {
  const ref = useRef(null), t = useT(), book = portBook();
  useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return <dialog ref={ref} className="port-book" aria-label={t("port.book")} data-award={!!stamp}
    onCancel={e => { e.preventDefault(); onClose(); }} onKeyDown={e => e.stopPropagation()}>
    <Spread left={<Identity player={player} book={book}/>}>
      <Collection book={book} stamp={stamp}/>
    </Spread>
    <footer>
      {stamp ? <div className="port-win" role="status"><b>{t("port.stamped")} · {t(stamp.title)}</b><Reward item={stamp}/></div>
        : <span role="status">{t("port.unavailable")}</span>}
      {onWelcome && <button className="port-link" onClick={onWelcome}>{t("port.retry")}</button>}
      {onDrive && <button className="btn gold port-drive" onClick={onDrive}>{t("port.drive")}</button>}
      <button className="btn secondary port-close" onClick={onClose}>{t(stamp ? "port.resume" : "settings.back")}</button>
    </footer>
  </dialog>;
}
