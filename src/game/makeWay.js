// LA GENTE TE ABRE PASO (`simulation.json → personalSpace.you`). Quien va de camino te rodea en vez de quedarse parado esperando a que te
// quités, y quien está en lo suyo —bailando, conversando, en una fila— se hace a un lado si le vas encima y después vuelve a su lugar.
//
// Nadie cambia de planes: cada persona sigue su camino como si vos no estuvieras, y encima lleva un corrido (`pe.give`). Al empezar el
// cuadro se le quita (`takeBack`), todo el mundo camina, y al final se le vuelve a poner (`makeWay`) el que haga falta: de lado, sobre la
// línea en que se acercan los dos, o derecho hacia afuera si los dos están quietos. Los vecinos se acomodan entre ellos, y nadie se corre a
// un suelo que no es suyo (`free`).
//
// Y VOS NUNCA QUEDÁS ATRAPADO: chocás con el cuerpo de la gente, no con todo su espacio, y si empujás y no avanzás ese cuerpo se encoge
// (`bodyRoom`) hasta que pasás de medio lado. Es puro y no sabe del mundo: lo llaman `physics.js`, `newYear.js`, `villa.js` y `parkWalk.js`.
import SIM from "../content/simulation.json" with { type: "json" };

const Y = SIM.personalSpace.you, GAP = SIM.personalSpace.personalM, { min, max, hypot, atan2, cos, sin, abs, PI } = Math;
const clamp = (x, a, b) => max(a, min(b, x)), turn = (a, b) => atan2(sin(b - a), cos(b - a)), smooth = (k) => k * k * (3 - 2 * k);
const QUICK = 9;   // qué tan rápido alcanza su corrido, por segundo
const fresh = (pe) => ({ x: 0, y: 0, turn: 0, side: 0, atX: pe.x, atY: pe.y, baseX: pe.x, baseY: pe.y, held: 0 });

/** Empieza el cuadro: cada quien vuelve a donde va por su cuenta. `me`: dónde estás ({ x, y } en px), o null. */
export function takeBack(people, me, ppm) {
  const reach = Y.reachM * 1.6 * ppm;
  for (const pe of people) {
    let G = pe.give;
    if (!G) { if (!me || abs(pe.x - me.x) > reach || abs(pe.y - me.y) > reach) continue; G = pe.give = fresh(pe); }
    G.atX = pe.x; G.atY = pe.y; pe.x -= G.x; pe.y -= G.y; pe.ang -= G.turn;
    G.baseX = pe.x; G.baseY = pe.y;
  }
}

// dos que bailan agarrados se corren juntos; los demás, cada uno por su lado
const coupleOf = (pe) => pe.pair || (pe.group?.plan?.couple && pe.group.people.every((o) => o.still) ? pe.group : null);

/**
 * Termina el cuadro: se corre a quien haga falta. `me`: { x, y, vx, vy, chair } — dónde estás y hacia dónde QUERÉS ir, en px y px/s (lo que
 * pide la palanca, aunque estés trabado). `gives(pe)`: si esa persona se puede correr; `free(pe, x, y)`: si ese suelo es suyo.
 */
export function makeWay(people, me, dt, ppm, { gives = () => true, free = () => true } = {}) {
  const near = [], couples = new Map(), clear = me?.chair ? Y.chairM : Y.clearM;
  for (const pe of people) {
    const G = pe.give; if (!G || pe.dead) continue;
    const r = me ? [(pe.x - me.x) / ppm, (pe.y - me.y) / ppm] : null, on = r && hypot(...r) < Y.reachM * 1.6 && gives(pe);
    if (!on) { home(pe, G, dt, ppm); continue; }
    const pair = coupleOf(pe), known = pair && couples.get(pair);
    if (known) { known.who.push(pe); known.r = [(known.r[0] + r[0]) / 2, (known.r[1] + r[1]) / 2]; known.R = clear + hypot(r[0] - known.r[0], r[1] - known.r[1]); continue; }
    const still = pe.still || pe.rave || pe.stationary || pair, v = still || !(dt > 0) ? [0, 0] : [(pe.x - G.baseX) / ppm / dt, (pe.y - G.baseY) / ppm / dt];
    const q = { who: [pe], r, R: clear + (pe.wideM || 0), v, walks: hypot(...v) > 0.1, G, now: [G.x / ppm, G.y / ppm], want: [0, 0] };
    near.push(q); if (pair) couples.set(pair, q);
  }
  if (!near.length) return;
  const mine = [(me.vx || 0) / ppm, (me.vy || 0) / ppm];
  for (const q of near) q.want = aside(q, mine);
  // los de al lado se acomodan: nadie se le monta al vecino por darte campo a vos (pero dos que ya venían juntos, juntos siguen)
  for (let pass = 0; pass < 3; pass++) for (let i = 0; i < near.length; i++) for (let j = i + 1; j < near.length; j++) {
    const a = near[i], b = near[j], apart = hypot(a.r[0] - b.r[0], a.r[1] - b.r[1]), rest = min(GAP + (a.R - clear) + (b.R - clear), apart);
    const e = [b.r[0] + b.want[0] - a.r[0] - a.want[0], b.r[1] + b.want[1] - a.r[1] - a.want[1]], d = hypot(...e); if (d >= rest - 1e-3) continue;
    const u = d > 1e-3 ? [e[0] / d, e[1] / d] : [cos(i * 2.4), sin(i * 2.4)], k = (rest - d) / 2;
    a.want[0] -= u[0] * k; a.want[1] -= u[1] * k; b.want[0] += u[0] * k; b.want[1] += u[1] * k;
  }
  for (const q of near) {
    const { G } = q, [pe] = q.who, ok = (g) => q.who.every((o) => free(o, o.x + g[0] * ppm, o.y + g[1] * ppm));
    let w = q.want; const l = hypot(...w); if (l > Y.maxM) w = [w[0] / l * Y.maxM, w[1] / l * Y.maxM];
    // donde no hay campo, por el otro lado; si tampoco, lo que quepa
    if (l > 0.01 && !ok(w)) { const other = { ...q, flip: true }, o = aside(other, mine); if (hypot(...o) > 0.01 && hypot(...o) <= Y.maxM && ok(o)) { w = o; G.side = other.side; } else w = [0.6, 0.3, 0].map((k) => [w[0] * k, w[1] * k]).find(ok) || [0, 0]; }
    const { now } = q, e = [w[0] - now[0], w[1] - now[1]], d = hypot(...e), out = hypot(...w) >= hypot(...now) - 0.02, go = min(d, max(d * min(1, dt * QUICK), 0), (out ? Y.giveMS : Y.backMS) * dt);
    let g = d > 1e-6 ? [now[0] + e[0] / d * go, now[1] + e[1] / d * go] : now; if (!ok(g)) g = ok(now) ? now : g;
    // sin por dónde rodearte, espera: no te pasa por encima
    const at = hypot(q.r[0] + g[0], q.r[1] + g[1]), was = hypot((G.baseX - me.x) / ppm + now[0], (G.baseY - me.y) / ppm + now[1]);
    if (q.walks && at < Y.bodyM && at < was) { for (const o of q.who) { o.x = o.give.baseX; o.y = o.give.baseY; } G.held += dt; g = now; } else G.held = max(0, G.held - dt);
    for (const o of q.who) place(o, o.give, g[0] * ppm, g[1] * ppm, dt, ppm);
  }
}

/** Cuánto se corre `q` (metros). De lado, sobre la línea en que se acercan: una curva suave que lo deja a `R` justo cuando se cruzan.
 *  Quietos los dos, derecho hacia afuera desde donde ya está. */
function aside(q, mine) {
  const { r, R, v, G } = q, rel = [v[0] - mine[0], v[1] - mine[1]], s = hypot(...rel), moving = smooth(clamp((s - 0.2) / 0.5, 0, 1)), out = [0, 0];
  if (moving > 0) {
    const u = [rel[0] / s, rel[1] / s], n = [-u[1], u[0]], now = r[0] * u[0] + r[1] * u[1], lat = r[0] * n[0] + r[1] * n[1];
    // acercándose, donde van a estar cuando el corrido alcance, que llega con un pelito de atraso
    const along = now < 0 ? min(0, now + s / QUICK) : now, L = now < 0 ? clamp(Y.leadM + Y.leadS * s, R * 1.2, Y.reachM) : R * 1.6;
    if (abs(along) < L && abs(lat) < R * 1.5) {
      // por qué lado: por el que ya va, y de frente cada quien por su derecha
      if (!G.side || (along < -R && abs(lat) > 0.35)) G.side = abs(lat) > 0.12 ? Math.sign(lat) : 1;
      const side = q.side = q.flip ? -G.side : G.side, need = R * (0.5 + 0.5 * cos(PI * along / L)), k = max(0, need - lat * side) * side * moving;
      out[0] += n[0] * k; out[1] += n[1] * k;
    } else if (along > L) G.side = 0;
  }
  if (moving < 1 && hypot(...r) < R) {
    // de dónde está parado ahora, hacia afuera
    let at = [r[0] + q.now[0], r[1] + q.now[1]]; if (hypot(...at) < 0.05) at = [cos(q.who[0].ang + PI / 2), sin(q.who[0].ang + PI / 2)];
    const d = hypot(...at), k = (1 - moving) * (q.flip ? -1 : 1); out[0] += (at[0] / d * R - r[0]) * k; out[1] += (at[1] / d * R - r[1]) * k;
  }
  return out;
}

// la persona en su sitio de este cuadro, volteada hacia donde de verdad se mueve (quien baila sigue de frente a lo suyo)
function place(pe, G, x, y, dt, ppm) {
  G.x = x; G.y = y; pe.x += x; pe.y += y;
  const dx = (pe.x - G.atX) / ppm, dy = (pe.y - G.atY) / ppm, v = dt > 0 ? hypot(dx, dy) / dt : 0, a = turn(pe.ang, atan2(dy, dx));
  const want = pe.rave || pe.pair || v < 0.3 || hypot(x, y) < 0.02 * ppm || abs(a) > 2 ? 0 : clamp(a, -1.1, 1.1) * smooth(clamp((v - 0.3) / 0.6, 0, 1));
  G.turn += (want - G.turn) * min(1, dt * 7); pe.ang += G.turn;
}
function home(pe, G, dt, ppm) {
  const d = hypot(G.x, G.y), k = d > 0 ? max(0, 1 - Y.backMS * ppm * dt / d) : 0;
  place(pe, G, G.x * k, G.y * k, dt, ppm);
  if (!k && abs(G.turn) < 0.01) { pe.ang -= G.turn; pe.give = null; }
}

// ── TU CUERPO CONTRA EL DE ELLOS ──
/** `m` metros de otro cuerpo, encogidos según lo que llevés empujando sin avanzar (`walk.pushS`). */
export const squeezed = (walk, m) => m + (min(m, Y.squeezeM) - m) * smooth(clamp(((walk?.pushS || 0) - Y.waitS) / Y.easeS, 0, 1));
/** A qué distancia (m) te frena otra persona. */
export const bodyRoom = (walk, chair) => squeezed(walk, chair ? Y.chairBodyM : Y.bodyM);
/** Después de cada paso: `asked` lo que pedías avanzar y `moved` lo que avanzaste, en metros. */
export function pushing(walk, asked, moved, dt) {
  walk.pushS = clamp((walk.pushS || 0) + (asked > 0 && moved < asked * 0.35 ? dt : -dt), 0, Y.waitS + Y.easeS + 0.35);
}
