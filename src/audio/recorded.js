// LAS CANCIONES GRABADAS — una canción del set o de la radio que trae su `recording`: la misma partitura tocada por una orquesta
// (`tools/orquesta/orquesta.py`). El compás 1 cae en la muestra 0 y cada compás dura 240/bpm s, así que se toca COMPÁS POR COMPÁS,
// igual que la banda sintética: quien lleva la cuenta (`djSet.js`) la pausa, la mezcla y la corta sin saber cuál de las dos suena.
//
// Sin DOM y sin `window`, como el resto de la banda.

const SEAM = 0.012;      // lo que se pisan dos tajadas seguidas: la misma música en las dos, así que la suma es la grabación entera

/** El compás `bar` de la grabación en `t0`, a `dest` (o a varios a la vez: los parlantes y la mesa de la orquesta). El último deja sonar su cola. */
export function recordedBar(ctx, dest, buffer, bar, bars, barS, t0, level = 1) {
  const src = ctx.createBufferSource(), g = ctx.createGain(), from = bar * barS, last = bar >= bars - 1;
  const len = Math.min(last ? buffer.duration - from : barS + SEAM, buffer.duration - from);
  if (len <= 0) return barS;
  src.buffer = buffer;
  g.gain.setValueAtTime(bar ? 0 : level, t0);
  if (bar) g.gain.linearRampToValueAtTime(level, t0 + SEAM);
  if (!last) { g.gain.setValueAtTime(level, t0 + barS); g.gain.linearRampToValueAtTime(0, t0 + barS + SEAM); }
  src.connect(g); for (const to of [dest].flat()) g.connect(to);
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

/**
 * UNA LISTA DE GRABACIONES, UNA DETRÁS DE OTRA (los parlantes del Faro). `play()` cada cuadro mientras se oye: devuelve `false` si todavía no
 * hay qué oír; `pause()` la deja donde iba. La que sigue se pide con tiempo, y la que no se pudo bajar se salta.
 */
export function createPlaylist(ctx, dest, songs, shelf) {
  let at = 0, offset = 0, src = null, startedAt = 0;
  const step = () => { at = (at + 1) % songs.length; offset = 0; };
  return {
    play() {
      const tape = shelf.get(songs[at]), now = ctx.currentTime;
      if (!tape) { if (tape === false) step(); return false; }
      if (!src) {
        const s = src = ctx.createBufferSource();
        s.buffer = tape; s.connect(dest);
        s.onended = () => { if (src !== s) return; src = null; step(); shelf.keep([songs[at]]); };      // (la que se pausó no terminó)
        startedAt = now - offset;
        s.start(0, offset);
      } else if (tape.duration - (now - startedAt) < 15) shelf.get(songs[(at + 1) % songs.length]);
      return true;
    },
    pause(fadeS = 0) {
      if (!src) return;
      const s = src;
      offset = ctx.currentTime - startedAt; src = null;
      s.stop(ctx.currentTime + fadeS);
    },
    /** La que se oye, y en qué segundo va; null si está callada. */
    get song() { return src ? songs[at] : null; },
    get seconds() { return src ? ctx.currentTime - startedAt : null; },
  };
}
