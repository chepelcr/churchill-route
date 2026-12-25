// EL MAR DE LA PANTALLA DE CARGA: las olas SON la barra. Suben con la carga y, al terminar, cubren la pantalla
// entera y bajan mostrando el menú. A qué altura va cada tramo lo dice `BootScreen.jsx`.
//
// Todo lo que se mueve aquí es un `transform` de CSS: corre aunque el hilo esté ocupado armando el mundo.
import React from "react";

// Una franja: `n` olas a todo lo ancho, dibujadas dos veces para que al correrse media franja empalme consigo misma.
// Medidas en unidades del dibujo (1000 de ancho); el alto es el de `.boot-wave svg`.
const crest = (n, y, amp) => {
  const w = 1000 / n; let d = `M0 ${y}`;
  for (let i = 0; i < n * 2; i++) d += ` q${w / 4} ${-amp} ${w / 2} 0 t${w / 2} 0`;
  return d;
};
// de atrás hacia adelante
const WAVES = [
  { id: "far", n: 3, y: 22, amp: 24 },
  { id: "mid", n: 2, y: 24, amp: 28 },
  { id: "near", n: 3, y: 24, amp: 22 },
  { id: "front", n: 2, y: 26, amp: 30 },
];

function Wave({ id, n, y, amp }) {
  const line = crest(n, y, amp);
  return (
    <div className={`boot-wave boot-wave--${id}`}>
      <svg viewBox="0 0 2000 48" preserveAspectRatio="none" aria-hidden="true">
        <path className="boot-wave__water" d={`${line} V49 H0 Z`} />
        <path className="boot-wave__foam" d={line} vectorEffect="non-scaling-stroke" />
      </svg>
    </div>
  );
}

/** A qué altura queda el mar: 0 es el mínimo que deja leer el texto de abajo (`--sea-min`), 1 la pantalla entera. */
const seaAt = (level) => (level === "hidden" ? "115%" : `calc(${(1 - level).toFixed(3)} * (100% - var(--sea-min, 206px)))`);

/** `level`: ver `seaAt` (más de 1 cubre con todo y crestas); `ms`, `easing`, `delay`: en cuánto y cómo llega. */
export default function BootSea({ level, ms, easing = "linear", delay = 0 }) {
  return (
    <div className="boot-sea" aria-hidden="true" style={{ transform: `translateY(${seaAt(level)})`, transition: `transform ${ms}ms ${easing} ${delay}ms` }}>
      {WAVES.map((w) => <Wave key={w.id} {...w} />)}
    </div>
  );
}
