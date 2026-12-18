import React, { useState, useCallback } from "react";
import { sfx } from "../game/audio.js";

const BULBS = ["#ffce55", "#ef4053", "#fffbea", "#00c5ae"];

// Adorno de los menús: la guirnalda de focos a lo largo del borde de arriba. No se toca; los botones conservan
// todo su espacio táctil, también en orientación horizontal. En la portada va otro (`TitleFrame`).
export default function HolidayTrim({ boot, title }) {
  if (title) return <TitleFrame />;
  return <svg className={"holiday-trim"+(boot?" holiday-boot":"")} aria-hidden="true" width="100%">
    <defs>
      <pattern id="navidad-luces" width="184" height="40" patternUnits="userSpaceOnUse">
        <path d="M-2 0 Q92 31 186 0" fill="none" stroke="#093d32" strokeWidth="6"/>
        <path d="M-2 0 Q92 28 186 0" fill="none" stroke="#238151" strokeWidth="5" strokeDasharray="5 3"/>
        {[15,40,66,92,118,144,169].map((x,i)=>{
          const y=5+12*Math.sin(x*Math.PI/184);
          return <g key={x} transform={`translate(${x},${y})`}>
            <path d="M0 -5V2" stroke="#124635" strokeWidth="2.2"/>
            <ellipse className="holiday-bulb" style={{animationDelay:(-i*.58)+"s"}} cy="4" rx="3.3" ry="4.4"
              fill={BULBS[i%4]} stroke="#9d602e" strokeWidth=".65"/>
          </g>;
        })}
        <path d="M82 29l5-12-9-5 1-9 13 7 13-7 1 9-9 5 5 12-10-6z" fill="#bc203a" stroke="#862336"/>
        <path d="M80 6l11 6-11 1m24-7-11 6 11 1" fill="#ff5150"/>
        <circle cx="92" cy="13" r="4" fill="#ffca56"/>
      </pattern>
    </defs>
    <rect width="100%" height="100%" fill="url(#navidad-luces)"/>
  </svg>;
}

// LA PORTADA NAVIDEÑA: el adorno enmarca la pantalla por los costados y por abajo, no por arriba, donde estorbaba la
// barra. Dos guirnaldas de pino bajan por los costados con focos que se encienden en cadena, de cada una cuelgan
// esferas que se mecen, y abajo corre otra guirnalda con regalos en las esquinas. Se puede jugar con él: una esfera
// tocada se columpia y suena, un regalo tocado salta y suelta chispas. Sólo las esferas y los regalos reciben el dedo,
// y viven en los márgenes: los botones del menú conservan todo su espacio.
function TitleFrame() {
  return <div className="holiday-frame" aria-hidden="true">
    <SideGarland side="left" />
    <SideGarland side="right" />
    <BottomGarland />
    <Gifts side="left" />
    <Gifts side="right" />
  </div>;
}

// El cordón de un costado, en un lienzo de 40 x 400 que se estira a la altura de la pantalla: cuatro curvas que
// zigzaguean suave. Los focos van SOBRE él, en puntos de esas mismas curvas (en % de la caja, que es lo que se estira).
const ROPE = [[[8, 0], [34, 40], [34, 60], [10, 100]], [[10, 100], [-14, 140], [-6, 160], [22, 200]],
  [[22, 200], [50, 240], [38, 260], [12, 300]], [[12, 300], [-14, 340], [-2, 360], [20, 400]]];
const ROPE_D = "M8 0 C34 40 34 60 10 100 S-6 160 22 200 S38 260 12 300 S-2 360 20 400";
const bez = ([a, b, c, d], t) => [0, 1].map(k => (1 - t) ** 3 * a[k] + 3 * (1 - t) ** 2 * t * b[k] + 3 * (1 - t) * t * t * c[k] + t ** 3 * d[k]);
const SIDE_BULBS = ROPE.flatMap(seg => [0.22, 0.5, 0.78].map(t => bez(seg, t)));
// la guirnalda de abajo: una cuadrática que se repite cada 100 de 400, con su valle a 7 sobre el borde
const BOTTOM_BULBS = Array.from({ length: 16 }, (_, i) => {
  const x = 12 + i * 25, f = (x % 100) / 100;
  return [x, 18 - 28 * f * (1 - f)];
});

// Un costado: el cordón de pino, sus focos en cadena y las esferas colgando a distintos largos.
function SideGarland({ side }) {
  return <div className={"holiday-side holiday-" + side}>
    <svg className="holiday-rope" viewBox="0 0 40 400" preserveAspectRatio="none">
      <path d={ROPE_D} fill="none" className="holiday-pine" strokeWidth="9" vectorEffect="non-scaling-stroke" />
      <path d={ROPE_D} fill="none" className="holiday-needles" strokeWidth="6" strokeDasharray="3 3" vectorEffect="non-scaling-stroke" />
    </svg>
    {SIDE_BULBS.map(([x, y], i) => <span key={i} className="holiday-chase" style={{
      top: (y / 4) + "%", left: (x / 0.4) + "%", background: BULBS[i % 4], animationDelay: (i * 0.165) + "s" }} />)}
    {[0, 1, 2].map(i => <Bauble key={i} index={i} side={side} />)}
  </div>;
}

// Una esfera colgando de su cinta: se mece sola y, tocada, se columpia y suena como una campanita.
function Bauble({ index, side }) {
  const [rung, setRung] = useState(0);
  const ring = useCallback(() => {
    sfx.strikeBell();
    setRung(n => n + 1);
  }, []);
  const length = [18, 34, 26][index], top = [16, 41, 66][index];
  return <button type="button" tabIndex={-1} className={"holiday-bauble holiday-bauble-" + index}
    key={rung} data-rung={rung ? "" : undefined} onPointerDown={ring}
    style={{ top: top + "%", "--string": length + "px", "--sway": (index % 2 ? -1 : 1) * (side === "left" ? 1 : -1) }}>
    <i className="holiday-string" />
    <i className="holiday-ball" style={{ background: `radial-gradient(circle at 35% 30%, #fff8 0 14%, transparent 15%), ${BULBS[(index + (side === "left" ? 1 : 3)) % 4]}` }} />
  </button>;
}

// Abajo, de esquina a esquina: la misma guirnalda echada, con sus focos (como piezas aparte, para que no se estiren
// en una pantalla ancha).
function BottomGarland() {
  return <div className="holiday-bottom">
    <svg viewBox="0 0 400 24" preserveAspectRatio="none">
      <path d="M0 18 Q50 4 100 18 T200 18 T300 18 T400 18" fill="none" className="holiday-pine" strokeWidth="8"
        vectorEffect="non-scaling-stroke" />
      <path d="M0 18 Q50 4 100 18 T200 18 T300 18 T400 18" fill="none" className="holiday-needles" strokeWidth="5"
        strokeDasharray="3 3" vectorEffect="non-scaling-stroke" />
    </svg>
    {BOTTOM_BULBS.map(([x, y], i) => <span key={i} className="holiday-chase holiday-run" style={{
      left: (x / 4) + "%", top: ((y + 4) / 24 * 100) + "%", background: BULBS[i % 4], animationDelay: (i * 0.16) + "s" }} />)}
  </div>;
}

// Los regalos de cada esquina de abajo: tocados saltan, se les abre la tapa y sueltan chispas.
function Gifts({ side }) {
  const [hop, setHop] = useState({});
  const boxes = side === "left"
    ? [["#c8323f", "#ffce55", 34, 30], ["#1f7a5a", "#fffbea", 26, 38], ["#e9b949", "#c8323f", 22, 24]]
    : [["#2b6f9e", "#ffce55", 24, 26], ["#c8323f", "#00c5ae", 32, 34], ["#1f7a5a", "#ef4053", 22, 30]];
  return <div className={"holiday-gifts holiday-" + side}>
    {boxes.map(([paper, ribbon, w, h], i) => <button type="button" tabIndex={-1} key={i + ":" + (hop[i] || 0)}
      className="holiday-gift" data-hop={hop[i] ? "" : undefined}
      onPointerDown={() => { sfx.play("coin"); setHop(s => ({ ...s, [i]: (s[i] || 0) + 1 })); }}
      style={{ width: w, height: h, background: paper, "--ribbon": ribbon }}>
      <i className="holiday-lid" />
      {[0, 1, 2, 3].map(k => <i key={k} className="holiday-spark" style={{ "--k": k }} />)}
    </button>)}
  </div>;
}
