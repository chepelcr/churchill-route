import { WORLD2D as W } from "../world2d/index.js";

const config = import.meta.env.VITE_SEASONS_API_URL;
const route = "/v1/seasons/active";
const id = /^[a-z0-9][a-z0-9-]{0,63}$/;
const validId = (value) => typeof value === "string" && id.test(value);
const ink = /^#[0-9a-f]{6}$/i;
const kinds = new Set(["christmas-tree", "holiday-arch", "tree-lights"]);
const bounded = (value, min, max) => Number.isFinite(value) && value >= min && value <= max;
const inks = (values, max) => Array.isArray(values) && bounded(values.length, 1, max)
  && values.every((value) => typeof value === "string" && ink.test(value));
const refreshMs = 60_000;

let packs = [];

function endpoint() {
  if (!config) return null;
  try {
    const url = new URL(config);
    const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
    if ((url.protocol !== "https:" && !(local && url.protocol === "http:")) || url.username || url.password) return null;
    return new URL(url.pathname.replace(/\/$/, "") + route, url.origin).href;
  } catch { return null; }
}

function prepare(body) {
  if (body?.schemaVersion !== 1 || !Array.isArray(body.seasons) || body.seasons.length > 8) throw Error("Season catalog");
  const site = W.CENTRO?.places.find((place) => place.id === "mora");
  if (!site) return [];
  const ca = Math.cos(site.ang), sa = Math.sin(site.ang), ppm = W.PX_PER_M;
  const slugs = new Set();
  return body.seasons.map((row) => {
    const start = Date.parse(row?.startsAt), end = Date.parse(row?.endsAt), pack = row?.pack;
    if (!Number.isFinite(start) || !(end > start) || !validId(row.slug) || slugs.has(row.slug)
        || !Number.isInteger(row.revision) || row.revision < 1
        || pack?.schemaVersion !== 1 || pack.area !== "mora"
        || !Array.isArray(pack.assets) || !bounded(pack.assets.length, 1, 12)
        || !Array.isArray(pack.placements) || !bounded(pack.placements.length, 1, 30)) throw Error("Season entry");
    slugs.add(row.slug);
    const assets = new Map();
    for (const a of pack.assets) {
      if (!a || !validId(a.id) || assets.has(a.id) || !kinds.has(a.kind)
          || !bounded(a.heightM, 1, 24) || !bounded(a.widthM, 1, 20)
          || !inks(a.foliage, 4) || !inks(a.lights, 6) || !ink.test(a.trim)
          || !Number.isInteger(a.bulbs) || !bounded(a.bulbs, 8, 120)) throw Error("Season asset");
      assets.set(a.id, a);
    }
    const placements = new Set();
    let bulbs = 0;
    const fixtures = pack.placements.map((p) => {
      const asset = assets.get(p?.asset);
      if (!asset || !validId(p.id) || placements.has(p.id) || !bounded(p.u, -55, 85) || !bounded(p.v, -100, 75)
          || !bounded(p.angle, -360, 360) || !bounded(p.scale, 0.5, 1.5)) throw Error("Season placement");
      placements.add(p.id);
      bulbs += asset.bulbs;
      return {
        ...asset,
        x: site.ox + (p.u * ca - p.v * sa) * ppm,
        y: site.oy + (p.u * sa + p.v * ca) * ppm,
        angle: site.ang + p.angle * Math.PI / 180,
        heightM: asset.heightM * p.scale,
        widthM: asset.widthM * p.scale,
      };
    });
    if (bulbs > 1100) throw Error("Season circuit budget");
    return { start, end, fixtures };
  });
}

export function seasonFixtures(view, pad = 64) {
  if (!packs.length) return [];
  const now = Date.now(), out = [];
  for (const pack of packs) {
    if (now < pack.start || now >= pack.end) continue;
    for (const item of pack.fixtures) {
      if (item.x > view.x0 - pad && item.x < view.x1 + pad && item.y > view.y0 - pad && item.y < view.y1 + pad) out.push(item);
    }
  }
  return out;
}

export function startSeasonUpdates() {
  const url = endpoint();
  if (!url) return () => {};
  const cacheKey = `churchill_seasons_v1:${url}`;
  try { packs = prepare(JSON.parse(localStorage.getItem(cacheKey))); } catch { /* no usable cache */ }

  let pending;
  let stopped = false;
  async function refresh() {
    if (pending || stopped) return;
    const controller = new AbortController();
    pending = controller;
    const timeout = setTimeout(() => controller.abort(), 3500);
    try {
      const response = await fetch(url, { signal: controller.signal, cache: "no-cache" });
      if (!response.ok) return;
      const json = await response.text();
      if (json.length > 96_000 || stopped) return;
      packs = prepare(JSON.parse(json));
      try { localStorage.setItem(cacheKey, json); } catch { /* private mode */ }
    } catch { /* expire the last good pack against its own schedule */ }
    finally {
      clearTimeout(timeout);
      pending = null;
    }
  }
  const timer = setInterval(refresh, refreshMs);
  window.addEventListener("online", refresh);
  document.addEventListener("visibilitychange", onVisible);
  function onVisible() { if (!document.hidden) void refresh(); }
  void refresh();
  return () => {
    stopped = true;
    pending?.abort();
    clearInterval(timer);
    window.removeEventListener("online", refresh);
    document.removeEventListener("visibilitychange", onVisible);
  };
}
