// Vida Porteña. El catálogo usa los identificadores del mundo. Los hallazgos
// ocultos se guardan con claves opacas y nunca se enumeran antes de descubrirlos.
import { FARO, FLOOR_M } from "./faro.js";

// La misma guía en los mensajes, la explanada y el mirador. La semilla conserva su aspecto original.
export const PIRI = { id: "piri", seed: "pili" };

const visit = (id, radiusM, xp, coins, heightM = null) => ({
  id, version: 1, type: "visit", location: id, radiusM, heightM,
  title: "port." + id, reward: { xp, coins }, repeat: "once",
});
const achievement = (id, xp) => ({
  id, version: 1, type: "achievement", title: "port." + id, reward: { xp, coins: 0 }, repeat: "once",
});
export const stamps = [
  visit("faro", FARO.tower.galleryRM, 50, 20, FLOOR_M), visit("balneario", 39, 50, 20),
  visit("carmenig", 45, 50, 25), visit("catedral", 50, 50, 25),
  // EL CHURCHILL PERDIDO no es un hito del mapa: lo da encontrarlo (`isleWalk.js → discover`), y sus monedas las paga el hallazgo
  { ...visit("churchill", 0, 50, 0), location: null },
];
export const achievements = [
  achievement("delivery", 50), achievement("s1", 25), achievement("s2", 25),
  achievement("s3", 25), achievement("s4", 25), achievement("s5", 25),
  // fuera de la isla: `game/secrets.js`
  achievement("s6", 25), achievement("s7", 25), achievement("s8", 25), achievement("s9", 25), achievement("s10", 25), achievement("s11", 25),
];
const catalog = [...stamps, ...achievements];
export const levelSize = 100;
export const levelOf = xp => 1 + Math.floor(xp / levelSize);
export const earned = (book, id) => book?.entries?.[id]?.status === "rewarded";
export const target = book => stamps.find(place => place.id === book?.active);

function instance(book, def, now) {
  return {
    id: def.id, version: def.version, instanceId: def.id + "-" + ++book.sequence,
    startedAt: now, status: "accepted",
  };
}

// El pasaporte pertenece a la misma partida que las monedas. La reliquia
// anterior ya pagó su regalo, así que migramos el logro sin volver a pagarlo.
export function passport(progress) {
  const existing = progress.port;
  if (existing?.version === 2 && existing.entries && typeof existing.entries === "object" && !Array.isArray(existing.entries)) {
    if (!Number.isSafeInteger(existing.sequence) || existing.sequence < 0) existing.sequence = Object.keys(existing.entries).length;
    if (!Number.isSafeInteger(existing.xp) || existing.xp < 0) {
      existing.xp = catalog.reduce((xp, item) => earned(existing, item.id) ? xp + item.reward.xp : xp, 0);
    }
    return existing;
  }
  // La libreta anterior no tenía fotos. Renovar las visitas y la bienvenida
  // sin volver a pagar logros ni borrar monedas, ropa o niveles de Historia.
  const book = { version: 2, sequence: 0, entries: {}, active: null, xp: 0 };
  if (existing?.version === 1) {
    for (const item of achievements) {
      if (!earned(existing, item.id)) continue;
      book.entries[item.id] = { ...existing.entries[item.id] };
      book.sequence++;
      book.xp += item.reward.xp;
    }
  }
  if (progress.gifts?.includes("isle-relic") && !earned(book, "s4")) {
    const def = achievements.find(item => item.id === "s4");
    book.entries[def.id] = { ...instance(book, def, null), status: "rewarded", completedAt: null };
    book.xp += def.reward.xp;
  }
  progress.port = book;
  return book;
}

/** Lo ganado, { id: cuándo }, para guardarlo en la cuenta; lo que se ganó antes de anotar la fecha va en 0. */
export const earnedOf = (book) => Object.fromEntries(catalog.filter((d) => book?.version === 2 && earned(book, d.id)).map((d) => [d.id, book.entries[d.id].completedAt || 0]));
/** Suma a la libreta lo ganado en otro lado, con su XP. Lo que ya estaba conserva su fecha: de ella cuelga su foto. No paga monedas. */
export function addEarned(progress, got) {
  const fresh = got && typeof got === "object" ? catalog.filter((d) => Number.isFinite(got[d.id])) : [];
  if (!fresh.length) return;
  const book = passport(progress);
  for (const def of fresh) {
    if (earned(book, def.id)) continue;
    book.entries[def.id] = { ...instance(book, def, null), status: "rewarded", completedAt: got[def.id] || null };
    if (book.active === def.id) book.active = null;
    book.xp += def.reward.xp;
  }
}

/** Las monedas de un sello, como hallazgo: la cuenta las paga una vez aunque se gane en dos aparatos. */
export const findOf = (item) => "port-" + item.id;
export const portFinds = Object.fromEntries(stamps.filter((s) => s.reward.coins).map((s) => [findOf(s), s.reward.coins]));

/** Pedir una pista: queda a la vista. */
export const askHint = (book, id) => { if (!book.hints?.includes(id)) (book.hints ??= []).push(id); };

export function stopVisit(book, status = "cancelled") {
  const place = target(book);
  if (!place || !["cancelled", "failed"].includes(status)) return false;
  const row = book.entries[place.id];
  if (row && !earned(book, place.id)) row.status = status;
  book.active = null;
  return true;
}

export function acceptVisit(book, id, now = Date.now()) {
  const place = stamps.find(item => item.id === id);
  if (!place || earned(book, id) || book.active === id) return false;
  stopVisit(book);
  book.entries[id] = instance(book, place, now);
  book.active = id;
  return true;
}

// Tanto la primera visita como la práctica terminan en el mismo piso.
export function atVisitHeight(place, heightM) {
  return place.heightM === null || (Number.isFinite(heightM) && Math.abs(heightM - place.heightM) <= 0.001);
}

// El dominio valida el hecho. La capa de persistencia guarda el cambio
// de estado, XP y saldo en una sola escritura del progreso.
export function observe(book, event, now = Date.now()) {
  const def = catalog.find(item => item.id === event.id && item.type === event.type);
  if (!def || earned(book, def.id)) return null;
  let row = book.entries[def.id];
  if (def.type === "visit") {
    if (book.active !== def.id || !row || row.version !== def.version ||
        !["accepted", "in_progress"].includes(row.status) ||
        !Number.isFinite(event.meters) || event.meters < 0) return null;
    row.status = "in_progress";
    if (event.meters > def.radiusM) return null;
    // En la torre se comparte la misma planta en varias alturas. La cota
    // canónica de los pies, no la cámara ni el último escalón, define la visita.
    if (!atVisitHeight(def, event.heightM)) return null;
  } else {
    row = book.entries[def.id] = instance(book, def, now);
  }
  row.completedAt = now;
  row.status = "completed";
  return row.instanceId;
}

export function redeem(book, instanceId) {
  const def = catalog.find(d => book.entries[d.id]?.instanceId === instanceId);
  if (!def) return null;
  const row = book.entries[def.id];
  if (row.version !== def.version || row.status !== "completed") return null;
  row.status = "rewarded";
  if (book.active === def.id) book.active = null;
  book.xp += def.reward.xp;
  return def;
}
