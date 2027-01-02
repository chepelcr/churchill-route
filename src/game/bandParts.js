// LOS PAPELES DE LA ORQUESTA — las notas con que se grabó cada canción viajan al lado de su grabación (`<recording>.json`, los escribe
// `tools/orquesta/orquesta.py --papeles`). Se piden al dibujar la tarima, los de la que suena y los de la que sigue, y se guardan unos pocos.
// `bandBeat` los junta con el compás de la tarima (`stageMusic.js`, el reloj del parlante): con eso `c2d/bandStage.js` pone a cada músico a tocar
// su parte en el instante en que suena, y a empalmar la pose del final de una canción con la del principio de la otra.
import AUDIO from "../assets/audio.json" with { type: "json" };
import { SILENCE, between, ease, openPapers } from "../domain/band.js";
import { stageBeat } from "./stageMusic.js";

const DJ = AUDIO.voices.dj, KEEP = 4, RETRY_MS = 30000, books = new Map(), tempo = (song) => song.bpm || DJ.bpm;
/** Los papeles de esa canción: null mientras llegan, false si no hay o no se pudo (y se vuelven a pedir al rato). */
export function papersOf(song) {
  if (!song?.recording) return false;
  let b = books.get(song.id);
  if (b && !(b.papers === false && performance.now() > b.again)) { books.delete(song.id); books.set(song.id, b); return b.papers; }
  books.set(song.id, (b = { papers: null })); while (books.size > KEEP) books.delete(books.keys().next().value);
  fetch(import.meta.env.BASE_URL + song.recording.replace(/\.\w+$/, ".json")).then((r) => (r.ok ? r.json() : Promise.reject(new Error(`${r.status}`)))).then((d) => { b.papers = openPapers(d); }, () => { b.papers = false; b.again = performance.now() + RETRY_MS; });
  return null;
}

let on = null, leg = { key: null, papers: null };
/**
 * LO QUE LA ORQUESTA TOCA AHORA: { song, at (golpe), bpm, papers, next (los de la que sigue, para irlos abriendo), sway (cuánto bailan), over (golpes
 * desde que terminó) }. Esperando los papeles nadie toca; si no llegaron, cada quien hace lo suyo al compás (`papers: null`).
 */
export function bandBeat() {
  const { song, at, over, then, hush } = stageBeat(), bpm = tempo(song);
  if (on?.song !== song) on = { song, from: on?.then?.song === song ? on : null };
  on.then = then; if (on.from) on.from.from = null;      // sólo la de antes: la lista entera se iría quedando amarrada
  const was = on.from, now = papersOf(song), prev = was && papersOf(was.song), next = then && papersOf(then.song);
  const key = `${prev ? was.song.id : ""}>${song.id}:${!hush && (now ? 2 : now === false)}>${next ? then.song.id : ""}`;
  if (leg.key !== key) {
    const k = was && bpm / tempo(was.song);
    leg = { key, papers: hush || now === null ? SILENCE : now && between(now, prev ? { papers: prev, at: -was.then.at * k, k } : null, next ? { papers: next, at: then.at, k: bpm / tempo(then.song) } : null) || null };
  }
  // entre una y otra se quedan quietos mientras aplauden, y vuelven a mecerse al arrancar
  return { song, at, bpm, papers: leg.papers, next: next || null, over, sway: hush ? 0 : Math.min(1 - ease(over * 60 / bpm / 0.9), ease(at / 2)) };
}
