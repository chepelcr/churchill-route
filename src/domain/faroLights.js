// LAS LUCES DE LA EXPLANADA DEL FARO (`materials.json → punta.faro.lights`), alineadas con sus adornos: dos faroles junto a cada mantarraya
// y cada ola, y el contorno de cada una en puntos, para la tira de luz que la dibuja en el piso. Puro, sin mundo.
const bez = (p, t) => { const q = p.map((v) => [...v]); for (let n = q.length - 1; n; n--) for (let i = 0; i < n; i++) q[i] = [q[i][0] + (q[i + 1][0] - q[i][0]) * t, q[i][1] + (q[i + 1][1] - q[i][1]) * t]; return q[0]; };
/** El contorno de una mantarraya en metros de su marco: la mitad autorada y su espejo. */
export function fanOutline({ pathM }, per = 9) {
  const out = []; let a = pathM[0].slice(1);
  for (const [, ...n] of pathM.slice(1)) { const p = [a]; for (let i = 0; i < n.length; i += 2) p.push([n[i], n[i + 1]]); for (let k = 0; k < per; k++) out.push(bez(p, k / per)); a = p.at(-1); }
  return [...out, a, ...out.slice(1).reverse().map(([u, v]) => [u, -v])];
}
/** El de una ola de `lenM` metros: el contorno unitario, con las esquinas redondeadas igual que al pintarla. */
export function waveOutline({ outline }, lenM, per = 3) {
  const P = outline.map(([u, v]) => [(u - 0.5) * lenM, -v * lenM]), n = P.length, tail = outline.findIndex(([u]) => u === 1), mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], out = [P[0]];
  for (let i = 1; i < n; i++) {
    if (i === tail) { out.push(P[i]); continue; }
    const a = i - 1 === 0 || i - 1 === tail ? P[i - 1] : mid(P[i - 1], P[i]), b = i + 1 === tail || i + 1 === n ? P[(i + 1) % n] : mid(P[i], P[i + 1]);
    for (let k = 1; k <= per; k++) out.push(bez([a, P[i], b], k / per));
  }
  return out;
}
/** Los faroles, `{ x, y, ang }` en px de mundo. */
export function faroPosts(faro, punta, G, ppm) {
  if (!faro || !punta) return [];
  const put = (o, at) => at.map(([u, v]) => { const c = Math.cos(o.ang), s = Math.sin(o.ang); return { x: o.x + (u * c - v * s) * ppm, y: o.y + (u * s + v * c) * ppm, ang: o.ang }; });
  return [...(punta.fans || []).flatMap((f) => put(f, G.fanM)), ...(punta.waves || []).flatMap((w, i) => put(w, i === G.jumpWave ? G.jumpM : G.waveM)), ...put({ ...faro, ang: G.doorDeg * Math.PI / 180 }, G.plazaM)];
}
