import React, { useEffect, useMemo, useRef, useState } from "react";
import FOOTBALL from "../../content/football.json";
import { kitColor } from "../../avatar/index.js";
import { UI_SCREEN } from "../../domain/vocabulary.generated.js";
import { sfx } from "../../game/audio.js";
import { economy } from "../../game/economy.js";
import { groundById, teamById } from "../../game/matches.js";
import { Game } from "../../game/index.js";
import { aimSide, charge, dive, prize, pull, release, stepShootout } from "../../game/penalties.js";
import { leaveShootout, restartShootout, setShootoutTeams } from "../../game/shootout.js";
import { pickSling, slingDown, slingToScreen } from "../../render/cameras/index.js";
import { isPenaltyStage, settlePenaltyStage } from "../../game/penaltyStage.js";
import { currentPlayer } from "../../game/profile.js";
import { useT } from "../../i18n/index.js";
import CoinIcon from "../CoinIcon.jsx";
import Scoreboard from "../Scoreboard.jsx";
import { kitSprite } from "../SportKit.jsx";
import Slots from "../Slots.jsx";
import { PixelCells } from "../avatar/PixelAvatar.jsx";

// LOS PENALES DEL LITO PÉREZ, en el estadio de verdad (`game/shootout.js`): al entrar, el vehículo se estaciona solo, te
// bajás y corrés al punto mientras baja la cámara y la gente del partido se acomoda. Ya abajo se elige el equipo
// —cualquiera, juegue hoy o no— y se tira y se ataja por turnos. Puntarenas es local: si elegís otro, el rival es
// Puntarenas; con Puntarenas, el que esté jugando ahí, o el que querás. Se tira con una resortera: se jala hacia atrás y se
// En el nivel de Historia no se elige: se juega por Puntarenas contra el que esté ahí, y se gana la tanda para superarlo.
// suelta, y la flecha pintada en el césped (`three/pullArrow.js`) dice cómo: pasada la raya es inestable; se ataja tocando el lado, y las manos buscan la bola solas. En teclado, flechas y espacio. El reloj del mundo queda en pausa (`App.jsx`).
const { teams, home, penalties: P } = FOOTBALL;
const SOUND = { whistle: "whistle", kick: "kick", save: "crowd_ooh", out: "crowd_ooh" };

function Stage({ shoot, onScore, onOver }) {
  const t = useT();
  const pad = useRef(null);
  const [view, setView] = useState({ phase: "aim", turn: 0, outcome: null, settled: false });
  useEffect(() => {
    let raf = 0, last = 0, seen = "";
    const g = shoot.g, keys = new Set(), el = pad.current;
    // atajando se ve el arco desde atrás: la derecha de la pantalla es la izquierda del que tira
    const right = () => (g.turn === 1 ? -1 : 1), aiming = () => g.phase === "aim" && shoot.settled;
    let from = null;
    const down = (e) => {
      if (aiming()) { el.setPointerCapture?.(e.pointerId); from = [e.pointerId, e.clientX, e.clientY]; g.charging = false; g.power = 0; return; }
      // atajando, media pantalla es un lado y media el otro
      const r = el.getBoundingClientRect();
      dive(g, right() * (e.clientX - r.left < r.width / 2 ? -1 : 1));
    };
    const move = (e) => {
      if (from?.[0] !== e.pointerId) return;
      // lo que corre el dedo, llevado al piso desde los pies: la flecha le sigue el paso toque donde toque
      const foot = slingToScreen(shoot, 0, 0), r = el.getBoundingClientRect(); if (!foot) return;
      const p = pickSling(shoot, foot[0] + (e.clientX - from[1]) / r.width * 2, foot[1] - (e.clientY - from[2]) / r.height * 2);
      if (!p) { pull(g, 0, 0); return; }
      // jalar derecho para abajo es tirar al centro, esté donde esté la cámara
      const c = Math.cos(shoot.down) / P.pull.radiusM, s = Math.sin(shoot.down) / P.pull.radiusM;
      pull(g, p.side * c - p.back * s, p.side * s + p.back * c);
    };
    const up = (e) => { if (from?.[0] === e.pointerId) { from = null; release(g); } };
    const drop = () => { from = null; g.charging = false; g.power = 0; };
    const key = (e) => {
      const k = e.key === " " ? "Space" : e.key;
      if (!/^(Arrow|Space)/.test(k) || (k === "Space" && e.target.closest?.("button"))) return;
      e.preventDefault();
      if (e.type === "keyup") { keys.delete(k); if (k === "Space") release(g); return; }
      if (e.repeat) return;
      keys.add(k);
      if (k === "Space" && aiming()) charge(g);
      if (g.turn === 1) {
        const s = right() * ((k === "ArrowRight") - (k === "ArrowLeft"));
        if (s) dive(g, s);
      }
    };
    el.addEventListener("pointerdown", down); el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up); el.addEventListener("pointercancel", drop);
    window.addEventListener("keydown", key); window.addEventListener("keyup", key);
    const frame = (now) => {
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
      last = now;
      if (aiming()) {
        const x = keys.has("ArrowRight") - keys.has("ArrowLeft");
        if (x) aimSide(g, g.aim.x + x * dt * 4);
      }
      // nadie tira hasta que cada quien esté en su lugar
      if (!shoot.leaving && (shoot.settled || !["aim", "ready"].includes(g.phase))) stepShootout(g, dt);
      for (const e of g.events.splice(0)) {
        sfx.play(e.type === "over" ? (e.winner === 0 ? "crowd_goal" : "whistle") : e.type === "goal" ? (e.turn === 0 ? "crowd_goal" : "crowd_ooh") : SOUND[e.type]);
        if (["goal", "save", "out"].includes(e.type)) onScore(g.kicks.map((k) => [...k]));
        if (e.type === "over") onOver({ winner: g.winner, coins: prize(g) }, g);
      }
      if (aiming()) shoot.down = slingDown(shoot);
      el.dataset.pulling = aiming() && g.power > 0;
      const dove = g.turn === 1 && g.keeper.dive ? right() * Math.sign(g.keeper.dive.x) : 0;
      const now_ = `${g.phase}|${g.turn}|${g.outcome}|${shoot.settled}|${dove}`;
      if (now_ !== seen) { seen = now_; setView({ phase: g.phase, turn: g.turn, outcome: g.outcome, settled: shoot.settled, dove }); }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => { cancelAnimationFrame(raf); window.removeEventListener("keydown", key); window.removeEventListener("keyup", key); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const aiming = view.phase === "aim" && view.settled;
  const shout = view.phase === "result" && t("penalties." + view.outcome);
  const help = aiming ? "penalties.aim" : view.turn === 1 && ["ready", "run", "fly"].includes(view.phase) && !view.dove ? "penalties.dive" : null;
  return <>
    <div ref={pad} className="penalty-pad" data-phase={view.phase} data-turn={view.turn} data-settled={view.settled} role="img" aria-label={t("penalties.canvas")} />
    {view.turn === 1 && view.settled && ["ready", "run", "fly"].includes(view.phase) && [-1, 1].map((s) => <span key={s} className="penalty-side" data-side={s}
      data-live={view.phase !== "ready"} data-on={view.dove === s} aria-hidden="true"><svg viewBox="0 0 8 8" shapeRendering="crispEdges"><path d="M4 0h1v1h1v1h1v1h1v2h-1v1h-1v1h-1v1h-1v-2h-4v-4h4z" /></svg></span>)}
    {shout && <div className="penalty-shout" role="status" data-good={(view.outcome === "goal") === (view.turn === 0)}>{shout}</div>}
    {help && <p className="penalty-help" data-low="true">{t(help)}</p>}
  </>;
}

export default function PenaltiesScreen({ onDone }) {
  const t = useT();
  const story = isPenaltyStage(Game.state.stage), field = story ? Game.state.stage.venue : P.fields[0];
  const playing = groundById(field)?.match?.teams[1];
  const [mine, setMine] = useState(home), [foe, setFoe] = useState(playing || teams[1].id);
  const [round, setRound] = useState(0), [kicks, setKicks] = useState([[], []]), [over, setOver] = useState(null);
  // `arriving`: el vehículo se estaciona y todos se acomodan; `ready`: la cámara ya está abajo; `leaving`: de vuelta
  const [stage, setStage] = useState("arriving"), shoot = useRef(null);
  const rival = mine === home ? foe : home;
  const others = useMemo(() => teams.filter((x) => x.id !== home), []);
  useEffect(() => {
    let gone = false, raf = 0;
    const done = () => { if (!gone) onDone(); };
    const watch = () => {
      const s = Game.state.shootout;
      if (!s) { done(); return; }
      if (s.stage === "play") setStage((now) => (now === "arriving" ? "ready" : now));
      raf = requestAnimationFrame(watch);
    };
    Game.enterShootout(field, currentPlayer().avatar).then((s) => {
      if (gone) return;
      if (!s) { setStage("failed"); return; }
      shoot.current = s; watch();
    }).catch((e) => { console.error("[penales]", e); if (!gone) setStage("failed"); });
    return () => { gone = true; cancelAnimationFrame(raf); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const leave = () => {
    if (!shoot.current) { onDone(); return; }
    setStage("leaving"); leaveShootout();
  };
  const choose = (team, other) => { sfx.play("menu_move"); setMine(team); setFoe(other); };
  const begin = () => {
    sfx.play("menu_select"); setKicks([[], []]); setOver(null); setRound((n) => n + 1);
    setShootoutTeams(shoot.current, mine, rival); restartShootout(shoot.current);
  };
  useEffect(() => { if (story && stage === "ready" && round === 0) begin(); }, [stage]); // eslint-disable-line react-hooks/exhaustive-deps
  // en el nivel no hay panel: se ve cómo quedó, la cámara sube y salen los resultados, ganado o perdido
  useEffect(() => { if (story && over) { const id = setTimeout(leave, P.stageEndS * 1000); return () => clearTimeout(id); } }, [over]); // eslint-disable-line react-hooks/exhaustive-deps
  const picking = round === 0 && !story, team = (id, i) => ({ ...teamById[id], color: kitColor(teamById[id].kit), score: kicks[i].filter(Boolean).length, pens: kicks[i] });
  const ctx = {
    picking,
    finished: !!over,
  };
  useEffect(() => {
    const key = (e) => { if (e.key === "Escape") leave(); };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const SLOTS = {
    teams: () => <>
      <h2 className="penalty-title">{t("penalties.pick")}</h2>
      <div className="team-grid" role="radiogroup" aria-label={t("penalties.pick")}>
        {teams.map((x) => <button type="button" key={x.id} role="radio" aria-checked={mine === x.id} data-team={x.id}
          className={"team-tile" + (mine === x.id ? " on" : "")} onClick={() => choose(x.id, foe)}>
          <PixelCells sprite={kitSprite("shirt", x.kit)} scale={2} /><b>{x.name}</b>
        </button>)}
      </div>
    </>,
    rival: () => <p className="penalty-versus">{t("penalties.versus")} <b>{teamById[rival].name}</b>
      {mine === home && <button type="button" className="btn secondary" onClick={() => choose(mine, others[(others.findIndex((x) => x.id === foe) + 1) % others.length].id)}>{t("penalties.other")}</button>}
    </p>,
    result: () => <>
      <h2 className="penalty-title">{over.winner === 0 ? t("penalties.won") : t("penalties.lost", { team: teamById[rival].name })}</h2>
      {over.coins > 0 && <p className="penalty-versus"><CoinIcon size={18} /> <b>+{over.coins}</b></p>}
    </>,
    start: () => <button type="button" className="btn gold" onClick={begin}>{t("penalties.start")}</button>,
    again: () => <button type="button" className="btn gold" onClick={begin}>{t("penalties.again")}</button>,
    leave: () => <button type="button" className="btn secondary" onClick={leave}>{t("penalties.leave")}</button>,
  };
  const slot = (region) => <Slots screen={UI_SCREEN.PENALTIES} region={region} ctx={ctx} slots={SLOTS} />;
  const down = stage === "ready";
  return (
    <div className="penalties" data-stage={stage}>
      {down && round > 0 && <>
        <Stage key={round} shoot={shoot.current} onScore={setKicks} onOver={(r, g) => { if (r.coins) economy.addCoins(r.coins, "penalties"); settlePenaltyStage(g, rival, r.coins); setOver(r); }} />
        <Scoreboard board={{ home: team(mine, 0), away: team(rival, 1), phase: over ? "over" : "shootout", winner: over?.winner, cheer: null, only: true }} slots={P.kicks} />
      </>}
      {stage === "failed" && <p className="penalty-help" role="alert">{t("penalties.nogl")}</p>}
      {down && !(story && over) && (picking || over)
        ? <div className="overlay penalty-overlay"><div className="panel penalty-panel">{slot("main")}<div className="btn-row">{slot("actions")}</div></div></div>
        : stage !== "leaving" && !over && <button type="button" className="btn secondary penalty-leave" onClick={leave}>{t("penalties.leave")}</button>}
    </div>
  );
}
