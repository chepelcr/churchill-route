// LAS CANCIONES GRABADAS — una canción del set o de la radio que trae su `recording`: la misma partitura tocada por una orquesta
// (`tools/orquesta/orquesta.py`). El compás 1 cae en la muestra 0 y cada compás dura 240/bpm s, así que se toca COMPÁS POR COMPÁS,
// igual que la banda sintética: quien lleva la cuenta (`djSet.js`) la pausa, la mezcla y la corta sin saber cuál de las dos suena.
//
// Sin DOM y sin `window`, como el resto de la banda.

const SEAM = 0.012;      // lo que se pisan dos tajadas seguidas: la misma música en las dos, así que la suma es la grabación entera

/** El compás `bar` de la grabación en `t0`. El último deja sonar su cola. */
export function recordedBar(ctx, dest, buffer, bar, bars, barS, t0, level = 1) {
  const src = ctx.createBufferSource(), g = ctx.createGain(), from = bar * barS, last = bar >= bars - 1;
  const len = Math.min(last ? buffer.duration - from : barS + SEAM, buffer.duration - from);
  if (len <= 0) return barS;
  src.buffer = buffer;
  g.gain.setValueAtTime(bar ? 0 : level, t0);
  if (bar) g.gain.linearRampToValueAtTime(level, t0 + SEAM);
  if (!last) { g.gain.setValueAtTime(level, t0 + barS); g.gain.linearRampToValueAtTime(0, t0 + barS + SEAM); }
  src.connect(g); g.connect(dest);
  src.start(t0, from, len);
  return barS;
}

/**
 * El estante: las grabaciones que hacen falta ahora, y nada más (una canción abierta son 30 MB). `load(song)` la trae ya
 * abierta. `get` dice el buffer, `null` mientras llega, o `false` si no hay o no se pudo: ahí la toca el sintetizador.
 */
export function createShelf(load, now = () => Date.now(), retryMs = 30000) {
  const held = new Map();
  const fetchOne = (song, e) => {
    e.busy = true;
    Promise.resolve().then(() => load(song)).then((b) => { e.buffer = b || false; }, () => { e.buffer = false; })
      .finally(() => { e.busy = false; if (!e.buffer) e.retryAt = now() + retryMs; });
  };
  return {
    get(song) {
      if (!song?.recording) return false;
      let e = held.get(song.id);
      if (!e) { held.set(song.id, e = { buffer: null }); fetchOne(song, e); }
      else if (e.buffer === false && !e.busy && now() >= e.retryAt) fetchOne(song, e);
      return e.buffer;
    },
    /** Suelta todo menos estas. */
    keep(songs) { const ids = new Set(songs.map((s) => s?.id)); for (const [id, e] of held) if (!ids.has(id) && !e.busy) held.delete(id); },
    get held() { return [...held].filter(([, e]) => e.buffer).map(([id]) => id); },
  };
}
