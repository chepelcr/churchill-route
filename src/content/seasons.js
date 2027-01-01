import MATERIALS from "../assets/materials.json" with { type: "json" };
import { WORLD2D as W } from "../world2d/index.js";
import { state } from "../game/state.js";
import { siteTime } from "../app/updates.js";
import { TANK } from "../domain/tank.js";
import { addGardens } from "../domain/villaLights.js";
import { rideHeight } from "../domain/carousel.js";
import { newYearProps, newYearSolids, newYearStage, setNewYearClock } from "./newYear.js";
import SIM from "./simulation.json" with { type: "json" };

import { makeParkLighting } from "../domain/parkLamps.js";
const parkLights = makeParkLighting(W.CENTRO?.places.find(p=>p.id==="mora"), W.PX_PER_M);
export const replacesParkLamp = parkLights.replaces;
const config = import.meta.env.VITE_SEASONS_API_URL;
const route = "/v1/seasons/active";
const schemaVersion = 4;
const id = /^[a-z0-9][a-z0-9-]{0,63}$/;
const validId = (value) => typeof value === "string" && id.test(value);
const ink = /^#[0-9a-f]{6}$/i;
const kinds = new Set(["christmas-tree", "holiday-arch", "light-tunnel", "tank-wreath", "tree-lights", "palm-lights", "nativity", "park-speaker", "christmas-mail", "carousel", "lantern-workshop", "gift-display"]);
const bounded = (value, min, max) => Number.isFinite(value) && value >= min && value <= max;
const inks = (values, max) => Array.isArray(values) && bounded(values.length, 1, max)
  && values.every((value) => typeof value === "string" && ink.test(value));
const refreshMs = 60_000;
const retryMs = 10_000;
const requestTimeoutMs = 12_000;

// LAS LUCES DE COLORES (`materials.json → seasons.festive`): blanco, rojo, verde, oro y azul combinados, que corren un
// foco por paso. Es el MISMO arreglo hasta el paso siguiente, así nadie rehace nada mientras no cambia.
const FESTIVE = MATERIALS.seasons.festive;
const festiveKinds = new Set(["christmas-tree", "holiday-arch", "light-tunnel", "tank-wreath", "tree-lights", "palm-lights", "villa-strand"]);
const rounds = FESTIVE.inks.map((_, k) => FESTIVE.inks.map((_, i) => FESTIVE.inks[(i + k) % FESTIVE.inks.length]));
export const festiveInks = () => rounds[Math.floor((state.villaClock || 0) / FESTIVE.stepS) % rounds.length];

let packs = [];
let serverClock = null;

export function seasonNow() {
  return serverClock ? serverClock.time + (performance.now() - serverClock.at) : Date.now();
}

setNewYearClock(seasonNow);

function endpoint() {
  if (!config) return null;
  try {
    const url = new URL(config);
    const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
    if ((url.protocol !== "https:" && !(local && url.protocol === "http:")) || url.username || url.password) return null;
    const catalog = new URL(url.pathname.replace(/\/$/, "") + route, url.origin);
    catalog.searchParams.set("schemaVersion", String(schemaVersion));
    return catalog.href;
  } catch { return null; }
}

function prepare(body) {
  if (body?.schemaVersion !== 1 || !Array.isArray(body.seasons) || body.seasons.length > 8) throw Error("Season catalog");
  const sentAt = Date.parse(body.serverTime);
  const site = W.CENTRO?.places.find((place) => place.id === "mora");
  if (!site) return [];
  const ca = Math.cos(site.ang), sa = Math.sin(site.ang), ppm = W.PX_PER_M;
  const toWorld = (u, v) => [site.ox + (u * ca - v * sa) * ppm, site.oy + (u * sa + v * ca) * ppm];
  const validLocal = (u, v) => bounded(u, -55, 85) && bounded(v, -100, 75);
  const projectMarkers = (points = []) => {
    if (!Array.isArray(points) || points.length > 16 || !points.every((point) =>
      Array.isArray(point) && point.length === 2 && validLocal(...point))) throw Error("Season markers");
    return points.map(([u, v]) => toWorld(u, v));
  };
  const slugs = new Set();
  return body.seasons.map((row) => {
    const start = Date.parse(row?.startsAt), end = Date.parse(row?.endsAt), pack = row?.pack;
    if (!Number.isFinite(start) || !(end > start) || !validId(row.slug) || slugs.has(row.slug)
        || !Number.isInteger(row.revision) || row.revision < 1
        || pack?.schemaVersion !== schemaVersion || pack.area !== "mora"
        || !Array.isArray(pack.assets) || !bounded(pack.assets.length, 1, 24)
        || !Array.isArray(pack.placements) || !bounded(pack.placements.length, 1, 64)) throw Error("Season entry");
    const unlitLamps = projectMarkers(pack.unlitLamps);
    const hiddenTrees = projectMarkers(pack.hiddenTrees);
    slugs.add(row.slug);
    const assets = new Map();
    for (const a of pack.assets) {
      if (!a || !validId(a.id) || assets.has(a.id) || !kinds.has(a.kind)
          || !bounded(a.heightM, 1, 24) || !bounded(a.widthM, 1, 24)
          || !inks(a.foliage, 4) || !inks(a.lights, 6) || !ink.test(a.trim)
          || !Number.isInteger(a.bulbs) || !bounded(a.bulbs, 8, 240)
          || (a.kind === "park-speaker" ? a.channel !== "radio-puerto-navidad" : a.channel != null)) throw Error("Season asset");
      assets.set(a.id, a);
    }
    const placements = new Set();
    let bulbs = 0;
    const fixtures = pack.placements.map((p) => {
      const asset = assets.get(p?.asset);
      if (!asset || !validId(p.id) || placements.has(p.id) || !validLocal(p.u, p.v)
          || !bounded(p.angle, -360, 360) || !bounded(p.scale, 0.5, 1.5)) throw Error("Season placement");
      placements.add(p.id);
      bulbs += asset.bulbs;
      const [x, y] = toWorld(p.u, p.v);
      const infant = p.infant;
      const revealAt = p.infantRevealsAt == null ? null : Date.parse(p.infantRevealsAt);
      if ((revealAt !== null && (asset.kind !== "nativity" || !(revealAt >= start && revealAt < end)))
          || (infant != null && (revealAt === null || !(sentAt >= revealAt)
            || infant.kind !== "infant-jesus" || !inks([infant.swaddle, infant.skin, infant.halo], 3)))) {
        throw Error("Season infant");
      }
      return {
        ...asset, id: p.id, season: row.slug, x, y,
        infant, revealAt,
        angle: site.ang + p.angle * Math.PI / 180,
        // El catálogo v4 aún mide el antiguo toldo de feria.
        heightM: asset.kind === "carousel" ? rideHeight(asset.widthM * p.scale) : asset.heightM * p.scale,
        widthM: asset.widthM * p.scale,
      };
    });
    if (row.slug === "navidad-mora-2026") {
      addGardens(fixtures, site, toWorld);
      // La copa de la caña fístula invade el techo del carrusel del catálogo v4.
      const tree = toWorld(-17, -15);
      if (fixtures.some(p => p.kind === "carousel" && Math.hypot(p.x - tree[0], p.y - tree[1]) < (p.widthM / 2 + 2) * ppm)
          && !markerNear(hiddenTrees, ...tree)) hiddenTrees.push(tree);
    }
    for (const item of fixtures) if (festiveKinds.has(item.kind)) Object.defineProperty(item, "lights", { get: festiveInks });
    if (bulbs > 2200) throw Error("Season circuit budget");
    const scenes = fixtures.filter((item) => item.kind === "nativity");
    if (scenes.length > 1 || pack.placements.some((p) => assets.get(p.asset).kind === "nativity" && p.scale !== 1)) throw Error("Season scene");
    const plant = item => item.kind === "tree-lights" || item.kind === "palm-lights";
    const plantLights = fixtures.filter(item => plant(item) && !markerNear(hiddenTrees, item.x, item.y));
    // Los parlantes de adentro del tanque suenan donde están, pero ya no van en el piso: cuelgan a lo largo de su
    // escalera (`c2d/tankTower.js`).
    const tank = fixtures.find(item => item.kind === "tank-wreath");
    const inTank = item => item.kind === "park-speaker" && tank && Math.hypot(item.x - tank.x, item.y - tank.y) < TANK.halfM * ppm;
    const props = fixtures.filter(item => !plant(item) && !inTank(item));
    const route = projectMarkers(pack.drummerRoute);
    if (pack.drummerRoute && (new Set(route.map(String)).size < 3)) throw Error("Drummer route");
    if (pack.nativitySpeaker) {
      if (!scenes.length || pack.nativitySpeaker !== "radio-puerto-navidad") throw Error("Roof speaker");
      scenes[0].speaker = true;
    }
    const speakers = fixtures.filter(p => p.kind === "park-speaker");
    if (scenes[0]?.speaker) speakers.push(offset(scenes[0], 3.35, -5.57));
    return { start, end, key: row.slug + "-" + row.revision, route, speakers, nativity: scenes[0], fixtures: props, plantLights, unlitLamps, hiddenTrees };
  });
}

export function seasonFixtures(view, pad = 64) {
  const now = seasonNow(), out = [];
  for (const p of parkLights.lamps) {
    if (p.x>view.x0-pad && p.x<view.x1+pad && p.y>view.y0-pad && p.y<view.y1+pad) out.push(p);
  }
  const scene = activeNativity(now), family = newYearStage() ? null : faroFamily(scene), far = 8 * W.PX_PER_M + pad;
  if (family && family.x > view.x0 - far && family.x < view.x1 + far && family.y > view.y0 - far && family.y < view.y1 + far) out.push(family);
  for (const p of newYearProps()) if (p.x > view.x0 - far && p.x < view.x1 + far && p.y > view.y0 - far && p.y < view.y1 + far) out.push(p);
  for (const pack of packs) {
    if (now < pack.start || now >= pack.end) continue;
    for (const item of pack.fixtures) {
      if (item.kind === "nativity" && item !== scene) continue;
      const reach = item.kind === "nativity" ? Math.max(pad, 18 * W.PX_PER_M) : pad;
      if (item.x > view.x0 - reach && item.x < view.x1 + reach && item.y > view.y0 - reach && item.y < view.y1 + reach) out.push(item);
    }
  }
  return out;
}

// JESÚS, MARÍA Y JOSÉ EN EL FARO (`simulation.json → nativityShow.family`): aparecen con el Niño y se quedan hasta que
// termina la temporada. Es el mismo Niño del pesebre: sin él no hay familia que poner.
const FAMILY = SIM.nativityShow.family;
const families = new WeakMap();
export function faroFamily(scene = activeNativity()) {
  if (!scene?.infant) return null;
  if (!families.has(scene)) {
    const faro = W.landmarkById("faro"), [u, v] = FAMILY.offM;
    families.set(scene, faro ? { kind: "holy-family", id: "familia-del-faro", season: scene.season, infant: scene.infant,
      x: faro.x + u * W.PX_PER_M, y: faro.y + v * W.PX_PER_M, angle: FAMILY.angleDeg * Math.PI / 180,
      foliage: scene.foliage, lights: scene.lights, trim: scene.trim, bulbs: 0, widthM: FAMILY.solidM * 2, heightM: 6.4 } : null);
  }
  return families.get(scene);
}

export function activeNativity(now = seasonNow()) {
  return packs.find(({ nativity, start, end }) => nativity && now >= start && now < end)?.nativity;
}

// LO QUE UNA TEMPORADA PONE Y NO SE ATRAVIESA. El árbol de Navidad es un cono cuya copa arranca a metro y
// medio del piso con el ancho del asset (`c2d/seasons.js → christmasTree`: r = widthM / 2), así que el carro
// y el caminante chocan contra ESE disco; antes pasaban por adentro de lo verde. Los arcos y los túneles de
// luz se cruzan por debajo y no están aquí. Como los juegos de la feria, no se estampa: el ráster no lo sabe.
const SOLID_RADIUS_M = { "villa-strand": () => 0.08, "villa-lamp": () => 0.14, "villa-bell": () => 0.52, "lantern-workshop": () => 0.8, "gift-display": () => 1.45, carousel: i => i.widthM / 2, "christmas-mail": () => 0.49, "christmas-tree": (item) => item.widthM / 2 };

/** Discos sólidos de las temporadas activas cerca de (x, y): `{ x, y, r }` en px de mundo. */
export function seasonSolids(x, y, padPx = 0, wheels = false) {
  const now = seasonNow(), out = [];
  const r = W.PX_PER_M*0.18;
  for (const p of parkLights.lamps) if ((x-p.x)**2+(y-p.y)**2 <= (r+padPx)**2) out.push({x:p.x,y:p.y,r});
  const family = faroFamily(activeNativity(now)), clear = FAMILY.solidM * W.PX_PER_M;
  if (family && (x - family.x) ** 2 + (y - family.y) ** 2 <= (clear + padPx) ** 2) out.push({ x: family.x, y: family.y, r: clear });
  for (const q of newYearSolids()) if ((x - q.x) ** 2 + (y - q.y) ** 2 <= (q.r + padPx) ** 2) out.push(q);
  for (const pack of packs) {
    if (now < pack.start || now >= pack.end) continue;
    for (const item of pack.fixtures) {
      const radiusOf = SOLID_RADIUS_M[item.kind];
      // bajo las guirnaldas se maneja: sus postes sólo le estorban a quien va a pie
      if (!radiusOf || (wheels && item.kind === "villa-strand")) continue;
      const r = radiusOf(item) * W.PX_PER_M, reach = r + padPx;
      if ((x - item.x) ** 2 + (y - item.y) ** 2 <= reach * reach) out.push({ x: item.x, y: item.y, r });
    }
  }
  return out;
}

export function plantLightsAt(x, y) {
  const now = seasonNow();
  for (const pack of packs) {
    if (now < pack.start || now >= pack.end) continue;
    const lights = pack.plantLights.find((item) => (x - item.x) ** 2 + (y - item.y) ** 2 <= 1.5 ** 2);
    if (lights) return lights;
  }
  return null;
}

// Los centros de la cuadra y los objetos se redondean por separado al emitir el mapa.
function markerNear(markers, x, y) {
  return markers.some(([lx, ly]) => (x - lx) ** 2 + (y - ly) ** 2 <= 1.5 ** 2);
}

function activeMarkerNear(field, x, y) {
  const now = seasonNow();
  return packs.some((pack) => now >= pack.start && now < pack.end
    && markerNear(pack[field], x, y));
}

export function publicLampOff({ x, y }) {
  return replacesParkLamp({x,y}) || activeMarkerNear("unlitLamps", x, y);
}

export function seasonTreeHidden({ x, y }) {
  return activeMarkerNear("hiddenTrees", x, y);
}

// EL ENSAYO (`?nacimiento`, o `?nacimiento=30` para que nazca a los 30 s): la hora del estreno adelantada, para ver el
// evento antes de tiempo en local y en `development`. En el sitio público (`main`) no hace nada. En `development` ensaya
// solo, sin pedirlo, hasta unas horas después del estreno: ahí se prueba la función y el código QR antes de publicarlos.
const CHANNEL = typeof __RELEASE_CHANNEL__ !== "undefined" ? __RELEASE_CHANNEL__ : null;
const REHEARSAL_H = 6;
const rehearse = CHANNEL !== "main" && typeof location !== "undefined"
  ? new URLSearchParams(location.search).get("nacimiento") ?? (CHANNEL === "development" && beforePremiere() ? "" : null) : null;
function beforePremiere() {
  const born = import.meta.env.VILLA_PUBLIC?.pack.placements.find((p) => p.infantRevealsAt)?.infantRevealsAt;
  return Date.now() < Date.parse(born) + REHEARSAL_H * 3600000;
}
function rehearsal(revealAt) {
  return rehearse === null ? null : revealAt + performance.now() - (rehearse ? Number(rehearse) * 1000 : -3600000);
}

// En el alojamiento estático sin API de temporadas, la fecha HTTP del
// sitio decide cuándo se ve la figura (`updates.js → siteTime`).
// No se usa la fecha del teléfono para adelantar el estreno.
function followPublicCalendar(initial) {
  const scene = packs[0]?.nativity;
  if (!scene?.revealAt) return () => {};
  let timer, stopped = false, pending;
  async function sync() {
    if (stopped || pending) return;
    clearTimeout(timer);
    pending = new AbortController();
    const timeout = setTimeout(() => pending?.abort(), requestTimeoutMs);
    let delay = refreshMs;
    try {
      const time = rehearsal(scene.revealAt) ?? await siteTime(pending.signal);
      if (stopped || !Number.isFinite(time)) return;
      serverClock = { time, at: performance.now() };
      if (time >= packs[0].end) { delay = 0; return; }
      if (time < scene.revealAt) {
        delay = Math.min(3600000, Math.max(1000, scene.revealAt-time));
        return;
      }
      // La versión estática usa la paleta de la familia. Si hay una API
      // configurada, la figura y sus tintas vienen exclusivamente de ella.
      const palette = MATERIALS.seasons.nativity;
      const row = structuredClone(initial);
      const crib = row.pack.placements.find(p => p.id === scene.id);
      crib.infant = { kind: "infant-jesus", swaddle: palette.cream, skin: palette.people.maria.skin, halo: palette.light };
      packs = prepare({ schemaVersion: 1, serverTime: new Date(time).toISOString(), seasons: [row] });
      delay = 0;
    } catch { /* Sin fecha de red no se adelanta la figura. */ }
    finally {
      clearTimeout(timeout);
      pending = null;
      if (!stopped && delay) timer = setTimeout(sync, delay);
      else window.removeEventListener("online", sync);
    }
  }
  window.addEventListener("online", sync);
  void sync();
  return () => {
    stopped = true;
    clearTimeout(timer);
    pending?.abort();
    window.removeEventListener("online", sync);
  };
}

export function startSeasonUpdates() {
  // Web y APK incluyen la villa pública por si el servicio tarda o no está disponible.
  // Respeta las fechas del evento. Tanto la caché válida como una respuesta
  // del servicio (incluso vacía por retiro) tienen prioridad.
  const initial = import.meta.env.VILLA_PUBLIC;
  if (initial) packs = prepare({ schemaVersion: 1, seasons: [initial] });
  const url = endpoint();
  if (!url || (rehearse !== null && initial)) return initial ? followPublicCalendar(initial) : () => {};
  const cacheKey = `churchill_seasons_v4:${url}`;
  try { packs = prepare(JSON.parse(localStorage.getItem(cacheKey))); } catch { /* no usable cache */ }

  let pending;
  let timer;
  let stopped = false;
  // MIENTRAS EL SERVICIO NO CONTESTE, el catálogo incluido sigue su horario con la hora del sitio; apenas contesta, manda él
  let stopFallback = null, answered = false;
  async function refresh() {
    if (pending || stopped) return;
    clearTimeout(timer);
    const controller = new AbortController();
    pending = controller;
    const timeout = setTimeout(() => controller.abort(), requestTimeoutMs);
    let updated = false;
    try {
      const response = await fetch(url, { signal: controller.signal, cache: "no-store" });
      if (!response.ok) return;
      const json = await response.text();
      if (json.length > 96_000 || stopped) return;
      const body = JSON.parse(json);
      packs = prepare(body);
      const time = Date.parse(body.serverTime);
      if (Number.isFinite(time)) serverClock = { time, at: performance.now() };
      updated = answered = true;
      stopFallback?.();
      try { localStorage.setItem(cacheKey, json); } catch { /* private mode */ }
    } catch { /* expire the last good pack against its own schedule */ }
    finally {
      clearTimeout(timeout);
      pending = null;
      if (!stopped && !answered && initial) stopFallback ??= followPublicCalendar(initial);
      // Reintenta antes al arrancar sin un catálogo vigente. Una respuesta vacía válida
      // conserva la frecuencia normal, igual que un fallo con decoraciones ya cargadas.
      if (!stopped) {
        const now = seasonNow();
        const hasActivePack = packs.some(({ start, end }) => now >= start && now < end);
        let delay = updated || hasActivePack ? refreshMs : retryMs;
        const scene = activeNativity(now);
        if (serverClock && scene && !scene.infant && scene.revealAt !== null) {
          // El reloj decide cuándo consultar otra vez. Solo la respuesta habilita el dibujo.
          const remaining = scene.revealAt - now;
          if (remaining > 0) delay = Math.min(delay, Math.ceil(remaining));
          else if (remaining > -60_000) delay = Math.min(delay, updated ? 1000 : retryMs);
        }
        timer = setTimeout(refresh, delay);
      }
    }
  }
  window.addEventListener("online", refresh);
  document.addEventListener("visibilitychange", onVisible);
  function onVisible() { if (!document.hidden) void refresh(); }
  void refresh();
  return () => {
    stopped = true;
    stopFallback?.();
    pending?.abort();
    clearTimeout(timer);
    window.removeEventListener("online", refresh);
    document.removeEventListener("visibilitychange", onVisible);
  };
}

export function offset(item, u, v) {
  const c = Math.cos(item.angle), s = Math.sin(item.angle);
  return { x: item.x + (u * c - v * s) * W.PX_PER_M, y: item.y + (u * s + v * c) * W.PX_PER_M };
}

export function villa() {
  const now = seasonNow();
  return packs.find(p => p.start <= now && p.end > now && p.route.length);
}
