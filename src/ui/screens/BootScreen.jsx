import React, { useEffect, useRef, useState } from "react";
import { Game } from "../../game/index.js";
import EFFECTS from "../../assets/effects.json" with { type: "json" };
import { Application, Graphics } from "pixi.js";
import { useT } from "../../i18n/index.js";
import { sfx } from "../../game/audio.js";
import { UI_SCREEN } from "../../domain/vocabulary.generated.js";
import Slots from "../Slots.jsx";
import BrandTitle from "../BrandTitle.jsx";
import BootSea from "../BootSea.jsx";
import pacificLogo from "../../assets/branding/pacific-code-labs-reverse.webp?inline";
import churchillLogo from "../../assets/branding/churchill-boot.webp?inline";
import identity from "../../../brand/identity.json";

// Boot sequence (Hill-Climb style), shown on every launch:
//   phase 0 — Pacific Code Labs logo over a LIVE PIXI WATER backdrop (the same
//             gradient + drifting sine shimmer the in-game gulf uses)
//   phase 1 — La Ruta del Churchill title over a rising SEA (`BootSea.jsx`)
//   cover   — the sea climbs over the whole screen
//   ebb     — …and falls, with the next screen already behind it
// The sequence plays in full once the rotate prompt is cleared. LAS OLAS SIGUEN LA CARGA (`game/preload.js`): suben en lo de
// siempre y, si el faro, la feria o la villa todavía se están adelantando, esperan lo que falte hasta `preload.extraMaxS`.
const LOGO_MS = 2400;
const LOAD_MS = 2600;
const OUT_MS = 500;      // la salida sin olas (`boot-out`), con «reducir movimiento»
const EXTRA_MS = EFFECTS.view3d.preload.extraMaxS * 1000;
// LOS TRAMOS DEL MAR: hasta dónde llega (`BootSea.jsx → seaAt`), en cuánto, cómo. Si al terminar `rise` falta algo, `wait`
// sigue subiendo despacio lo que dure la espera; `cover` pasa de 1 para que las crestas también queden arriba
const LEGS = {
  start: ["hidden", 0], rise: [0.14, LOAD_MS, "cubic-bezier(0.2, 0.5, 0.5, 1)"], wait: [0.22, EXTRA_MS, "ease-out"],
  cover: [1.4, 800, "cubic-bezier(0.5, 0, 0.75, 0.6)"], ebb: ["hidden", 1000, "cubic-bezier(0.35, 0.2, 0.4, 1)", 120],
};
const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** `onCovered`: ya no se ve nada detrás, es hora de poner la pantalla que sigue; `onDone`: el mar bajó y esto se quita. */
export default function BootScreen({ hold, onCovered, onDone }) {
  const t = useT();
  const waterRef = useRef(null);
  const covered = useRef(onCovered);
  covered.current = onCovered;
  const [phase, setPhase] = useState(0); // 0 = logo, 1 = charge screen
  const [out, setOut] = useState(false); // la salida sin olas
  const [leg, setLeg] = useState("start"); // el tramo del mar (`LEGS`)

  useEffect(() => {
    // Download the title face during the studio phase without delaying boot.
    const face = getComputedStyle(document.documentElement).getPropertyValue("--font-display");
    document.fonts?.load(`400 1em ${face}`, identity.titleLines.join(" ")).catch(() => {});
  }, []);

  // Pixi water behind the whole boot sequence — same recipe as the game's
  // drawWaterAll: navy gradient (CSS) + sine shimmer polylines drifting.
  useEffect(() => {
    let app = null, destroyed = false;
    (async () => {
      try {
        const a = new Application();
        await a.init({
          canvas: waterRef.current, resizeTo: window, backgroundAlpha: 0,
          antialias: true, preference: "webgl",
        });
        if (destroyed) { a.destroy(true); return; }
        app = a;
        const g = new Graphics();
        a.stage.addChild(g);
        a.ticker.add(() => {
          const w = a.screen.width, h = a.screen.height;
          const tt = performance.now() * 0.0006;
          g.clear();
          for (let yy = 8; yy < h + 30; yy += 34) {
            g.moveTo(-12, yy);
            for (let xx = 0; xx < w + 24; xx += 24) {
              g.lineTo(xx, yy + Math.sin(tt + xx * 0.03 + yy * 0.03) * 4);
            }
            g.stroke({ width: 1.5, color: 0xffffff, alpha: 0.13 });
          }
        });
      } catch { /* no WebGL: the CSS gradient alone is fine */ }
    })();
    return () => { destroyed = true; try { app && app.destroy(true); } catch { /* torn down */ } };
  }, []);

  useEffect(() => {
    if (leg === "ebb") return;                    // ya se fue: el aviso de giro no la devuelve
    if (hold) { setLeg("start"); return; }
    if (phase === 0) {
      const tm = setTimeout(() => setPhase(1), LOGO_MS);
      return () => clearTimeout(tm);
    }
    let tm = 0, poll = 0;
    // un cuadro con el mar abajo, para que la subida sea una transición y no un salto
    const raf = requestAnimationFrame(() => setLeg("rise"));
    const finish = () => {
      // Con el mar arriba se monta la primera vista real. El descenso nunca
      // revela un mapa intermedio ni otra pantalla de carga del Faro.
      if (calm()) {
        void Promise.resolve(covered.current()).then(() => { setOut(true); tm = setTimeout(onDone, OUT_MS); });
        return;
      }
      setLeg("cover");
      tm = setTimeout(async () => {
        await covered.current();
        setLeg("ebb");
      }, LEGS.cover[1] + 40);
    };
    tm = setTimeout(() => {
      if (Game.preloadProgress() >= 1) return finish();
      setLeg("wait");
      const until = performance.now() + EXTRA_MS;
      poll = setInterval(() => {
        if (Game.preloadProgress() < 1 && performance.now() < until) return;
        clearInterval(poll);
        finish();
      }, 100);
    }, LOAD_MS);
    return () => { cancelAnimationFrame(raf); clearTimeout(tm); clearInterval(poll); };
  }, [hold, phase]);

  useEffect(() => {
    if (leg !== "ebb") return;
    const tm = setTimeout(onDone, LEGS.ebb[1] + LEGS.ebb[3] + 40);
    return () => clearTimeout(tm);
  }, [leg]);

  // A ferry pulls out of the muelle as the puerto loads: one short blast,
  // one long. Autoplay policy silently drops any sound before the first
  // gesture, so if the context has not unlocked yet we arm it for the next
  // tap/key — and only while THIS screen is up, so the horn can never honk
  // later out of context.
  useEffect(() => {
    if (phase !== 1 || hold) return;
    if (sfx.ready) { sfx.play("horn"); return; }
    let done = false;
    const onGesture = () => {
      if (done) return;
      done = true;
      // the audio module's own listener unlocks on this same gesture; let it
      // land first, then sound
      setTimeout(() => sfx.play("horn"), 60);
    };
    window.addEventListener("pointerdown", onGesture);
    window.addEventListener("touchend", onGesture);
    window.addEventListener("keydown", onGesture);
    return () => {
      done = true;
      window.removeEventListener("pointerdown", onGesture);
      window.removeEventListener("touchend", onGesture);
      window.removeEventListener("keydown", onGesture);
    };
  }, [phase, hold]);

  const [level, ms, easing, delay] = LEGS[leg];

  // NI EL AGUA DEL FONDO NI EL MAR SON SLOTS: son el marco de la secuencia y no hay ninguna decisión por pantalla en
  // ellos, la misma línea que la fila de herramientas de `title`. Lo que sí son bloques es lo que se muestra encima.
  const SLOTS = {
    logo: () => (
      <img className="boot-logo" src={pacificLogo} alt={identity.studio} />
    ),
    art: () => (
      <div className="boot-lockup">
        <img className="boot-emblem" src={churchillLogo} width="224" height="224" alt="" />
        <BrandTitle className="boot-title brand-title--plain" />
      </div>
    ),
    loading: () => <div className={"boot-loading" + (leg === "cover" ? " gone" : "")} role="status">{t("boot.loading")}</div>,
  };
  // El aviso de giro oculta las dos fases mientras espera una acción.
  const ebbing = leg === "ebb";      // detrás del mar ya está la pantalla que sigue
  const ctx = { showingLogo: !hold && phase === 0, showingLoad: !hold && phase === 1 && !ebbing };
  const slot = (region) => <Slots screen={UI_SCREEN.BOOT} region={region} ctx={ctx} slots={SLOTS} />;

  // No click-skip: the sequence always plays in full.
  return (
    <div className={"boot-screen" + (phase ? " load tide" : "") + (out ? " out" : "") + (ebbing ? " ebb" : "")}>
      <canvas ref={waterRef} className="boot-water" aria-hidden="true"></canvas>
      {slot("main")}
      {(ebbing || ctx.showingLoad) && (
        <BootSea level={level} ms={ms} easing={easing} delay={delay} />
      )}
    </div>
  );
}
