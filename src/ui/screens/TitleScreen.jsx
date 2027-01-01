import { isNative } from "../../app/native.js";
import React, { useState, useEffect, useRef } from "react";
import { useMenuNav } from "../useMenuNav.js";
import { sfx } from "../../game/audio.js";
import { tutorialDone } from "../../game/tutorial.js";
import { Game } from "../../game/index.js";
import { economy } from "../../game/economy.js";
import { needsIosFullscreenHint, dismissIosFullscreenHint } from "../immersive.js";
import { useT } from "../../i18n/index.js";
import { PassportIcon } from "../Port.jsx";
import CoinIcon from "../CoinIcon.jsx";
import Icon from "../Icon.jsx";
import Slots from "../Slots.jsx";
import MenuGrid from "../MenuGrid.jsx";
import { menuRows } from "../menuRows.js";
import { railwayOpen } from "../../content/railway.js";
import BrandTitle from "../BrandTitle.jsx";
import { AvatarHead } from "../avatar/PixelAvatar.jsx";
import { UI_SCREEN } from "../../domain/vocabulary.generated.js";

// Hide the APK download in the native app (only offer it on the web).
const IS_NATIVE = isNative();

// The swatch is the mode's accent, and each of these three was an exact
// duplicate of a theme token (`--amber`, `--mint`, `--rose`) written out again
// — the styles.css sweep took the stylesheet and never looked at the inline
// styles in the JSX. An icon's internal fills stay in the icon, because those
// are one drawing's own recipe; a mode's accent is the theme's.
const MODE_IDS = [
  // HISTORIA es la ciudad abierta, a pie desde el Faro (`App.jsx → story`); MISIONES, los niveles (`GAME_MODE.STORY`, que
  // conserva su nombre adentro para no perder el progreso de nadie); RECORRER, los lugares a los que se entra de una vez.
  { id: "city",     swatch: "var(--amber)" },
  { id: "story",    swatch: "var(--ember)" },
  { id: "arcade",   swatch: "var(--rose)" },
  { id: "explore",  swatch: "var(--mint)" },
  ...(railwayOpen ? [{ id: "pacific-railway", swatch: "var(--mint)" }] : []),
];

export default function TitleScreen({ editorConfig, player, onPickMode, onStory, onRailway, onProfile, onSupporters, onShop }) {
  const t = useT();
  const [muted, setMuted] = useState(sfx.muted);
  const [info, setInfo] = useState(false);
  const [more, setMore] = useState(false);
  const [iosHint, setIosHint] = useState(needsIosFullscreenHint());
  const infoRef = useRef(null);
  const moreRef = useRef(null);
  const firstRun = !tutorialDone();
  const pick = (id) => { sfx.play("menu_select"); if (id === "pacific-railway") onRailway(); else if (id === "city") onStory(); else onPickMode(id); };
  const [idx, setIdx] = useMenuNav({
    count: MODE_IDS.length,
    rows: menuRows(MODE_IDS.length),
    onSelect: (i) => pick(MODE_IDS[i].id),
  });

  // close the info bubble on any click/tap outside it
  useEffect(() => {
    if (!info) return;
    const onDown = (e) => { if (infoRef.current && !infoRef.current.contains(e.target)) setInfo(false); };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [info]);

  useEffect(() => {
    if (!more) return;
    const onDown = (e) => { if (!moreRef.current?.contains(e.target)) setMore(false); };
    const onEscape = (e) => {
      if (e.key !== "Escape") return;
      setMore(false);
      moreRef.current?.querySelector(".more-toggle")?.focus();
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onEscape);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onEscape);
    };
  }, [more]);

  const control = Game.driveControl();

  // The blocks this screen can show — `src/ui/screens.json` decides which of
  // them appear and in what order. The tools row stays in the shell below
  // because it is the card's chrome, not a block of the page.
  const SLOTS = {
    wordmark: () => <>
      <BrandTitle className="menu-title brand-title--plain" stacked={false} title={editorConfig?.title || t("title.main")} />
      <div className="title-sub">{editorConfig?.subtitle || t("title.sub")}</div>
    </>,
    greeting: () => <div className="title-greeting">{t("title.greeting", { name: player?.name })}</div>,
    iosHint: () => (
      <div className="ios-hint">
        <span><Icon name="phone" size={14} /> {t("ios.hint")}</span>
        <button className="tool-pill" aria-label="✕"
          onClick={() => { dismissIosFullscreenHint(); setIosHint(false); }}>✕</button>
      </div>
    ),
    modes: () => (
      <MenuGrid items={MODE_IDS} render={(m, i, style) => (
        <button key={m.id} data-mode={m.id} style={style}
          className={"mode" + (idx === i ? " focused" : "")}
          onMouseEnter={() => setIdx(i)} onClick={() => pick(m.id)}>
          <div className="mt"><span className="sw" style={{ background: m.swatch }}></span>{t(`mode.${m.id}`)}</div>
          <div className="ms">{t(`mode.${m.id}.tag`)}</div>
        </button>
      )} />
    ),
    apk: () => (
      <a className="apk-btn" href="/churchill.apk" download>
        <span aria-hidden="true">↓</span> {t("title.apk")}
      </a>
    ),
    controlsHint: () => (
      <div className="controls-hint">
        {control !== "keys" ? (
          <span>{t(`title.hint.${control}`)}</span>
        ) : (
          <>
            <span><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> {t("title.hint.drive")}</span>
            <span><kbd>Space</kbd> {t("title.hint.drift")}</span>
            <span><kbd>X</kbd> {t("title.hint.turbo")}</span>
            <span><kbd>P</kbd> {t("title.hint.pause")}</span>
            <span>{t("title.hint.pad")}</span>
          </>
        )}
      </div>
    ),
  };
  // Negations and compounds are KEYS, never expressions — `Slots` cannot parse
  // one, deliberately.
  const ctx = {
    hasName: !!player?.name,
    showIosHint: !!iosHint,
    canDownloadApk: !IS_NATIVE,
    hasKeyboard: true,
  };
  const slot = (region) => <Slots screen={UI_SCREEN.TITLE} region={region} ctx={ctx} slots={SLOTS} />;

  return (
    <div className="page-card title-page">
      <div className="page-head">
        <span className="title-pill"><span className="dot"></span><span>{t("title.pill")}</span></span>
        <div className="title-tools">
              <div className="info-wrap" ref={infoRef}>
                <button className="tool-pill" onClick={() => { sfx.play("menu_move"); setInfo((v) => !v); }}
                  aria-label={t("title.how.title")} aria-expanded={info}>{info ? "✕" : "ⓘ"}</button>
                {info && (
                  <div className="info-bubble" role="dialog" aria-label={t("title.how.title")}>
                    <div className="info-bubble-title">{t("title.how.title")}</div>
                    <p>{t("title.how.body")}</p>
                  </div>
                )}
              </div>
              <button className={"tool-pill" + (firstRun ? " pulse" : "")}
                onClick={() => pick("tutorial")} aria-label={t("mode.tutorial")} title={t("mode.tutorial")}><Icon name="cap" /></button>
              <button className="tool-pill coin-tool" onClick={() => { sfx.play("menu_move"); onShop(); }}
                aria-label={t("shop.title")}><Icon name="cart" /> <CoinIcon size={14} /> {economy.coins.toLocaleString()}</button>
              <div className={"more-wrap" + (more ? " open" : "")} ref={moreRef}>
                <button className="tool-pill more-toggle" onClick={() => { sfx.play("menu_move"); setMore((v) => !v); }}
                  aria-label={t("title.more")} aria-expanded={more} aria-controls="title-more-items">{more ? "✕" : "☰"}</button>
                <div className="more-items" id="title-more-items">
                  <button className="tool-pill" onClick={() => { sfx.play("menu_move"); setMore(false); onSupporters(); }}
                    aria-label={t("sup.title")}><Icon name="heart" /><span className="more-label">{t("sup.title")}</span></button>
                  <button className="tool-pill" onClick={() => setMuted(sfx.toggleMuted())}
                    aria-label={t("settings.muted")} aria-pressed={muted}><Icon name={muted ? "mute" : "sound"} /><span className="more-label">{t("settings.muted")}</span></button>
                </div>
              </div>
              {/* TU CÍRCULO, a la derecha de todo: tu cara abre tu perfil, y Ajustes vive ahí. */}
              {player?.avatar && (
                <button className="tool-pill avatar-pill port-tool" onClick={() => { sfx.play("menu_select"); onProfile(); }}
                  aria-label={t("profile.title")} title={t("port.book")}>
                  <AvatarHead profile={player.avatar} size={34} /><PassportIcon/>
                </button>
              )}
        </div>
      </div>
      <div className="page-body">
        <div className="center-stack">
          {slot("main")}
          {slot("footer")}
        </div>
      </div>
    </div>
  );
}
