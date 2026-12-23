// LAS FILAS DE UN MENÚ (`src/ui/menuRows.js`): cuántas opciones van en cada una y a dónde llevan las flechas.
import { test } from "node:test";
import assert from "node:assert/strict";
import { menuRows, rowStep } from "../src/ui/menuRows.js";

test("de 2 a 12 opciones, tres por fila a lo sumo y las llenas arriba", () => {
  const want = { 2: [2], 3: [3], 4: [2, 2], 5: [3, 2], 6: [3, 3], 7: [3, 2, 2], 8: [3, 3, 2], 9: [3, 3, 3], 10: [3, 3, 2, 2], 11: [3, 3, 3, 2], 12: [3, 3, 3, 3] };
  for (const [n, rows] of Object.entries(want)) assert.deepEqual(menuRows(+n), rows, `${n} opciones`);
});
test("las flechas cambian de fila sin salirse, y toda fila se alcanza", () => {
  for (let n = 1; n <= 20; n++) {
    const rows = menuRows(n), rowOf = (i) => { let r = 0; while (i >= rows[r]) i -= rows[r++]; return r; };
    for (let i = 0; i < n; i++) for (const by of [-1, 1]) {
      const to = rowStep(rows, i, by), r = rowOf(i);
      assert.equal(rowOf(to), Math.min(rows.length - 1, Math.max(0, r + by)), `${n}: de ${i} a ${to}`);
    }
  }
  assert.equal(rowStep([3, 2], 2, 1), 4); assert.equal(rowStep([3, 2], 3, -1), 0);
});
