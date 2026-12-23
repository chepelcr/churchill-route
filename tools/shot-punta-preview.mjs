// EL PREVIEW DE LA PUNTA — El Faro y el Balneario trazados, pintados por el
// renderer de verdad sobre el mundo de HOY, sin reconstruir.
//
//   ./reboot-server.sh 8736
//   node tools/shot-punta-preview.mjs [devUrl] [dirSalida]
//
// Lee `content/world/punta.json` (el registro del lugar, en lat/lon; su trazo
// sobre la imagen queda en docs/punta-satellite-mockup.json), lo lleva a píxeles de mundo con la afín del manifest y le
// entrega al juego un manifest y un tile PARCHADOS EN EL CAMINO — la página
// nunca ve los de disco, así que no hay caché que invalidar y `src/world2d/`
// no se toca. Lo que el juego recibe es lo que el builder emitirá después:
// `manifest.punta` para `c2d/punta.js`, y los edificios, palmas y árboles en
// su tile como todos los demás.
//
// PUNTA_ONLY=frente,cruceros saca sólo esas capturas (el recorrido completo son diez).
//
// LO QUE NO MUESTRA: la física. El ráster sigue diciendo que la cuadra es agua;
// la superficie sólo cambia al reconstruir el mundo.
import { chromium } from "playwright";
import { readFileSync, mkdirSync, copyFileSync, writeFileSync, existsSync } from "node:fs";
import { execSync, spawnSync } from "node:child_process";
import { fixFerryStart } from "./lib/ferryStart.mjs";
// el mundo PRÍSTINO (el que deja build_world.py): si src/world2d ya trae La Punta, se lee su copia
const WORLD = "src/world2d", PRISTINE = "logs/world-pristine";
const liveManifest = JSON.parse(readFileSync(`${WORLD}/manifest.json`, "utf8")), emitted = !!liveManifest.punta;
function readWorld(rel) {
  if (!emitted) return readFileSync(`${WORLD}/${rel}`, "utf8");
  if (existsSync(`${PRISTINE}/${rel}`)) return readFileSync(`${PRISTINE}/${rel}`, "utf8");
  if (!liveManifest.meta.puntaBase) throw new Error(`[punta] el mundo ya trae La Punta y no hay copia prística de ${rel}`);
  const base = execSync(`git show ${liveManifest.meta.puntaBase}:${WORLD}/${rel}`, { encoding: "utf8", maxBuffer: 1 << 28, stdio: ["ignore", "pipe", "ignore"] });
  // `puntaBase` se anota con el HEAD del momento del emit, que guarda el mundo ANTERIOR — y ése ya puede traer
  // La Punta. Parchar sobre un mundo parchado aplica todo dos veces y la rampa ni siquiera se encuentra.
  if (rel === "manifest.json" && JSON.parse(base).punta) {
    throw new Error(`[punta] ${liveManifest.meta.puntaBase} ya trae La Punta: hace falta el mundo prístino (pnpm world:build o logs/world-pristine). Para sólo los ferris: node tools/fix-ferry-start.mjs`);
  }
  return base;
}
import path from "node:path";
import { onboard } from "./lib/onboarded.mjs";

const url = process.argv[2] || "http://localhost:8736/";
const out = process.argv[3] || "logs";
const doc = JSON.parse(readFileSync("content/world/punta.json", "utf8"));
const manifest = JSON.parse(readWorld("manifest.json"));
const { geo, pxPerMeter: ppm, tilePx } = manifest.meta;
mkdirSync(out, { recursive: true });

const xy = ([lat, lon]) => [Math.round(geo.ax * lon + geo.bx), Math.round(geo.ay * lat + geo.by)];
const inside = (x, y, pts) => {
  let hit = false;
  for (let i = 0, j = pts.length - 2; i < pts.length; j = i, i += 2) {
    const xi = pts[i], yi = pts[i + 1], xj = pts[j], yj = pts[j + 1];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
};
const centroid = (pts) => {
  let x = 0, y = 0; const n = pts.length / 2;
  for (let i = 0; i < pts.length; i += 2) { x += pts[i]; y += pts[i + 1]; }
  return [x / n, y / n];
};
const bbox = (pts) => {
  const xs = pts.filter((_, i) => i % 2 === 0), ys = pts.filter((_, i) => i % 2 === 1);
  return { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) };
};
const B0 = doc.balneario, ML = doc.malecon;
const seaPatch = [];   // el agua que tapa la costa vieja: se pinta como el mar del golfo
// la ensenada vieja del Balneario ES su cuadra: su contorno es el césped del Balneario sencillo
const inletRings = (() => { const B = manifest.balneario; if (!B) return []; return manifest.waters.filter((p) => { const xs = p.filter((_, i) => i % 2 === 0), ys = p.filter((_, i) => i % 2 === 1); return Math.min(...xs) >= B.x0 - 60 && Math.max(...xs) <= B.x1 + 60 && Math.min(...ys) >= B.y0 - 60 && Math.max(...ys) <= B.y1 + 60; }); })();
const raw = (lls) => lls.flatMap(xy);

// ---- EL ACOMODO A LA CALLE DEL JUEGO (`gameFit` en el registro dice por qué)
const groundsRaw = raw(B0.grounds[0].polygonLL);
const tc = Math.floor(groundsRaw[0] / tilePx), tr = Math.floor(groundsRaw[1] / tilePx);
const tile = JSON.parse(readWorld(`tiles/${tc}_${tr}.json`));
const CANO_PX_WORLD = Number((readFileSync("src/render/c2d/streets.js", "utf8").match(/const CANO_PX = (\d+(?:\.\d+)?)/) || [])[1] || 4);   // el caño de la calle (`c2d/streets.js`)
const FIT = doc.gameFit, ACERA = manifest.meta.aceraPx, realHalf = FIT.realRoadHalfM * ppm, range = FIT.interiorRangeM * ppm;
// las calles de TODO el frente: el tile de La Punta y los del Paseo hasta el Muelle de Cruceros
const cruPier = manifest.piers.find((q) => q.id === doc.paseo.until.pier), untilX = cruPier.pts[0] + doc.paseo.until.pastM * ppm;
// el frente del este llega hasta pasar la última pancita del Muellero
const MU = doc.muellero, pancAnchor = xy(MU.pancitas.anchorLL);
const parkP = manifest.parcels.find((q) => q.id === doc.cruceros.park.parcel), eastX = Math.max(parkP.x1 - 30, pancAnchor[0] + (Math.max(...MU.pancitas.items.map((q) => q.fromPensionadosM || 0)) + 60) * ppm);
// la playa sigue hasta el final del asfalto del León Cortés (más allá, la calle es de barro)
const beachX = (() => { let mx = eastX; for (let c = 11; c <= 14; c++) { try { for (const r of JSON.parse(readWorld(`tiles/${c}_7.json`)).roads) if (r.name === doc.cruceros.park.beachUntil) for (let k = 0; k < r.pts.length; k += 2) mx = Math.max(mx, r.pts[k]); } catch { /* sin tile */ } } return mx; })();
const frontTiles = [];
for (let c = tc; c <= Math.floor(beachX / tilePx) + 1; c++) for (const r of [tr, tr + 1]) {
  if (c === tc && r === tr) continue;
  try { frontTiles.push([`${c}_${r}`, JSON.parse(readWorld(`tiles/${c}_${r}.json`))]); } catch { /* mar abierto: no hay tile */ }
}
const seen = new Set(), streets = [];
for (const t of [tile, ...frontTiles.map((f) => f[1])]) for (const r of t.roads || []) {
  const key = r.pts.slice(0, 4).join(",") + r.pts.length;
  if (r.w >= 40 && !seen.has(key)) { seen.add(key); streets.push(r); }
}
function nearestStreet(x, y) {
  let best = null;
  for (const r of streets) {
    for (let i = 0; i + 3 < r.pts.length; i += 2) {
      const ax = r.pts[i], ay = r.pts[i + 1], bx = r.pts[i + 2], by2 = r.pts[i + 3];
      const L2 = (bx - ax) ** 2 + (by2 - ay) ** 2 || 1;
      const t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by2 - ay)) / L2));
      const qx = ax + (bx - ax) * t, qy = ay + (by2 - ay) * t, d = Math.hypot(x - qx, y - qy);
      if (!best || d < best.d) best = { d, qx, qy, kerb: r.w / 2 + ACERA, grow: Math.max(0, r.w / 2 + ACERA - realHalf) };
    }
  }
  return best;
}
// cuánto y hacia dónde se corre un punto: entero afuera del lazo, decreciendo adentro
function push(x, y, inner, extra = 0) {
  const n = nearestStreet(x, y);
  if (!n || n.d < 1 || n.d > 70 * ppm) return [x, y];
  const k = inner ? Math.max(0, 1 - Math.max(0, n.d - realHalf) / range) : 1;
  return [Math.round(x + (x - n.qx) / n.d * (n.grow * k + extra)), Math.round(y + (y - n.qy) / n.d * (n.grow * k + extra))];
}
const about = centroid(raw(doc.buildings.find((b) => b.id === FIT.interiorAbout).polygonLL)), K = FIT.interiorScale;
const shrink = ([x, y]) => [Math.round(about[0] + (x - about[0]) * K), Math.round(about[1] + (y - about[1]) * K)];
const outer = (lls) => lls.map(xy).flatMap(([x, y]) => push(x, y, false));
const rigid = (lls) => lls.map(xy).flatMap(shrink);
// el terreno es suelo y se acomoda al cordón; todo lo demás de adentro es rígido
const groundOf = (g) => (g.id === "balneario_grounds" ? g.polygonLL.map(xy).flatMap(([x, y]) => push(x, y, true))
  : g.use === "parking" ? outer(g.polygonLL) : rigid(g.polygonLL));

// ---- UN SOLO MALECÓN, CON FORMA LIMPIA: una banda que nace en la línea de centro
// de la calle, con el círculo del Faro y los cinco malecones saliendo de ella
const old = manifest.malecon.find((b) => b.style === ML.style);
if (!old) { console.error(`[punta-preview] el mundo no trae un malecón de estilo ${ML.style}`); process.exit(1); }
const poolC0 = centroid(raw(B0.pools[0].polygonLL));
// la guía, densa (un punto por metro), y cada punto ajustado a la línea de centro del juego
const guide = ML.alongLL.map(xy), centre = [];
for (let i = 0; i + 1 < guide.length; i++) {
  const [ax, ay] = guide[i], [bx, by2] = guide[i + 1], n = Math.max(1, Math.round(Math.hypot(bx - ax, by2 - ay) / ppm));
  for (let k = 0; k < n + (i + 2 === guide.length ? 1 : 0); k++) {
    const s2 = nearestStreet(ax + (bx - ax) * k / n, ay + (by2 - ay) * k / n);
    const last = centre[centre.length - 1];
    if (!last || Math.hypot(s2.qx - last[0], s2.qy - last[1]) > ppm * 0.6) centre.push([s2.qx, s2.qy, s2.kerb]);
  }
}
// LA EXPLANADA TERMINA DONDE TERMINA SU GUÍA; de ahí al Muelle de Cruceros la guía
// es la línea de centro del Paseo, tal como el mundo la emite
const endI = centre.length - 1;
let bendI = 0, eastI = 0;
{
  const chain = streets.filter((r) => doc.paseo.along.includes(r.name))
    .map((r) => { const q = []; for (let i = 0; i < r.pts.length; i += 2) q.push([r.pts[i], r.pts[i + 1]]); return q[0][0] <= q[q.length - 1][0] ? q : q.reverse(); })
    .sort((a, b) => a[0][0] - b[0][0]).flat();
  const kerb = 81 / 2 + ACERA, from = centre[endI][0];
  // …hasta donde la calle se abre tierra adentro: de ahí las franjas siguen DERECHAS
  const bendX = Math.min(...streets.filter((r) => r.name === doc.paseo.straightFrom).flatMap((r) => r.pts.filter((_, k) => k % 2 === 0))) - 25 * ppm;
  for (let i = 0; i + 1 < chain.length; i++) {
    const [ax, ay] = chain[i], [bx, by2] = chain[i + 1], n = Math.max(1, Math.round(Math.hypot(bx - ax, by2 - ay) / ppm));
    for (let k = 0; k < n; k++) {
      const x = ax + (bx - ax) * k / n, y = ay + (by2 - ay) * k / n, last = centre[centre.length - 1];
      if (x > from + ppm && x < Math.min(bendX, untilX) && Math.hypot(x - last[0], y - last[1]) > ppm * 0.6) centre.push([x, y, kerb]);
    }
  }
  bendI = centre.length - 1;
  const tail = centre[centre.length - 1], back = centre[centre.length - 160], run = Math.hypot(tail[0] - back[0], tail[1] - back[1]);
  const ux = (tail[0] - back[0]) / run, uy = (tail[1] - back[1]) / run;
  for (let k = 1; tail[0] + ux * k * ppm < untilX; k++) centre.push([tail[0] + ux * k * ppm, tail[1] + uy * k * ppm, kerb]);
  // EL TRAMO DEL PARQUE, al este del muelle: otra vez sobre la calle de verdad
  eastI = centre.length;
  for (let i = 0; i + 1 < chain.length; i++) {
    const [ax, ay] = chain[i], [bx, by2] = chain[i + 1], n = Math.max(1, Math.round(Math.hypot(bx - ax, by2 - ay) / ppm));
    for (let k = 0; k < n; k++) {
      const x = ax + (bx - ax) * k / n, y = ay + (by2 - ay) * k / n;
      if (x > cruPier.pts[0] - cruPier.w / 2 + 6 && x < beachX) centre.push([x, y, kerb]);   // arranca DEBAJO del muelle; la playa sigue hasta el final del asfalto
    }
  }
}
// normales suaves hacia AFUERA (el lado contrario a la piscina), y el largo recorrido
const N = centre.length, cum = [0], WINS = centre.map((_, i) => (i <= endI ? 12 : 45));
for (let i = 1; i < N; i++) cum.push(cum[i - 1] + Math.hypot(centre[i][0] - centre[i - 1][0], centre[i][1] - centre[i - 1][1]));
let side = 0;
const normal = centre.map((c, i) => {
  // (la ventana no cruza el salto entre el tramo derecho y el del parque)
  const WIN = WINS[i], lo = i >= eastI ? eastI : 0, hi = i >= eastI ? N - 1 : eastI - 1, a = centre[Math.max(lo, i - WIN)], b = centre[Math.min(hi, i + WIN)], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  let nx = -(b[1] - a[1]) / L, ny = (b[0] - a[0]) / L;
  // el lado se decide UNA vez, frente a la piscina, y se conserva: la guía va siempre en el mismo sentido
  if (!side) side = (c[0] - poolC0[0]) * nx + (c[1] - poolC0[1]) * ny < 0 ? -1 : 1;
  return [nx * side, ny * side, (b[0] - a[0]) / L, (b[1] - a[1]) / L];
});
const nearestI = ([x, y]) => { let best = 0, bd = Infinity; for (let i = 0; i < N; i++) { const d = Math.hypot(centre[i][0] - x, centre[i][1] - y); if (d < bd) { bd = d; best = i; } } return best; };
// la calle DE VERDAD, medida desde la guía recta: donde se curva hacia el León Cortés, se va tierra adentro
const inlandRaw = centre.map((c, i) => { if (i <= endI || i >= eastI) return 0; const q = nearestStreet(c[0], c[1]); return Math.min(0, (q.qx - c[0]) * normal[i][0] + (q.qy - c[1]) * normal[i][1]); });
const inland = centre.map((_, i) => { let t = 0, n = 0; for (let k = Math.max(0, i - 30); k <= Math.min(N - 1, i + 30); k++) { t += inlandRaw[k]; n++; } return t / n; });
const tipI = nearestI(xy(ML.widthM.tipAtLL));
const ease = (u) => (1 - Math.cos(Math.PI * Math.max(0, Math.min(1, u)))) / 2;
const widthAt = (i) => ppm * (i <= tipI
  ? ML.widthM.north + (ML.widthM.tip - ML.widthM.north) * ease(cum[i] / cum[tipI])
  : ML.widthM.tip + (ML.widthM.south - ML.widthM.tip) * ease((cum[i] - cum[tipI]) / (40 * ppm)));
const offset = (i, d) => [centre[i][0] + normal[i][0] * d, centre[i][1] + normal[i][1] * d];
// lo que sale de la banda: polígonos convexos, y el borde de mar es su ENVOLVENTE
// sobre cada rayo — así el piso sigue siendo UN contorno, sin costuras por dentro
const reach = (i, poly) => {
  const [ox, oy] = centre[i], [dx, dy] = normal[i]; let far = 0;
  for (let k = 0, j = poly.length - 2; k < poly.length; j = k, k += 2) {
    const ex = poly[k] - poly[j], ey = poly[k + 1] - poly[j + 1], den = dx * ey - dy * ex;
    if (Math.abs(den) < 1e-9) continue;
    const t = ((poly[j] - ox) * ey - (poly[j + 1] - oy) * ex) / den, u = ((poly[j] - ox) * dy - (poly[j + 1] - oy) * dx) / den;
    if (t > 0 && u >= 0 && u <= 1) far = Math.max(far, t);
  }
  return far;
};
// el Faro: la torre al centro de su círculo, el círculo recién pasada la acera
const plazaR = doc.faro.plazaRM * ppm;
const faroXY = offset(tipI, centre[tipI][2] + plazaR + ppm).map(Math.round);
const circle = Array.from({ length: 40 }, (_, k) => [faroXY[0] + Math.cos(k / 40 * 2 * Math.PI) * plazaR, faroXY[1] + Math.sin(k / 40 * 2 * Math.PI) * plazaR]).flat();
// el círculo del Faro NO empuja el borde: el malecón es lo bastante ancho para tenerlo adentro
const baseAt = (i) => widthAt(i);
const spurMid = (sp) => { const c = sp.polygonLL.map(xy); return [(c[0][0] + c[1][0] + c[2][0] + c[3][0]) / 4, (c[0][1] + c[1][1] + c[2][1] + c[3][1]) / 4]; };
// el Paseo, de ahí en adelante: verde contra la acera y playa al frente, las dos regulares
const kerbS = centre.map((_, i) => { let t = 0, n = 0; for (let k = Math.max(0, i - 14); k <= Math.min(N - 1, i + 14); k++) { t += centre[k][2]; n++; } return t / n; });
const PS = doc.paseo, JOIN = Math.round(PS.joinM), END = Math.round(PS.endM);
const joinK = (i) => ease((i - endI) / JOIN);
// el verde: nace en la unión y se cierra antes del tramo de los kioscos
const grow = (i) => ease(Math.min((i - endI) / JOIN, (bendI - i) / END));
// donde el verde se cierra, el malecón ocupa su franja: la plazoleta de los kioscos y los monumentos
const plazaK = (i) => (i >= eastI ? 0 : ease((i - (bendI - END)) / END));
// en el tramo de los kioscos el malecón se mide desde el cordón de la calle DE VERDAD: sigue su curva
const realKerb = (i) => Math.min(0, inland[i]) + centre[i][2];
// `plazaCurve`: si el malecón se mide desde el cordón de la calle de verdad (y se curva con ella) o sigue derecho
const warmD0 = (i) => kerbS[i] + PS.maleconM * ppm + ((PS.plazaCurve ? realKerb(i) - kerbS[i] : 0) + PS.plazaExtraM * ppm) * plazaK(i);
// LA CONCHA: su forma redonda arranca en el cordón y el malecón se abomba alrededor de ella
const conchaDef = doc.monuments.find((mo) => mo.kind === "shell" && mo.bulge);
const concha = (() => {
  if (!conchaDef) return null;
  const i = nearestI(xy(conchaDef.ll)), R = conchaDef.sizeM * ppm, d = realKerb(i) + ppm + R * 1.04, [x, y] = offset(i, d);
  return { i, R, x, y, ring: Array.from({ length: 48 }, (_, k) => [x + Math.cos(k / 48 * 2 * Math.PI) * (R * 1.04 + conchaDef.walkM * ppm), y + Math.sin(k / 48 * 2 * Math.PI) * (R * 1.04 + conchaDef.walkM * ppm)]).flat() };
})();
// …una campana suave alrededor de la Concha: sin esquinas, y siempre por fuera de su anillo
const bulge = (() => {
  if (!concha) return () => 0;
  const need = reach(concha.i, concha.ring) - warmD0(concha.i), span = (concha.R * 1.04 + conchaDef.walkM * ppm) * conchaDef.bulgeSpanX;
  return (i) => { if (i >= eastI) return 0; const dd = Math.abs(cum[i] - cum[concha.i]); return dd >= span ? 0 : need * 0.5 * (1 + Math.cos(Math.PI * dd / span)); };
})();
const warmD = (i) => { const w = warmD0(i) + bulge(i); return concha && i < eastI && Math.abs(i - concha.i) < 160 ? Math.max(w, reach(i, concha.ring)) : w; };
// la línea media del malecón: ahí van kioscos, Cañones y Capitanía
const rowD = (i) => (realKerb(i) + warmD(i)) / 2 + (doc.cruceros.row.shiftM || 0) * ppm;
// la piedra gris se angosta hasta morir contra el borde del malecón de baldosa…
const greyOutW = (i) => widthAt(endI) + (warmD(i) - widthAt(endI)) * joinK(i);
const greyIn = (i) => warmD(i) * joinK(i);
// …y el verde y la playa nacen a su lado
// el verde se angosta a nada donde empieza la plazoleta de los kioscos, y la playa se arrima con él
const greenDW = (i) => { const g = Math.max(greyOutW(i), widthAt(endI) + (kerbS[i] + PS.maleconM * ppm - widthAt(endI)) * joinK(i) + PS.greenM * ppm * joinK(i)); return g + (greyOutW(i) - g) * plazaK(i); };
// la orilla del mar NO se abomba con la Concha: la playa se angosta ahí y nunca baja de unos metros
const sandDW = (i) => Math.max(greenDW(i) - bulge(i) + PS.beachM * ppm, greenDW(i) + 6 * ppm);
// EL TRAMO DEL PARQUE: el parque es el remate del malecón; al frente, sólo playa.
// Sus dos líneas arrancan donde terminan las del tramo de los kioscos y se acomodan al parque.
const PK = doc.cruceros.park;
const along = (pt, i) => (pt[0] - centre[i][0]) * normal[i][0] + (pt[1] - centre[i][1]) * normal[i][1];
const parkOut = (() => { const i = eastI + Math.round((N - eastI) / 2); let best = i, bd = Infinity; for (let k = eastI; k < N; k++) { const dd = Math.hypot(centre[k][0] - parkP.cx, centre[k][1] - parkP.cy); if (dd < bd) { bd = dd; best = k; } } return along([parkP.cx, parkP.cy], best) + parkP.hh + 3; })();
// (ancho entero desde el primer metro: la unión con el tramo de los kioscos es un corte derecho)
// al final el MALECÓN se cierra en curva, con su piedra, contra la acera; la playa sigue derecha
// el malecón del este mide lo que el del oeste: sus dos líneas siguen las de enfrente, al otro lado del muelle
const rockW = eastI < N ? along(offset(eastI - 1, warmD(eastI - 1)), eastI) : 0, sandW = eastI < N ? along(offset(eastI - 1, sandDW(eastI - 1)), eastI) : 0;
// EL PARQUE DEL MUELLERO, en el marco de la calle: `u` a lo largo desde el eje del muelle, `v` desde el cordón
const cumE = centre.map(() => 0);
for (let i = eastI + 1; i < N; i++) cumE[i] = cumE[i - 1] + Math.hypot(centre[i][0] - centre[i - 1][0], centre[i][1] - centre[i - 1][1]);
const pierS = (() => { let best = eastI, bd = Infinity; for (let i = eastI; i < N; i++) { const dd = Math.abs(centre[i][0] - cruPier.pts[0]); if (dd < bd) { bd = dd; best = i; } } return cumE[best]; })();
const uOf = (i) => (cumE[i] - pierS) / ppm;
const iOfU = (u) => { const want = pierS + u * ppm; let lo = eastI, hi = N - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (cumE[m] < want) lo = m + 1; else hi = m; } return lo; };
const KX = MU.acrossScale, muAt = ([u, v]) => { const i = iOfU(u); return offset(i, centre[i][2] + v * KX * ppm).map(Math.round); };
const wallUV = MU.wall.slice().sort((a, b) => a[0] - b[0]), wU0 = wallUV[0][0], wU1 = wallUV[wallUV.length - 1][0];
const wallV = (u) => { for (let k = 0; k + 1 < wallUV.length; k++) { const [u0, v0] = wallUV[k], [u1, v1] = wallUV[k + 1]; if (u >= u0 && u <= u1) return v0 + (v1 - v0) * (u - u0) / ((u1 - u0) || 1); } return null; };
// las pancitas: medias elipses que salen del borde hacia la playa
const pancU0 = (() => { let best = eastI, bd = Infinity; for (let i = eastI; i < N; i++) { const dd = Math.hypot(centre[i][0] - pancAnchor[0], centre[i][1] - pancAnchor[1]); if (dd < bd) { bd = dd; best = i; } } return uOf(best) - MU.pancitas.anchorBackM; })();
const buildingAt = (name) => { for (const [, t] of [[0, tile], ...frontTiles]) for (const b of t.buildings || []) if (b.name === name) return centroid(b.pts); return null; };
let pancitas = MU.pancitas.items.map((q) => {
  const at = q.atBuilding && buildingAt(q.atBuilding);
  const u = at ? uOf(Math.max(eastI, nearestI(at))) : pancU0 + q.fromPensionadosM;
  return { ...q, u, ...(MU.pancitas[q.kind]) };
});
for (const pk of pancitas.filter((q) => q.kind === "parking")) for (let k = pancitas.length - 1; k >= 0; k--) { const q = pancitas[k]; if (q.kind !== "parking" && Math.abs(q.u - pk.u) < (q.lengthM + pk.lengthM) / 2 + 6) pancitas.splice(k, 1); }
// el borde del malecón: el muro del parque donde hay parque, el ancho vecino fuera, y una transición suave entre los dos
// más allá del parque el malecón mide lo que el parque en su punta: las pancitas salen casi desde la calle
const endV = wallUV[wallUV.length - 1][1];
const eastBase = (i) => (uOf(i) > wU1 ? centre[i][2] + endV * KX * ppm : rockW);
// LA GEOMETRÍA DE LAS PANCITAS, en un marco LOCAL y recto plantado en su centro: `u` a lo largo
// (+ hacia el Parque Marino), `v` hacia el mar, en metros. Así un círculo es un círculo y un borde
// recto es recto — en el marco de la calle, cada normal discreta lo deformaba un poco.
const circ = (half, sag) => { const R = (half * half + sag * sag) / (2 * sag); return { c: sag - R, R }; };   // segmento: cuerda en v=0
const benchCirc = (b, v0 = 0) => { const s2 = b.endM - b.midM, R = (b.endUM * b.endUM + s2 * s2) / (2 * s2); return { c: v0 + b.midM + R, R }; };   // se arquea HACIA LA CALLE
const meet = (A, B) => { const v = (A.R * A.R - B.R * B.R - A.c * A.c + B.c * B.c) / (2 * (B.c - A.c)); return [Math.sqrt(Math.max(0, A.R * A.R - (v - A.c) ** 2)), v]; };
const upper = (C, u) => C.c + Math.sqrt(Math.max(0, C.R * C.R - u * u)), lower = (C, u) => C.c - Math.sqrt(Math.max(0, C.R * C.R - u * u));
const arcUV = (C, side, u0, u1, n = 48) => Array.from({ length: n + 1 }, (_, k) => { const u = u0 + (u1 - u0) * k / n; return [u, side(C, u)]; });
const tangentAt = (i) => { const a = centre[Math.max(eastI, i - 4)], b = centre[Math.min(N - 1, i + 4)], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / L, (b[1] - a[1]) / L]; };
const roadEdge = (i) => centre[i][2] - ACERA;   // el borde del asfalto: `centre[i][2]` es el borde de MAR de la acera
const pancGeom = (q) => {
  if (q._g) return q._g;
  const i = iOfU(q.u), t = tangentAt(i), n = normal[i], o = offset(i, q.kind === "parking" ? roadEdge(i) : eastBase(i));
  const at = ([u, v]) => [o[0] + (t[0] * u + n[0] * v) * ppm, o[1] + (t[1] * u + n[1] * v) * ppm];
  const g = { i, at, t, n };
  if (q.kind === "parking") {
    // la bahía (asfalto, parte de la calle) y detrás la acera de la calle con su ancho de siempre, en un
    // RECTÁNGULO recto de punta a punta de la bahía; del borde de esa acera cuelga el segmento
    // el segmento cuelga del borde del MALECÓN; si la acera de la bahía llegara más allá, de ella
    // LA ISLA ES DOBLE: una isla cuadrada que sale del malecón con la forma de la bahía (sus costados
    // siguen las puntas de la bahía) y, de su borde, la media luna
    const baseV = (eastBase(i) - roadEdge(i)) / ppm, w = ACERA / ppm, b = q.bay, ringV = b.depthM + w, chordV = Math.max(ringV, baseV) + q.islandM;
    // sus puntas siguen el ÁNGULO de las de la bahía: cada canto corrido un ancho de acera hacia afuera
    const side = (r, k, sgn) => { const du = k - r, L = Math.hypot(du, b.depthM), nu = sgn * b.depthM / L, nv = Math.abs(du) / L;
      const p0 = [r + nu * w, nv * w]; return (v) => p0[0] + du * (v - p0[1]) / b.depthM; };   // u del borde exterior a la altura v
    const uW = side(b.roadU[0], b.kerbU[0], -1), uE = side(b.roadU[1], b.kerbU[1], 1);
    // la isla cuadrada: MÁS ANCHA que la bahía (`islandMarginM` de cada lado en su frente) para que se vea el
    // paso a los costados de la media luna; sus costados son paralelos a las puntas de la bahía
    const m = q.islandMarginM, sW = (b.kerbU[0] - b.roadU[0]) / b.depthM, sE = (b.kerbU[1] - b.roadU[1]) / b.depthM;
    const iW = (v) => b.roadU[0] - m + sW * (v - chordV), iE = (v) => b.roadU[1] + m + sE * (v - chordV);
    const square = (u) => { const lo = baseV; if (u <= iW(lo) || u >= iE(lo)) return 0;
      if (u < iW(chordV)) return lo + (chordV - lo) * (u - iW(lo)) / (iW(chordV) - iW(lo));
      if (u > iE(chordV)) return lo + (chordV - lo) * (iE(lo) - u) / (iE(lo) - iE(chordV));
      return chordV; };
    const A = circ(q.arc.halfChordM, q.arc.sagM); A.c += chordV;
    const uc = (iW(chordV) + iE(chordV)) / 2;   // la media luna, centrada en el frente de la isla cuadrada
    Object.assign(g, { baseV, ringV, chordV, A, uW, uE, iW, iE, uc, uMin: Math.min(uW(0), iW(baseV)), uMax: Math.max(uE(0), iE(baseV)), B: benchCirc(q.bench, chordV) });
    g.v = (u) => Math.max(square(u), Math.abs(u - uc) < q.arc.halfChordM ? upper(A, u - uc) : 0);
  } else {
    const half = q.lengthM / 2, A = circ(half, q.outM);
    g.A = A; g.uMin = -half; g.uMax = half;
    g.v = (u) => (Math.abs(u) < half ? upper(A, u) : 0);
    g.B = benchCirc(q.bench);
  }
  return (q._g = g);
};
// cuánto sale la pancita más allá del borde del malecón, en metros (lo que la escollera rodea)
const pancOut = (u) => Math.max(0, ...pancitas.map((q) => { const g = pancGeom(q), du = u - q.u; if (du <= g.uMin || du >= g.uMax) return 0; return q.kind === "parking" ? g.v(du) - g.baseV : g.v(du); }));
// las bancas: el patrón de la foto (4/5/4), centrado sobre el arco de bancas
const benchSpots = (B) => { const P = MU.pancitas.benches, s = []; let x = 0; P.groups.forEach((cnt, gi) => { if (gi) x += P.gapM - P.pitchM; for (let k = 0; k < cnt; k++) { s.push(x); x += P.pitchM; } }); x -= P.pitchM; return s.map((v) => (v - x / 2) / B.R); };
const parkEdge = (i) => {
  const u = uOf(i), wv = wallV(u);
  if (wv == null) return eastBase(i) + pancOut(u) * ppm;
  const park = centre[i][2] + wv * KX * ppm, k = ease((u - wU0) / MU.easeM);
  return rockW + (park - rockW) * k;
};
// el malecón se cierra donde siempre (frente al final del parque del este); la playa sigue sola hasta el final del asfalto
const closeI = (() => { let k = N - 1; while (k > eastI && centre[k][0] > eastX) k--; return k; })();
const rockE = (i) => centre[i][2] + (parkEdge(Math.min(i, closeI)) - centre[i][2]) * ease((closeI - i) / END);
// la orilla vieja de El Cocal, medida sobre el ráster al final del tramo: la nueva se le va acercando
const oldShore = (() => {
  const grid = (t) => { if (t._g) return t._g; const rle = Buffer.from(t.rle, "base64"), g = new Uint8Array(t.cols * t.rows); let o = 0; for (let k = 0; k + 1 < rle.length; k += 2) { g.fill(rle[k + 1], o, o + rle[k]); o += rle[k]; } return (t._g = g); };
  const surf = (x, y) => { const key = `${Math.floor(x / tilePx)}_${Math.floor(y / tilePx)}`; let t = key === `${tc}_${tr}` ? tile : (frontTiles.find((f) => f[0] === key) || [])[1]; if (!t) return 0; return grid(t)[Math.floor((y - t.y) / manifest.meta.cell) * t.cols + Math.floor((x - t.x) / manifest.meta.cell)]; };
  // por índice: desde la calle hacia el mar, hasta el agua abierta; luego alisada
  const raw = centre.map((c, i) => { if (i <= closeI) return 0; let last = c[2]; for (let dd = c[2]; dd < 160 * ppm; dd += manifest.meta.cell) { const [x, y] = offset(i, dd); if (surf(x, y) !== 0) last = dd; else if (dd - last > 12 * ppm) break; } return last; });
  return raw.map((_, i) => { if (i <= closeI) return 0; let t = 0, n = 0; for (let k = Math.max(closeI + 1, i - 40); k <= Math.min(N - 1, i + 40); k++) { t += raw[k]; n++; } return t / n; });
})();
// más allá del malecón la playa va de la calle a la orilla de verdad (alisada), así cubre la tierra vieja y empalma con El Cocal
const sandE = (i) => { const base = Math.max(sandW, rockE(i) + 6 * ppm); if (i <= closeI) return base; const k = ease((i - closeI) / 60); return base + (Math.max(oldShore[i], base) - base) * k; };
const greyOut = (i) => (i >= eastI ? rockE(i) : greyOutW(i));
const greenD = (i) => (i >= eastI ? rockE(i) : greenDW(i));
const sandD = (i) => (i >= eastI ? sandE(i) : sandDW(i));
const seaAt = (i) => (i <= endI ? baseAt(i) : sandD(i));
// los cinco malecones: el rectángulo de OSM, engordado, y corrido hasta que salga al mar
const spurs = ML.spurs.at.map((sp) => {
  const c = sp.polygonLL.map(xy), [cx, cy] = spurMid(sp);
  const i = nearestI([cx, cy]), K2 = ML.spurs.scale;
  const along = c.map(([x, y]) => (x - centre[i][0]) * normal[i][0] + (y - centre[i][1]) * normal[i][1]);
  // en la piedra arranca en su borde; en el Paseo, a media playa, y cruza las dos franjas
  const root = i <= endI ? baseAt(i) - 2 * ppm : greenD(i) + PS.beachM * ppm * 0.45;
  const shift = Math.max(0, root - Math.min(...along));
  const lift = (K2 - 1) * (Math.max(...along) - Math.min(...along)) / 2;   // crece hacia el mar, no hacia la calle
  return { i, poly: c.flatMap(([x, y]) => [cx + (x - cx) * K2 + normal[i][0] * (shift + lift), cy + (y - cy) * K2 + normal[i][1] * (shift + lift)]) };
});
const spurD = centre.map((_, i) => (i > endI ? 0 : Math.max(0, ...spurs.map((sp) => reach(i, sp.poly)))));
const outerD = centre.map((_, i) => Math.max(seaAt(i), spurD[i]));
const greyD = centre.map((_, i) => Math.max(baseAt(i), spurD[i]));
const outerEdge = centre.map((_, i) => offset(i, outerD[i]));
const idx = Array.from({ length: endI + 1 }, (_, i) => i);
const paseoI = Array.from({ length: eastI - endI }, (_, k) => endI + k);        // arranca EN el final de la explanada: sin rendija
const eastIdx = Array.from({ length: N - eastI }, (_, k) => eastI + k);
const joinI = paseoI.filter((i) => i - endI <= JOIN);
const band = [...idx.map((i) => [centre[i][0], centre[i][1]]), ...joinI.map((i) => offset(i, greyIn(i))), ...joinI.slice().reverse().map((i) => offset(i, greyOut(i))), ...idx.slice().reverse().map((i) => offset(i, greyD[i]))].flat().map(Math.round);
// las lenguas del Paseo: piedra desde la acera hasta su punta, cruzando verde y playa
const runs = (test, from, to) => { const out = []; let cur = null; for (let i = from; i <= to; i++) { if (test(i)) { (cur || (cur = [], out.push(cur), cur)).push(i); } else cur = null; } return out; };
const tongues = runs((i) => spurD[i] > 0, endI + JOIN + 1, N - 1).map((r) => [...r.map((i) => offset(i, centre[i][2] - 2)), ...r.slice().reverse().map((i) => offset(i, spurD[i]))].flat().map(Math.round));
const strip = (r, d0, d1) => [...r.map((i) => offset(i, d0(i))), ...r.slice().reverse().map((i) => offset(i, d1(i)))].flat().map(Math.round);
const warm = paseoI.length ? strip(paseoI, (i) => inland[i], warmD) : null;
const green = paseoI.length ? strip(paseoI, (i) => greyOut(i) - 1, greenD) : null;
// la playa: al frente del verde en el Paseo, y ENTRE lengua y lengua en la piedra
const sands = paseoI.length ? [strip(paseoI, (i) => greenD(i) - 1, sandD)] : [];
if (eastIdx.length) sands.push(strip(eastIdx, (i) => rockE(i) - 1, sandE));
// al este del muelle la franja del parque es malecón de baldosa, de la calle a la línea de piedra
const warmE = eastIdx.length ? strip(eastIdx, () => 0, rockE) : null;
const firstSpurEnd = Math.max(...idx.filter((i) => spurD[i] > 0 && i < endI - 20 && Math.abs(i - spurs[0].i) < 60), tipI);
// la playa también frente al brazo norte, desde la lengua del Faro hasta el final de la explanada
if (doc.norte.northArmBeach) { const s0 = idx.findIndex((i) => spurD[i] > 0); let e0 = s0; while (s0 >= 0 && e0 + 1 < idx.length && spurD[e0 + 1] > 0) e0++;   // hasta el final de la lengua: la arena entra debajo de ella, sin rendija
  const r = idx.filter((i) => i <= (s0 < 0 ? tipI : e0)); if (r.length > 4) sands.push(strip(r, (i) => baseAt(i) - 1, (i) => baseAt(i) + ML.cove.beachM * ppm)); }
for (const r of runs((i) => spurD[i] === 0, firstSpurEnd, endI)) if (r.length > 12) sands.push(strip(r, (i) => baseAt(i) - 1, (i) => baseAt(i) + ML.cove.beachM * ppm));
// el frente viejo que todo esto reemplaza: la plazoleta, las bandas color arena y su playa irregular
const bb = bbox([...band, ...(green || []), ...sands.flat()]);
const within = (x, y, m = 0) => x > bb.x0 - m && x < bb.x1 + m && y > bb.y0 - m && y < bb.y1 + m;
const replaced = manifest.malecon.filter((b) => within((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2));
manifest.malecon = manifest.malecon.filter((b) => !replaced.includes(b));
manifest.plazas = (manifest.plazas || []).filter((p) => p[4] !== ML.style);
if (warm) manifest.malecon.push({ polys: [warm], ang: replaced.find((b) => !b.style)?.ang ?? old.ang, ...bbox(warm), id: "punta_paseo" });
if (warmE) manifest.malecon.push({ polys: [warmE], ang: replaced.find((b) => !b.style)?.ang ?? old.ang, ...bbox(warmE), id: "punta_parque" });
manifest.malecon.push({ polys: [band], ang: old.ang, ...bbox(band), style: ML.style, kerb: false, id: "punta" });   // sin cordón: su borde de mar es la escollera y su extremo norte sigue en la acera
for (const [k, tg] of tongues.entries()) manifest.malecon.push({ polys: [tg], ang: old.ang, ...bbox(tg), style: ML.style, id: `punta_lengua_${k}` });
// la arena vieja de este tramo: los anillos que caen enteros se van; al que sigue
// hacia el este se le quitan los vértices de acá (un corte recto: es un preview)
// sólo la arena que queda DE FRENTE a la guía: lo que está más allá de sus extremos (la playa vieja de El Cocal) se queda
const seaward = (x, y) => { const i = nearestI([x, y]), dd = (x - centre[i][0]) * normal[i][0] + (y - centre[i][1]) * normal[i][1], off = Math.hypot(x - centre[i][0] - normal[i][0] * dd, y - centre[i][1] - normal[i][1] * dd); return dd > 0 && dd < FIT.oldCoastM * ppm && off < 12 * ppm; };
let sandCut = 0;
manifest.beaches = manifest.beaches.map((ring) => {
  const keep = [];
  for (let i = 0; i < ring.length; i += 2) if (!(within(ring[i], ring[i + 1], 30) && seaward(ring[i], ring[i + 1]))) keep.push(ring[i], ring[i + 1]);
  if (keep.length !== ring.length) sandCut++;
  return keep;
}).filter((ring) => ring.length >= 6);
const arms = [{ polys: [band] }, ...tongues.map((tg) => ({ polys: [tg] })), ...(warm ? [{ polys: [warm] }] : [])];
const parkingG = B0.grounds.find((g) => g.use === "parking"), parking = parkingG ? outer(parkingG.polygonLL) : [];

// las figuras: UNA fila al centro del malecón, remuestreada sobre sí misma
function row(spec, from, to, axisOf) {
  const out = [], half = spec.halfExtentM * ppm, step = spec.spacingM * ppm;
  let run = step / 2, prev = null;
  for (let i = from; i <= to; i++) {
    const d = (centre[i][2] + widthAt(i)) / 2, p = offset(i, d);
    if (prev) {
      run += Math.hypot(p[0] - prev[0], p[1] - prev[1]);
      if (run >= step) {
        run -= step;
        const fits = d - half > centre[i][2] - ppm && d + half < widthAt(i) + ppm
          && Math.hypot(p[0] - faroXY[0], p[1] - faroXY[1]) > plazaR + half * 0.7
          && !inside(p[0], p[1], parking);
        if (fits) out.push({ x: Math.round(p[0]), y: Math.round(p[1]), ang: axisOf(i) });
      }
    }
    prev = p;
  }
  return out;
}
const tangent = (i) => Math.atan2(normal[i][3], normal[i][2]);      // de norte a sur
const fans = row(ML.fans, 0, tipI, (i) => tangent(i) + Math.PI + ML.fans.leanDeg * Math.PI / 180).map((f) => ({ ...f, r: ML.fans.rM * ppm }));
const rotI = Math.min(endI, nearestI(xy(ML.rotonda.centerLL)));
const waves = row(ML.waves, tipI, ML.rotonda.asWave ? rotI + Math.round(ML.rotonda.rM * 2) : rotI - Math.round(ML.rotonda.rM), (i) => tangent(i) + ML.waves.leanDeg * Math.PI / 180).map((w) => ({ ...w, len: ML.waves.lenM * ppm }));
const floor = [band];
// la escollera: el borde de mar del brazo norte hasta rodear la lengua del Faro, y cada otra lengua
// la escollera es UNA línea: el borde de la explanada —lenguas incluidas—, la unión, y de ahí entre el malecón y el verde
// la escollera al este: donde hay una pancita, su ARCO EXACTO —muestreado por ángulo en su marco
// local—; muestreado por la calle, el tramo casi vertical de un semicírculo salía en escalones
const rockAlong = (ids, edge) => {
  const out = [], done = new Set();
  for (const i of ids) {
    const u = uOf(i), q = pancitas.find((p) => { const g = pancGeom(p), du = u - p.u; return du > g.uMin && du < g.uMax && (p.kind !== "parking" || g.v(du) > g.baseV); });
    if (!q) { out.push(offset(i, edge(i))); continue; }
    if (done.has(q)) continue; done.add(q);
    const g = pancGeom(q), arc = (v0, a1 = 1) => { const a0 = Math.acos(Math.max(-1, Math.min(1, (v0 - g.A.c) / g.A.R))); return Array.from({ length: 49 }, (_, k) => { const a = -a0 + 2 * a0 * k / 48; return g.at([(g.uc || 0) + g.A.R * Math.sin(a), g.A.c + g.A.R * Math.cos(a)]); }); };
    if (q.kind !== "parking") { out.push(...arc(0)); continue; }
    // el parqueo: la piedra rodea la isla cuadrada por sus costados y su frente, y sale por la media luna
    const hc = q.arc.halfChordM;
    out.push(g.at([g.iW(g.baseV), g.baseV]), g.at([g.iW(g.chordV), g.chordV]), g.at([g.uc - hc, g.chordV]), ...arc(g.chordV), g.at([g.uc + hc, g.chordV]), g.at([g.iE(g.chordV), g.chordV]), g.at([g.iE(g.baseV), g.baseV]));
  }
  return out;
};
const riprap = [{ id: "escollera", pts: [...idx.map((i) => offset(i, greyD[i])), ...(PS.riprap ? [...paseoI.map((i) => offset(i, greyOut(i))), ...rockAlong(eastIdx.filter((i) => i <= closeI + 2), greyOut)] : [])].flat().map(Math.round), w: ML.riprap.widthM * ppm }];

// ---- manifest.punta: lo que `c2d/punta.js` pinta
const rot = offset(rotI, (centre[rotI][2] + widthAt(rotI)) / 2).map(Math.round);
const punta = {
  grounds: [...(B0.simple ? inletRings.map((pts, k) => ({ id: `balneario_cuadra_${k}`, use: "lawn", pts, dilate: B0.lawnDilateM * ppm })) : []), ...B0.grounds.filter((g) => !(B0.simple && g.id === "balneario_grounds")).map((g) => ({ id: g.id, use: g.use, pts: g.use === "parking" ? parking : groundOf(g) }))],
  pools: B0.pools.map((p) => ({ id: p.id, use: p.use, zone: !!p.zone, pts: rigid(p.polygonLL) })),
  walls: B0.walls.map((l) => ({ id: l.id, pts: rigid(l.polylineLL) })),
  islands: B0.islands.map((g) => ({ id: g.id, use: g.use, pts: rigid(g.polygonLL) })),
  fans, waves,
  riprap,
  sands: sands.map((pts) => ({ pts })),
  greens: green ? [{ pts: green, type: PS.green }] : [],
  rotondas: ML.rotonda.asWave ? [] : [{ x: rot[0], y: rot[1], r: ML.rotonda.rM * ppm }],
  discs: [{ x: faroXY[0], y: faroXY[1], r: plazaR }],
  fun: B0.simple ? [] : B0.fun.map((f) => (f.pathLL ? { kind: f.kind, color: f.color, pts: rigid(f.pathLL) } : { kind: f.kind, color: f.color, x: shrink(xy(f.ll))[0], y: shrink(xy(f.ll))[1] })),
  props: B0.simple ? [] : B0.props.map((p) => (p.polygonLL ? { kind: p.kind, pts: rigid(p.polygonLL) } : { kind: p.kind, x: shrink(xy(p.ll))[0], y: shrink(xy(p.ll))[1] })),
};
Object.assign(punta, bbox([...punta.grounds.flatMap((g) => g.pts), ...floor.flat(), ...sands.flat(), ...tongues.flat(), ...(green || [])]));
const G = punta.grounds[0].pts;

// ---- el manifest parchado: la ensenada deja de existir y el Faro va a su torre
const B = manifest.balneario;
const inBaln = (poly) => {
  const xs = poly.filter((_, i) => i % 2 === 0), ys = poly.filter((_, i) => i % 2 === 1);
  return B && Math.min(...xs) >= B.x0 - 60 && Math.max(...xs) <= B.x1 + 60 && Math.min(...ys) >= B.y0 - 60 && Math.max(...ys) <= B.y1 + 60;
};
const dropped = { waters: manifest.waters.filter(inBaln).length, parcels: 0, buildings: 0 };
manifest.waters = manifest.waters.filter((p) => !inBaln(p));
manifest.greens = (manifest.greens || []).filter((g) => !(g.type === "pool" && inBaln(g.pts)));
delete manifest.balneario;
manifest.parcels = manifest.parcels.filter((p) => { const hit = inside(p.cx, p.cy, G); dropped.parcels += hit; return !hit; });
const tower = faroXY, poolC = centroid(punta.pools[0].pts);
for (const lm of manifest.landmarks) {
  if (lm.id === "faro") { lm.x = tower[0]; lm.y = tower[1]; lm.scale = doc.faro.scale; lm.commas = []; lm.rim = []; }   // comas y piedras viejas: las reemplazan las figuras y la escollera nueva
  if (lm.id === "balneario") { lm.x = Math.round(poolC[0]); lm.y = Math.round(poolC[1]); }
}
// EL MUELLE SE QUEDA: nace en el borde del malecón nuevo, y su calle auxiliar sigue
// ahí, manejable y sin pintar — un huevo de pascua
const MUE = doc.muelle, pier = manifest.piers.find((q) => q.id === MUE.pier);
const lane = manifest.kioskPaths.find((k) => Math.hypot(k.pts[0] - pier.pts[0], k.pts[1] - pier.pts[1]) < 30 || Math.hypot(k.pts[2] - pier.pts[0], k.pts[3] - pier.pts[1]) < 30);
if (lane) {
  lane.hidden = !!MUE.hiddenLane;
  const far = Math.hypot(lane.pts[0] - pier.pts[0], lane.pts[1] - pier.pts[1]) < 30 ? 0 : 2, near = 2 - far;
  const [sx, sy, ex, ey] = [lane.pts[near], lane.pts[near + 1], lane.pts[far], lane.pts[far + 1]];
  let last = 0;                                  // dónde sale la calle del piso: ahí arranca la madera
  for (let u = 0; u <= 1; u += 0.01) if (inside(sx + (ex - sx) * u, sy + (ey - sy) * u, band)) last = u;
  pier.pts[0] = Math.round(sx + (ex - sx) * (last - 0.03)); pier.pts[1] = Math.round(sy + (ey - sy) * (last - 0.03));
}
// LA COSTA VIEJA: lo que queda de tierra más allá del frente nuevo sigue siendo TIERRA
// en el ráster. El build lo devolverá al mar; acá se tapa con una franja de agua.
{
  const all = Array.from({ length: N }, (_, i) => i);
  seaPatch.push(strip(all, (i) => outerD[i] + 1, (i) => outerD[i] + doc.seaPatch.widthM * ppm));
}
// ---- LA ENTRADA DEL MUELLE DE CRUCEROS
const CR = doc.cruceros;
let capAt = null, capRow = null;
{
  // el muelle se corre al norte hasta el final de su calle: una sola línea, y la playa pasa por debajo
  const st = streets.filter((r) => r.name === CR.street).map((r) => [[r.pts[0], r.pts[1]], [r.pts[r.pts.length - 2], r.pts[r.pts.length - 1]]]).flat()
    .sort((a, b) => Math.hypot(a[0] - cruPier.pts[0], a[1] - cruPier.pts[1]) - Math.hypot(b[0] - cruPier.pts[0], b[1] - cruPier.pts[1]))[0];
  cruPier.pts[0] = st[0]; cruPier.pts[1] = st[1] - 4;
  // el muelle mide de ancho lo que su arco; la estructura blanca sale y la caseta azul ocupa su sitio
  const cstreet = streets.find((r) => r.name === CR.street);
  cruPier.w = Math.round(CR.gate.fitStreet && cstreet ? cstreet.w + 2 * ACERA : CR.gate.widthM * ppm);
  const hx0 = Math.round(cruPier.pts[0] - (cruPier.w / 2 + 17 * ppm)), ci = Math.min(eastI - 1, nearestI([hx0, cruPier.pts[1] + 60])), hutY0 = Math.round(offset(ci, warmD(ci) - 9 * ppm)[1]);
  manifest.landmarks = manifest.landmarks.filter((q) => q.id !== CR.dropLandmark);
  // las banderas, a los dos lados del muelle
  // las banderas, a medio camino entre dos luces del muelle (la misma receta que las pone)
  const lampSpec = JSON.parse(readFileSync("src/assets/materials.json", "utf8")).pier[cruPier.style].lamp;
  punta.flags = [];
  // cada `everyGaps` tramos de luz, de la boca a la punta: medio tramo después de una luz, nunca encima de otra
  // las luces van alternando de lado (`pierLamps`): la k-ésima en `start + k·gap`, del lado −1 si k es par
  // (normal (−uy, ux) del muelle). Cada bandera va en medio de dos luces SEGUIDAS DE SU LADO —o sea a la altura
  // de la luz de enfrente—, así que también alternan y nunca quedan en parejas
  { const P0 = cruPier.pts, n = P0.length, len = Math.hypot(P0[n - 2] - P0[0], P0[n - 1] - P0[1]), ux = (P0[n - 2] - P0[0]) / len, uy = (P0[n - 1] - P0[1]) / len, nx = -uy, ny = ux, off = cruPier.w / 2 - lampSpec.sideInset;
    const lamps = []; for (let d = lampSpec.start; d < len - lampSpec.endInset; d += lampSpec.gap) lamps.push(d);
    // la bandera se para donde se para la luz: sobre el pilote, que va bajo el PIE del poste de la luz
    const LT = JSON.parse(readFileSync("src/assets/lights.json", "utf8")).types[lampSpec.type], foot = Math.max(0, ...((LT && LT.parts) || []).flatMap((p) => (p.pts || []).map((q) => Number(q[1]) || 0)));
    for (let k = 0; k + 2 < lamps.length; k++) { const side = k % 2 ? 1 : -1, d = (lamps[k] + lamps[k + 2]) / 2;
      const country = CR.flags.countries[k % CR.flags.countries.length];
      punta.flags.push({ x: Math.round(P0[0] + ux * d + nx * side * off), y: Math.round(P0[1] + uy * d + ny * side * off + foot), country }); } }
  punta.gates = [{ x: cruPier.pts[0], y: cruPier.pts[1] + 10, w: cruPier.w, ang: 0, text: CR.gate.text }];
  // la Capitanía, donde OSM tiene el edificio del MOPT
  for (const [, nb] of frontTiles) {
    const b = (nb.buildings || []).find((q) => q.name === CR.capitania.replacesBuilding);
    if (!b) continue;
    const [bx, by3] = centroid(b.pts);
    nb.buildings = nb.buildings.filter((q) => q !== b);
    for (const lm of manifest.landmarks) if (lm.id === CR.capitania.landmark) { lm.x = Math.round(bx); lm.y = Math.round(by3 + CR.capitania.southM * ppm); capAt = [lm.x, lm.y]; }
  }
  manifest.parcels = manifest.parcels.filter((q) => q.id !== CR.capitania.dropParcel);
  // LA FILA DE LA CAPITANÍA: kioscos y Cañones van a su misma distancia de la calle
  { const ic = Math.min(eastI - 1, nearestI(capAt));
    if (CR.capitania.onRow) { const [, ry] = offset(ic, rowD(ic)); capAt = [capAt[0], Math.round(ry)]; for (const lm of manifest.landmarks) if (lm.id === CR.capitania.landmark) lm.y = capAt[1]; }
    capRow = along(capAt, ic); }
  // la caseta, en la columna de la Capitanía: al sur de ella y un poco más al norte de donde estaba
  { const ic = Math.min(eastI - 1, nearestI(capAt)), [, rockY] = offset(ic, warmD(ic) - 3 * ppm); cruPier.hutAt = [capAt[0], Math.round(Math.min(rockY, capAt[1] + CR.caseta.southM * ppm))]; }
  if (CR.park.dropParcel) manifest.parcels = manifest.parcels.filter((q) => q.id !== CR.park.parcel);
  manifest.piers = manifest.piers.filter((q) => !CR.dropPiers.includes(q.id));
  // los kioscos suben al malecón de baldosa; su calle auxiliar se queda, sin pintar
  for (const id of CR.kiosks.ids) {
    const lm = manifest.landmarks.find((q) => q.id === id);
    const lane = manifest.kioskPaths.find((k) => Math.hypot(k.pts[0] - lm.x, k.pts[1] - lm.y) < 30 || Math.hypot(k.pts[2] - lm.x, k.pts[3] - lm.y) < 30);
    const i = Math.min(eastI - 1, nearestI([lm.x, lm.y])), [nx2, ny2] = offset(i, rowD(i)).map(Math.round);
    // la calle auxiliar: CORTA, del borde de la calzada derecho al kiosco, no hasta donde llegaba antes
    // contrato del juego (tests/test_content): la calle va DEL kiosco A la calle pública, y la recogida es su punta de calle
    const [kx2, ky2] = offset(i, realKerb(i) - ACERA - 12).map(Math.round);
    if (lane) { lane.pts = [nx2, ny2, kx2, ky2]; lane.surface = "paved"; lane.hidden = !!CR.kiosks.hiddenLanes; }
    else manifest.kioskPaths.push({ pts: [nx2, ny2, kx2, ky2], surface: "paved", hidden: !!CR.kiosks.hiddenLanes });
    lm.spawn = [kx2, ky2];
    lm.x = nx2; lm.y = ny2;
  }
}
if (B0.simple) manifest.pois = (manifest.pois || []).filter((q) => !(inletRings.some((r) => inside(q.x, q.y, r)) || inside(q.x, q.y, groundsRaw)));
// los clientes que el mar redibujado dejó en el agua: al malecón, pasada la acera, a su misma altura
for (const id of (doc.customers && doc.customers.toMalecon) || []) {
  const c = (manifest.customers || []).find((q) => q.id === id);
  if (!c) { console.warn(`[punta-preview] cliente ${id}: no está en el mundo`); continue; }
  const i = Math.min(eastI - 1, nearestI([c.x, c.y])), [x, y] = offset(i, realKerb(i) + doc.customers.inM * ppm).map(Math.round);
  console.log(`[punta-preview] cliente ${id}: (${c.x}, ${c.y}) -> (${x}, ${y}) sobre el malecón`);
  c.x = x; c.y = y;
}
// LA BAHÍA DEL FARO, con la MISMA forma que la del Parque Marino: un trapecio de asfalto pegado a la calle,
// con las puntas en diagonal, la acera de la calle rodeándolo con su caño y los cajones en batería contra su
// fondo. Va donde la Calle 39 (angosta) empalma con el Paseo de los Turistas (ancho) y se traga la pancita del
// remate de la Avenida Centenario. El marco: el arranque del Paseo, `u` a lo largo, `v` hacia la explanada,
// en metros; el borde del asfalto es el de la Calle 39 antes del empalme y el del Paseo después.
if (doc.faroBay) {
  const FB = doc.faroBay, wide = streets.find((r) => r.name === FB.wide && streets.some((b) => b.name === FB.narrow && Math.hypot(b.pts[0] - r.pts[0], b.pts[1] - r.pts[1]) < 2)),
    narrow = wide && streets.find((b) => b.name === FB.narrow && Math.hypot(b.pts[0] - wide.pts[0], b.pts[1] - wide.pts[1]) < 2);
  if (!wide || !narrow) console.warn(`[punta-preview] bahía del Faro: no encontré el empalme ${FB.wide} / ${FB.narrow}`);
  else {
    const ox = wide.pts[0], oy = wide.pts[1], L = Math.hypot(wide.pts[2] - ox, wide.pts[3] - oy), tx = (wide.pts[2] - ox) / L, ty = (wide.pts[3] - oy) / L, nx = -ty * FB.side, ny = tx * FB.side;
    const at = ([u, v]) => [ox + (tx * u + nx * v) * ppm, oy + (ty * u + ny * v) * ppm], Rb = (pts) => pts.flatMap(at).map((x) => Math.round(x * 10) / 10);
    const e1 = narrow.w / 2 / ppm, e2 = wide.w / 2 / ppm, w = ACERA / ppm, b = FB.bay, K = e2 + b.depthM;   // e1/e2: borde del asfalto antes/después del empalme
    const side = (r, rv, k, sgn) => { const du = k - r, dv = K - rv, Ln = Math.hypot(du, dv), nu = sgn * dv / Ln, nv = Math.abs(du) / Ln, p0 = [r + nu * w, rv + nv * w]; return (v) => p0[0] + du * (v - p0[1]) / dv; };
    const uW = side(b.roadU[0], e1, b.kerbU[0], -1), uE = side(b.roadU[1], e2, b.kerbU[1], 1), o = 0.3;
    const ring = Rb([[uW(e1 - o), e1 - o], [uW(K + w), K + w], [uE(K + w), K + w], [uE(e2 - o), e2 - o], [0, e2 - o], [0, e1 - o]]);
    // el caño de la punta oeste arranca donde termina el ASFALTO DIBUJADO: ahí cae el disco del remate de la
    // Avenida Centenario, que sale más allá del borde de la Calle 39. Se pregunta al TRAZO de las calles (cada
    // una es una línea de su ancho con remates redondos, como se pinta), no al ráster: sus celdas miden 1,6 m
    // y con ellas el caño seguía asomando un pelito. Se busca en los DOS cantos de la banda del caño —el de la
    // bahía y el de afuera— y el recorte une esos dos puntos, que siguen el borde de la calle.
    const onAsphalt = (x, y) => streets.some((r) => { const h = r.w / 2; for (let k = 0; k + 3 < r.pts.length; k += 2) { const ax = r.pts[k], ay = r.pts[k + 1], dx = r.pts[k + 2] - ax, dy = r.pts[k + 3] - ay, L2 = dx * dx + dy * dy || 1, t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / L2)); if (Math.hypot(x - ax - t * dx, y - ay - t * dy) < h) return true; } return false; });
    const du = b.kerbU[0] - b.roadU[0], dv = K - e1, Ld = Math.hypot(du, dv), cano = CANO_PX_WORLD / ppm, nu = -dv / Ld * cano, nv = du / Ld * cano;
    const leave = (u0, v0) => { for (let f = 0; f <= 1; f += 0.005) { const p = [u0 + du * f, v0 + dv * f]; if (!onAsphalt(...at(p))) return [u0 + du * (f + 0.1 / Ld), v0 + dv * (f + 0.1 / Ld)]; } return [u0 + du, v0 + dv]; };
    const pIn = leave(b.roadU[0], e1), pOut = leave(b.roadU[0] + nu, e1 + nv);
    const canoClip = Rb([pOut, [uW(K + w), K + w], [uE(K + w), K + w], [uE(e2), e2], [0, e2], [0, e1], pIn]);
    const st = []; for (let k = 0; k <= b.stalls.count; k++) { const u = b.stalls.u[0] + (b.stalls.u[1] - b.stalls.u[0]) * k / b.stalls.count; st.push(Rb([[u, K - b.stallM], [u, K]])); }
    punta.bays = [{ id: "bahia_faro", ring, canoClip, stamps: [ring], stallLines: st,
      bay: Rb([[b.roadU[0], e1 - o], [0, e1 - o], [0, e2 - o], [b.roadU[1], e2 - o], [b.kerbU[1], K], [b.kerbU[0], K]]),
      cano: Rb([[b.roadU[0], e1 - o], [b.kerbU[0], K], [b.kerbU[1], K], [b.roadU[1], e2 - o]]) }];
    // una señal de tránsito que quedó dentro de la bahía estorba un cajón: fuera
    { const bp = punta.bays[0].bay, n0 = manifest.signs.length; manifest.signs = manifest.signs.filter((q) => !inside(q.x, q.y, bp)); if (manifest.signs.length < n0) console.log(`[punta-preview] bahía del Faro: ${n0 - manifest.signs.length} señal(es) fuera de los cajones`); }
    console.log(`[punta-preview] bahía del Faro: ${b.stalls.count} cajones, ${Math.round(b.kerbU[1] - b.kerbU[0])} m de fondo, en ${ox},${oy}`);
  }
}
// ---- EL NORTE: de la explanada a la terminal de ferris, por la Avenida 3
{
  const NO = doc.norte, d0 = [centre[0][0] - centre[8][0], centre[0][1] - centre[8][1]], L0 = Math.hypot(...d0);
  let dir = [d0[0] / L0, d0[1] / L0], p = [centre[0][0], centre[0][1]], nrm = [normal[0][0], normal[0][1]];
  const nc = [[centre[0][0], centre[0][1], centre[0][2], normal[0][0], normal[0][1]]];   // [x, y, kerb, nx, ny] — arranca EN el final de la explanada
  for (let k = 0; k < 600 && p[0] < NO.untilX; k++) {
    const q = nearestStreet(p[0] + dir[0] * ppm, p[1] + dir[1] * ppm), np = [q.qx, q.qy], L = Math.hypot(np[0] - p[0], np[1] - p[1]) || 1;
    dir = [(np[0] - p[0]) / L, (np[1] - p[1]) / L];
    let n2 = [-dir[1], dir[0]]; if (n2[0] * nrm[0] + n2[1] * nrm[1] < 0) n2 = [-n2[0], -n2[1]];
    nrm = n2; p = np; nc.push([p[0], p[1], q.kerb, nrm[0], nrm[1]]);
  }
  const M2 = nc.length, sm = nc.map((_, i) => { let x = 0, y = 0; for (let k = Math.max(0, i - 15); k <= Math.min(M2 - 1, i + 15); k++) { x += nc[k][3]; y += nc[k][4]; } const L = Math.hypot(x, y) || 1; const k = Math.min(1, i / 25); const bx = normal[0][0] * (1 - k) + x / L * k, by = normal[0][1] * (1 - k) + y / L * k, B = Math.hypot(bx, by) || 1; return [bx / B, by / B]; });
  const off = (i, dd) => [nc[i][0] + sm[i][0] * dd, nc[i][1] + sm[i][1] * dd];
  const ncum = [0]; for (let i = 1; i < M2; i++) ncum.push(ncum[i - 1] + Math.hypot(nc[i][0] - nc[i - 1][0], nc[i][1] - nc[i - 1][1]));
  const total = ncum[M2 - 1] || 1, prof = NO.beachM;
  const beachEnd = total - 40 * ppm;   // la playa se cierra antes; lo último va debajo del patio
  const depth = (i) => { const f = Math.min(1, ncum[i] / (total - 40 * ppm)); for (let k = 0; k + 1 < prof.length; k++) if (f >= prof[k][0] && f <= prof[k + 1][0]) return (prof[k][1] + (prof[k + 1][1] - prof[k][1]) * (f - prof[k][0]) / (prof[k + 1][0] - prof[k][0])) * ppm; return prof[prof.length - 1][1] * ppm; };
  const J = NO.joinM * ppm, w0 = widthAt(0);
  // la explanada se cierra en curva contra la acera; la arena nace a su lado
  const greyN = (i) => { const k = ease(ncum[i] / J), side = NO.sidewalkM + (NO.endPaveM - NO.sidewalkM) * (1 - ease((total - ncum[i] - 40 * ppm) / (NO.endCurveM * ppm))); return w0 + (nc[i][2] + side * ppm - w0) * k; };
  // continua con la playa del brazo norte, y se cierra en curva antes del patio
  const endK = (i) => ease((beachEnd - ncum[i]) / (NO.endCurveM * ppm));
  // arranca con el fondo de la playa del brazo norte (sin costura) y crece hacia el perfil medido
  const startD = w0 + ML.cove.beachM * ppm, blendK = (i) => ease(ncum[i] / (60 * ppm));
  const sandN = (i) => { const g = greyN(i), prof2 = Math.max(g + 2 * ppm, nc[i][2] + depth(i)), full = startD + (prof2 - startD) * blendK(i); return g + (Math.max(full, g + 2 * ppm) - g) * endK(i); };
  const ids = nc.map((_, i) => i), str = (d0f, d1f) => [...ids.map((i) => off(i, d0f(i))), ...ids.slice().reverse().map((i) => off(i, d1f(i)))].flat().map(Math.round);
  const acera = str(() => 0, greyN);
  manifest.malecon.push({ polys: [acera], ang: old.ang, ...bbox(acera), style: ML.style, kerb: false, id: "norte_acera" });
  punta.sands.push({ pts: str((i) => greyN(i) - 1, sandN) });
  const jIds = ids.filter((i) => ncum[i] <= J * 1.1);
  punta.riprap.push({ id: "escollera_norte", pts: jIds.map((i) => off(i, greyN(i))).flat().map(Math.round), w: ML.riprap.widthM * ppm });
  seaPatch.push(str((i) => sandN(i) + 1, (i) => sandN(i) + doc.seaPatch.widthM * ppm));
  // EL MUELLE DEL FARO SE MUDA AQUÍ: de la acera, a través de la playa, mar adentro con su largo de siempre
  if (MUE.moveTo && MUE.moveTo.stretch === "norte") {
    const fp = manifest.piers.find((q) => q.id === MUE.pier), fi = Math.round((M2 - 1) * MUE.moveTo.atFraction);
    const len0 = Math.hypot(fp.pts[2] - fp.pts[0], fp.pts[3] - fp.pts[1]), a0 = greyN(fi) - 1 * ppm;
    const [sx, sy] = off(fi, a0), [ex, ey] = off(fi, sandN(fi) - MUE.moveTo.endOnBeachM * ppm);
    fp.pts = [Math.round(sx), Math.round(sy), Math.round(ex), Math.round(ey)];
    const L = Math.hypot(ex - sx, ey - sy), kb = MUE.moveTo.kioskBackM * ppm;
    const kio = manifest.landmarks.find((q) => q.id === MUE.kiosk);
    if (kio) { kio.x = Math.round(ex - (ex - sx) / L * kb); kio.y = Math.round(ey - (ey - sy) / L * kb); kio.spawn = [Math.round(sx + (ex - sx) * 0.45), Math.round(sy + (ey - sy) * 0.45)]; }   // el punto de recogida, sobre la madera del muelle, no en la calle
    // la calle auxiliar: de la calle al arranque del muelle, manejable y sin pintar
    const ln = manifest.kioskPaths.find((k) => k.hidden && Math.hypot(k.pts[0] - 23735, k.pts[1] - 19415) < 400) || manifest.kioskPaths.find((k) => k.hidden);
    const [lx, ly] = off(fi, nc[fi][2] - ACERA);
    // del ancho del muelle, para que se entre derecho
    if (ln) { ln.pts = [Math.round(lx), Math.round(ly), Math.round(sx), Math.round(sy)]; ln.w = fp.w; }
    else manifest.kioskPaths.push({ pts: [Math.round(lx), Math.round(ly), Math.round(sx), Math.round(sy)], surface: "paved", hidden: true, w: fp.w });
    console.log(`[punta-preview] muelle del Faro al norte: ${Math.round(L / ppm)} m`);
  }
  // LA TERMINAL: un patio de asfalto redondeado alrededor de sus calles de ingreso y las rampas
  const T = NO.terminal, P0 = [];
  const allRoads = [tile, ...frontTiles.map((f) => f[1])].flatMap((t) => t.roads || []);
  for (const r of allRoads.filter((r) => T.roads.includes(r.name))) for (let k = 0; k < r.pts.length; k += 2) P0.push([r.pts[k], r.pts[k + 1]]);

  { const avR = allRoads.filter((r) => r.name === NO.along); const xs = P0.map((q) => q[0]); const x0 = Math.min(...xs), x1 = Math.max(...xs);
    for (const r of avR) for (let k = 0; k + 3 < r.pts.length; k += 2) for (const x of [x0, x1]) { const ax = r.pts[k], ay = r.pts[k + 1], bx = r.pts[k + 2], by2 = r.pts[k + 3]; if ((x - ax) * (x - bx) <= 0 && ax !== bx) P0.push([x, ay + (by2 - ay) * (x - ax) / (bx - ax) - r.w / 2]); } }
  if (T.eastToX) { for (const r of allRoads.filter((q) => q.name === NO.along)) for (let k = 0; k + 3 < r.pts.length; k += 2) { const ax = r.pts[k], ay = r.pts[k + 1], bx = r.pts[k + 2], by2 = r.pts[k + 3], x = T.eastToX; if ((x - ax) * (x - bx) <= 0 && ax !== bx) { const yk = ay + (by2 - ay) * (x - ax) / (bx - ax) - r.w / 2; P0.push([x, yk], [x - 6 * ppm, yk - 22 * ppm]); } } }
  // la Avenida 3 es el borde de tierra: ni el patio ni su mar pasan de su cordón de mar
  const avAll = allRoads.filter((r) => r.name === NO.along);
  const avEdge = (x) => { for (const r of avAll) for (let k = 0; k + 3 < r.pts.length; k += 2) { const ax = r.pts[k], ay = r.pts[k + 1], bx = r.pts[k + 2], by2 = r.pts[k + 3]; if ((x - ax) * (x - bx) <= 0 && ax !== bx) return ay + (by2 - ay) * (x - ax) / (bx - ax) - r.w / 2; } return Infinity; };
  const pads = {};
  // EL PATIO: la envolvente de sus puntos, engordada con lados rectos y esquinas en arco, y con su borde de tierra en la calle
  const buildYard = (P0) => {
    const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
    const hull = (() => { const pts = P0.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]), lo = [], up = [];
      for (const q of pts) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
      for (const q of pts.slice().reverse()) { while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop(); up.push(q); }
      return lo.slice(0, -1).concat(up.slice(0, -1)); })();
    // engordada y redondeada de verdad: lados rectos paralelos a la envolvente y esquinas en arco
    const hx = hull.reduce((a, q) => a + q[0], 0) / hull.length, hy = hull.reduce((a, q) => a + q[1], 0) / hull.length, pad = T.padM * ppm, yard = [];
      pads.pad = pad;
    const ccw = hull.reduce((a, q, k) => { const n = hull[(k + 1) % hull.length]; return a + (q[0] * n[1] - n[0] * q[1]); }, 0) > 0 ? 1 : -1;
    for (let k = 0; k < hull.length; k++) {
      const pv = hull[(k - 1 + hull.length) % hull.length], q = hull[k], nx2 = hull[(k + 1) % hull.length];
      const n1 = [(q[1] - pv[1]) * ccw, -(q[0] - pv[0]) * ccw], n2 = [(nx2[1] - q[1]) * ccw, -(nx2[0] - q[0]) * ccw];
      const L1 = Math.hypot(...n1) || 1, L2 = Math.hypot(...n2) || 1;
      let a1 = Math.atan2(n1[1] / L1, n1[0] / L1), a2 = Math.atan2(n2[1] / L2, n2[0] / L2);
      while (a2 - a1 > Math.PI) a2 -= 2 * Math.PI; while (a2 - a1 < -Math.PI) a2 += 2 * Math.PI;
      const steps = Math.max(1, Math.ceil(Math.abs(a2 - a1) / 0.15));
      for (let j = 0; j <= steps; j++) { const a = a1 + (a2 - a1) * j / steps; yard.push([q[0] + Math.cos(a) * pad, q[1] + Math.sin(a) * pad]); }
    }
    // el patio llega hasta debajo de la calle (que lo tapa): ni agua ni tierra vieja entre los dos
    // y su borde de tierra ES la calle: lo que quede cerca de la Avenida 3 baja hasta debajo de su acera, sin cuñas
    for (const q of yard) { const e = avEdge(q[0]); if (Number.isFinite(e) && q[1] > e - 22 * ppm) q[1] = e + 2 * ACERA; else q[1] = Math.min(q[1], e + 2 * ACERA); }
    return { yard, hull, hx, hy };
  };
  // LAS RAMPAS SON PARTE DEL PATIO: un primer patio da dónde sale cada rampa; su frente (a escuadra, del ancho de la rampa)
  // entra a la envolvente y el patio se rehace con él, así una sola escollera lo rodea todo
  const termRoads = allRoads.filter((r) => T.roads.includes(r.name));
  const rampDir = (fid, rname) => { const r = termRoads.find((q) => q.name === rname), f = manifest.ferries.find((q) => q.id === fid); if (!r || !f) return null;
    const A = [r.pts[0], r.pts[1]], B = [r.pts[r.pts.length - 2], r.pts[r.pts.length - 1]], endAtB = Math.hypot(B[0] - f.berth[0], B[1] - f.berth[1]) < Math.hypot(A[0] - f.berth[0], A[1] - f.berth[1]);
    const e = endAtB ? B : A, pv = endAtB ? [r.pts[r.pts.length - 4], r.pts[r.pts.length - 3]] : [r.pts[2], r.pts[3]];
    const dl = Math.hypot(e[0] - pv[0], e[1] - pv[1]) || 1, th = ((T.rotDeg || {})[fid] || 0) * Math.PI / 180, ux0 = (e[0] - pv[0]) / dl, uy0 = (e[1] - pv[1]) / dl;
    return { e, f, ux: ux0 * Math.cos(th) - uy0 * Math.sin(th), uy: ux0 * Math.sin(th) + uy0 * Math.cos(th) }; };
  const exitYard = (yd, e, ux, uy) => { const yp = yd.flat(); let st = [...e]; for (let k = 0; k < 400 && inside(st[0], st[1], yp); k++) st = [st[0] + ux * ppm * 0.5, st[1] + uy * ppm * 0.5]; return st; };
  const rampFace = {};
  const RAMPS = [["paquera", "ramp_paquera", "Ingreso Ferry Paquera"], ["naranjo", "ramp_naranjo", "Ingreso Ferry Playa Naranjo"]];
  // dónde estaba cada rampa, ANTES de que el bucle de abajo las saque del manifest: los toldos se
  // paran a su lado. Buscarlas después daba `undefined` y los dos caían al mismo punto de respaldo.
  const rampAt = Object.fromEntries(RAMPS.map(([, rid]) => { const q = manifest.piers.find((pp) => pp.id === rid); return [rid, q ? [q.pts[0], q.pts[1]] : null]; }));
  const Y = buildYard(P0), { hull, hx, hy } = Y;
  // LAS BASES DE LAS RAMPAS SON PARTE DEL PATIO: un cuadro que sobresale del borde, a escuadra con su rampa,
  // y el contorno del patio le da la vuelta — así la escollera rodea la base y pasa POR DEBAJO de la rampa
  const dense = []; { const R = Y.yard; for (let k = 0; k < R.length; k++) { const a2 = R[k], b2 = R[(k + 1) % R.length], n = Math.max(1, Math.ceil(Math.hypot(b2[0] - a2[0], b2[1] - a2[1]) / ppm)); for (let j = 0; j < n; j++) dense.push([a2[0] + (b2[0] - a2[0]) * j / n, a2[1] + (b2[1] - a2[1]) * j / n]); } }
  let yard = dense;
  for (const [fid, , rname] of RAMPS) {
    const d = rampDir(fid, rname); if (!d) continue;
    const st = exitYard(yard, d.e, d.ux, d.uy), [inM, sideM] = T.abutmentM, out = (T.baseOutM || inM * 0.45 + ML.riprap.widthM / 2) * ppm;
    const hw = 23 + sideM * ppm, px2 = -d.uy, py2 = d.ux;   // 23 = media plataforma (la receta mide 46 de través)
    const a0 = [st[0] - d.ux * inM * ppm, st[1] - d.uy * inM * ppm], a1 = [st[0] + d.ux * out, st[1] + d.uy * out];
    const rect = [a0[0] + px2 * hw, a0[1] + py2 * hw, a1[0] + px2 * hw, a1[1] + py2 * hw, a1[0] - px2 * hw, a1[1] - py2 * hw, a0[0] - px2 * hw, a0[1] - py2 * hw];
    const inR = yard.map((q) => inside(q[0], q[1], rect));
    // el tramo del contorno que cae dentro del cuadro se cambia por los tres lados de afuera del cuadro
    let s0 = inR.findIndex((v, k) => v && !inR[(k - 1 + inR.length) % inR.length]); if (s0 < 0) continue;
    let e0 = s0; while (inR[(e0 + 1) % inR.length]) e0 = (e0 + 1) % inR.length;
    const before = yard[(s0 - 1 + yard.length) % yard.length];
    const sideP = [a1[0] + px2 * hw, a1[1] + py2 * hw], sideM2 = [a1[0] - px2 * hw, a1[1] - py2 * hw];
    const exitOf = (sg) => { for (let t = 0; t <= 1; t += 0.01) { const x = a0[0] + px2 * hw * sg + (a1[0] - a0[0]) * t, y = a0[1] + py2 * hw * sg + (a1[1] - a0[1]) * t; if (!inside(x, y, Y.yard.flat())) return [x, y]; } return [a0[0] + px2 * hw * sg, a0[1] + py2 * hw * sg]; };
    let ins = [exitOf(1), sideP, sideM2, exitOf(-1)];
    if (Math.hypot(ins[0][0] - before[0], ins[0][1] - before[1]) > Math.hypot(ins[3][0] - before[0], ins[3][1] - before[1])) ins = ins.reverse();
    const rot = [...yard.slice(s0), ...yard.slice(0, s0)], runLen = ((e0 - s0 + yard.length) % yard.length) + 1;
    yard = [...ins, ...rot.slice(runLen)];
    d.face = [(sideP[0] + sideM2[0]) / 2, (sideP[1] + sideM2[1]) / 2];
    rampFace[fid] = d.face;
  }
  seaPatch.push(yard.flatMap(([x, y]) => { const sx = hx + (x - hx) * 2.4, sy = hy + (y - hy) * 2.4; return [Math.round(sx), Math.round(Math.min(sy, avEdge(sx) - ACERA))]; }));
  // y todo lo que queda entre el final de la playa, el patio y la calle es mar: una franja continua
  { const xa = nc[Math.max(0, M2 - 90)][0], xb = Math.max(...yard.map((q) => q[0])) + 70 * ppm, band = [];
    for (let x = xa; x <= xb; x += 3 * ppm) { const e = avEdge(x); if (Number.isFinite(e)) band.push([x, e - ACERA - 2]); }
    if (band.length > 2) seaPatch.push([...band, ...band.slice().reverse().map(([x, y]) => [x, y - 160 * ppm])].flat().map(Math.round)); }
  // la escollera, por el lado de mar del patio (lejos de la Avenida 3)
  const av = streets.filter((r) => r.name === NO.along);
  const nearAv = (x, y) => av.some((r) => { for (let k = 0; k + 3 < r.pts.length; k += 2) { const ax = r.pts[k], ay = r.pts[k + 1], bx = r.pts[k + 2], by2 = r.pts[k + 3], L2 = (bx - ax) ** 2 + (by2 - ay) ** 2 || 1, t2 = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by2 - ay)) / L2)); if (Math.hypot(x - ax - (bx - ax) * t2, y - ay - (by2 - ay) * t2) < r.w / 2 + ACERA + 8 * ppm) return true; } return false; });
  // la escollera rodea todo el patio menos el lado de la calle: un solo tramo, empezando y terminando en la calle
  const onStreet = yard.map((q) => { const e = avEdge(q[0]); return Number.isFinite(e) && q[1] >= e + ACERA; });
  let k0 = onStreet.findIndex((v, k) => v && !onStreet[(k + 1) % yard.length]); if (k0 < 0) k0 = 0;
  const rimRuns = [[]]; for (let j = 1; j <= yard.length; j++) { const k = (k0 + j) % yard.length; if (onStreet[k] && rimRuns[0].length) { rimRuns[0].push(yard[k]); break; } if (!onStreet[k] || !rimRuns[0].length) rimRuns[0].push(yard[k]); }
  const northRock = punta.riprap.find((q) => q.id === "escollera_norte");
  if (NO.unifiedRocks && northRock) {
    // una sola escollera: la de la explanada sigue por todo el tramo entre acera y playa…
    const ypts = yard.flat();
    northRock.pts = ids.map((i) => off(i, greyN(i))).filter(([x, y]) => !inside(x, y, ypts)).flat().map(Math.round);   // hasta el borde del patio, no adentro
    // …y entra al patio, uniéndose con la tramo más cercano de su borde de mar
    const ex = northRock.pts[northRock.pts.length - 2], ey = northRock.pts[northRock.pts.length - 1];
    let bestR = -1, bestD = Infinity, flip = false;
    for (const [n, run] of rimRuns.entries()) { if (run.length < 3) continue; const da = Math.hypot(run[0][0] - ex, run[0][1] - ey), db = Math.hypot(run[run.length - 1][0] - ex, run[run.length - 1][1] - ey); if (Math.min(da, db) < bestD) { bestD = Math.min(da, db); bestR = n; flip = db < da; } }
    if (bestR >= 0) { const run = flip ? rimRuns[bestR].slice().reverse() : rimRuns[bestR]; northRock.pts.push(...run.flat().map(Math.round)); rimRuns.splice(bestR, 1); }
  }
  for (const [n, run] of rimRuns.entries()) if (run.length > 2) punta.riprap.push({ id: `escollera_terminal_${n}`, pts: run.flat().map(Math.round), w: ML.riprap.widthM * ppm });
  // LAS RAMPAS salen del frente del patio sobre el agua, y el ferry se atraca más allá de su punta
  for (const [fid, rid] of RAMPS.map((q) => [q[0], q[1], q[2]])) {
    const rname = RAMPS.find((q) => q[0] === fid)[2], d = rampDir(fid, rname), rp = manifest.piers.find((q) => q.id === rid);
    if (!d || !rp) continue;
    const { f, ux, uy } = d, face = rampFace[fid], st = face ? [face[0] - ux * (ML.riprap.widthM / 2 + (T.rampInsetM || 0)) * ppm, face[1] - uy * (ML.riprap.widthM / 2 + (T.rampInsetM || 0)) * ppm] : exitYard(yard, d.e, ux, uy);   // la rampa arranca sobre la escollera del frente de su base
    // la plataforma gris del atracadero ES la rampa, girada 90° para que su largo vaya a lo largo de la calle:
    // su receta mide `dw + 12` de largo y va centrada, así que su centro va a media rampa del borde del patio
    const half = (f.deck?.[0] || 155) / 2, rampLen = (f.deck?.[1] || 57) + 12;
    const pc = [st[0] + ux * rampLen / 2, st[1] + uy * rampLen / 2];
    f.berthPose = [Math.round(pc[0] + uy * 9), Math.round(pc[1] - ux * 9), Math.atan2(uy, ux) + Math.PI / 2];   // la receta va de -14 a +32 de través: su centro (9) cae sobre la línea de la rampa
    // el ferry atraca más allá de la punta de su rampa; la ruta arranca `dockS` antes (el atraque es del registro, no se toca)
    const dock = f.dockS ?? 35, cen = [st[0] + ux * (rampLen + half + 1.5 * ppm), st[1] + uy * (rampLen + half + 1.5 * ppm)], r0 = [cen[0] - ux * dock, cen[1] - uy * dock];
    manifest.piers = manifest.piers.filter((q) => q.id !== rid);            // la rampa oscura sale
    let rest = []; for (let k = 0; k < f.route.length; k += 2) if (Math.hypot(f.route[k] - f.berth[0], f.route[k + 1] - f.berth[1]) > half * 2) { rest = f.route.slice(k); break; }
    f.route = [Math.round(r0[0]), Math.round(r0[1]), Math.round(cen[0] + ux * half * 2), Math.round(cen[1] + uy * half * 2), ...rest];
    f.berth = cen.map(Math.round); f.ang = Math.atan2(uy, ux);
    // …y ZARPA DIRECTO: la cola de OSM nace junto al muelle viejo, atrás de la punta del tramo recto, y unida
    // tal cual hacía girar al ferry a un lado y al otro (`tools/lib/ferryStart.mjs`)
    f.route = fixFerryStart(f);
  }
  // el patio reemplaza a sus calles: todo él es la superficie manejable
  if (T.hideRoads) for (const t of [tile, ...frontTiles.map((q) => q[1])]) t.roads = (t.roads || []).filter((q) => !T.roads.includes(q.name));
  punta.yard = { pts: yard.flat().map(Math.round), tents: Array.from({ length: T.tents }, (_, k) => { const [x, y] = rampAt[k ? "ramp_naranjo" : "ramp_paquera"] || [hx, hy]; return { x: Math.round(x + (hx - x) * 0.3), y: Math.round(y + (hy - y) * 0.3), s: T.tentM * ppm }; }) };
  // la arena vieja de este tramo sale: la nueva playa y el patio la reemplazan
  const sideN = (x, y) => { let bi = 0, bd = Infinity; for (let i = 0; i < M2; i++) { const dd = Math.hypot(nc[i][0] - x, nc[i][1] - y); if (dd < bd) { bd = dd; bi = i; } } const dd = (x - nc[bi][0]) * sm[bi][0] + (y - nc[bi][1]) * sm[bi][1]; return { i: bi, dd, off: Math.hypot(x - nc[bi][0] - sm[bi][0] * dd, y - nc[bi][1] - sm[bi][1] * dd) }; };
  const oldSand = (x, y) => { const q = sideN(x, y); return q.dd > nc[q.i][2] && q.dd < 220 * ppm && q.off < 40 * ppm; };
  let cutN = 0;
  manifest.beaches = manifest.beaches.map((ring) => { const keep = []; for (let k = 0; k < ring.length; k += 2) if (!oldSand(ring[k], ring[k + 1])) keep.push(ring[k], ring[k + 1]); if (keep.length !== ring.length) cutN++; return keep; }).filter((r) => r.length >= 6);
  for (const t of [tile, ...frontTiles.map((q) => q[1])]) { t.palms = (t.palms || []).filter((o) => !oldSand(o.x, o.y) || sideN(o.x, o.y).dd < greyN(sideN(o.x, o.y).i)); t.trees = (t.trees || []).filter((o) => !oldSand(o.x, o.y)); }
  { const yp = yard.flat(); for (const t of [tile, ...frontTiles.map((q) => q[1])]) { t.trees = (t.trees || []).filter((o) => !inside(o.x, o.y, yp)); t.palms = (t.palms || []).filter((o) => !inside(o.x, o.y, yp)); t.buildings = (t.buildings || []).filter((b) => !inside(...centroid(b.pts), yp)); t.mangroves = (t.mangroves || []).filter((o) => { const x = o.x ?? o.pts?.[0], y = o.y ?? o.pts?.[1]; return x == null || !inside(x, y, yp); }); } }
  console.log(`[punta-preview] norte: ${Math.round(total / ppm)} m de playa, patio de ${hull.length} vértices, ${cutN} anillos de arena vieja recortados`);
}
punta.seaPatch = seaPatch;
for (const [id, e] of Object.entries(doc.districtEdges || {})) { const k = manifest.districts.findIndex((q) => q.id === id); if (k >= 0) { manifest.districts[k].x0 = e.x0; if (k > 0) manifest.districts[k - 1].x1 = e.x0; } }
// los lotes «Balneario N» de la ensenada vieja salen: parcelas y sus edificios
if (B0.dropLots) {
  const re = new RegExp(B0.dropLots.buildingName), before = manifest.parcels.length;
  const dropped0 = manifest.parcels.filter((q) => q.id.startsWith(B0.dropLots.parcelPrefix) && re.test(q.name || "")).map((q) => q.id);
  manifest.parcels = manifest.parcels.filter((q) => !(q.id.startsWith(B0.dropLots.parcelPrefix) && re.test(q.name || "")));
  let nb = 0; for (const t of [tile, ...frontTiles.map((q) => q[1])]) { const n0 = (t.buildings || []).length; const gone = new Set(dropped0); t.buildings = (t.buildings || []).filter((b) => !re.test(b.name || "") && !gone.has(b.parcelId)); nb += n0 - t.buildings.length; }
  console.log(`[punta-preview] olas: ${waves.length}`);
  console.log(`[punta-preview] lotes del Balneario viejo: ${before - manifest.parcels.length} parcelas, ${nb} edificios fuera`);
}
manifest.punta = punta;
// el tablado de la feria, desde su contorno autorado (la orilla este se corrió)
{ const at = JSON.parse(readFileSync("content/world/attractions.json", "utf8")).feria, L = manifest.feria.find((q) => q.id === at.id); if (L) { const east = Math.max(...L.polys[0].filter((_, k) => k % 2 === 0)), want = Math.max(...at.outlineLL.map(xy).map((q) => q[0])); L.polys = L.polys.map((p) => p.map((v, k) => (k % 2 === 0 && Math.abs(v - east) < 3 ? want : v))); L.x1 = want; } }
let neighbours = [];

// ---- el tile parchado: edificios, palmas y árboles van donde van los de todos
tile.buildings = tile.buildings.filter((b) => { const hit = inside(...centroid(b.pts), G); dropped.buildings += hit; return !hit; });
const isRoof = (b) => b.use === "canopy" || b.use === "pergola";
// NINGÚN EDIFICIO SOBRE LA CALLE: el que quede con un vértice dentro del cordón se corre, entero, lo que le falte
const offStreet = (pts) => {
  for (let pass = 0; pass < 4; pass++) {
    let worst = null;
    for (let i = 0; i < pts.length; i += 2) { const n = nearestStreet(pts[i], pts[i + 1]), lack = n.kerb + 4 - n.d; if (lack > 0 && (!worst || lack > worst.lack)) worst = { lack, ux: (pts[i] - n.qx) / (n.d || 1), uy: (pts[i + 1] - n.qy) / (n.d || 1) }; }
    if (!worst) break;
    for (let i = 0; i < pts.length; i += 2) { pts[i] = Math.round(pts[i] + worst.ux * worst.lack); pts[i + 1] = Math.round(pts[i + 1] + worst.uy * worst.lack); }
  }
  return pts;
};
const roofs = [];
for (const b of B0.simple ? [] : doc.buildings) {
  if (B0.dropBuildings.includes(b.id)) continue;
  const pts = offStreet(rigid(b.polygonLL));
  if (isRoof(b)) roofs.push({ kind: b.use, pts });            // toldos y pérgola: techos de verdad, los pinta c2d/punta.js
  else tile.buildings.push({ pts, color: b.color, roof: b.roof, wnd: 1, name: b.name });
}
punta.roofs = roofs;
// lo ya sembrado sobre el suelo nuevo se quita: no se planta dos veces
// EL MOBILIARIO Y LAS PALMERAS, EN ORDEN. Todo lo que el mundo tenía sembrado del lado
// del mar de este frente sale (menos los árboles de la acera) y se pone en fila.
const FU = doc.furniture;
const rockAt = (i) => (i <= endI ? greyD[i] : greyOut(i));
const sideOf = (o) => { const i = nearestI([o.x, o.y]), dd = (o.x - centre[i][0]) * normal[i][0] + (o.y - centre[i][1]) * normal[i][1]; return { i, dd, off: Math.hypot(o.x - centre[i][0] - normal[i][0] * dd, o.y - centre[i][1] - normal[i][1] * dd) }; };
const inFront = (o, from = 0) => { const q = sideOf(o); return q.off < 45 * ppm && q.dd > centre[q.i][2] + from && q.dd < outerD[q.i] + FIT.oldCoastM * ppm; };
const inNewSea = (o) => { const q = sideOf(o); return q.off < 20 * ppm && q.dd > outerD[q.i] - 2 && q.dd < outerD[q.i] + FIT.oldCoastM * ppm; };
const tilesByKey = new Map([[`${tc}_${tr}`, tile], ...frontTiles]);
// LAS PIEZAS DEL MUELLERO
{
  const street = (u) => { const i = iOfU(u); return [-normal[i][0], -normal[i][1]]; };
  punta.muellero = {
    whales: MU.whales.map((w) => ({ id: w.id, pts: w.spine.flatMap(muAt), toStreet: street(w.spine[Math.floor(w.spine.length / 2)][0]) })),
    ribPx: MU.whale.ribM * ppm, ribEveryPx: MU.whale.ribEveryM * ppm,
    circles: MU.circles.map((c) => { const [x, y] = muAt(c.at); return { kind: c.kind, x, y, r: c.rM * ppm * 0.92 }; }),
    arcs: MU.arcs.map((a) => { const [x, y] = muAt(a.at), i = iOfU(a.at[0]); return { x, y, r: a.rM * ppm * 0.92, a0: a.fromDeg, a1: a.toDeg, planter: !!a.planter, ang: Math.atan2(normal[i][1], normal[i][0]) }; }),
    benches: MU.benches.map((b) => ({ kind: b.kind, pts: b.spine.flatMap(muAt), w: b.wM * ppm * 0.8 })),
    plaza: (() => { const [x, y] = muAt(MU.plaza.at), i = iOfU(MU.plaza.at[0]); return { x, y, r: MU.plaza.rM * ppm * 0.82, ang: Math.atan2(normal[i][1], normal[i][0]) }; })(),
    pancitas: pancitas.map((q, n) => {
      // LAS MEDIALUNAS: un segmento de círculo con su cuerda RECTA contra el malecón. Las bancas van en un
      // arco que se arquea hacia la calle; del borde recto a las bancas es rojo, de las bancas al borde de
      // piedra, el piso del malecón — salvo la más cercana al muelle, roja entera. El borde de mar del lecho va 0,6 m
      // por debajo de la escollera para que la piedra tape la orilla.
      // EL PARQUEO del Parque Marino: la bahía en batería pegada al asfalto, la acera gris detrás de los
      // carros con sus alas hasta la calle, y hacia la playa el segmento con su LENTE roja y sus bancas.
      const g = pancGeom(q), firstLens = pancitas.findIndex((p2) => p2.kind !== "parking"), R = (pts) => pts.flatMap((p) => g.at(p)).map((x) => Math.round(x * 10) / 10);
      const Ra = (pts) => R(pts.map(([u, v]) => [u + (g.uc || 0), v]));   // lo del arco: en el marco de su centro   // con un decimal: a pixel entero una diagonal suave sale en escalones
      const Aout = { c: g.A.c, R: g.A.R + 0.6 }, [um, vm] = meet(Aout, g.B);
      const benches = benchSpots(g.B).map((phi) => { const [x, y] = g.at([(g.uc || 0) + g.B.R * Math.sin(phi), g.B.c - g.B.R * Math.cos(phi)]), du = Math.cos(phi), dv = Math.sin(phi);
        return [Math.round(x), Math.round(y), +Math.atan2(g.t[1] * du + g.n[1] * dv, g.t[0] * du + g.n[0] * dv).toFixed(4)]; });
      const lensIn = [...arcUV(g.B, lower, -um, um), ...arcUV(Aout, upper, um, -um)];   // dentro de los dos círculos
      if (q.kind === "parking") {
        const b = q.bay, hc = q.arc.halfChordM, cv = g.chordV;
        const st = []; for (let k = 0; k <= q.stalls.count; k++) { const u = q.stalls.u[0] + (q.stalls.u[1] - q.stalls.u[0]) * k / q.stalls.count; st.push(R([[u, b.depthM * 0.25], [u, b.depthM]])); }
        // el segmento NO es acera: es piso del malecón (ya lo cubre su banda), con la lente roja encima
        const ring = R([[g.uW(-0.3), -0.3], [g.uW(g.ringV), g.ringV], [g.uE(g.ringV), g.ringV], [g.uE(-0.3), -0.3]]);
        // el caño se recorta a la acera: sus esquinas no asoman a la calzada
        const canoClip = R([[g.uW(0), 0], [g.uW(g.ringV), g.ringV], [g.uE(g.ringV), g.ringV], [g.uE(0), 0]]);
        return { kind: q.kind, ring, canoClip, stamps: [ring], bed: Ra(lensIn), benches, stallLines: st,
          bay: R([[b.roadU[0], -0.3], [b.roadU[1], -0.3], [b.kerbU[1], b.depthM], [b.kerbU[0], b.depthM]]),
          cano: R([[b.roadU[0], -0.3], [b.kerbU[0], b.depthM], [b.kerbU[1], b.depthM], [b.roadU[1], -0.3]]) };
      }
      // del lado de la calle, la parte de ARRIBA DE UN CORAZÓN: dos lóbulos de círculo exacto que se
      // meten en el malecón y se juntan en un pico en el medio
      const ue = Math.sqrt(Aout.R * Aout.R - Aout.c * Aout.c), L = circ(ue / 2, q.heartM);
      const lobe = (uc, from, to) => arcUV(L, upper, from, to, 24).map(([x, v]) => [uc + x, -v]);
      const heart = [...lobe(-ue / 2, -ue / 2, ue / 2), ...lobe(ue / 2, -ue / 2, ue / 2)];
      if (n === firstLens) return { kind: q.kind, bed: R([...heart, ...arcUV(Aout, upper, ue, -ue)]), benches };
      return { kind: q.kind, benches,
        bed: R([...heart, ...arcUV(Aout, upper, ue, um, 16), ...arcUV(g.B, lower, um, -um), ...arcUV(Aout, upper, -um, -ue, 16)]) };
    }),
  };
}
const tileAt = (x, y) => tilesByKey.get(`${Math.floor(x / tilePx)}_${Math.floor(y / tilePx)}`);
for (const t of tilesByKey.values()) {
  t.palms = (t.palms || []).filter((o) => !inFront(o) && Math.hypot(o.x - faroXY[0], o.y - faroXY[1]) > plazaR);
  t.trees = (t.trees || []).filter((o) => !inFront(o, FU.keepStreetTreesM * ppm));
  // la bahía del parqueo es calle: ni árbol ni palmera parados en un cajón
  for (const bay of [...((punta.muellero && punta.muellero.pancitas) || []), ...(punta.bays || [])].filter((q) => q.bay).map((q) => q.bay)) { t.trees = t.trees.filter((o) => !inside(o.x, o.y, bay)); t.palms = t.palms.filter((o) => !inside(o.x, o.y, bay)); }
}
// una fila sobre SU línea: `d` dice a qué distancia de la calle, `ok` dónde sí
const along2 = (stepM, d, ok) => { const out = []; let run = 0, prev = null; for (let i = 0; i < N; i++) { if (i === eastI) prev = null; const pt = offset(i, d(i)); if (prev) run += Math.hypot(pt[0] - prev[0], pt[1] - prev[1]); prev = pt; if (run >= stepM * ppm) { run = 0; if (ok(i)) out.push({ i, x: Math.round(pt[0]), y: Math.round(pt[1]) }); } } return out; };
const calm = (i) => spurD[i] === 0 && (i < endI || i > endI + JOIN) && N - 1 - i > END && Math.hypot(centre[i][0] - cruPier.pts[0], centre[i][1] - cruPier.pts[1]) > 40 * ppm;
// LOS MONUMENTOS, sobre el frente: cada uno en su punto, girado con la calle
punta.monuments = doc.monuments.map((mo) => {
  const i = Math.min(eastI - 1, nearestI(xy(mo.ll)));
  // la Concha llena el malecón: de la acera de la calle de verdad a la piedra, menos el paso del lado de la playa
  const start = Math.min(0, inland[i]) + centre[i][2], size = mo.fill ? (rockAt(i) - start - mo.walkM * ppm - ppm) / 2.1 : 0;
  const dd = mo.bulge && concha ? null : mo.fill ? start + ppm + size * 1.04 : mo.onRow ? rowD(i) + (mo.shiftM || 0) * ppm : rockAt(i) - mo.fromRocksM * ppm;
  const [x, y] = dd == null ? [0, 0] : offset(i, dd).map(Math.round);
  if (mo.bulge && concha) return { id: mo.id, kind: mo.kind, x: Math.round(concha.x), y: Math.round(concha.y), size: concha.R, ang: Math.atan2(normal[concha.i][3], normal[concha.i][2]) + (mo.rotDeg || 0) * Math.PI / 180 };
  // un óvalo TENDIDO: el semieje de través nunca pasa de poco más de la mitad del de a lo largo
  const oval = mo.ovalM ? [mo.ovalM[0] * ppm, mo.ovalM[1] ? mo.ovalM[1] * ppm : Math.min((warmD(i) - realKerb(i)) / 2 - 1.5 * ppm, mo.ovalM[0] * ppm * 0.55)] : null;
  return { id: mo.id, kind: mo.kind, text: mo.text, x, y, r: (mo.plazaRM || 0) * ppm, oval, size, ang: mo.compass ? 0 : Math.atan2(normal[i][3], normal[i][2]) + (mo.rotDeg || 0) * Math.PI / 180 };
});
// lo que quede parado SOBRE el malecón de baldosa sale: el malecón es de la gente, los kioscos y los monumentos
for (const t of tilesByKey.values()) t.buildings = (t.buildings || []).filter((b) => !(warm && inside(...centroid(b.pts), warm)));
for (const t of tilesByKey.values()) t.buildings = (t.buildings || []).filter((b) => { const [bx, by3] = centroid(b.pts); return !(inFront({ x: bx, y: by3 }) && punta.monuments.some((mo) => mo.kind !== "cannons" && Math.hypot(mo.x - bx, mo.y - by3) < FU.clearBuildingsM * ppm)); });
const nearMonument = (q) => punta.monuments.some((mo) => Math.hypot(mo.x - q.x, mo.y - q.y) < FU.clearMonumentsM * ppm);
let planted = 0;
// los árboles del Muellero: los que están en la imagen, en su sitio
for (const tuv of MU.trees) { const [x, y] = muAt(tuv), t = tileAt(x, y); if (t) t.trees.push({ x, y, s: 1.35 }); }
for (const c of punta.muellero.circles) if (c.kind === "tree-ring") { const t = tileAt(c.x, c.y); if (t) t.trees.push({ x: c.x, y: c.y, s: c.r / 14 }); }
const inMuellero = (i) => i >= eastI && ((uOf(i) > wU0 - 4 && uOf(i) < wU1 + 4) || pancOut(uOf(i)) > 0 || pancOut(uOf(i) - 6) > 0 || pancOut(uOf(i) + 6) > 0);
for (const q of along2(FU.palmEveryM, (i) => rockAt(i) + FU.palmPastRocksM * ppm, (i) => calm(i) && i > firstSpurEnd && !inMuellero(i))) {
  const t = tileAt(q.x, q.y); if (!t || nearMonument(q)) continue;
  (t.palms || (t.palms = [])).push({ x: q.x, y: q.y, s: 1.0, sway: (q.x * 0.37 + q.y * 0.11) % 6.28 }); planted++;
}
const oldBenches = (manifest.signs || []).filter((o) => o.kind === "banca" && inFront(o, -ACERA));
manifest.signs = (manifest.signs || []).filter((o) => !oldBenches.includes(o) && !(typeof o.x === "number" && inNewSea(o)));
const benches = along2(FU.benchEveryM, (i) => rockAt(i) - FU.benchFromRocksM * ppm, (i) => calm(i) && !inMuellero(i) && rockAt(i) - FU.benchFromRocksM * ppm > centre[i][2] + 2 * ppm);
for (const q of benches) if (!nearMonument(q)) manifest.signs.push({ x: q.x, y: q.y, kind: "banca", ang: Math.round(Math.atan2(normal[q.i][1], normal[q.i][0]) * 1000) / 1000 });
// el haz del Faro: sale de la linterna, arriba de la torre
const towerArt = JSON.parse(readFileSync("src/assets/world-props.json", "utf8")).scenes.faro.parts.find((q) => q.verb === "lighthouse-tower");
punta.beams = doc.faro.beam ? [{ x: faroXY[0], y: Math.round(faroXY[1] - towerArt.height * towerArt.lean * doc.faro.scale) }] : [];
const crown = (rM) => Math.max(0.6, Math.min(1.9, rM * ppm / 17));
const seat = (ll) => { const q = xy(ll); return inside(q[0], q[1], groundsRaw) ? shrink(q) : push(q[0], q[1], false); };
const faroTree = offset(tipI + Math.round(plazaR / ppm) + 8, centre[tipI][2] + 5 * ppm).map(Math.round);
for (const p of doc.palms) { const [x, y] = seat(p.ll); tile.palms.push({ x, y, s: 1.0, sway: (x * 0.37 + y * 0.11) % 6.28 }); }
for (const p of doc.trees) { const [x, y] = seat(p.ll); tile.trees.push({ x, y, s: crown(p.rM) }); }
tile.trees.push({ x: faroTree[0], y: faroTree[1], s: crown(doc.faro.tree.rM) });   // el almendro, a la par del círculo
console.log(`[punta-preview] fuera: ${dropped.waters} agua, ${dropped.parcels} parcelas, ${dropped.buildings} edificios · ` +
  `dentro: ${punta.grounds.length} suelos, ${punta.pools.length} piscinas, 1 malecón de ${Math.round(cum[N - 1] / ppm)} m (${Math.round(cum[endI] / ppm)} de piedra) con ${spurs.length} lenguas, ${sands.length} playas (reemplaza ${replaced.length} bandas, recorta ${sandCut} anillos de arena), ${fans.length} abanicos, ${waves.length} olas, ${planted} palmeras en fila, ${benches.length} bancas (de ${oldBenches.length} sueltas), ${punta.monuments.length} monumentos`);

// PW_CHROMIUM: un Chromium ya instalado, cuando el de Playwright no está en la máquina
// EL CAMELLÓN: dos franjas paralelas se vuelven una, con una fila de árboles grandes al centro
{
  const MD = doc.medians;
  const near = (o, pts, r) => { for (let k = 0; k + 3 < pts.length; k += 2) { const ax = pts[k], ay = pts[k + 1], bx = pts[k + 2], by2 = pts[k + 3], L2 = (bx - ax) ** 2 + (by2 - ay) ** 2 || 1, t2 = Math.max(0, Math.min(1, ((o.x - ax) * (bx - ax) + (o.y - ay) * (by2 - ay)) / L2)); if (Math.hypot(o.x - ax - (bx - ax) * t2, o.y - ay - (by2 - ay) * t2) < r) return true; } return false; };
  const merged = [];
  for (const t of tilesByKey.values()) {
    const ms = t.medians || [], used = new Set(), out = [];
    for (let a = 0; a < ms.length; a++) {
      if (used.has(a)) continue;
      const A = ms[a]; let pair = -1;
      const rev = (p) => { const q = []; for (let k = p.length - 2; k >= 0; k -= 2) q.push(p[k], p[k + 1]); return q; };
      let Bp = null;
      for (let b = a + 1; b < ms.length; b++) {
        const B = ms[b]; if (used.has(b) || B.pts.length !== A.pts.length) continue;
        const cand = Math.hypot(B.pts[0] - A.pts[0], B.pts[1] - A.pts[1]) < 40 ? B.pts : (() => { const r = rev(B.pts); return Math.hypot(r[0] - A.pts[0], r[1] - A.pts[1]) < 40 ? r : null; })();
        if (cand) { pair = b; Bp = cand; break; }
      }
      if (pair < 0) { out.push(A); continue; }
      used.add(pair);
      const B = ms[pair], pts = A.pts.map((v, k) => Math.round((v + Bp[k]) / 2)), gap = Math.hypot(Bp[0] - A.pts[0], Bp[1] - A.pts[1]);
      const one = { pts, w: Math.round(A.w + gap) };
      out.push(one); merged.push({ t, one, A, B });
    }
    t.medians = out;
  }
  // los árboles de las dos franjas salen; una fila de árboles grandes sobre la del centro
  const seen = new Set();
  for (const { A, B } of merged) for (const t of tilesByKey.values()) t.trees = (t.trees || []).filter((o) => !(near(o, A.pts, A.w + 8) || near(o, B.pts, B.w + 8)));
  for (const { one } of merged) {
    const key = one.pts.slice(0, 4).join(","); if (seen.has(key)) continue; seen.add(key);
    let run = MD.treeEveryM * ppm / 2;
    for (let k = 0; k + 3 < one.pts.length; k += 2) {
      const ax = one.pts[k], ay = one.pts[k + 1], bx = one.pts[k + 2], by2 = one.pts[k + 3], L = Math.hypot(bx - ax, by2 - ay);
      for (let u = 0; u < L; u += ppm) { run += ppm; if (run >= MD.treeEveryM * ppm) { run = 0; const x = Math.round(ax + (bx - ax) * u / L), y = Math.round(ay + (by2 - ay) * u / L), t = tileAt(x, y); if (t) t.trees.push({ x, y, s: MD.treeScale, line: MD.line }); } }
    }
  }
  console.log(`[punta-preview] camellón: ${merged.length} pares de franjas → una`);
}
for (const [key, nb] of frontTiles) neighbours.push([key, nb]);
// ---- --emit: ESTO ES EL BUILD. Escribe el mundo con La Punta y el Paseo en src/world2d: el manifest y los
// tiles tocados, y ESTAMPA el ráster (agua, arena, malecón, patio manejable, rampas, muelles, calles
// escondidas) para que la física vea lo mismo que se dibuja. Corre sobre el mundo PRÍSTINO que deja
// `tools/build_world.py` (o su copia en logs/world-pristine); `pnpm world:build` lo encadena.
if (process.argv.includes("--emit")) {
  const C = { water: 0, land: 1, beach: 2, road: 3, bridge: 5, acera: 6, boulevard: 7, malecon: 10 };
  const CELL = manifest.meta.cell, all = new Map([[`${tc}_${tr}`, tile], ...frontTiles]);
  const dec = (t) => { const rle = Buffer.from(t.rle, "base64"), g = new Uint8Array(t.cols * t.rows); let o = 0; for (let k = 0; k + 1 < rle.length; k += 2) { g.fill(rle[k + 1], o, o + rle[k]); o += rle[k]; } return g; };
  const enc = (g) => { const out = []; let k = 0; while (k < g.length) { const v = g[k]; let n = 1; while (k + n < g.length && g[k + n] === v && n < 255) n++; out.push(n, v); k += n; } return Buffer.from(out).toString("base64"); };
  const grids = new Map([...all].map(([k, t]) => [k, dec(t)]));
  const counts = {};
  // relleno por renglones (par-impar): barato aun con polígonos de miles de vértices
  function fill(pts, cls, except = new Set(), tag = "") {
    if (!pts || pts.length < 6) return;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let k = 0; k < pts.length; k += 2) { x0 = Math.min(x0, pts[k]); x1 = Math.max(x1, pts[k]); y0 = Math.min(y0, pts[k + 1]); y1 = Math.max(y1, pts[k + 1]); }
    for (const [key, t] of all) {
      if (t.x > x1 || t.x + t.cols * CELL < x0 || t.y > y1 || t.y + t.rows * CELL < y0) continue;
      const g = grids.get(key), r0 = Math.max(0, Math.floor((y0 - t.y) / CELL)), r1 = Math.min(t.rows - 1, Math.ceil((y1 - t.y) / CELL));
      for (let r = r0; r <= r1; r++) {
        const y = t.y + (r + 0.5) * CELL, xs = [];
        for (let i = 0, j = pts.length - 2; i < pts.length; j = i, i += 2) { const yi = pts[i + 1], yj = pts[j + 1]; if ((yi > y) !== (yj > y)) xs.push(pts[i] + (pts[j] - pts[i]) * (y - yi) / (yj - yi)); }
        xs.sort((a, b) => a - b);
        for (let q = 0; q + 1 < xs.length; q += 2) {
          const c0 = Math.max(0, Math.ceil((xs[q] - t.x) / CELL - 0.5)), c1 = Math.min(t.cols - 1, Math.floor((xs[q + 1] - t.x) / CELL - 0.5));
          for (let c = c0; c <= c1; c++) { const at = r * t.cols + c; if (!except.has(g[at]) && g[at] !== cls) { g[at] = cls; counts[tag] = (counts[tag] || 0) + 1; } }
        }
      }
    }
  }
  const strip = (pts, w, cls, except, tag) => { for (let k = 0; k + 3 < pts.length; k += 2) { const ax = pts[k], ay = pts[k + 1], bx = pts[k + 2], by2 = pts[k + 3], L = Math.hypot(bx - ax, by2 - ay) || 1, nx = -(by2 - ay) / L * w / 2, ny = (bx - ax) / L * w / 2, ex = (bx - ax) / L * w / 4, ey = (by2 - ay) / L * w / 4;
    fill([ax - ex + nx, ay - ey + ny, bx + ex + nx, by2 + ey + ny, bx + ex - nx, by2 + ey - ny, ax - ex - nx, ay - ey - ny], cls, except, tag); } };
  // UNA CALLE ES CALLE AUNQUE SEA DE BARRO O DE LASTRE (clases 8 y 9): lo que no pisa el asfalto tampoco las pisa a ellas.
  // Sin esto la playa y el malecón le comían la mitad sur al Paseo León Cortés donde se vuelve de barro, a la entrada
  // de El Cocal, y el carro chocaba con una pared que no se veía. Lo ya publicado lo repara `tools/emit_streets.py`
  const S = (...v) => new Set(v.includes(C.road) ? [...v, 8, 9] : v);
  // 1) el mar que tapa la costa vieja (nunca sobre una calle)
  // …ni sobre el TABLADO DE LA FERIA: su cubierta (clase 5) sale sobre pilotes al mar a propósito
  // (`attractions.json → feria.overWater`), y este parche la volvía agua — por eso el carro no pasaba de
  // la línea de la playa aunque el builder entablara el lote entero
  { const deck = [];
    for (const L of manifest.feria || []) for (const ring of L.polys || []) deck.push(ring);
    const onDeck = (x, y) => deck.some((P) => { let c = false; for (let i = 0, j = P.length - 2; i < P.length; j = i, i += 2) if ((P[i + 1] > y) !== (P[j + 1] > y) && x < P[i] + (P[j] - P[i]) * (y - P[i + 1]) / (P[j + 1] - P[i + 1])) c = !c; return c; });
    const keep = new Map();
    for (const [key, t] of all) { const g = grids.get(key); for (let r = 0; r < t.rows; r++) for (let c = 0; c < t.cols; c++) { const at = r * t.cols + c; if (g[at] === C.bridge && onDeck(t.x + (c + 0.5) * CELL, t.y + (r + 0.5) * CELL)) { if (!keep.has(key)) keep.set(key, []); keep.get(key).push(at); } } }
    for (const ring of punta.seaPatch || []) fill(ring, C.water, S(C.road, C.boulevard), "mar");
    for (const [key, list] of keep) { const g = grids.get(key); for (const at of list) g[at] = C.bridge; } }
  // y el pedazo de tablado que la feria soltó al este
  { const feriaOld = JSON.parse(readWorld("manifest.json")).feria || []; for (const L of feriaOld) { const nu = manifest.feria.find((q) => q.id === L.id); if (!nu) continue; const newP = nu.polys[0], oldP = L.polys[0];
      const mx = Math.max(...newP.filter((_, k) => k % 2 === 0)); const cut = []; for (let k = 0; k < oldP.length; k += 2) cut.push(Math.max(oldP[k], mx + 1), oldP[k + 1]); fill(cut, C.water, S(C.road), "feria"); } }
  // 1b) las calles auxiliares viejas (las que cambiaron o se movieron) dejan de ser calle: vuelven a
  // arena, y la playa y el malecón de abajo las cubren como a lo demás
  { const now = new Set(manifest.kioskPaths.map((k) => k.pts.join(",")));
    for (const k of JSON.parse(readWorld("manifest.json")).kioskPaths || []) { if (now.has(k.pts.join(","))) continue;
      // sólo lo que queda FUERA de la calzada: la punta de calle se recorta, o se come el carril
      let [ax, ay, bx, by2] = k.pts; const na = nearestStreet(ax, ay), nb2 = nearestStreet(bx, by2);
      if (na.d < nb2.d) [ax, ay, bx, by2] = [bx, by2, ax, ay];
      const L = Math.hypot(bx - ax, by2 - ay) || 1, cut = 34; if (L <= cut) continue;
      bx -= (bx - ax) / L * cut; by2 -= (by2 - ay) / L * cut;
      fill((() => { const nx = -(by2 - ay) / L * 26, ny = (bx - ax) / L * 26; return [ax + nx, ay + ny, bx + nx, by2 + ny, bx - nx, by2 - ny, ax - nx, ay - ny]; })(), C.beach, S(), "calles viejas"); }
  }
  // 2) la playa, 3) el malecón (todas sus bandas nuevas), 4) el verde
  for (const sd of punta.sands || []) fill(sd.pts, C.beach, S(C.road, C.bridge, C.boulevard), "playa");
  for (const b of manifest.malecon.filter((q) => /^(punta|norte)/.test(q.id || ""))) for (const p of b.polys) fill(p, C.malecon, S(C.road, C.acera, C.bridge, C.boulevard), "malecón");
  for (const gr of punta.greens || []) fill(gr.pts, C.land, S(C.road, C.acera, C.bridge), "verde");
  // 5) el Balneario: césped y deck son tierra; la piscina, agua
  for (const gd of punta.grounds || []) fill(gd.pts, C.land, S(C.road, C.acera), "balneario");
  for (const pl of (punta.pools || []).filter((q) => !q.zone)) fill(pl.pts, C.water, S(C.road), "piscina");
  for (const is of punta.islands || []) fill(is.pts, C.land, S(C.road), "piscina");
  // 6) lo manejable va al final: el patio de la terminal, sus rampas, los muelles y las calles escondidas
  if (punta.yard) fill(punta.yard.pts, C.road, S(), "patio");
  for (const q of [...((punta.muellero && punta.muellero.pancitas) || []), ...(punta.bays || [])]) { if (q.bay) fill(q.bay, C.road, S(), "parqueo"); for (const p of q.stamps || []) fill(p, C.acera, S(C.road), "parqueo"); }
  // la rampa: se reconstruye de la pose de su plataforma (centro corrido 9 px de través, ángulo +90°)
  for (const f of manifest.ferries.filter((q) => q.berthPose)) { const [px, py, pa] = f.berthPose, a = pa - Math.PI / 2, ux = Math.cos(a), uy = Math.sin(a), len = (f.deck?.[1] || 57) + 12, cx = px - uy * 9, cy = py + ux * 9;
    strip([cx - ux * len / 2, cy - uy * len / 2, cx + ux * len / 2, cy + uy * len / 2], 46, C.road, S(), "rampas"); }
  for (const id of ["muelle_faro", "muelle_nacional"]) { const p = manifest.piers.find((q) => q.id === id); if (p) strip(p.pts, p.w, C.bridge, S(), "muelles"); }
  // …y la PUNTA corta donde termina el tablado dibujado: el remate redondo del build y el cuarto de ancho que
  // `strip` agrega por cada lado dejaban 18–35 px de cubierta invisible y el carro salía al agua
  for (const id of ["muelle_faro", "muelle_nacional"]) { const p = manifest.piers.find((q) => q.id === id); if (!p) continue;
    const n = p.pts.length, bx = p.pts[n - 2], by = p.pts[n - 1], L = Math.hypot(bx - p.pts[n - 4], by - p.pts[n - 3]) || 1, ux = (bx - p.pts[n - 4]) / L, uy = (by - p.pts[n - 3]) / L, nx = -uy, ny = ux, hw = p.w / 2 + CELL, far = p.w / 2 + 3 * CELL;
    fill([bx + nx * hw, by + ny * hw, bx + nx * hw + ux * far, by + ny * hw + uy * far, bx - nx * hw + ux * far, by - ny * hw + uy * far, bx - nx * hw, by - ny * hw], C.water, S(C.water, C.land, C.beach, C.road, 4, C.acera, C.boulevard, 8, 9, C.malecon), "punta del muelle"); }
  for (const k of manifest.kioskPaths.filter((q) => q.hidden)) strip(k.pts, k.w || 28, C.road, S(), "calles escondidas");
  for (const [key, t] of all) t.rle = enc(grids.get(key));
  for (const t of all.values()) delete t._g;   // la caché del ráster que leyó la orilla no se escribe
  // copia prístina de lo que se toca, para que el preview y el próximo emit partan de ahí
  mkdirSync(`${PRISTINE}/tiles`, { recursive: true });
  if (!emitted) { copyFileSync(`${WORLD}/manifest.json`, `${PRISTINE}/manifest.json`); for (const key of all.keys()) copyFileSync(`${WORLD}/tiles/${key}.json`, `${PRISTINE}/tiles/${key}.json`); }
  // El HEAD que ya incluye La Punta no es un nuevo mundo prístino. Conservar
  // el origen registrado evita que un commit de código cambie el mapa.
  let base = liveManifest.meta.puntaBase;
  if (!base) {
    const tracked = spawnSync("git", ["show", "HEAD:src/world2d/manifest.json"], { encoding: "utf8", maxBuffer: 1 << 28 });
    if (tracked.status === 0) base = JSON.parse(tracked.stdout).meta.puntaBase;
  }
  manifest.meta.puntaBase = base || execSync("git rev-parse HEAD", { encoding: "utf8" }).trim();
  writeFileSync(`${WORLD}/manifest.json`, JSON.stringify(manifest));
  for (const [key, t] of all) writeFileSync(`${WORLD}/tiles/${key}.json`, JSON.stringify(t));
  console.log(`[punta-emit] ${all.size} tiles + manifest escritos · celdas estampadas: ${Object.entries(counts).map(([k, v]) => `${k} ${v}`).join(", ")}`);
  process.exit(0);
}
const browser = await chromium.launch(process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {});
const page = await browser.newPage({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 1.25 });
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
const asModule = (obj) => ({ status: 200, contentType: "text/javascript", body: `export default ${JSON.stringify(obj)};` });
if (!(emitted && process.env.PUNTA_LIVE)) await page.route("**/src/world2d/manifest.json*", (route) => route.fulfill(asModule(manifest)));
if (!(emitted && process.env.PUNTA_LIVE)) await page.route(`**/src/world2d/tiles/${tc}_${tr}.json*`, (route) => route.fulfill(asModule(tile)));
if (!(emitted && process.env.PUNTA_LIVE)) for (const [key, nb] of neighbours) await page.route(`**/src/world2d/tiles/${key}.json*`, (route) => route.fulfill(asModule(nb)));
await onboard(page); // la intro y la bienvenida, hechas (tools/lib/onboarded.mjs)
await page.addInitScript(() => {
  localStorage.setItem("churchill_intro_seen_v1", "1");
  localStorage.setItem("churchill_lang_v1", "es");
});
const cx = faroXY[0], cy = faroXY[1];
await page.goto(`${url}?editorPlay=1&x=${Math.round(cx)}&y=${Math.round(cy)}`, { waitUntil: "load" });
await page.waitForFunction(() => window.Game?.state && window.WORLD2D, null, { timeout: 60000 });
await page.waitForTimeout(2500);
if (!(await page.evaluate(() => !!window.WORLD2D.PUNTA))) { console.error("[punta-preview] el juego no recibió el manifest parchado"); process.exit(1); }

const shot = async (name, weather, x, y, zoom, force = false) => {
  if (!force && process.env.PUNTA_ONLY && !process.env.PUNTA_ONLY.split(",").includes(name)) return null;
  await page.evaluate(async ({ weather, x, y, zoom }) => {
    const G = window.Game, W = window.WORLD2D, st = G.state;
    G.setAttract(false);
    G.startExplore({ weather, x: st.p.x, y: st.p.y });
    st.storyTip = null;
    await new Promise((r) => setTimeout(r, 700));
    st.paused = true;
    st.p.x = -9999; st.p.y = -9999;            // el carro fuera de cuadro: es una foto del lugar
    st.cam.x = x; st.cam.y = y; st.cam.zoom = zoom;
    W.update(x, y); await W.ready(x, y, 1800, 1200);
    for (const el of document.querySelectorAll("body > *:not(canvas), #root > *:not(canvas)")) {
      if (!el.querySelector("canvas")) el.style.display = "none";
    }
  }, { weather, x, y, zoom });
  await page.waitForTimeout(1300);
  const file = path.join(out, `punta-preview-${name}.png`);
  await page.screenshot({ path: file });
  console.log(`[punta-preview] ${file}`);
  return file;
};

const fan = fans[Math.max(0, fans.length - 4)], wave = waves[Math.min(3, waves.length - 1)];
const px0 = (faroXY[0] + poolC[0]) / 2 + 60, py0 = (faroXY[1] + poolC[1]) / 2 + 40;
const whole = await shot("punta", "sunny", px0, py0, 1.55);
// PUNTA_AT="x,y,zoom[,nombre]": una captura suelta donde se pida (PUNTA_WEATHER=night para la noche)
if (process.env.PUNTA_AT) { const [ax, ay, az, an] = process.env.PUNTA_AT.split(","); await shot(an || "at", process.env.PUNTA_WEATHER || "sunny", +ax, +ay, +az, true); }
{ const F = manifest.feria[0]; await shot("feria", "sunny", (F.x0 + F.x1) / 2, (F.y0 + F.y1) / 2, 1.5); }
// EL RECORRIDO, del Faro al Parque Marino: un cuadro cada ~1 100 px de mundo sobre la línea del frente
if (!process.env.PUNTA_ONLY || process.env.PUNTA_ONLY.includes("recorrido")) {
  const marino = manifest.landmarks.find((q) => q.id === "parquemar"), stops = [];
  let acc = 1e9;
  for (let i = 0; i < N; i++) { if (i > 0 && i !== eastI) acc += Math.hypot(centre[i][0] - centre[i - 1][0], centre[i][1] - centre[i - 1][1]); if (acc >= 1100) { acc = 0; stops.push(offset(i, outerD[i] * 0.5)); } }
  if (marino) stops.push([marino.x, marino.y]);
  for (const [k, [x, y]] of stops.entries()) {
    const name = `recorrido-${String(k + 1).padStart(2, "0")}`;
    await shot(name, "sunny", x, y, 1.05, true);
  }
}
await shot("faro", "sunny", faroXY[0] + 30, faroXY[1] + 20, 3.2);
await shot("piscina", "sunny", poolC[0] + 30, poolC[1], 3.4);
await shot("abanicos", "sunny", fan.x + 40, fan.y, 4.2);
await shot("olas", "sunny", wave.x + 40, wave.y + 20, 3.4);
await shot("paseo", "sunny", centre[Math.round(endI * 0.8)][0] - 40, centre[Math.round(endI * 0.8)][1] + 80, 1.3);
await shot("union", "sunny", centre[endI][0] + 60, centre[endI][1] + 80, 1.5);
await shot("frente", "sunny", centre[Math.round((endI + N) / 2)][0], centre[Math.round((endI + N) / 2)][1] + 90, 1.0);
await shot("cruceros", "sunny", cruPier.pts[0] - 60, cruPier.pts[1] - 10, 1.3);
await shot("parque", "sunny", (cruPier.pts[0] + eastX) / 2, centre[Math.round((eastI + N) / 2)][1] + 100, 0.85);
{ const [mx, my] = muAt([90, 12]); await shot("muellero", "sunny", mx, my, 1.7); }
{ const q = pancitas[Math.min(1, pancitas.length - 1)], [mx, my] = muAt([q.u + 40, 10]); await shot("pancitas", "sunny", mx, my, 1.1); }
{ const q = pancitas[pancitas.length - 1], [mx, my] = muAt([q.u, 12]); await shot("parqueo", "sunny", mx, my, 1.9); }
await shot("flags", "sunny", cruPier.pts[0], cruPier.pts[1] + 140, 2.4);
await shot("norte", "sunny", 24350, 18800, 1.4);
await shot("este", "sunny", 32900, 18950, 0.9);
await shot("kioscos", "sunny", centre[bendI][0] + 60, centre[bendI][1] + 60, 1.2);
await shot("noche", "night", px0, py0, 1.55);
await shot("faro-noche", "night", faroXY[0] + 30, faroXY[1] + 40, 2.2);
{ const cm = punta.monuments.find((q) => q.kind === "shell"); if (cm) await shot("concha", "sunny", cm.x, cm.y, 6); }
await shot("monumentos", "sunny", (punta.monuments[0].x + punta.monuments[2].x) / 2, punta.monuments[0].y + 10, 1.75);
if (whole) copyFileSync(whole, "docs/punta-space-mockup.png");
await browser.close();
if (errors.length) { console.error(`[punta-preview] errores de página: ${errors.join(" | ")}`); process.exit(1); }
