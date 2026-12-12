import { economy } from "../../game/economy.js";
import { band, dressForVilla } from "../../avatar/holiday.js";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { useT } from "../../i18n/index.js";
import { UI_SCREEN } from "../../domain/vocabulary.generated.js";
import { sfx } from "../../game/audio.js";
import { ONBOARDING_VERSION, freshAvatar } from "../../game/profile.js";
import { HEAD_ROWS, catalog, composeAvatar, cropSprite, normalizeAvatar, pieceColor } from "../../avatar/index.js";
import Icon from "../Icon.jsx";
import TurnRow from "../avatar/TurnRow.jsx";
import Slots from "../Slots.jsx";
import { AvatarStage, DIRECTIONS, Thumb, useMedia } from "../avatar/PixelAvatar.jsx";
import Avatar3D from "../avatar/Avatar3D.jsx";

// EL EDITOR DEL PERSONAJE — la lógica es la de Tsuru Account (vestido o arriba y
// abajo, un accesorio por zona, miniaturas con TUS colores) y la disposición es
// del juego, que es sólo horizontal: el personaje a la izquierda; a la derecha,
// arriba la barra de categorías y abajo las opciones de la elegida. La página no
// se desplaza nunca: si una categoría no cabe, se desplaza sólo su cuadrícula.

const CATEGORIES = ["body", "suits", "hair", "top", "bottom", "dress", "shoes", "bag", "accessories", "wheelchair"];

const crop = (sprite, headOnly) => {
  if (!headOnly) return cropSprite(sprite);
  const cells = sprite.cells.slice(0, HEAD_ROWS);
  return cropSprite({ ...sprite, cells, height: cells.length });
};
/** Una miniatura: sólo la capa de la pieza, sobre tu propia piel y tus colores (como Tsuru). */
const thumbOf = (profile, layers, { direction = "front", headOnly = false } = {}) =>
  crop(composeAvatar(profile, { layers, direction }), headOnly);

/**
 * Las cabezas de una fila (los peinados, el vello) con UN SOLO recorte, la unión de lo pintado: recortada cada una a
 * lo suyo, la de «calvo» salía más grande que las demás.
 */
const headsOf = (profiles, layers, pad = 1) => {
  const heads = profiles.map((p) => composeAvatar(p, { layers, direction: "front" }).cells.slice(0, HEAD_ROWS));
  let r0 = Infinity, r1 = -1, c0 = Infinity, c1 = -1;
  for (const cells of heads) cells.forEach((row, r) => row.forEach((hex, c) => {
    if (!hex) return;
    r0 = Math.min(r0, r); r1 = Math.max(r1, r); c0 = Math.min(c0, c); c1 = Math.max(c1, c);
  }));
  if (r1 < 0) return heads.map((cells) => cropSprite({ cells, width: cells[0].length, height: cells.length }));
  return heads.map((cells) => {
    const out = [];
    for (let r = r0 - pad; r <= r1 + pad; r++) {
      const row = [];
      for (let c = c0 - pad; c <= c1 + pad; c++) row.push(cells[r]?.[c] ?? null);
      out.push(row);
    }
    return { cells: out, width: out[0].length, height: out.length, anchorX: out[0].length / 2, anchorY: out.length };
  });
};

/** La pieza que se elige: con su color si ya era la misma, si no con el del catálogo. */
const piece = (slot, id, current) => {
  const entry = catalog.slots[slot].find((i) => i.id === id);
  if (entry?.tint === false) return { id };
  return { id, color: (current?.id === id && current.color) || entry?.color };
};
const groupOf = (id) => catalog.slots.accessory.find((a) => a.id === id)?.group;

export default function AvatarScreen({ firstTime = false, profile, onSave, onBack, onDone }) {
  const t = useT();
  const initial = useRef(profile).current;
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [value, setValue] = useState(initial);
  const [gear, setGear] = useState(economy.holiday.gear);
  const preview = useMemo(() => dressForVilla(value, gear), [value, gear]);
  const [category, setCategory] = useState("body");
  const [direction, setDirection] = useState("front");
  const [walking, setWalking] = useState(false);
  const [view3d, setView3d] = useState(false);
  const [focusAcc, setFocusAcc] = useState(null);
  // LAS PESTAÑAS SE DESPLAZAN cuando no caben (en un teléfono no caben las nueve): un borde que se
  // desvanece dice de qué lado hay más, y la elegida se trae a la vista.
  const tabsRef = useRef(null);
  const [more, setMore] = useState({ left: false, right: false });
  const measureTabs = () => {
    const el = tabsRef.current;
    if (!el) return;
    const left = el.scrollLeft > 2;
    const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 2;
    setMore((m) => (m.left === left && m.right === right ? m : { left, right }));
  };
  useEffect(() => {
    tabsRef.current?.querySelector(".avatar-tab.on")?.scrollIntoView?.({ block: "nearest", inline: "nearest", behavior: "smooth" });
    measureTabs();
  }, [category]);
  useEffect(() => {
    window.addEventListener("resize", measureTabs);
    return () => window.removeEventListener("resize", measureTabs);
  }, []);
  // LAS FLECHAS DE LA BARRA: en un escritorio nadie adivina que la barra se arrastra; cada flecha corre lo que se ve
  const scrollTabs = (dir) => {
    const el = tabsRef.current;
    if (!el) return;
    sfx.play("menu_move");
    el.scrollBy({ left: dir * Math.max(80, el.clientWidth * 0.7), behavior: "smooth" });
  };
  const set = (patch) => setValue((v) => normalizeAvatar({ ...v, ...patch }));
  // con alto de sobra (una computadora, una tableta) las miniaturas crecen; en un teléfono acostado no hay
  const roomy = useMedia("(min-height: 560px)");
  const art = (sprite) => <Thumb sprite={sprite} box={roomy ? 70 : 44} />;
  const label = (slot, id) => t(`avatar.item.${slot}.${id}`);

  const turn = (step) => {
    sfx.play("menu_move");
    setDirection((d) => DIRECTIONS[(DIRECTIONS.indexOf(d) + step + DIRECTIONS.length) % DIRECTIONS.length]);
  };
  const shuffle = () => { sfx.play("menu_select"); setValue(freshAvatar()); setFocusAcc(null); };
  const reset = () => { sfx.play("menu_move"); setValue(initial); setGear(economy.holiday.gear); setFocusAcc(null); };
  async function done() {
    if (saving) return;
    setSaving(true);
    setSaveError("");
    try {
      if (firstTime) await onSave({ avatar: value, onboarding: ONBOARDING_VERSION });
      else if (value !== initial) await onSave({ avatar: value });
      if (gear !== economy.holiday.gear) economy.saveGear(gear);
      sfx.play("perfect");
      onDone();
    } catch (error) {
      setSaveError(error.message === "profile.account.conflict" ? error.message : "profile.account.unavailable");
    } finally {
      setSaving(false);
    }
  }

  // Las miniaturas se rehacen con cada cambio: muestran el resultado con TU piel y TUS colores.
  const thumbs = useMemo(() => {
    const base = { ...value, accessories: [], bag: null };
    const noChair = { ...value.wheelchair, enabled: false };
    const headLayers = ["body", "face", "hair", "facial_hair"];
    return {
      facial: headsOf(catalog.slots.facial_hair.map((f) => ({ ...base, facial_hair: f.id })), headLayers),
      hair: headsOf(catalog.slots.hair.map((h) => ({ ...base, hair: { ...value.hair, style: h.id } })), headLayers),
      top: catalog.slots.top.map((p) => thumbOf({ ...base, dress: null, top: piece("top", p.id, value.top),
        bottom: value.bottom ?? piece("bottom", "jeans") }, ["top"])),
      bottom: catalog.slots.bottom.map((p) => thumbOf({ ...base, dress: null, top: value.top ?? piece("top", "tee"),
        bottom: piece("bottom", p.id, value.bottom), wheelchair: noChair }, ["bottom"])),
      dress: catalog.slots.dress.map((p) => thumbOf({ ...base, top: null, bottom: null,
        dress: piece("dress", p.id, value.dress), wheelchair: noChair }, ["dress"])),
      shoes: catalog.slots.shoes.map((p) => thumbOf({ ...value, shoes: piece("shoes", p.id, value.shoes), wheelchair: noChair }, ["shoes"])),
      bag: catalog.slots.bag.map((p) => thumbOf({ ...base, bag: piece("bag", p.id, value.bag), wheelchair: noChair }, ["bag"],
        { direction: p.id === "backpack" ? "back" : "front" })),
      accessory: catalog.slots.accessory.map((a) => thumbOf({ ...base,
        accessories: [value.accessories.find((x) => x.id === a.id) ?? piece("accessory", a.id)] }, ["accessories"])),
      chair: catalog.slots.wheelchair.map((w) => thumbOf({ ...base, wheelchair: { enabled: true, model: w.id, color: value.wheelchair.color } },
        ["wheelchair"], { direction: "right" })),
    };
  }, [value]);

  const tile = (key, checked, text, onSelect, art, multiple = false) => (
    <button key={key} type="button" role={multiple ? "checkbox" : "radio"} aria-checked={checked}
      aria-label={text} title={text} className={"avatar-tile" + (checked ? " on" : "")}
      onClick={() => { sfx.play("menu_move"); onSelect(); }}>{art}</button>
  );
  const none = (key, checked, text, onSelect) => tile(key, checked, text, onSelect,
    <span className="avatar-none" aria-hidden="true">∅</span>);
  const swatches = (key, colors, current, onPick) => (
    <div key={key} className="avatar-swatches" role="radiogroup" aria-label={t("avatar.color")}>
      {colors.map((hex, i) => (
        <button key={hex} type="button" role="radio" aria-checked={current === hex}
          aria-label={t("avatar.colorN", { n: i + 1 })} title={t("avatar.colorN", { n: i + 1 })}
          className={"avatar-swatch" + (current === hex ? " on" : "")} style={{ background: hex }}
          onClick={() => { sfx.play("menu_move"); onPick(hex); }} />
      ))}
    </div>
  );
  const heading = (key, text, chosen) => (
    <div key={key} className="avatar-group">{text}{chosen ? <span className="avatar-chosen"> · {chosen}</span> : null}</div>
  );
  const slider = (name) => {
    const { min, max } = catalog.proportions[name];
    return (
      <label key={name} className="avatar-slider">
        <span className="avatar-group">{t(`avatar.${name}`)} · <span className="avatar-chosen">{t(`avatar.${name}.${value[name]}`)}</span></span>
        <input type="range" min={min} max={max} step="1" value={value[name]}
          onChange={(e) => set({ [name]: Number(e.target.value) })} aria-label={t(`avatar.${name}`)} />
      </label>
    );
  };

  const cols = (key, left, right, wide = false) => (
    <div key={key} className={"avatar-cols" + (wide ? " wide-left" : "")}><div className="avatar-col">{left}</div><div className="avatar-col">{right}</div></div>
  );
  const tiles = (key, children) => <div key={key} className="avatar-tiles" role="radiogroup">{children}</div>;
  const accIds = value.accessories.map((a) => a.id);
  const toggleAccessory = (id) => {
    if (groupOf(id) === "head") setGear(prev => ({ ...prev, hat: null }));
    if (accIds.includes(id)) {
      set({ accessories: value.accessories.filter((a) => a.id !== id) });
      if (focusAcc === id) setFocusAcc(null);
      return;
    }
    const kept = value.accessories.filter((a) => groupOf(a.id) !== groupOf(id));
    if (kept.length >= catalog.limits.accessories) return;
    set({ accessories: [...kept, piece("accessory", id)] });
    setFocusAcc(id);
  };
  const focused = value.accessories.find((a) => a.id === focusAcc
    && catalog.slots.accessory.find((i) => i.id === a.id)?.tint !== false);

  const PANELS = {
    // DOS COLUMNAS, SIN DESPLAZARSE: la piel y el vello a la izquierda, la altura y la complexión a la derecha
    body: () => [cols("body.cols", [
      heading("skin.h", t("avatar.skin")),
      swatches("skin", catalog.skin_tones, value.skin, (skin) => set({ skin })),
      heading("facial.h", t("avatar.facial"), label("facial_hair", value.facial_hair)),
      tiles("body.tiles", catalog.slots.facial_hair.map((f, i) => tile(f.id, value.facial_hair === f.id, label("facial_hair", f.id),
        () => set({ facial_hair: f.id }), art(thumbs.facial[i])))),
    ], [slider("height"), slider("weight")])],
    // los peinados a la izquierda y sus colores a la derecha
    hair: () => [cols("hair.cols", [
      heading("hair.h", t("avatar.hairStyle"), label("hair", value.hair.style)),
      tiles("hair.tiles", catalog.slots.hair.map((h, i) => tile(h.id, value.hair.style === h.id, label("hair", h.id),
        () => set({ hair: { ...value.hair, style: h.id } }), art(thumbs.hair[i])))),
    ], [
      heading("hairc.h", t("avatar.hairColor")),
      swatches("hairc", catalog.hair_colors, value.hair.color, (color) => set({ hair: { ...value.hair, color } })),
    ], true)],
    top: () => [
      heading("top.h", t("avatar.tab.top"), !value.dress && value.top ? label("top", value.top.id) : null),
      tiles("top.tiles", catalog.slots.top.map((p, i) => tile(p.id, !value.dress && value.top?.id === p.id, label("top", p.id),
        () => set({ dress: null, top: piece("top", p.id, value.top), bottom: value.bottom ?? piece("bottom", "jeans") }),
        art(thumbs.top[i])))),
      !value.dress && value.top ? swatches("topc", catalog.swatches, pieceColor("top", value.top),
        (color) => set({ top: { ...value.top, color } })) : <p key="topn" className="avatar-note">{t("avatar.dressNote")}</p>,
    ],
    bottom: () => [
      heading("bottom.h", t("avatar.tab.bottom"), !value.dress && value.bottom ? label("bottom", value.bottom.id) : null),
      tiles("bottom.tiles", catalog.slots.bottom.map((p, i) => tile(p.id, !value.dress && value.bottom?.id === p.id, label("bottom", p.id),
        () => set({ dress: null, bottom: piece("bottom", p.id, value.bottom), top: value.top ?? piece("top", "tee") }),
        art(thumbs.bottom[i])))),
      !value.dress && value.bottom ? swatches("bottomc", catalog.swatches, pieceColor("bottom", value.bottom),
        (color) => set({ bottom: { ...value.bottom, color } })) : <p key="bottomn" className="avatar-note">{t("avatar.dressNote")}</p>,
    ],
    dress: () => [
      heading("dress.h", t("avatar.tab.dress"), value.dress ? label("dress", value.dress.id) : t("avatar.noDress")),
      tiles("dress.tiles", [
        none("none", !value.dress, t("avatar.noDress"),
          () => set({ dress: null, top: value.top ?? piece("top", "tee"), bottom: value.bottom ?? piece("bottom", "jeans") })),
        ...catalog.slots.dress.map((p, i) => tile(p.id, value.dress?.id === p.id, label("dress", p.id),
          () => set({ dress: piece("dress", p.id, value.dress), top: null, bottom: null }), art(thumbs.dress[i]))),
      ]),
      value.dress ? swatches("dressc", catalog.swatches, pieceColor("dress", value.dress),
        (color) => set({ dress: { ...value.dress, color } })) : null,
    ],
    shoes: () => [
      heading("shoes.h", t("avatar.tab.shoes"), label("shoes", value.shoes.id)),
      tiles("shoes.tiles", catalog.slots.shoes.map((p, i) => tile(p.id, value.shoes.id === p.id, label("shoes", p.id),
        () => set({ shoes: piece("shoes", p.id, value.shoes) }), art(thumbs.shoes[i])))),
      swatches("shoesc", catalog.swatches, pieceColor("shoes", value.shoes), (color) => set({ shoes: { ...value.shoes, color } })),
    ],
    bag: () => [
      heading("bag.h", t("avatar.tab.bag"), value.bag ? label("bag", value.bag.id) : t("avatar.noBag")),
      tiles("bag.tiles", [
        none("none", !value.bag, t("avatar.noBag"), () => set({ bag: null })),
        ...catalog.slots.bag.map((p, i) => tile(p.id, value.bag?.id === p.id, label("bag", p.id),
          () => set({ bag: piece("bag", p.id, value.bag) }), art(thumbs.bag[i]))),
      ]),
      value.bag ? swatches("bagc", catalog.swatches, pieceColor("bag", value.bag), (color) => set({ bag: { ...value.bag, color } })) : null,
    ],
    suits: () => [
      heading("suits.h", t("avatar.tab.suits")),
      <div className="holiday-choices" key="suit">
        <button type="button" className="btn secondary" aria-pressed={!gear.suit}
          onClick={() => setGear({})}>{t("holiday.plain")}</button>
        <button type="button" className="btn gold" disabled={!economy.hasHoliday("uniform")}
          aria-pressed={!!gear.suit} onClick={() => setGear({ ...band })}>{t("holiday.uniform")}</button>
      </div>,
      heading("suits.help", t(economy.hasHoliday("uniform") ? "holiday.edit" : "holiday.locked")),
      gear.drum && <p className="holiday-hint" key="suit.hands">{t("holiday.hands")}</p>,
    ],
    accessories: () => [
      heading("season.h", t("holiday.tab")),
      <p className="holiday-hint" key="season.hands">{t("holiday.hands")}</p>,
      <div className="holiday-choices" key="season">
        {["bandHat", "drum", "santa", "cane"].map(id => {
          const head = id === "santa" || id === "bandHat";
          const isOn = head ? gear.hat === id : !!gear[id];
          return <button key={id} className={"btn " + (isOn ? "gold" : "secondary")}
            disabled={!economy.hasHoliday(id)} aria-pressed={isOn}
            onClick={() => setGear(head ? { ...gear, hat: isOn ? null : id }
              : { ...gear, drum: false, cane: false, [id]: !isOn })}>{t("holiday." + id)}</button>;
        })}
      </div>,
      heading("acc.h", t("avatar.accessoryLimit", { n: catalog.limits.accessories })),
      <div key="acc" className="avatar-tiles" role="group">
        {catalog.slots.accessory.map((a, i) => tile(a.id, accIds.includes(a.id), label("accessory", a.id),
          () => toggleAccessory(a.id), art(thumbs.accessory[i]), true))}
      </div>,
      focused ? heading("accc.h", t("avatar.color"), label("accessory", focused.id)) : null,
      focused ? swatches("accc", catalog.swatches, pieceColor("accessory", focused),
        (color) => set({ accessories: value.accessories.map((a) => (a.id === focused.id ? { ...a, color } : a)) })) : null,
    ],
    wheelchair: () => [
      heading("chair.h", t("avatar.wheelchair"),
        value.wheelchair.enabled ? label("wheelchair", value.wheelchair.model) : t("avatar.noChair")),
      tiles("wheelchair.tiles", [
        none("none", !value.wheelchair.enabled, t("avatar.noChair"), () => set({ wheelchair: { ...value.wheelchair, enabled: false } })),
        ...catalog.slots.wheelchair.map((w, i) => tile(w.id, value.wheelchair.enabled && value.wheelchair.model === w.id,
          label("wheelchair", w.id), () => set({ wheelchair: { ...value.wheelchair, enabled: true, model: w.id } }),
          art(thumbs.chair[i]))),
      ]),
      value.wheelchair.enabled ? swatches("chairc", catalog.wheelchair_colors, value.wheelchair.color,
        (color) => set({ wheelchair: { ...value.wheelchair, color } })) : null,
    ],
  };

  const SLOTS = {
    // «VER EN 3D»: el mismo personaje en vóxeles, el que camina por el parque; Three.js llega al pedirlo
    stage: () => (view3d
      ? <div className="avatar-stage avatar-editor-stage"><Avatar3D profile={preview} walking={walking} direction={direction} label={t("avatar.title")} /></div>
      : <AvatarStage profile={preview} direction={direction} motion={walking ? "walk" : "idle"} maxScale={8}
        label={t("avatar.title")} className="avatar-editor-stage" />),
    turn: () => (
      <div className="avatar-stage-tools">
        <TurnRow t={t} onTurn={turn} view3d={view3d} onToggle3d={() => { sfx.play("menu_move"); setView3d((v) => !v); }} />
        {/* abajo lo que cambia al personaje o lo pone a andar: el dado en otro color, porque es otra clase de acción */}
        <div className="avatar-tool-row">
          <button className={"tool-pill" + (walking ? " on" : "")} aria-pressed={walking}
            onClick={() => { sfx.play("menu_move"); setWalking((w) => !w); }}
            aria-label={t("avatar.walk")} title={t("avatar.walk")}><Icon name="steps" /></button>
          <button className="tool-pill tool-action" onClick={shuffle} aria-label={t("avatar.random")} title={t("avatar.random")}><Icon name="dice" /></button>
        </div>
      </div>
    ),
    // la barra de categorías y, si no caben, una flecha a cada lado (apagada del lado donde ya no hay más)
    tabs: () => (
      <div className={"avatar-tabs-bar" + (more.left || more.right ? " scrolls" : "")}>
        <button type="button" className="tool-pill tab-arrow" disabled={!more.left} onClick={() => scrollTabs(-1)}
          aria-label={t("avatar.tabsPrev")} title={t("avatar.tabsPrev")}><Icon name="prev" /></button>
        <div className="avatar-tabs" role="tablist" aria-label={t("avatar.title")} ref={tabsRef} onScroll={measureTabs}
          data-more-left={more.left || undefined} data-more-right={more.right || undefined}>
          {CATEGORIES.map((id) => (
            <button key={id} type="button" role="tab" id={`avatar-tab-${id}`} aria-selected={category === id}
              aria-controls="avatar-panel" className={"avatar-tab" + (category === id ? " on" : "")}
              onClick={() => { sfx.play("menu_move"); setCategory(id); }}>{t(`avatar.tab.${id}`)}</button>
          ))}
        </div>
        <button type="button" className="tool-pill tab-arrow" disabled={!more.right} onClick={() => scrollTabs(1)}
          aria-label={t("avatar.tabsNext")} title={t("avatar.tabsNext")}><Icon name="next" /></button>
      </div>
    ),
    options: () => (
      <div className="avatar-panel" id="avatar-panel" role="tabpanel" aria-labelledby={`avatar-tab-${category}`} key={category}>
        {PANELS[category]()}
      </div>
    ),
    reset: () => (
      <button className="btn secondary" onClick={reset}><Icon name="reset" size={14} /> {t("avatar.reset")}</button>
    ),
    done: () => <button className="btn gold" disabled={saving} onClick={done}>{t("avatar.done")}</button>,
  };
  const ctx = { firstTime, always: true };
  const slot = (region) => <Slots screen={UI_SCREEN.AVATAR} region={region} ctx={ctx} slots={SLOTS} />;

  return (
    <div className="page-card avatar-page">
      <div className="page-head">
        <button className="btn secondary" disabled={saving} onClick={() => { sfx.play("menu_move"); onBack(); }}>{t("settings.back")}</button>
        <h1 className="title-main page-title">{t("avatar.title")}</h1>
        <span className="page-head-spacer" aria-hidden="true"></span>
      </div>
      {/* el personaje en una ficha de pie que ocupa todo el alto, con sus botones abajo; a la derecha las opciones
          y, al pie de ellas, restablecer y listo: así la ficha no pierde el alto del pie de página */}
      <div className="avatar-editor">
        <div className="avatar-left">{slot("left")}</div>
        <div className="avatar-right">
          {slot("right")}
          <div className="avatar-foot">
            {saveError && <p className="profile-note warn" role="alert">{t(saveError)}</p>}
            {saving && <p className="profile-note" role="status">{t("profile.account.wait")}</p>}
            {slot("actions")}
          </div>
        </div>
      </div>
    </div>
  );
}
