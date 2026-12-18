import React, { useEffect, useRef, useState } from "react";
import { sfx } from "../game/audio.js";
import { useT } from "../i18n/index.js";
import Icon from "./Icon.jsx";

export default function CategoryBar({ prefix, label, tabs, active, onChange }) {
  const t = useT();
  const ref = useRef(null);
  const [more, setMore] = useState({});
  const measure = () => {
    const el = ref.current;
    if (!el) return;
    const left = el.scrollLeft > 2;
    const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 2;
    setMore(m => m.left === left && m.right === right ? m : { left, right });
  };
  useEffect(() => {
    const observer = new ResizeObserver(measure);
    observer.observe(ref.current);
    for (const tab of ref.current.children) observer.observe(tab);
    return () => observer.disconnect();
  }, [tabs.length]);
  useEffect(() => {
    ref.current.querySelector(".on")?.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "smooth" });
  }, [active, !!(more.left || more.right)]);
  const arrow = (dir, enabled, title) => (
    <button type="button" className="tool-pill tab-arrow" disabled={!enabled} aria-label={title} title={title}
      onClick={() => {
        sfx.play("menu_move");
        ref.current.scrollBy({ left: dir * ref.current.clientWidth * 0.7, behavior: "smooth" });
      }}><Icon name={dir < 0 ? "prev" : "next"} /></button>
  );
  return (
    <div className={"avatar-tabs-bar" + (more.left || more.right ? " scrolls" : "")}>
      {arrow(-1, more.left, t("avatar.tabsPrev"))}
      <div className="avatar-tabs" role="tablist" aria-label={label} ref={ref} onScroll={measure}
        data-more-left={more.left || undefined} data-more-right={more.right || undefined}>
        {tabs.map(({ id, label }) => (
          <button key={id} type="button" role="tab" id={prefix + "-tab-" + id} aria-selected={active === id}
            aria-controls={prefix + "-panel"} className={"avatar-tab" + (active === id ? " on" : "")}
            onClick={() => { sfx.play("menu_move"); onChange(id); }}>{label}</button>
        ))}
      </div>
      {arrow(1, more.right, t("avatar.tabsNext"))}
    </div>
  );
}
