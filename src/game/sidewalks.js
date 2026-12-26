// LA GENTE VA POR LAS ACERAS Y CRUZA EN LAS ESQUINAS (`npcTypes.json → walker.stroll`). Puro: no sabe del mundo ni de quién anda en la
// calle; quien llama entrega las calles de un rectángulo y qué suelo se puede pisar.
//
// Una esquina es donde se juntan calles (comparten un punto). De ella salen BRAZOS, ordenados por su ángulo, y entre un brazo y el que
// sigue queda UN cuadro de acera: el cruce de la línea media de las dos aceras que se topan ahí. Con eso todo se reduce a tres cosas:
// caminar por un lado de un brazo hasta su cuadro, doblar (seguir por el otro brazo del mismo cuadro, sin tocar la calle) o cruzar un
// brazo (pasar al cuadro vecino). Nadie cruza a media cuadra.
const JOIN = 3, TAU = Math.PI * 2;
const wrap = (a) => ((a % TAU) + TAU) % TAU;
export const roadKey = (r) => { const p = r.pts, n = p.length; return `${p[0]},${p[1]},${p[n - 2]},${p[n - 1]},${Math.round(r.len)}`; };
/** Punto y rumbo de una calle a `s` px de su comienzo. */
export function roadAt(r, s) {
  const { pts, cum } = r; let i = 1; while (i < cum.length - 1 && cum[i] < s) i++;
  const t = Math.max(0, Math.min(1, (s - cum[i - 1]) / (cum[i] - cum[i - 1] || 1))), a = i * 2;
  return { x: pts[a - 2] + (pts[a] - pts[a - 2]) * t, y: pts[a - 1] + (pts[a + 1] - pts[a - 1]) * t, ang: Math.atan2(pts[a + 1] - pts[a - 1], pts[a] - pts[a - 2]) };
}
/** A qué altura de `r` pasa el punto, si pasa. */
function through(r, x, y) {
  const { pts, cum } = r;
  for (let i = 0; i + 3 < pts.length; i += 2) {
    const dx = pts[i + 2] - pts[i], dy = pts[i + 3] - pts[i + 1], l2 = dx * dx + dy * dy || 1, u = Math.max(0, Math.min(1, ((x - pts[i]) * dx + (y - pts[i + 1]) * dy) / l2));
    if (Math.hypot(pts[i] + dx * u - x, pts[i + 1] + dy * u - y) <= JOIN) return cum[i / 2] + Math.sqrt(l2) * u;
  }
  return null;
}

/** `roads(x0, y0, x1, y1)`: las calles que tocan ese rectángulo. `offOf(r)`: del eje al medio de su acera. `walk(x, y)`: suelo de caminante. */
export function makeSidewalks({ roads, offOf, walk }) {
  const corners = new Map(), along = new Map();
  const near = (x, y, m) => { const out = new Map(); for (const r of roads(x - m, y - m, x + m, y + m)) if (r.cls !== "bridge" && !out.has(roadKey(r))) out.set(roadKey(r), r); return [...out.values()]; };

  /** La esquina que hay en un punto: sus brazos por ángulo y el cuadro de acera entre cada uno y el siguiente. */
  function cornerAt(x, y) {
    const key = `${Math.round(x)},${Math.round(y)}`, old = corners.get(key); if (old) return old;
    const arms = [];
    for (const r of near(x, y, 6)) {
      const s = through(r, x, y); if (s == null) continue;
      for (const dir of [-1, 1]) {
        const left = dir > 0 ? r.len - s : s; if (left < 8) continue;
        const q = roadAt(r, s + dir * Math.min(left, 16)), ang = wrap(Math.atan2(q.y - y, q.x - x));
        arms.push({ road: r, s, dir, ang, off: offOf(r), left });
      }
    }
    arms.sort((a, b) => a.ang - b.ang);
    const n = arms.length, gaps = [];
    for (let i = 0; i < n; i++) {
      const a = arms[i], b = arms[(i + 1) % n], g = n === 1 ? TAU : wrap(b.ang - a.ang) || TAU;
      const da = [Math.cos(a.ang), Math.sin(a.ang)], db = [Math.cos(b.ang), Math.sin(b.ang)], pa = [-da[1] * a.off, da[0] * a.off], pb = [db[1] * b.off, -db[0] * b.off];
      const det = da[0] * db[1] - da[1] * db[0]; let q = [(pa[0] + pb[0]) / 2, (pa[1] + pb[1]) / 2];
      if (n > 1 && Math.abs(det) > 0.3) {
        const t = ((pb[0] - pa[0]) * db[1] - (pb[1] - pa[1]) * db[0]) / det, far = Math.max(a.off, b.off) * 2.2, k = Math.max(-far, Math.min(far, t));
        q = [pa[0] + da[0] * k, pa[1] + da[1] * k];
      }
      gaps.push({ x: x + q[0], y: y + q[1], ok: n > 1 && walk(x + q[0], y + q[1]), wide: g });
    }
    const c = { x, y, arms, gaps }; corners.set(key, c); return c;
  }
  /** Las esquinas a lo largo de una calle, de su comienzo a su fin. */
  function stops(r) {
    const key = roadKey(r), old = along.get(key); if (old) return old;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; const p = r.pts, at = new Map();
    for (let i = 0; i < p.length; i += 2) { x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]); y0 = Math.min(y0, p[i + 1]); y1 = Math.max(y1, p[i + 1]); }
    const put = (s, x, y) => { for (const k of at.keys()) if (Math.abs(k - s) < 8) return; at.set(s, { s, x, y }); };
    put(0, p[0], p[1]); put(r.len, p[p.length - 2], p[p.length - 1]);
    for (const q of roads(x0 - 4, y0 - 4, x1 + 4, y1 + 4)) {
      if (q === r || q.cls === "bridge" || roadKey(q) === key) continue;
      const n = q.pts.length;
      for (let i = 0; i < n; i += 2) {
        const X = q.pts[i], Y = q.pts[i + 1]; if (X < x0 - 4 || X > x1 + 4 || Y < y0 - 4 || Y > y1 + 4) continue;
        const s = through(r, X, Y); if (s != null) put(s, X, Y);
      }
    }
    const list = [...at.values()].sort((a, b) => a.s - b.s); along.set(key, list); return list;
  }
  /** La próxima esquina de quien va por `r` desde `s` hacia `dir`, y por qué brazo le llega. */
  function ahead(r, s, dir) {
    const list = stops(r), hit = dir > 0 ? list.find((q) => q.s > s + 1) : list.findLast((q) => q.s < s - 1); if (!hit) return null;
    const c = cornerAt(hit.x, hit.y), key = roadKey(r), i = c.arms.findIndex((a) => a.dir === -dir && roadKey(a.road) === key);
    return i < 0 ? null : { c, i, s: hit.s };
  }
  /** Cuánto se camina desde la esquina, por el brazo, para quedar frente a ese cuadro. */
  const reach = (c, i, gap) => { const a = c.arms[i], g = c.gaps[gap]; return Math.max(0, Math.min(a.left * 0.48, (g.x - c.x) * Math.cos(a.ang) + (g.y - c.y) * Math.sin(a.ang))); };
  /** El cuadro que toca quien viene por el lado `side` del brazo `i` (`side`: el de la calle, +1 a la derecha de su dibujo). */
  const gapOf = (c, i, side) => side * c.arms[i].dir > 0 ? i : (i + c.arms.length - 1) % c.arms.length;

  /**
   * Por dónde se sigue al llegar a la esquina `c` por el brazo `i`, del lado `side`, yendo hacia `aim` [x, y]:
   * { cross: el brazo que se cruza o null, from, to: los cuadros, road, dir, side, s }, o null si no hay por dónde.
   */
  function choose(c, i, side, aim, dice = Math.random) {
    const n = c.arms.length, g = gapOf(c, i, side), out = []; if (n < 2) return null;
    const onto = (arm, gap, cross) => {
      if (!c.gaps[gap].ok) return; const a = c.arms[arm], after = arm === gap ? a.dir : -a.dir, t = reach(c, arm, gap), at = a.s + a.dir * t;
      // que siga habiendo acera: donde es un pedacito entre dos calles no se dobla, que ahí se quedaría dando vueltas
      for (const m of [4, 16, 30, 48]) { if (t + m > a.left * 0.6) break; const q = roadAt(a.road, at + a.dir * m); if (!walk(q.x - Math.sin(q.ang) * after * a.off, q.y + Math.cos(q.ang) * after * a.off)) return; }
      const k = aim ? ((aim[0] - c.x) * Math.cos(a.ang) + (aim[1] - c.y) * Math.sin(a.ang)) / Math.max(1, Math.hypot(aim[0] - c.x, aim[1] - c.y)) : 0;
      out.push({ cross, from: g, to: gap, road: a.road, dir: a.dir, side: after, s: at, ang: a.ang, score: k + dice() * 0.5 - (cross == null ? 0 : 0.12) });
    };
    const other = i === g ? (g + 1) % n : g;                 // el otro brazo de este cuadro
    onto(other, g, null);
    if (n > 2) {
      const pastOwn = i === g ? (g + n - 1) % n : (g + 1) % n;   // cruzando la calle por la que se viene
      onto(i === g ? pastOwn : (pastOwn + 1) % n, pastOwn, i);
      const pastSide = i === g ? (g + 1) % n : (g + n - 1) % n;  // cruzando la que se topa: seguir derecho
      onto(i === g ? (pastSide + 1) % n : pastSide, pastSide, other);
    }
    const ways = out.filter((o) => roadKey(o.road) !== roadKey(c.arms[i].road) || o.dir !== c.arms[i].dir);
    return ways.sort((a, b) => b.score - a.score)[0] || null;
  }
  return { cornerAt, stops, ahead, choose, reach, gapOf };
}

/** Si nadie llega al paso `A`→`B` antes de `leadS` segundos. `cars`: { x, y, ang, v, go, w, h }. `mind` falso: sólo lo que ya está encima. */
export function clearToCross(A, B, cars, { leadS, bodyPx, mind = true }) {
  const ex = B[0] - A[0], ey = B[1] - A[1], L2 = ex * ex + ey * ey || 1;
  for (const c of cars) {
    const speed = Math.abs(c.v || 0) * (c.go ?? 1), dx = Math.cos(c.ang), dy = Math.sin(c.ang), wide = (c.h || 12) / 2, half = Math.max(0, (c.w || 24) / 2 - wide), run = 2 * half + (mind && speed > 6 ? speed * leadS : 0);   // redondeado en las puntas: si no, uno parado justo antes del paso parecía estar encima, y los dos se esperaban para siempre
    // lo que el carro barre: de su cola a donde llega. Se mide a tres pasos del barrido contra la recta del cruce
    for (let k = 0; k <= 6; k++) {
      const f = -half + run * k / 6, x = c.x + dx * f, y = c.y + dy * f, u = Math.max(0, Math.min(1, ((x - A[0]) * ex + (y - A[1]) * ey) / L2));
      if (Math.hypot(A[0] + ex * u - x, A[1] + ey * u - y) < wide + bodyPx) return false;
    }
  }
  return true;
}
