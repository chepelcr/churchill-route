// LO QUE ESTÁ PARADO EN EL TABLADO DE LA FERIA: que choque todo lo que se ve, que nada estorbe un paso y que a un poste se le dé la
// vuelta. Sin navegador, con el mundo de verdad: node --test tools/test-feria-posts.mjs
import "./lib/viteish.mjs";
import test from "node:test";
import assert from "node:assert/strict";
const { WORLD2D: W } = await import("../src/world2d/index.js"), { default: FERIA } = await import("../src/render/c2d/feriaAssets.json"), { default: MATERIALS } = await import("../src/assets/materials.json");
const { signGate, speakersOf, standing, standingNear, standsIn, stepAround, strandsOf } = await import("../src/domain/feriaPosts.js");
const { FACING_OFFSET, attractionContact, contactR } = await import("../src/game/attractionContact.js"), { GATE, gatesOf, queueMarks } = await import("../src/game/feriaGates.js");
const { insideRing } = await import("../src/domain/feriaDeck.js"), { cellAt, makeGrid, nearestCell, route } = await import("../src/game/walkGrid.js");
const F = W.FERIA[0], RIDES = W.ATTRACTIONS, ppm = W.PX_PER_M, { hypot, cos, sin, PI } = Math, BODY = 0.4;
const solids = standing(F, RIDES), at = (o) => `(${((o.x - F.cx) / ppm).toFixed(1)}, ${((o.y - F.cy) / ppm).toFixed(1)})`;
const frame = (A) => { const t = (A.ang || 0) + FACING_OFFSET[FERIA[A.kind].facing || "+x"]; return ([u, v]) => ({ x: A.x + (u * cos(t) - v * sin(t)) * ppm, y: A.y + (u * sin(t) + v * cos(t)) * ppm }); };
const onDeck = (x, y) => F.polys.some((r) => insideRing(x, y, r));

test("todo poste de guirnalda, pata del rótulo y torre de parlantes estorba donde se ve", () => {
  const has = (p, r) => assert.ok(solids.some((o) => hypot(o.x - p.x, o.y - p.y) < 0.31 * ppm && o.r >= r * ppm), `sin choque en ${at(p)}`);
  for (const st of strandsOf(F, RIDES)) for (const p of [st.a, st.b]) has(p, MATERIALS.feria.lighting.postM / 2);
  const g = signGate(F); for (const e of [-1, 1]) has({ x: g.x + cos(g.ang) * e * g.w / 2, y: g.y + sin(g.ang) * e * g.w / 2 }, MATERIALS.feria.deck.sign.postM / 2);
  const B = FERIA.dj.view3d.speakers, corners = speakersOf(F).filter((b) => b.corner); assert.equal(corners.length, 4, "una torre en cada esquina");
  for (const b of corners) { has(b, Math.max(B.midM[0], B.subM[0]) / 2); assert.ok(onDeck(b.x, b.y), `la torre ${at(b)} está fuera del tablado`); }
  assert.ok(solids.length >= 50);
});

const COASTER = RIDES.find((a) => a.kind === "iriria"), CV = FERIA.iriria.view3d, legM = (loop) => CV.coaster.postM * (loop ? 1.5 : 1);
test("las patas de la montaña rusa que caen en el tablado chocan: las de adentro con la cerca, las demás con lo suyo", async () => {
  const { BASE_M, trackPosts } = await import("../src/domain/isle.js"), V = CV, to = frame(COASTER), inside = (u, v) => { const Y = V.gates.yardM; let k = false; for (let i = 0, j = Y.length - 1; i < Y.length; j = i++) if ((Y[i][1] > v) !== (Y[j][1] > v) && u < (Y[j][0] - Y[i][0]) * (v - Y[i][1]) / (Y[j][1] - Y[i][1]) + Y[i][0]) k = !k; return k; };
  // (la que baja en un poste de la baranda está en la orilla, donde ya no se pasa)
  const feet = trackPosts(V).flatMap(({ feet, loop }) => feet.filter((f) => !f[3]).map(([u, v]) => [u, v, legM(loop) * BASE_M.wideK / 2])).filter((f) => { const p = to(f); return onDeck(p.x, p.y) && !inside(f[0], f[1]); });
  const near = (a, b) => hypot(a[0] - b[0], a[1] - b[1]) < 0.05;
  for (const f of feet) assert.ok(V.coaster.deckFeet.some((q) => near(f, q) && Math.abs(q[2] - f[2]) < 0.02), `falta en coaster.deckFeet: [${f.map((x) => x.toFixed(2)).join(", ")}]`);
  assert.equal(V.coaster.deckFeet.length, feet.length, "coaster.deckFeet trae una pata que ya no está");
});

test("ninguna pata de la montaña rusa atraviesa los mecates: la que sale del tablado baja en un poste de la baranda", async () => {
  const { trackPosts } = await import("../src/domain/isle.js"), { railRuns } = await import("../src/render/c2d/feriaDeck.js"), { rail3d: K } = MATERIALS.feria.deck, to = frame(COASTER), runs = railRuns(F); let on = 0;
  for (const q of CV.coaster.railPosts) { const p = to(q); assert.ok(runs.flat().some(([x, y]) => hypot(x - p.x, y - p.y) < 0.05 * ppm), `no hay un poste de la baranda en ${at(p)}`); }
  for (const { top, feet, loop } of trackPosts(CV)) for (const f of feet) {
    if (f[3]) on++;
    const a = to(f), b = to(top), d = [b.x - a.x, b.y - a.y];
    for (const r of runs) for (let i = 1; i < r.length; i++) {
      const p = r[i - 1], q = r[i], e = [q[0] - p[0], q[1] - p[1]], den = d[0] * e[1] - d[1] * e[0]; if (Math.abs(den) < 1e-9) continue;
      const k = ((p[0] - a.x) * e[1] - (p[1] - a.y) * e[0]) / den, m = ((p[0] - a.x) * d[1] - (p[1] - a.y) * d[0]) / den; if (k < -0.001 || k > 1 || m < 0 || m > 1) continue;
      const z = f[2] + (top[2] - f[2]) * k, away = Math.min(m, 1 - m) * hypot(...e) / ppm;
      assert.ok(z > K.heightM + legM(loop) / 2 || away < K.postM, `una pata cruza los mecates en ${at({ x: a.x + d[0] * k, y: a.y + d[1] * k })}, a ${z.toFixed(2)} m del piso`);
    }
  }
  assert.equal(on, CV.coaster.railPosts.length, "coaster.railPosts trae un poste donde ya no baja ninguna");
});

test("cada caja colgada cuelga de un poste que existe", () => {
  // los de las guirnaldas y los de la pista de los chocones (`c2d/feriaRides.js → rink`)
  const posts = strandsOf(F, RIDES).flatMap((st) => [st.a, st.b]), A = RIDES.find((a) => a.kind === "chocones"), V = FERIA.chocones.view3d, r = contactR(A) / ppm, c = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => [u * V.halfK[0] * r * 0.985, v * V.halfK[1] * r * 0.985]), to = frame(A);
  for (let k = 0; k < 4; k++) { const [p, q] = [c[k], c[(k + 1) % 4]], n = V.posts[k % 2]; for (let i = 0; i < n; i++) posts.push(to([p[0] + (q[0] - p[0]) * i / n, p[1] + (q[1] - p[1]) * i / n])); }
  for (const b of speakersOf(F)) if (!b.corner) assert.ok(posts.some((p) => hypot(p.x - b.x, p.y - b.y) < 0.2 * ppm), `la caja de ${at(b)} cuelga del aire`);
});

// lo que pinta un juego a la altura del cuerpo, en su marco: las cajas que arrancan por debajo del pecho
function drawn(kind) {
  const A = RIDES.find((a) => a.kind === kind), V = FERIA[kind].view3d, rM = contactR(A) / ppm, out = [], box = (x, y, z0, z1, w, d, _, ang = 0) => { if (z0 > 1.3 || z1 < 0.25) return; const c = cos(ang), s = sin(ang); for (const e of [-1, 1]) for (const g of [-1, 1]) out.push([x + c * e * w / 2 - s * g * d / 2, y + s * e * w / 2 + c * g * d / 2]); };
  const R = { C: [0, 0, 1e9], shadow: true, at: (_, f) => f(), box, soft: box, obox() {}, line() {}, glowLine() {}, poly() {}, glowPoly() {}, dot() {}, glow() {}, ball() {}, circle: () => [], faces: () => false, panel() {}, text() {} };
  return { A, V, rM, R, out };
}
test("los puestos y las gradas de la tarima chocan enteros, también en las esquinas", async () => {
  const { FERIA_FORMS } = await import("../src/render/c2d/feriaRigs.js");
  for (const kind of ["terror", "argollas", "tombola", "dj"]) {
    const { A, V, rM, R, out } = drawn(kind), to = frame(A), [ou, ov] = (V.originK || [0, 0]).map((k) => k * rM);
    FERIA_FORMS[V.form](R, { rM, t: 0, ph: 0, V, A, night: 0, crew: null, band: null, part: "still" }); assert.ok(out.length > 3, `${kind}: no pintó nada`);
    for (const [u, v] of out) { const p = to([u + ou, v + ov]); assert.ok(attractionContact(A, p, 0.25 * ppm, ppm), `${kind}: se atraviesa la esquina (${u.toFixed(1)}, ${v.toFixed(1)})`); }
    // y por fuera se puede arrimar uno: a metro y medio de lo que se ve ya no choca
    const far = Math.max(...out.map(([, v]) => v)) + 1.5; if (kind !== "dj") assert.ok(!attractionContact(A, to([ou, ov + far]), 0.5 * ppm, ppm), `${kind}: choca con el aire de enfrente`);
  }
});

test("ningún poste ni parlante estorba una puerta, una fila ni la cerca de un juego", () => {
  const Q = FERIA.$rides.queue;
  for (const A of RIDES) {
    const V = FERIA[A.kind].view3d, to = frame(A); if (!V?.gates) continue;
    const { in: g, out } = gatesOf(V), rink = A.kind === "chocones";
    for (const o of solids) if (!rink) assert.ok(!attractionContact(A, o, 0, ppm), `${A.id}: adentro de su cerca hay un poste en ${at(o)}`);
    for (const d of V.gates.trail ? [g] : [g, out]) for (let m = 0.3; m < 3; m += 0.3) for (const w of [-GATE.wM / 2 + BODY, 0, GATE.wM / 2 - BODY]) {
      const p = to([d.p[0] + d.n[0] * m - d.n[1] * w, d.p[1] + d.n[1] * m + d.n[0] * w]); assert.ok(!standsIn(F, RIDES, p.x, p.y, BODY * ppm), `${A.id}: un poste tapa una puerta en ${at(p)}`);
    }
    if (!onDeck(to(g.p).x, to(g.p).y)) continue;
    const marks = queueMarks(V, 10, (m) => { const p = to(m); return onDeck(p.x, p.y) && !standsIn(F, RIDES, p.x, p.y, BODY * ppm) && !RIDES.some((B) => attractionContact(B, p, BODY * ppm, ppm)); });
    assert.ok(marks.length >= 6, `${A.id}: en su fila no caben seis (${marks.length})`); assert.ok(Q.gapM > 0.9);
  }
});

test("desde la entrada se llega caminando a la puerta de cada juego y a cada torre de parlantes", () => {
  const cell = ppm, free = (x, y) => onDeck(x, y) && !standsIn(F, RIDES, x, y, 0.8 * cell) && !RIDES.some((A) => attractionContact(A, { x, y }, 0.52 * ppm, ppm));
  const G = makeGrid({ x0: F.x0, y0: F.y0, cols: Math.ceil((F.x1 - F.x0) / cell), rows: Math.ceil((F.y1 - F.y0) / cell), cell }, free), from = nearestCell(G, F.entrance.x, F.entrance.y + 4 * ppm, 1, 12); assert.ok(from >= 0);
  const reach = (p, name) => { const to = nearestCell(G, p.x, p.y, 1, 4), path = to >= 0 && route(G, from, to, { clearCells: 2, edgeCost: 1.6 }); assert.ok(path, `no se llega a ${name}`); for (const [x, y] of path) assert.ok(!standsIn(F, RIDES, x, y, 0.5 * ppm)); };
  for (const A of RIDES) { const V = FERIA[A.kind].view3d, g = V?.gates && gatesOf(V).in, p = g && frame(A)([g.p[0] + g.n[0] * 1.6, g.p[1] + g.n[1] * 1.6]); if (p && onDeck(p.x, p.y)) reach(p, A.id); }
  for (const b of speakersOf(F)) if (b.corner) reach({ x: b.x + cos(b.ang) * 2.4 * ppm, y: b.y + sin(b.ang) * 2.4 * ppm }, `la torre de ${at(b)}`);
  assert.ok(cellAt(G, F.cx, F.cy) >= 0);
});

test("a un poste se le da la vuelta venga uno por donde venga, sin tocarlo y sin quedarse pegado", () => {
  const pad = BODY * ppm, go = 1.6 * ppm / 60;
  for (const o of [solids[0], speakersOf(F).filter((b) => b.corner).map((b) => solids.find((s) => hypot(s.x - b.x, s.y - b.y) < 1))[0]]) for (let k = 0; k < 16; k++) for (const off of [0, 0.02, -0.15, 0.3]) {
    const a = k / 16 * 2 * PI, c = cos(a), s = sin(a), from = 3 * ppm + o.r; let x = o.x - c * from - s * off * ppm, y = o.y - s * from + c * off * ppm, n = 0; const goal = [o.x + c * from, o.y + s * from];
    while (hypot(goal[0] - x, goal[1] - y) > go && n++ < 60 * 14) { const d = hypot(goal[0] - x, goal[1] - y), q = stepAround(F, RIDES, x, y, (goal[0] - x) / d * go, (goal[1] - y) / d * go, pad); assert.ok(hypot(q[0] - x, q[1] - y) < go * 1.5, "pega un brinco"); [x, y] = q; assert.ok(hypot(x - o.x, y - o.y) >= o.r + pad, "lo toca"); }
    assert.ok(n * go < 2 * from * 1.45 + ppm, `rumbo ${k}, a ${off} m: se queda pegado (${(n / 60).toFixed(1)} s)`);
  }
});

test("la música de la tarima llega a todo el tablado, cada parlante por su lado", async () => {
  const { djSpeakers, stageSound } = await import("../src/game/djSound.js"), A = RIDES.find((a) => a.kind === "dj"), turn = (q) => q.ears[0] + q.ears[1] - q.ears[2] - q.ears[3]; let least = 9, where;
  for (let x = F.x0; x < F.x1; x += 3 * ppm) for (let y = F.y0; y < F.cy + 46 * ppm; y += 3 * ppm) if (onDeck(x, y)) { const { level } = stageSound({ x, y }); if (level < least) { least = level; where = at({ x, y }); } }
  assert.ok(least > 0.4, `casi no se oye en ${where}: ${least.toFixed(2)}`);
  for (const t of djSpeakers(A)) assert.equal(stageSound(t).level, 1, "al pie de la tarima suena entera");
  assert.equal(stageSound({ x: 0, y: 0 }).level, 0, "lejos no se oye");
  // una torre a la derecha entra por el oído derecho, y al darse vuelta, por el izquierdo; la fuerza no cambia al girar
  const b = speakersOf(F).find((q) => q.corner && q.x > F.cx && q.y < F.cy), p = { x: b.x, y: b.y + 5 * ppm };
  assert.ok(turn(stageSound(p, PI)) < -0.5 && turn(stageSound(p, 0)) > 0.5, "no suena por su lado");
  for (let k = 0; k < 8; k++) assert.ok(Math.abs(stageSound(p, k * PI / 4).level - stageSound(p, 0).level) < 1e-9);
  // de frente a la tarima, la columna izquierda es el canal izquierdo
  const [l, r] = djSpeakers(A), mid = { x: (l.x + r.x) / 2, y: (l.y + r.y) / 2 - 8 * ppm }, heard = stageSound(mid, PI / 2).ears; assert.ok(heard[0] > heard[2] * 2 && heard[3] > heard[1] * 2, "los canales están cruzados o pegados");
  // y no pega brincos al caminar
  let was = null; for (let x = F.x0 + 2 * ppm; x < F.x1 - 2 * ppm; x += 0.25 * ppm) { const { level } = stageSound({ x, y: F.cy - 24 * ppm }); if (was != null) assert.ok(Math.abs(level - was) < 0.03, `un brinco en ${at({ x, y: F.cy })}`); was = level; }
});

test("el vehículo choca con un poste como con cualquier cosa", async () => {
  const { diskContact, vehicleFootprint } = await import("../src/game/vehicleContact.js"), { VEHICLES } = await import("../src/game/vehicles.js");
  for (const [key, veh] of Object.entries(VEHICLES)) {
    if (!veh.body3d) continue; const shape = vehicleFootprint(key, veh, 0.4, ppm), o = solids[3];
    for (let k = 0; k < 12; k++) { const a = k / 12 * 2 * PI, x = o.x + cos(a) * 1.5, y = o.y + sin(a) * 1.5; assert.ok(standingNear(F, RIDES, x, y).includes(o)); const hit = diskContact(shape, o.x - x, o.y - y, o.r); assert.ok(hit && hit.depth > 0, `${key}: lo atraviesa`); }
    assert.ok(shape.radius < 8 * ppm, `${key}: más largo que lo que alcanza a mirar`);
  }
});
