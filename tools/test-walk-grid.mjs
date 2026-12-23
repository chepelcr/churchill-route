// POR DÓNDE SE CAMINA (`src/game/walkGrid.js`): el camino existe si hay por dónde, no se mete en nada y no corta esquinas.
import test from "node:test";
import assert from "node:assert/strict";
import { cellAt, makeGrid, nearestCell, route } from "../src/game/walkGrid.js";

const box = { x0: 0, y0: 0, cols: 40, rows: 30, cell: 1 };
const wall = (x, y) => !(x > 18 && x < 21 && y > 4) && x > 1 && y > 1 && x < 39 && y < 29;
test("rodea la pared por el único paso, sin pisarla", () => {
  const G = makeGrid(box, wall), path = route(G, cellAt(G, 5.5, 20.5), cellAt(G, 34.5, 20.5), { clearCells: 1, edgeCost: 1 });
  assert.ok(path && path.length > 2);
  for (let i = 0; i + 1 < path.length; i++) for (let k = 0; k <= 1; k += 0.02) assert.ok(wall(path[i][0] + (path[i + 1][0] - path[i][0]) * k, path[i][1] + (path[i + 1][1] - path[i][1]) * k), "pisa la pared");
  assert.deepEqual(path[0], [5.5, 20.5]); assert.deepEqual(path.at(-1), [34.5, 20.5]);
});
test("si está encerrado, no hay camino; y la celda libre más cercana se encuentra", () => {
  const G = makeGrid(box, (x, y) => wall(x, y) && !(x > 18 && x < 21));
  assert.equal(route(G, cellAt(G, 5.5, 20.5), cellAt(G, 34.5, 20.5)), null);
  const c = nearestCell(G, 19.5, 15.5); assert.ok(c >= 0 && G.clear[c] > 0); assert.equal(nearestCell(G, -50, -50), -1);
});
test("lo que cuesta más se rodea si se puede", () => {
  const G = makeGrid(box, () => true); G.cost = new Float32Array(1200); for (let y = 8; y < 22; y++) for (let x = 15; x < 25; x++) G.cost[y * 40 + x] = 20;
  const path = route(G, cellAt(G, 5.5, 15.5), cellAt(G, 34.5, 15.5));
  assert.ok(path.every(([x, y]) => !(x > 15 && x < 25 && y > 8 && y < 22)));
});
