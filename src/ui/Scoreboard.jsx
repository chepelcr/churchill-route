import React from "react";
import { useT } from "../i18n/index.js";

// EL MARCADOR: los dos equipos con su color, el resultado, el minuto y la fase; en la tanda, un punto por penal.
// Lo usan el HUD con el partido que se juega cerca (`game/matches.js → scoreboard`) y la pantalla de los penales.
const CLOCK = new Set(["first", "second", "extra1", "extra2"]);

function Marks({ kicks, slots }) {
  return <span className="score-marks">{Array.from({ length: Math.max(slots, kicks.length) }, (_, i) =>
    <i key={i} data-hit={kicks[i] === undefined ? undefined : kicks[i] ? "1" : "0"} />)}</span>;
}

export default function Scoreboard({ board, slots = 5 }) {
  const t = useT();
  if (!board) return null;
  const side = (team, i) => (
    <div className={"score-side" + (board.cheer === i || board.winner === i ? " up" : "")}>
      <span className="score-kit" style={{ background: team.color }} />
      <b title={team.name}>{team.abbr}</b>
      {team.pens && <Marks kicks={team.pens} slots={slots} />}
    </div>
  );
  const pens = board.home.pens && board.away.pens, hits = (team) => team.pens.filter(Boolean).length;
  return (
    <div className="scoreboard" role="group" aria-label={t("match.label")}>
      {side(board.home, 0)}
      <div className="score-mid">
        <strong>{board.home.score}<em>–</em>{board.away.score}</strong>
        <small>{CLOCK.has(board.phase) ? `${board.minute}′ · ${t("match." + board.phase)}` : t("match." + board.phase)}
          {pens && !board.only ? ` ${hits(board.home)}–${hits(board.away)}` : ""}</small>
      </div>
      {side(board.away, 1)}
    </div>
  );
}
