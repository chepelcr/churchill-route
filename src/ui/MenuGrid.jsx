// LAS TARJETAS DE UN MENÚ, PAREJAS: todas las filas llenan el mismo ancho y cada una se parte en columnas iguales —dos en
// mitades, tres en tercios— según `menuRows.js`. La retícula es de seis: una tarjeta de una fila de dos ocupa 3, una de
// tres ocupa 2. El alto también es uno solo (`styles.css → .modes`). Agregar una opción no pide tocar nada de esto.
import React from "react";
import { menuRows } from "./menuRows.js";

export default function MenuGrid({ items, render }) {
  const spans = menuRows(items.length).flatMap((n) => Array(n).fill(6 / n));
  return <div className="modes">{items.map((it, i) => render(it, i, { gridColumn: `span ${spans[i]}` }))}</div>;
}
