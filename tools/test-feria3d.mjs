// LA FERIA EN 3D Y LO QUE LA ACOMPAÑA, sin navegador: el show del DJ, la flecha del penal, el choque de los juegos y el
// volumen por distancia. `node --test tools/test-feria3d.mjs`
import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { djBeams, ledCells } from "../src/render/djShow.js";
import { attractionContact } from "../src/game/attractionContact.js";
import { arrowCells } from "../src/game/pullArrowCells.js";

const json = (f) => JSON.parse(readFileSync(new URL(`../${f}`, import.meta.url), "utf8"));
const feria = json("src/render/c2d/feriaAssets.json"), V = feria.dj.view3d, football = json("src/content/football.json"), dj = json("src/assets/audio.json").voices.dj;

test("cada haz del DJ sale del puente, y las cabezas móviles caen en el público", () => {
  for (const t of [0, 3.7, 21, 60]) {
    const beams = djBeams(V, 20.8, t);
    assert.equal(beams.length, V.show.lasers.count + V.show.wash.count);
    for (const b of beams) {
      assert.ok(b.o[2] > V.deckM + 4 && b.o[2] <= V.trussM + 0.5, `sale a ${b.o[2]} m`);
      assert.ok([...b.o, ...b.end].every(Number.isFinite));
      if (b.kind === "wash") assert.ok(b.end[2] < 0.5 && b.end[1] > V.deckK[3] * 20.8, "la cabeza alumbra el piso, delante de la tarima");
    }
  }
});
test("la pantalla de LED queda adentro de su marco", () => {
  for (const whole of [false, true]) for (const [x0, y0, x1, y1] of ledCells(V.screen, 4.2, whole)) assert.ok(x0 >= 0 && y0 >= 0 && x1 <= 1.0001 && y1 <= 1.0001 && x1 > x0);
});
test("la flecha del penal: punta en escalones, contorno cerrado y simétrica", () => {
  const A = football.penalties.pull.arrow, rows = 24, cells = arrowCells(A, rows), ink = new Map(cells.map(([r, i, tone]) => [`${r},${i}`, tone]));
  const w = (r) => cells.filter((c) => c[0] === r && c[2] >= 0).length;
  assert.equal(w(rows - 1), 1); assert.equal(w(rows - 2), 3); assert.equal(Math.max(...cells.map((c) => w(c[0]))), A.headCells);
  for (const [r, i, tone] of cells) {
    assert.ok(ink.has(`${r},${-i}`), "es simétrica");
    if (tone >= 0) for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) assert.ok(ink.has(`${r + a},${i + b}`), "todo borde lleva contorno");
  }
});
test("la pista y la tarima chocan con su rectángulo; un juego redondo, con el disco de su cerca", () => {
  const rink = { kind: "chocones", r: 100, x: 0, y: 0, ang: 0 };
  const hits = [[90, 0], [0, 90]].map(([x, y]) => !!attractionContact(rink, { x, y }, 0, 3.125));
  assert.equal(hits.filter(Boolean).length, 1, "larga de un lado y angosta del otro");
  const ride = { kind: "tagada", r: 24, x: 0, y: 0, ang: 0 };
  assert.ok(attractionContact(ride, { x: 10, y: 0 }, 0, 3.125)); assert.equal(attractionContact(ride, { x: 40, y: 0 }, 2, 3.125), null);
});
test("el DJ: fuente conocida, y una transmisión lleva su dirección por HTTPS", () => {
  assert.ok(["set", "stream"].includes(dj.source));
  assert.ok(dj.nearM > 0 && dj.reachM > dj.nearM * 3 && dj.filter.nearHz > dj.filter.farHz);
  if (dj.source === "stream") assert.match(dj.streamUrl, /^https:\/\//);
});
test("toda la feria se levanta: cada juego del mundo tiene su forma", () => {
  for (const A of json("content/world/attractions.json").attractions) assert.ok(feria[A.kind].view3d?.form, `${A.kind} sigue plano`);
});
test("los bombillos bajo el techo de sombra y las torres miran a la cancha", () => {
  const S = json("src/assets/world-props.json").stadiums3d.estadio;
  assert.ok(S.sides.north.bulbs.strength > 0);
  for (const T of Object.values(S.towers)) if (T && typeof T === "object") { assert.notEqual(T.aim, "cross"); if (T.tiltDeg != null) assert.ok(T.tiltDeg > 10 && T.tiltDeg < 45); }
});

test("ningún poste alumbra la feria: cada luz es de una guirnalda, de la baranda o de un juego", () => {
  const F = json("src/assets/materials.json").feria.lighting;
  for (const k of ["food", "chocones", "rail"]) for (const f of ["radiusM", "intensity", "ink"]) assert.ok(F[k][f], `${k}.${f}`);
  for (const k of ["areaIntensity", "pileIntensity"]) assert.equal(F[k], undefined);
  for (const [kind, A] of Object.entries(feria)) {
    if (kind[0] === "$" || !A.view3d || kind === "dj") continue;
    assert.ok(A.view3d.lamps?.length, `${kind} no alumbra`);
    for (const p of A.view3d.lamps) assert.ok(p.radiusM > 0 && p.intensity > 0 && (p.zM > 0 || p.at) && p.inks.length && (p.n || p.grid || p.at || p.upright), kind);
  }
});
test("la baranda se para en el tablado y el rótulo lleva su nombre bien arriba", () => {
  const D = json("src/assets/materials.json").feria.deck;
  assert.ok(D.rail3d.insetM > 0, "adentro del canto");
  assert.ok(D.riseM > 1 && D.sign.postHeightM - D.sign.boardM > 7, "por debajo pasa la gente y el carro");
  assert.ok(D.sign.capM > 0 && D.sign.clearM > 0);
});
