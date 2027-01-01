import React, { useState, useEffect } from "react";
import { Game } from "../../game/index.js";
import { sfx } from "../../game/audio.js";
import { useT, getLang, setLang } from "../../i18n/index.js";
import { UI_SCREEN } from "../../domain/vocabulary.generated.js";
import { iap } from "../../monetize/iap.js";
import { tuning } from "../../game/tuning.js";
import Icon from "../Icon.jsx";
import Slots from "../Slots.jsx";
import { BookSheet, useBookBack } from "../Port.jsx";
import { SpeedControl, ZoomControl } from "../DriveTuning.jsx";
import CategoryBar from "../CategoryBar.jsx";
import { flipPage } from "../pageFlip.js";

// LAS PESTAÑAS SON LAS REGIONES DE `screens.json`, en este orden. La barra es esqueleto de la página (la misma de la
// tienda y el garaje); qué fila va en cuál lo dice el registro.
const TABS = ["sound", "graphics", "game", "account"];

// Hoja completa del pasaporte: language, volume/mute,
// music + effects volumes and the radio station,
// remove-ads purchase, supporters, progress reset.
export default function SettingsScreen({ onBack, onSupporters }) {
  const t = useT();
  useBookBack(onBack);
  const [muted, setMuted] = useState(sfx.muted);
  const [vol, setVol] = useState(Math.round(sfx.volume * 100));
  const [musicVol, setMusicVol] = useState(Math.round(sfx.musicVolume * 100));
  const [sfxVol, setSfxVol] = useState(Math.round(sfx.sfxVolume * 100));
  const [station, setStation] = useState(sfx.station);
  const [touchDrive, setTouchDrive] = useState(tuning.touchDrive);
  const [poi, setPoi] = useState(tuning.poiNames);
  const [res, setRes] = useState(tuning.resolutionLevel());
  const [fps, setFps] = useState(tuning.frameRateCap());
  const [confirming, setConfirming] = useState(false);
  const [tab, setTab] = useState(TABS[0]);
  const [, bump] = useState(0);
  useEffect(() => iap.onChange(() => bump((n) => n + 1)), []);

  // LA EMISORA SE OYE AQUÍ MISMO. Picking a station by its name alone is a
  // guess, so while Ajustes is open the selected one previews a shade quieter
  // than in a run — and stops the moment the page closes.
  useEffect(() => {
    const id = setInterval(() => sfx.radio(0, true), 200);
    return () => { clearInterval(id); sfx.radioStop(); };
  }, []);

  const openTab = (next) => { if (next !== tab) flipPage(TABS.indexOf(next) - TABS.indexOf(tab), () => setTab(next)); };
  const changeVol = (v) => {
    setVol(v);
    sfx.setVolume(v / 100);
    if (v > 0 && sfx.muted) setMuted(sfx.toggleMuted()); // sliding un-mutes
  };
  const version = (typeof __APP_VERSION__ !== "undefined" && __APP_VERSION__) || "dev";

  // LAS CUATRO PESTAÑAS SON REGIONES, no bloques: la barra es el esqueleto de la página y CADA FILA es contenido —
  // cuáles se ofrecen, en qué pestaña y en qué orden es lo que un editor de ajustes querría cambiar.
  const SLOTS = {
    language: () => (
      <div className="set-row">
        <span className="set-lbl">{t("settings.language")}</span>
        <div className="lang-toggle">
          {["es", "en"].map((l) => (
            <button key={l} className={"btn " + (getLang() === l ? "gold" : "secondary")}
              onClick={() => { setLang(l); sfx.play("menu_select"); }}>
              {l === "es" ? "Español" : "English"}
            </button>
          ))}
        </div>
      </div>
    ),
    musicVolume: () => (
      <div className="set-row">
        <span className="set-lbl">{t("settings.music")}</span>
        <div className="vol-wrap">
          <input type="range" min="0" max="100" value={musicVol}
            onChange={(e) => { const v = +e.target.value; setMusicVol(v); sfx.setMusicVolume(v / 100); }}
            aria-label={t("settings.music")} />
          <span className="vol-pct">{musicVol}%</span>
        </div>
      </div>
    ),
    sfxVolume: () => (
      <div className="set-row">
        <span className="set-lbl">{t("settings.sfx")}</span>
        <div className="vol-wrap">
          <input type="range" min="0" max="100" value={sfxVol}
            onChange={(e) => { const v = +e.target.value; setSfxVol(v); sfx.setSfxVolume(v / 100); }}
            onPointerUp={() => sfx.play("coin")}
            aria-label={t("settings.sfx")} />
          <span className="vol-pct">{sfxVol}%</span>
        </div>
      </div>
    ),
    station: () => (
      <div className="set-row station-row">
        <span className="set-lbl" id="station-label">{t("settings.station")}</span>
        <span className="set-desc" id="station-desc">{t("settings.station.desc")}</span>
        <div className="station-pick" role="group" aria-labelledby="station-label" aria-describedby="station-desc">
          {sfx.stations.map((id) => (
            <button key={id} aria-pressed={station === id} className={"btn " + (station === id ? "gold" : "secondary")}
              onClick={() => { setStation(sfx.setStation(id)); sfx.play("menu_select"); }}>
              {t(`radio.${id}`)}
            </button>
          ))}
        </div>
      </div>
    ),
    volume: () => (
      <div className="set-row">
        <span className="set-lbl">{t("settings.volume")}</span>
        <div className="vol-wrap">
          <button className="tool-pill" onClick={() => setMuted(sfx.toggleMuted())}
            aria-label={t("settings.muted")}><Icon name={muted ? "mute" : "sound"} /></button>
          <input type="range" min="0" max="100" value={muted ? 0 : vol}
            onChange={(e) => changeVol(+e.target.value)}
            aria-label={t("settings.volume")} />
          <span className="vol-pct">{muted ? t("settings.muted") : `${vol}%`}</span>
        </div>
      </div>
    ),
    speed: () => <SpeedControl/>,
    zoom: () => <ZoomControl/>,
    touchDrive: () => Game.driveControl() !== "keys" && (
      <div className="set-row">
        <span className="set-lbl" id="touch-drive-label">{t("settings.touchDrive")}</span>
        <div className="lang-toggle" role="group" aria-labelledby="touch-drive-label">
          {["stick", "point"].map((mode) => (
            <button type="button" key={mode} aria-pressed={touchDrive === mode}
              className={"btn " + (touchDrive === mode ? "gold" : "secondary")}
              onClick={() => { tuning.setTouchDrive(mode); setTouchDrive(mode); sfx.play("menu_select"); }}>
              {t(`settings.touchDrive.${mode}`)}
            </button>
          ))}
        </div>
      </div>
    ),
    poiNames: () => (
      <div className="set-row">
        <span className="set-lbl">{t("settings.poiNames")}</span>
        <div className="lang-toggle">
          <span className="set-desc">{t("settings.poiNames.desc")}</span>
          <button className={"btn " + (poi ? "gold" : "secondary")}
            onClick={() => { const v = !poi; setPoi(v); tuning.setPoiNames(v); sfx.play("menu_select"); }}>
            {poi ? t("select.yes") : t("select.no")}
          </button>
        </div>
      </div>
    ),
    resolution: () => (
      <div className="set-row">
        <span className="set-lbl">{t("settings.resolution")}</span>
        <div className="lang-toggle">
          <span className="set-desc">{t("settings.resolution.desc")}</span>
          {tuning.resolutionLevels.map((level) => (
            <button key={level} className={"btn " + (res === level ? "gold" : "secondary")}
              onClick={() => { tuning.setResolution(level); setRes(level); sfx.play("menu_select"); }}>
              {t(`settings.resolution.${level}`)}
            </button>
          ))}
        </div>
      </div>
    ),
    frameRate: () => (
      <div className="set-row">
        <span className="set-lbl">{t("settings.fps")}</span>
        <div className="lang-toggle">
          <span className="set-desc">{t("settings.fps.desc")}</span>
          {tuning.frameRateLevels.map((n) => (
            <button key={n} className={"btn " + (fps === n ? "gold" : "secondary")}
              onClick={() => { tuning.setFrameRate(n); setFps(n); sfx.play("menu_select"); }}>
              {n}
            </button>
          ))}
        </div>
      </div>
    ),
    removeAds: () => (
      <div className="set-row">
        <span className="set-lbl">{t("settings.removeAds")}</span>
        <div className="iap-wrap">
          {iap.owned ? (
            <span className="iap-owned">{t("settings.removeAds.owned")}</span>
          ) : iap.isNative ? (
            iap.available ? (
              <>
                <span className="set-desc">{t("settings.removeAds.desc")}</span>
                <button className="btn gold" onClick={() => iap.buy()}>
                  {t("settings.buy")}{iap.price ? ` · ${iap.price}` : ""}
                </button>
                <button className="btn secondary" onClick={() => iap.restore()}>
                  {t("settings.restore")}
                </button>
              </>
            ) : (
              // sideloaded APK / product not live yet: Play Billing only works
              // for installs that came through Google Play
              <span className="set-desc">{t("settings.removeAds.play")}</span>
            )
          ) : (
            <span className="set-desc">{t("settings.removeAds.web")}</span>
          )}
        </div>
      </div>
    ),
    supporters: () => (
      <div className="set-row">
        <span className="set-lbl">{t("settings.supporters")}</span>
        <button className="btn secondary" onClick={onSupporters}><Icon name="heart" size={14} /> {t("sup.title")}</button>
      </div>
    ),
    reset: () => (
      <div className="set-row">
        <span className="set-lbl">{t("settings.reset")}</span>
        {confirming ? (
          <div className="lang-toggle">
            <span className="set-desc">{t("settings.resetQ")}</span>
            <button className="btn" onClick={() => { Game.resetProgress(); setConfirming(false); }}>{t("select.yes")}</button>
            <button className="btn secondary" onClick={() => setConfirming(false)}>{t("select.no")}</button>
          </div>
        ) : (
          <button className="btn secondary" onClick={() => setConfirming(true)}>↺</button>
        )}
      </div>
    ),
    privacy: () => (
      <div className="set-row">
        <span className="set-lbl">{t("settings.privacy")}</span>
        {/* absolute URL so it also opens from the Android WebView build */}
        <a className="btn secondary" href="https://churchill.jcampos.dev/privacy/"
          target="_blank" rel="noopener noreferrer">{t("settings.privacy")}</a>
      </div>
    ),
  };
  // Supporters is only offered from the TITLE, never from a paused run: it opens
  // a page that has no way back to the game.
  const ctx = { fromTitle: !!onSupporters };
  const slot = (region) => <Slots screen={UI_SCREEN.SETTINGS} region={region} ctx={ctx} slots={SLOTS} />;

  return (
    <BookSheet className="settings-page">
      <div className="page-head">
        <button className="btn secondary" onClick={onBack}>{t("settings.back")}</button>
        <h1 className="title-main page-title">{t("settings.title")}</h1>
        <span className="settings-credits" style={{ margin: 0 }}>{t("settings.credits", { version })}</span>
      </div>

      <CategoryBar prefix="settings" label={t("settings.title")} active={tab} onChange={openTab}
        tabs={TABS.map((id) => ({ id, label: t(`settings.tab.${id}`) }))} />
      <div className="page-body scrolly" key={tab}>
        <div className="center-stack">
          <div key={tab} className="settings-rows" id="settings-panel" role="tabpanel" aria-labelledby={"settings-tab-" + tab}>
            {slot(tab)}
          </div>
        </div>
      </div>
    </BookSheet>
  );
}
