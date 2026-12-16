import React from "react";

// Adorno sin interacción. Los lazos quedan en el margen y los botones
// conservan todo su espacio táctil, también en orientación horizontal.
export default function HolidayTrim({boot}) {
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
              fill={["#ffce55","#ef4053","#fffbea","#00c5ae"][i%4]} stroke="#9d602e" strokeWidth=".65"/>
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
