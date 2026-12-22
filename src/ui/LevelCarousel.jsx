import React, { useEffect, useRef } from "react";
import { sfx } from "../game/audio.js";

// EL SELECTOR DE NIVELES, uno solo para los dos juegos: la ruta (`screens/StageSelect.jsx`) y el tren
// (`screens/RailwayMode.jsx`). Aquí va el marco —la tarjeta, las flechas, el teclado y el control—; lo que la tarjeta
// dice de un nivel lo pone cada pantalla.
export default function LevelCarousel({ count, cur, onMove, onPlay, onBack, locked, done, art, head, children, footer }) {
  // los manejadores se montan una vez y leen siempre lo último
  const live = useRef({});
  live.current = { count, cur, onMove, onPlay, onBack };
  const move = (d) => {
    const { count, cur, onMove } = live.current, n = Math.max(0, Math.min(count - 1, cur + d));
    if (n !== cur) { sfx.play("menu_move"); onMove(n); }
  };

  useEffect(() => {
    const onKey = (e) => {
      switch (e.key) {
        case "ArrowLeft": e.preventDefault(); move(-1); break;
        case "ArrowRight": e.preventDefault(); move(1); break;
        case "Enter": case " ": e.preventDefault(); live.current.onPlay(); break;
        case "Escape": case "Backspace": e.preventDefault(); live.current.onBack(); break;
        default: break;
      }
    };
    window.addEventListener("keydown", onKey);

    let raf, prev = {}, last = 0;
    const poll = () => {
      const p = Array.from(navigator.getGamepads ? navigator.getGamepads() : []).find(Boolean);
      if (p) {
        const now = performance.now();
        const pressed = (i) => !!(p.buttons[i] && p.buttons[i].pressed);
        const ax = p.axes[0] || 0;
        const d = { l: pressed(14) || ax < -0.5, r: pressed(15) || ax > 0.5 };
        for (const k in d) {
          if (d[k] && (!prev[k] || now - last > 240)) { move(k === "l" ? -1 : 1); last = now; }
          prev[k] = d[k];
        }
        const a = pressed(0), b = pressed(1);
        if (a && !prev.a) live.current.onPlay();
        if (b && !prev.b) live.current.onBack();
        prev.a = a; prev.b = b;
      }
      raf = requestAnimationFrame(poll);
    };
    raf = requestAnimationFrame(poll);
    return () => { window.removeEventListener("keydown", onKey); cancelAnimationFrame(raf); };
  }, []);

  return (
    <div className="stage-select-wrap">
      <div className="stage-layout">
        <div className="stage-carousel">
          <button className="carousel-arrow" onClick={() => move(-1)} disabled={cur === 0} aria-label="Anterior">‹</button>
          <div className={"stage-hero glass-card" + (locked ? " locked" : "") + (done ? " done" : "")}>
            {art}
            <div className="hero-body">
              <div className="hero-top">{head}</div>
              {children}
            </div>
          </div>
          <button className="carousel-arrow" onClick={() => move(1)} disabled={cur === count - 1} aria-label="Siguiente">›</button>
        </div>
      </div>
      {footer}
    </div>
  );
}

/** Los puntos de abajo, uno por nivel. `levels`: `{ id, label, cleared, locked }`. */
export function LevelDots({ levels, cur, onMove }) {
  return (
    <div className="stage-dots">
      {levels.map((l, i) => (
        <button key={l.id} className={"dot" + (i === cur ? " on" : "") + (l.cleared ? " cleared" : "") + (l.locked ? " locked" : "")}
          onClick={() => { if (i !== cur) { sfx.play("menu_move"); onMove(i); } }} aria-label={l.label}></button>
      ))}
    </div>
  );
}
